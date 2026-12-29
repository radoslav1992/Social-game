import * as THREE from 'three';
import { heroModel, type HeroModel } from '../assets/heroes';
import { CELL } from '../assets/textures';
import { HEROES, type HeroDef, type HeroId } from './config';
import { heroPower } from './workshop';
import type { Engine } from './Engine';
import type { Enemy } from './Enemies';
import { HALF_D, HALF_W } from './Map';
import { angleGap, clamp, damp, dist2, rand, turn, type XZ } from './util';

/** Leaps this high go over towers. Lower ones slide around them. */
const CLEARS = 2.5;
const WELL = { radius: 3.4, time: 2.6, tick: 0.25 };
const RAY = 0.16;
/** Pip's blunderbuss: half the width of its spread, in radians. Then the ship's guns, and the coins picked from pockets in one dash. */
const SPREAD = 0.62;
const BROADSIDE = { shots: 7, reach: 8, damage: 44, splash: 1.7 };
const PURSES = 5;
/** Presto: how many times a card hops on, how far his smoke reaches, and how long people stay rabbits. */
const HOPS = 2;
const SMOKE = 2.5;
const TRICK = { radius: 4.5, time: 3.6 };

export class Hero implements XZ {
  readonly group = new THREE.Group();
  id: HeroId = 'captain';
  x = 0; z = 0; yaw = 0;
  /** How far off the ground, for the shadow. */
  height = 0;
  cdQ = 0; cdE = 0;
  private vx = 0; private vz = 0;
  private cool = 0;
  private swing = 0;
  private stride = 0;
  private dashT = 0;
  private dashMax = 1;
  private dashX = 0; private dashZ = 0;
  private struck = new Set<Enemy>();
  private stunT = 0;
  private spinT = 0;
  private hopT = 0;
  /** How deep they stand in water, 0 to 1, and when they next stir it. */
  private wade = 0;
  private stirT = 0;
  /** Cosmo's gravity well, and where on the route it pulls to. */
  private well: (XZ & { dist: number; t: number; tick: number }) | null = null;
  /** Cosmo's last shot, for as long as it glows. */
  private ray = { t: 0, x: 0, z: 0, tx: 0, tz: 0 };
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private model!: HeroModel;
  private game: Engine;

  constructor(game: Engine) {
    this.game = game;
    this.setModel('captain');
  }
  get def(): HeroDef { return HEROES[this.id]; }
  /** Heroes grow with the waves so they stay useful late on. */
  get power(): number { return (1 + Math.max(0, this.game.waves.wave - 1) * 0.12) * this.game.twist.hero * heroPower(this.game.bench); }

  setModel(id: HeroId): void {
    if (this.model) this.group.remove(this.model.group);
    this.id = id;
    this.model = heroModel(id);
    this.group.add(this.model.group);
    this.hopT = 0.5;
  }
  reset(x: number, z: number, yaw: number): void {
    Object.assign(this, { x, z, yaw, vx: 0, vz: 0, cdQ: 0, cdE: 0, cool: 0, dashT: 0, stunT: 0, swing: 0, spinT: 0, well: null });
    this.ray.t = 0;
    this.wade = this.game.map?.wet(this) ? 1 : 0;
  }

  save() {
    const { x, z, yaw, cdQ, cdE } = this;
    return { x, z, yaw, cdQ, cdE };
  }
  restore(saved: ReturnType<Hero['save']>): void { Object.assign(this, saved); }

  update(dt: number, move: XZ): void {
    const { def } = this;
    this.cdQ = Math.max(0, this.cdQ - dt);
    this.cdE = Math.max(0, this.cdE - dt);
    this.cool = Math.max(-dt, this.cool - dt);
    if (this.well) this.pull(this.well, dt);
    if (this.dashT > 0) {
      const { air, speed } = def.dash;
      this.dashT -= dt;
      const s = speed * dt;
      this.x += this.dashX * s;
      this.z += this.dashZ * s;
      if (!air) this.dashHits();
      else if (this.dashT <= 0 && this.id === 'sparky') this.wrenchSlam();
      else if (this.dashT <= 0 && this.id === 'presto') this.reappear();
    } else if (this.stunT > 0) {
      this.stunT -= dt;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.vx *= 1 - damp(5, dt);
      this.vz *= 1 - damp(5, dt);
    } else {
      const k = damp(14, dt);
      this.vx += (move.x * def.speed - this.vx) * k;
      this.vz += (move.z * def.speed - this.vz) * k;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      const sp = Math.hypot(this.vx, this.vz);
      if (sp > 0.6) {
        this.yaw = turn(this.yaw, Math.atan2(this.vx, this.vz), damp(13, dt));
        const before = Math.floor(this.stride / Math.PI);
        this.stride += sp * dt * 2.2;
        if (Math.floor(this.stride / Math.PI) !== before) this.kickUp();
      }
      this.attack(sp < 0.6, dt);
    }
    this.collide();
  }

