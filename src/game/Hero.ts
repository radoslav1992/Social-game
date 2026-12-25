import * as THREE from 'three';
import { heroModel, type HeroModel } from '../assets/heroes';
import { HEROES, type HeroDef, type HeroId } from './config';
import type { Engine } from './Engine';
import type { Enemy } from './Enemies';
import { HALF_D, HALF_W } from './Map';
import { clamp, damp, dist2, turn, type XZ } from './util';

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
    Object.assign(this, { x, z, yaw, vx: 0, vz: 0, cdQ: 0, cdE: 0, cool: 0, dashT: 0, stunT: 0, swing: 0, spinT: 0 });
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
    if (this.dashT > 0) {
      this.dashT -= dt;
      const s = (this.id === 'sparky' ? 9.5 : 22) * dt;
      this.x += this.dashX * s;
      this.z += this.dashZ * s;
      if (this.id !== 'sparky') this.dashHits();
      if (this.dashT <= 0 && this.id === 'sparky') this.wrenchSlam();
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
    for (const t of this.game.towers.list) push(t, 1.45);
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
      audio.play('sword');
      const front: XZ = { x: this.x + Math.sin(aim) * 1.2, z: this.z + Math.cos(aim) * 1.2 };
      const hit = new Set([target, ...enemies.within(front, 1.3)]);
      for (const e of hit) enemies.damage(e, dmg, { color: 0xffffff, dig: true });
      particles.ring(front.x, front.z, 1.4, 0xffffff, 0.18);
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

  /** Q: a dash for Tin Captain and Snowbot, a leaping slam for Sparky. */
  abilityQ(move: XZ): boolean {
    if (this.cdQ > 0 || this.stunT > 0 || this.dashT > 0) return false;
    this.cdQ = this.def.q.cooldown;
    const l = Math.hypot(move.x, move.z);
    this.dashX = l > 0.1 ? move.x / l : Math.sin(this.yaw);
    this.dashZ = l > 0.1 ? move.z / l : Math.cos(this.yaw);
    this.yaw = Math.atan2(this.dashX, this.dashZ);
    this.dashT = this.dashMax = this.id === 'sparky' ? 0.42 : 0.28;
    this.struck.clear();
    this.game.audio.play('dash');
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
      enemies.damage(e, 42 * this.power, { dig: true, ...(frost ? { freeze: 1.3 } : { stun: 0.7, knock: 1.5 }) });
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

  /** E: an area nova around the hero. */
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

  draw(time: number, dt: number): void {
    const { body, weapon, spinner } = this.model;
    const g = this.model.group;
    this.swing = Math.max(0, this.swing - dt * 4.5);
    this.spinT = Math.max(0, this.spinT - dt);
    this.hopT = Math.max(0, this.hopT - dt);
    const sp = Math.min(1, Math.hypot(this.vx, this.vz) / 4);
    const dash = this.dashT > 0 ? Math.sin((1 - this.dashT / this.dashMax) * Math.PI) : 0;
    const leap = this.id === 'sparky' ? dash * 2 : 0;
    const hop = Math.sin((this.hopT / 0.5) * Math.PI) * 0.6;
    const bob = Math.abs(Math.sin(this.stride)) * 0.16 * sp;
    this.height = bob + leap + hop;
    g.position.set(this.x, 0.1 + this.height, this.z);
    g.rotation.y = this.yaw + (this.spinT / 0.5) * Math.PI * 4;
    const breathe = Math.sin(time * 3) * 0.018 * (1 - sp);
    const sy = 1 + breathe + bob * 0.4 - (this.id === 'sparky' ? 0 : dash * 0.16) - this.swing * 0.05;
    body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    body.rotation.set(sp * 0.1 + dash * 0.32, 0, Math.sin(this.stride) * 0.07 * sp);
    if (this.id === 'snowbot') {
      weapon.position.z = 0.12 - this.swing * 0.22;
      weapon.rotation.x = 0;
    } else {
      const s = Math.sin(this.swing * Math.PI);
      weapon.rotation.set(0.35 + s * 1.5, 0, 0.22 - s * 0.5);
      if (this.spinT > 0) weapon.rotation.set(1.5, 0, 0.9);
    }
    if (spinner) spinner.rotation.y = time * (4 + this.swing * 16 + (this.spinT > 0 ? 30 : 0));
  }
}
