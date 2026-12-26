import * as THREE from 'three';
import { towerModel, type TowerModel } from '../assets/towers';
import { CELL } from '../assets/textures';
import { SELL_RATE, TOWERS, type Aim, type SkinId, type TowerKind, type TowerTier } from './config';
import type { Twist } from './daily';
import type { Engine } from './Engine';
import type { Enemy } from './Enemies';
import { backOut, damp, dist2, rand, turn, type XZ } from './util';

const JET = 0.34;
/** How far around its target a jet still catches things. */
const SPRAY = 0.9;
/** What a tier comes to under the day's twist, worked out once. */
const tunedBy = new Map<Twist, Map<TowerTier, TowerTier>>();
export function tuned(t: TowerTier, twist: Twist): TowerTier {
  if (twist.tower === 1 && twist.range === 1) return t;
  let known = tunedBy.get(twist);
  if (!known) tunedBy.set(twist, (known = new Map()));
  let out = known.get(t);
  if (!out) known.set(t, (out = { ...t, damage: Math.round(t.damage * twist.tower), range: Math.round(t.range * twist.range * 10) / 10 }));
  return out;
}
const NOTES = [0xffd34d, 0xff8fb0, 0x7fd0ff];

export class Tower implements XZ {
  readonly x: number;
  readonly z: number;
  tier = 0;
  spent: number;
  cool = 0.2;
  yaw = 0;
  recoil = 0;
  age = 0;
  stunT = 0;
  hasteT = 0;
  /** How much a music box in range speeds this up. */
  tempo = 0;
  /** Whom it goes for. The player can change this. */
  aim: Aim;
  /** The last jet of water, for as long as it can be seen. */
  jet = { t: 0, x: 0, y: 0, z: 0 };
  model!: TowerModel;
  beams: Enemy[] = [];
  readonly pad: number;
  readonly kind: TowerKind;
  private twist: Twist;

  constructor(pad: number, at: XZ, kind: TowerKind, twist: Twist) {
    this.twist = twist;
    this.pad = pad;
    this.kind = kind;
    this.x = at.x;
    this.z = at.z;
    this.spent = TOWERS[kind].tiers[0].cost;
    this.aim = TOWERS[kind].aim ?? 'first';
  }
  get stats(): TowerTier { return tuned(TOWERS[this.kind].tiers[this.tier], this.twist); }
  get next(): TowerTier | null { const t = TOWERS[this.kind].tiers[this.tier + 1]; return t ? tuned(t, this.twist) : null; }
  get sellValue(): number { return Math.floor(this.spent * SELL_RATE); }
}

export class Towers {
  readonly group = new THREE.Group();
  readonly list: Tower[] = [];
  private skin: SkinId = 'classic';
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private game: Engine;

  constructor(game: Engine) { this.game = game; }

  at(pad: number): Tower | undefined { return this.list.find((t) => t.pad === pad); }

  build(pad: number, kind: TowerKind): Tower {
    const t = new Tower(pad, this.game.map.pads[pad], kind, this.game.twist);
    this.mount(t);
    this.list.push(t);
    this.game.map.setOccupied(pad, true);
    this.game.particles.confetti(t.x, 0.6, t.z, 14);
    this.game.audio.play('build');
    return t;
  }
  upgrade(t: Tower): void {
    if (!t.next) return;
    t.spent += t.next.cost;
    t.tier++;
    this.mount(t);
    this.game.particles.confetti(t.x, 1.4, t.z, 22);
    this.game.particles.ring(t.x, t.z, 1.9, 0xffd93d, 0.5);
    this.game.audio.play('upgrade');
  }
  remove(t: Tower): void {
    this.group.remove(t.model.group);
    this.list.splice(this.list.indexOf(t), 1);
    this.game.map.setOccupied(t.pad, false);
    this.game.particles.confetti(t.x, 0.8, t.z, 10, 0xfff8e7);
  }
  save() {
    return this.list.map(({ pad, kind, tier, spent, stunT, hasteT, aim }) => ({ pad, kind, tier, spent, stunT, hasteT, aim }));
  }
  restore(saved: ReturnType<Towers['save']>): void {
    for (const s of saved) {
      const t = Object.assign(new Tower(s.pad, this.game.map.pads[s.pad], s.kind, this.game.twist), s);
      this.mount(t);
      this.list.push(t);
      this.game.map.setOccupied(s.pad, true);
    }
  }
  clear(): void {
    for (const t of this.list) this.group.remove(t.model.group);
    this.list.length = 0;
  }
  setSkin(skin: SkinId): void {
    if (skin === this.skin) return;
    this.skin = skin;
    for (const t of this.list) { this.mount(t); this.game.particles.confetti(t.x, 1.2, t.z, 8); }
  }
  private mount(t: Tower): void {
    if (t.model) this.group.remove(t.model.group);
    t.model = towerModel(t.kind, t.tier, this.skin);
    t.model.group.position.set(t.x, 0.18, t.z);
    t.age = 0;
    this.group.add(t.model.group);
  }