  /** Dust from the ground, or a splash. */
  private kickUp(): void {
    const { map, particles } = this.game;
    if (map.wet(this)) map.splash(particles, this, 0.8);
    else particles.dust(this.x, this.z);
  }
  private collide(): void {
    const push = (p: XZ, r: number): void => {
      const d = Math.sqrt(dist2(this, p));
      if (d < r && d > 0.001) { this.x = p.x + ((this.x - p.x) / d) * r; this.z = p.z + ((this.z - p.z) / d) * r; }
    };
    if (this.dashT <= 0 || this.def.dash.air < CLEARS) for (const t of this.game.towers.list) push(t, 1.45);
    push(this.game.map.core, 1.95);
    this.x = clamp(this.x, -HALF_W + 0.6, HALF_W - 0.6);
    this.z = clamp(this.z, -HALF_D + 0.6, HALF_D - 0.6);
  }

  private attack(still: boolean, dt: number): void {
    const { def, game: { enemies, projectiles, audio, particles } } = this;
    const target = enemies.nearest(this, def.range);
    if (!target) return;
    const aim = Math.atan2(target.x - this.x, target.z - this.z);
    if (still) this.yaw = turn(this.yaw, aim, damp(16, dt));
    if (this.cool > 0) return;
    this.cool += 1 / def.rate;
    this.swing = 1;
    const dmg = def.damage * this.power;
    if (def.melee) {
      this.yaw = aim;
      audio.play(this.id === 'rex' ? 'bite' : 'sword');
      const front: XZ = { x: this.x + Math.sin(aim) * 1.2, z: this.z + Math.cos(aim) * 1.2 };
      const hit = new Set([target, ...enemies.within(front, 1.3)]);
      for (const e of hit) enemies.damage(e, dmg, { color: 0xffffff, dig: true });
      particles.ring(front.x, front.z, 1.4, 0xffffff, 0.18);
      return;
    }
    if (this.id === 'pip') {
      this.yaw = aim;
      for (const e of enemies.within(this, def.range)) if (e === target || Math.abs(angleGap(Math.atan2(e.x - this.x, e.z - this.z), aim)) < SPREAD) enemies.damage(e, dmg, { color: 0xffd34d, dig: true, loot: true });
      const [mx, mz] = [this.x + Math.sin(aim) * 1.1, this.z + Math.cos(aim) * 1.1];
      for (let i = 0; i < 12; i++) {
        const [a, v] = [aim + rand(-SPREAD, SPREAD), rand(9, 13)];
        particles.emit(mx, 0.95, mz, Math.sin(a) * v, rand(-0.6, 1), Math.cos(a) * v, def.range / 14, rand(0.14, 0.24), i % 3 ? CELL.soft : CELL.spark, i % 2 ? 0xffd34d : 0xfff3c0, 0);
      }
      for (let i = 0; i < 5; i++) particles.emit(mx, 1, mz, Math.sin(aim) * rand(1, 4) + rand(-1, 1), rand(0.2, 1.4), Math.cos(aim) * rand(1, 4) + rand(-1, 1), rand(0.35, 0.6), rand(0.4, 0.7), CELL.puff, 0xf4ece0, 0, 0.7);
      particles.flash(mx, 1.1, mz, 0xffb861, 18);
      audio.play('blast');
      return;
    }
    if (this.id === 'cosmo') {
      this.yaw = aim;
      for (const e of enemies.along(this, aim, def.range, 0.35)) enemies.damage(e, dmg, { color: 0xffb3f0, dig: true });
      const [sx, sz] = [Math.sin(aim), Math.cos(aim)];
      this.ray = { t: RAY, x: this.x + sx * 0.8, z: this.z + sz * 0.8, tx: this.x + sx * (def.range + 0.4), tz: this.z + sz * (def.range + 0.4) };
      audio.play('ray');
      return;
    }
    if (this.id === 'presto') {
      projectiles.fire('card', this.x + Math.sin(aim) * 0.6, 1.05, this.z + Math.cos(aim) * 0.6, target, dmg, 0, { dig: true, color: 0xffe9a8 }, HOPS);
      audio.play('card');
      return;
    }
    const kind = this.id === 'snowbot' ? 'snow' : 'spark';
    const [ox, oz] = [this.x + Math.sin(aim) * 0.7, this.z + Math.cos(aim) * 0.7];
    projectiles.fire(kind, ox, 0.95, oz, target, dmg, kind === 'snow' ? 0.9 : 0, { dig: true, ...(kind === 'snow' ? { slow: 0.35, slowTime: 1.4 } : {}) });
    if (kind === 'spark') {
      const second = enemies.nearest(this, def.range, target);
      if (second) projectiles.fire(kind, ox, 0.95, oz, second, dmg * 0.7, 0, { dig: true });
    }
    audio.play(kind === 'snow' ? 'snowball' : 'spark');
  }

