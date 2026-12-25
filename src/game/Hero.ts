import * as THREE from 'three';
import { heroModel, type HeroModel } from '../assets/heroes';
import { CELL } from '../assets/textures';
import { HEROES, type HeroDef, type HeroId } from './config';
import type { Engine } from './Engine';
import type { Enemy } from './Enemies';
import { HALF_D, HALF_W } from './Map';
import { clamp, damp, dist2, rand, turn, type XZ } from './util';

/** Leaps this high go over towers. Lower ones slide around them. */
const CLEARS = 2.5;
const WELL = { radius: 3.4, time: 2.6, tick: 0.25 };
const RAY = 0.16;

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
  get power(): number { return 1 + Math.max(0, this.game.waves.wave - 1) * 0.12; }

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
  }

  save() {
    const { x, z, yaw, cdQ, cdE } = this;
    return { x, z, yaw, cdQ, cdE };
  }
  restore(saved: ReturnType<Hero['save']>): void { Object.assign(this, saved); }

  update(dt: number, move: XZ): void {
    const { def, game } = this;
    this.cdQ = Math.max(0, this.cdQ - dt);
    this.cdE = Math.max(0, this.cdE - dt);
    this.cool -= dt;
    if (this.well) this.pull(this.well, dt);
    if (this.dashT > 0) {
      const { air, speed } = def.dash;
      this.dashT -= dt;
      const s = speed * dt;
      this.x += this.dashX * s;
      this.z += this.dashZ * s;
      if (!air) this.dashHits();
      else if (this.dashT <= 0 && this.id === 'sparky') this.wrenchSlam();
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
        if (Math.floor(this.stride / Math.PI) !== before) game.particles.dust(this.x, this.z);
      }
      this.attack(sp < 0.6, dt);
    }
    this.collide();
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
    this.cool = 1 / def.rate;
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
    if (this.id === 'cosmo') {
      this.yaw = aim;
      for (const e of enemies.along(this, aim, def.range, 0.35)) enemies.damage(e, dmg, { color: 0xffb3f0, dig: true });
      const [sx, sz] = [Math.sin(aim), Math.cos(aim)];
      this.ray = { t: RAY, x: this.x + sx * 0.8, z: this.z + sz * 0.8, tx: this.x + sx * (def.range + 0.4), tz: this.z + sz * (def.range + 0.4) };
      audio.play('ray');
      return;
    }
    const kind = this.id === 'snowbot' ? 'snow' : 'spark';
    const [ox, oz] = [this.x + Math.sin(aim) * 0.7, this.z + Math.cos(aim) * 0.7];
    projectiles.fire(kind, ox, 0.95, oz, target, dmg, 0, { dig: true, ...(kind === 'snow' ? { slow: 0.3, slowTime: 1.2 } : {}) });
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
    this.game.audio.play(this.id === 'cosmo' ? 'jet' : 'dash');
    if (this.id === 'cosmo') this.blastOff();
    return true;
  }
  private dashHits(): void {
    const { enemies, particles, rig } = this.game;
    const frost = this.id === 'snowbot';
    if (frost) particles.frost(this.x, this.z, 0.9, 1);
    else particles.dust(this.x, this.z);
    for (const e of enemies.within(this, 1.3)) {
      if (this.struck.has(e)) continue;
      this.struck.add(e);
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
    } else if (this.id === 'cosmo') {
      this.openWell();
      audio.play('well');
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
    const { body, weapon, spinner, pose, rest } = this.model;
    const g = this.model.group;
    this.swing = Math.max(0, this.swing - dt * 4.5);
    this.spinT = Math.max(0, this.spinT - dt);
    this.hopT = Math.max(0, this.hopT - dt);
    const sp = Math.min(1, Math.hypot(this.vx, this.vz) / 4);
    const dash = this.dashT > 0 ? Math.sin((1 - this.dashT / this.dashMax) * Math.PI) : 0;
    const { air } = this.def.dash;
    const leap = dash * air;
    const hop = Math.sin((this.hopT / 0.5) * Math.PI) * 0.6;
    const bob = Math.abs(Math.sin(this.stride)) * 0.16 * sp;
    this.height = bob + leap + hop;
    g.position.set(this.x, 0.1 + this.height, this.z);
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
    if (spinner) spinner.rotation.y = time * (4 + this.swing * 16 + (this.spinT > 0 ? 30 : 0));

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