  stun(p: XZ, r: number, seconds: number): void {
    for (const t of this.list) if (dist2(p, t) < r * r) t.stunT = Math.max(t.stunT, seconds);
  }
  haste(p: XZ, r: number, seconds: number): void {
    for (const t of this.list) if (dist2(p, t) < r * r) { t.hasteT = seconds; this.game.particles.ring(t.x, t.z, 1.6, 0x6ff3ff, 0.5); }
  }

  update(dt: number): void {
    const { enemies } = this.game;
    for (const t of this.list) {
      t.age += dt;
      t.recoil = Math.max(0, t.recoil - dt * 5);
      t.hasteT = Math.max(0, t.hasteT - dt);
      t.beams.length = 0;
      t.jet.t = Math.max(0, t.jet.t - dt);
      t.tempo = this.tempo(t);
      if (t.stunT > 0) { t.stunT -= dt; continue; }
      if (t.kind === 'music') { this.play(t, dt); continue; }
      const speed = (t.hasteT > 0 ? 1.6 : 1) * (1 + t.tempo);
      const s = t.stats;
      // At most one step is carried over, so that the rate of fire does not depend on how fast the screen refreshes.
      t.cool = Math.max(-dt * speed, t.cool - dt * speed);
      const target = enemies.leader(t, s.range, undefined, t.aim);
      if (!target) { t.yaw += dt * (t.kind === 'tesla' ? 1.2 : 0.15); continue; }
      t.yaw = turn(t.yaw, Math.atan2(target.x - t.x, target.z - t.z), damp(14, dt));
      if (t.kind === 'tesla') this.zap(t, target, s, speed);
      else if (t.cool <= 0) this.shoot(t, target, s);
    }
  }
  /** Only the best music box in range counts, so they are worth spreading out. */
  private tempo(t: Tower): number {
    if (t.kind === 'music') return 0;
    return this.list.reduce((best, m) => (m.kind === 'music' && m.stunT <= 0 && dist2(m, t) < m.stats.range ** 2 ? Math.max(best, m.stats.boost) : best), 0);
  }
  private play(t: Tower, dt: number): void {
    t.yaw += dt * 1.6;
    t.cool -= dt;
    if (t.cool > 0) return;
    t.cool = 0.55;
    t.recoil = 0.55;
    this.game.particles.emit(t.x + rand(-0.3, 0.3), 1.6 + t.tier * 0.4, t.z + rand(-0.3, 0.3), rand(-0.7, 0.7), rand(1, 1.6), rand(-0.7, 0.7), 1.1, 0.5, CELL.note, NOTES[Math.floor(Math.random() * NOTES.length)], 0.2);
  }
  /** True while a music box stands on the board, for the tune at the start of each wave. */
  get music(): boolean { return this.list.some((t) => t.kind === 'music'); }

  private shoot(t: Tower, target: Enemy, s: TowerTier): void {
    const { enemies, map, projectiles, tops, particles, audio } = this.game;
    t.cool += 1 / s.rate;
    t.recoil = 1;
    const a = Math.atan2(target.x - t.x, target.z - t.z);
    const y = 0.18 + t.model.head.position.y + 0.55;
    const [mx, mz] = [t.x + Math.sin(a) * t.model.muzzle, t.z + Math.cos(a) * t.model.muzzle];
    if (t.kind === 'crossbow') {
      projectiles.fire('bolt', mx, y, mz, target, s.damage, 0);
      audio.play('crossbow');
    } else if (t.kind === 'cannon') {
      projectiles.fire('ball', mx, y + 0.2, mz, target, s.damage, s.splash);
      for (let i = 0; i < 3; i++) particles.emit(mx, y + 0.25, mz, Math.sin(a) * rand(1, 3), rand(0.2, 1.2), Math.cos(a) * rand(1, 3), 0.4, 0.5, CELL.puff, 0xffffff, 0, 0.6);
      audio.play('cannon');
    } else if (t.kind === 'rocket') {
      projectiles.fire('rocket', mx, y + 0.5, mz, target, s.damage, s.splash, { pierce: true, color: 0xffd34d });
      for (let i = 0; i < 8; i++) particles.emit(t.x, y - 0.2, t.z, Math.sin(a) * -rand(0.5, 3) + rand(-1, 1), rand(-0.4, 0.8), Math.cos(a) * -rand(0.5, 3) + rand(-1, 1), rand(0.35, 0.7), rand(0.4, 0.7), i % 3 ? CELL.puff : CELL.spark, i % 3 ? 0xf4ece0 : 0xffb347, 0, 0.7);
      audio.play('rocket');
    } else if (t.kind === 'pump') {
      for (const e of enemies.within(target, SPRAY)) if (!e.under) enemies.damage(e, s.damage, { shove: s.push, color: 0xbfe9ff });
      t.jet = { t: JET, x: target.x, y: target.height * 0.5, z: target.z };
      for (let i = 0; i < 12; i++) particles.emit(target.x, target.height * 0.5, target.z, Math.sin(a) * rand(0, 4) + rand(-2, 2), rand(1, 4), Math.cos(a) * rand(0, 4) + rand(-2, 2), rand(0.3, 0.55), rand(0.16, 0.32), CELL.drop, 0xcdeeff, 11);
      map.stir(target, 1);
      audio.play('squirt');
    } else if (t.kind === 'top') {
      tops.launch({ x: mx, z: mz }, y, target, s.run, s.damage);
      audio.play('whirl');
    } else {
      projectiles.fire('slush', mx, y, mz, target, s.damage, s.splash, { slow: s.slow, slowTime: 1.7, color: 0x9fe3ff });
      audio.play('slush');
    }
  }
  /** The beam ticks ten times a second and hops from the first target to its neighbours. */
  private zap(t: Tower, first: Enemy, s: TowerTier, speed: number): void {
    const { enemies, audio } = this.game;
    const hit = new Set<Enemy>([first]);
    for (let last = first, i = 0; i < s.chains; i++) {
      const n = enemies.leader(last, 2.4, hit);
      if (!n) break;
      hit.add(n);
      last = n;
    }
    t.beams.push(...hit);
    if (t.cool > 0) return;
    const tick = 0.1 * speed;
    t.cool += tick;
    t.recoil = Math.max(t.recoil, 0.35);
    let dmg = s.damage * tick;
    for (const e of t.beams) { enemies.damage(e, dmg, { color: 0xcfa8ff, tick, shock: true }); dmg *= 0.6; }
    audio.play('zap');
  }