  /** Q: a dash through enemies, or a leap over them. */
  abilityQ(move: XZ): boolean {
    if (this.cdQ > 0 || this.stunT > 0 || this.dashT > 0) return false;
    this.cdQ = this.def.q.cooldown;
    const l = Math.hypot(move.x, move.z);
    this.dashX = l > 0.1 ? move.x / l : Math.sin(this.yaw);
    this.dashZ = l > 0.1 ? move.z / l : Math.cos(this.yaw);
    this.yaw = Math.atan2(this.dashX, this.dashZ);
    this.dashT = this.dashMax = this.def.dash.time;
    this.struck.clear();
    this.game.audio.play(this.id === 'cosmo' ? 'jet' : this.id === 'presto' ? 'vanish' : 'dash');
    if (this.id === 'cosmo') this.blastOff();
    if (this.id === 'presto') this.smoke(20, 1);
    return true;
  }
  private dashHits(): void {
    const { enemies, particles, rig } = this.game;
    const frost = this.id === 'snowbot';
    if (frost) particles.frost(this.x, this.z, 0.9, 1);
    else this.kickUp();
    for (const e of enemies.within(this, 1.3)) {
      if (this.struck.has(e)) continue;
      this.struck.add(e);
      if (this.id === 'pip') {
        if (this.struck.size <= PURSES) { this.game.addGold(2); particles.text(e.x, e.height + 0.4, e.z, 2, 0xffd93d, 0.5, true); }
        enemies.damage(e, 34 * this.power, { dig: true, loot: true, stun: 1 });
        rig.shake(0.12);
        continue;
      }
      enemies.damage(e, 42 * this.power, { dig: true, ...(frost ? { freeze: 1.3 } : this.id === 'rex' ? { stun: 0.4, knock: 2.6 } : { stun: 0.7, knock: 1.5 }) });
      rig.shake(0.16);
    }
  }
  private wrenchSlam(): void {
    const { enemies, particles, rig, audio } = this.game;
    for (const e of enemies.within(this, 2.7)) enemies.damage(e, 62 * this.power, { stun: 1, dig: true });
    particles.explosion(this.x, this.z, 2.7);
    rig.shake(0.4);
    audio.play('slam');
  }

  /** Presto goes up in smoke here and steps out of another cloud over there. Whoever stands in either is dazed. */
  private smoke(damage: number, stun: number): void {
    const { enemies, particles, rig } = this.game;
    for (const e of enemies.within(this, SMOKE)) enemies.damage(e, damage * this.power, { stun, dig: true });
    for (let i = 0; i < 16; i++) {
      const a = rand(0, 6.28);
      particles.emit(this.x + Math.cos(a) * 0.4, rand(0.3, 1.8), this.z + Math.sin(a) * 0.4, Math.cos(a) * rand(1, 4.4), rand(0.3, 2), Math.sin(a) * rand(1, 4.4), rand(0.45, 0.85), rand(0.8, 1.5), CELL.puff, [0xffffff, 0xd9c8f5, 0xb79be8][i % 3], 0, 0.8);
    }
    for (let i = 0; i < 12; i++) particles.emit(this.x, 1.2, this.z, rand(-5, 5), rand(2, 6), rand(-5, 5), rand(0.5, 0.9), rand(0.24, 0.44), CELL.star, i % 3 ? 0xffd93d : 0xff9fd0, 9);
    particles.ring(this.x, this.z, SMOKE, 0xc7a0ff, 0.4);
    rig.shake(0.25);
  }
  private reappear(): void {
    this.collide();
    this.smoke(56, 0.8);
    this.hopT = 0.5;
  }

  /** The rocket pack scorches whatever is standing around when it fires. */
  private blastOff(): void {
    const { enemies, particles, rig } = this.game;
    for (const e of enemies.within(this, 2.5)) enemies.damage(e, 56 * this.power, { stun: 0.8, dig: true });
    particles.explosion(this.x, this.z, 2.5);
    rig.shake(0.35);
  }
  private pull(well: NonNullable<Hero['well']>, dt: number): void {
    const { enemies, particles } = this.game;
    well.t -= dt;
    well.tick -= dt;
    const caught = enemies.gather(well, well.dist, WELL.radius, dt);
    if (well.tick <= 0) {
      well.tick += WELL.tick;
      for (const e of caught) enemies.damage(e, 9 * this.power, { slow: 0.85, slowTime: 0.4, pierce: true, color: 0xc7a0ff });
    }
    const a = rand(0, 6.28);
    particles.emit(well.x + Math.cos(a) * WELL.radius, rand(0.3, 1.4), well.z + Math.sin(a) * WELL.radius, -Math.cos(a) * 5, 0.4, -Math.sin(a) * 5, 0.55, 0.34, CELL.soft, 0xc7a0ff, 0);
    if (well.t <= 0) this.well = null;
  }
  /** Opens where it catches the most enemies within reach, or in front of the hero if there are none. */
  private openWell(): void {
    const { enemies, particles, map } = this.game;
    let best: Enemy | null = null;
    let most = 0;
    for (const e of enemies.within(this, 6)) {
      const n = enemies.within(e, WELL.radius).length;
      if (n > most) { most = n; best = e; }
    }
    const at = best ? map.path.at(best.dist, { x: 0, z: 0 }) : { x: this.x + Math.sin(this.yaw) * 2, z: this.z + Math.cos(this.yaw) * 2 };
    this.well = { ...at, dist: best ? best.dist : -99, t: WELL.time, tick: 0 };
    for (const e of enemies.within(at, WELL.radius)) enemies.damage(e, 24 * this.power, { dig: true, color: 0xc7a0ff });
    particles.ring(at.x, at.z, WELL.radius, 0x9a6bff, 0.6);
  }

  /** Calls down cannonballs along the line, the furthest along first. With nobody about, they fall ahead of the hero. */
  private broadside(): void {
    const { enemies, projectiles, particles } = this.game;
    const { shots, reach, damage, splash } = BROADSIDE;
    const marks: XZ[] = [];
    for (const e of enemies.within(this, reach).sort((a, b) => b.dist - a.dist)) {
      if (marks.length < shots && marks.every((m) => dist2(m, e) > 1.3 ** 2)) marks.push({ x: e.x, z: e.z });
    }
    const spots = marks.length || shots;
    for (let i = 0; i < shots; i++) {
      const m = marks[i % spots] ?? { x: this.x + Math.sin(this.yaw + rand(-0.6, 0.6)) * (2 + i * 0.7), z: this.z + Math.cos(this.yaw + rand(-0.6, 0.6)) * (2 + i * 0.7) };
      const at = i < spots ? m : { x: m.x + rand(-1, 1), z: m.z + rand(-1, 1) };
      const dur = 0.55 + i * 0.11;
      projectiles.lob({ x: this.x + Math.sin(this.yaw) * 0.8, y: 1.3, z: this.z + Math.cos(this.yaw) * 0.8 }, at, dur, damage * this.power, splash, { stun: 0.4, dig: true, loot: true });
      particles.ring(at.x, at.z, splash, 0xff6b6b, dur);
    }
    particles.flash(this.x, 1.5, this.z, 0xffb861, 26);
    for (let i = 0; i < 10; i++) particles.emit(this.x, 1.2, this.z, rand(-3, 3), rand(1, 3), rand(-3, 3), rand(0.4, 0.8), rand(0.5, 0.9), CELL.puff, 0xf4ece0, 0, 0.8);
  }