  draw(time: number, view: THREE.Matrix4): void {
    const { particles } = this.game;
    for (const t of this.list) {
      const grow = backOut(Math.min(1, t.age / 0.4));
      const k = t.recoil * t.recoil;
      const { group, head } = t.model;
      this.game.contacts.add(t.x, 0.19, t.z, 1.42 * grow);
      group.scale.set(grow * (1 + k * 0.07), grow * (1 - k * 0.1), grow * (1 + k * 0.07));
      head.rotation.y = t.yaw;
      const back = t.kind === 'tesla' || t.kind === 'music' ? 0 : k * 0.22;
      head.position.x = -Math.sin(t.yaw) * back;
      head.position.z = -Math.cos(t.yaw) * back;
      head.scale.set(1 + k * 0.12, 1 - k * 0.12, 1 + k * 0.12);
      head.rotation.z = t.kind === 'tesla' ? Math.sin(time * 4 + t.x) * 0.09 : 0;
      const y = head.position.y + 0.6;
      if (t.jet.t > 0) {
        // The front of the jet runs ahead, and its tail follows once the pump has let go.
        const q = 1 - t.jet.t / JET;
        const [mx, my, mz] = [t.x + Math.sin(t.yaw) * t.model.muzzle, y + 0.12, t.z + Math.cos(t.yaw) * t.model.muzzle];
        const [from, to] = [Math.max(0, q * 2.2 - 1.2), Math.min(1, q * 4)];
        for (let i = 0; i < 26; i++) {
          const u = i / 25;
          if (u < from || u > to) continue;
          const wide = 0.2 + u * 0.24 + t.tier * 0.04;
          const [jx, jy, jz] = [mx + (t.jet.x - mx) * u, my + (t.jet.y - my) * u + Math.sin(u * Math.PI) * 0.4, mz + (t.jet.z - mz) * u];
          particles.mark(jx, jy, jz, wide * 1.7, 0, CELL.soft, 0xeaf8ff, 0.9);
          particles.mark(jx, jy + 0.03, jz, wide * 0.85, 0, CELL.soft, 0x4fb6ee, 0.95);
        }
      }
      this.from.set(t.x, y, t.z);
      for (const e of t.beams) if (e.alive) {
        this.to.set(e.x, e.height * 0.55, e.z);
        particles.bolt(this.from, this.to, view, t.hasteT > 0 ? 0x2de2e6 : 0x9a6bff, 0.13 + t.tier * 0.045);
        this.from.copy(this.to);
      }
      if (t.stunT > 0) for (let s = 0; s < 3; s++) {
        const a = time * 5 + s * 2.1;
        particles.mark(t.x + Math.cos(a) * 0.7, y + 0.9, t.z + Math.sin(a) * 0.7, 0.36, 0, CELL.swirl, 0xff6b6b);
      }
      if (t.tempo > 0) particles.mark(t.x + Math.sin(time * 2 + t.x) * 0.5, y + 0.75 + Math.sin(time * 3 + t.z) * 0.12, t.z, 0.42, Math.sin(time * 3) * 0.2, CELL.note, 0xffd34d);
      if (t.hasteT > 0) particles.mark(t.x + Math.sin(time * 7) * 0.9, 0.7 + ((time * 1.6) % 1) * 1.6, t.z + Math.cos(time * 7) * 0.9, 0.4, 0, CELL.spark, 0x2de2e6);
    }
  }
}