  /** E: something big around the hero. */
  abilityE(): boolean {
    if (this.cdE > 0 || this.stunT > 0) return false;
    this.cdE = this.def.e.cooldown;
    this.spinT = 0.5;
    const { enemies, particles, rig, audio, towers } = this.game;
    rig.shake(0.3);
    if (this.id === 'captain') {
      for (const e of enemies.within(this, 3.7)) enemies.damage(e, 78 * this.power, { stun: 0.6, dig: true });
      particles.ring(this.x, this.z, 3.7, 0xffffff, 0.45);
      particles.ring(this.x, this.z, 3, 0xff6b6b, 0.6);
      particles.confetti(this.x, 0.8, this.z, 26, 0xffd93d, 7);
      audio.play('nova');
    } else if (this.id === 'snowbot') {
      for (const e of enemies.within(this, 4.3)) enemies.damage(e, 40 * this.power, { freeze: 2.4, dig: true });
      particles.frost(this.x, this.z, 4.3, 30);
      particles.ring(this.x, this.z, 3, 0xffffff, 0.6);
      audio.play('blizzard');
    } else if (this.id === 'rex') {
      for (const e of enemies.within(this, 4.4)) enemies.damage(e, 46 * this.power, { fear: 2, dig: true });
      for (const [r, life] of [[4.4, 0.55], [3.2, 0.4], [2, 0.3]]) particles.ring(this.x, this.z, r, 0xffc24d, life);
      particles.confetti(this.x, 1, this.z, 18, 0x7cc84a, 7);
      audio.play('roar');
    } else if (this.id === 'pip') {
      this.broadside();
      audio.play('cannon');
      audio.play('broadside');
    } else if (this.id === 'cosmo') {
      this.openWell();
      audio.play('well');
    } else if (this.id === 'presto') {
      for (const e of enemies.within(this, TRICK.radius)) enemies.damage(e, 40 * this.power, { rabbit: TRICK.time, slow: 0.7, slowTime: TRICK.time, dig: true, color: 0xff9fd0 });
      for (const [r, color, life] of [[TRICK.radius, 0xff9fd0, 0.6], [3.2, 0xffd93d, 0.5], [2, 0xc7a0ff, 0.4]]) particles.ring(this.x, this.z, r, color, life);
      for (let i = 0; i < 26; i++) { const a = rand(0, 6.28); const v = rand(3, 8); particles.emit(this.x, 1.6, this.z, Math.cos(a) * v, rand(1, 6), Math.sin(a) * v, rand(0.6, 1.1), rand(0.24, 0.5), i % 3 ? CELL.star : CELL.spark, [0xffd93d, 0xff9fd0, 0xc7a0ff, 0xffffff][i % 4], 8); }
      audio.play('abracadabra');
    } else {
      for (const e of enemies.within(this, 3.6)) enemies.damage(e, 50 * this.power, { stun: 0.4, dig: true });
      towers.haste(this, 6.5, 6);
      particles.ring(this.x, this.z, 6.5, 0x2de2e6, 0.6);
      particles.confetti(this.x, 0.8, this.z, 20, 0x6ff3ff, 7);
      audio.play('overclock');
    }
    return true;
  }

  knockBack(from: XZ, r: number): void {
    const d = Math.sqrt(dist2(this, from));
    if (d > r || this.dashT > 0) return;
    this.stunT = 0.55;
    this.vx = ((this.x - from.x) / (d || 1)) * 11;
    this.vz = ((this.z - from.z) / (d || 1)) * 11;
  }

  draw(time: number, dt: number, view: THREE.Matrix4): void {
    const { body, weapon, spinner, pose, rest, perch } = this.model;
    const g = this.model.group;
    this.swing = Math.max(0, this.swing - dt * 4.5);
    this.spinT = Math.max(0, this.spinT - dt);
    this.hopT = Math.max(0, this.hopT - dt);
    const sp = Math.min(1, Math.hypot(this.vx, this.vz) / 4);
    const dash = this.dashT > 0 ? Math.sin((1 - this.dashT / this.dashMax) * Math.PI) : 0;
    const { air } = this.def.dash;
    // Presto is not in the air but nowhere at all.
    const gone = this.id === 'presto' && dash > 0;
    g.visible = !gone;
    const leap = gone ? 0 : dash * air;
    const hop = Math.sin((this.hopT / 0.5) * Math.PI) * 0.6;
    const bob = Math.abs(Math.sin(this.stride)) * 0.16 * sp;
    this.height = bob + leap + hop;
    const wet = this.game.map.wet(this) && this.height < 0.7;
    this.wade += ((wet ? 1 : 0) - this.wade) * damp(9, dt);
    this.stirT -= dt * (0.6 + sp * 2.4);
    if (wet && this.stirT <= 0) { this.stirT = 0.8; this.game.map.stir(this, 0.5 + sp * 0.4); }
    g.position.set(this.x, 0.1 + this.height - this.wade * 0.3, this.z);
    // Everyone twirls for E, except those who stand and roar or aim.
    g.rotation.y = this.yaw + (pose === 'swing' || this.id === 'snowbot' ? (this.spinT / 0.5) * Math.PI * 4 : 0);
    const breathe = Math.sin(time * 3) * 0.018 * (1 - sp);
    const sy = 1 + breathe + bob * 0.4 - (air ? 0 : dash * 0.16) - this.swing * 0.05;
    body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    body.rotation.set(sp * 0.1 + dash * 0.32, 0, Math.sin(this.stride) * 0.07 * sp);
    const roar = Math.sin((this.spinT / 0.5) * Math.PI);
    if (pose === 'recoil') weapon.position.z = rest.z - this.swing * 0.22;
    else if (pose === 'bite') {
      // Lunges with the whole head, and throws it back to roar.
      const s = Math.sin(this.swing * Math.PI);
      weapon.rotation.x = s * 0.5 - roar * 0.7;
      weapon.position.set(rest.x, rest.y - s * 0.12, rest.z + s * 0.34);
    } else {
      const s = Math.sin(this.swing * Math.PI);
      weapon.rotation.set(0.35 + s * 1.5, 0, 0.22 - s * 0.5);
      if (this.spinT > 0) weapon.rotation.set(1.5, 0, 0.9);
    }
    if (spinner && this.id === 'presto') {
      // The rabbit looks about, ducks when he throws, and comes right out for the big trick.
      spinner.position.y = perch + Math.sin(time * 0.9) * 0.07 - this.swing * 0.12 + Math.min(1, this.spinT * 4) * 0.34;
      spinner.rotation.set(0, Math.sin(time * 0.7) * 0.7 + this.spinT * 12, 0);
    } else if (spinner) spinner.rotation.y = time * (4 + this.swing * 16 + (this.spinT > 0 ? 30 : 0));

    const { particles } = this.game;
    if (this.id === 'cosmo' && dash && dt) for (const s of [-1, 1]) {
      particles.emit(this.x + Math.cos(this.yaw) * s * 0.2 - Math.sin(this.yaw) * 0.4, 0.6 + this.height, this.z - Math.sin(this.yaw) * s * 0.2 - Math.cos(this.yaw) * 0.4, rand(-0.6, 0.6), -4, rand(-0.6, 0.6), 0.35, 0.6, CELL.puff, Math.random() > 0.5 ? 0xffb25e : 0xffd93d, 0, -1);
    }
    const { ray, well } = this;
    if (ray.t > 0) {
      ray.t -= dt;
      const k = Math.max(0, ray.t / RAY);
      particles.streak(this.from.set(ray.x, 0.95, ray.z), this.to.set(ray.tx, 0.8, ray.tz), view, 0xff5fd2, 0.1 + 0.26 * k, k);
      particles.mark(ray.x, 0.95, ray.z, 0.9 * k, time * 9, CELL.spark, 0xffb3f0);
    }
    if (well) {
      const open = Math.min(1, (WELL.time - well.t) * 4, well.t * 4);
      for (let i = 0; i < 3; i++) particles.mark(well.x, 0.5 + i * 0.12, well.z, (3.6 - i * 0.9) * open, -time * (5 + i * 3), CELL.swirl, [0x5b2fa8, 0x8a4be0, 0xc7a0ff][i], 0.75);
      particles.mark(well.x, 0.85, well.z, 1.5 * open, 0, CELL.soft, 0x1a0a33);
      particles.mark(well.x, 0.85, well.z, 1.1 * open, 0, CELL.soft, 0x1a0a33);
    }
  }
}
