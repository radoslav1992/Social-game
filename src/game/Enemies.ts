import * as THREE from 'three';
import { ENEMY_GEO } from '../assets/enemies';
import { vinyl } from '../assets/Toy';
import { CELL } from '../assets/textures';
import { ENEMIES, hpScale, isBoss, type EnemyKind } from './config';
import { PHONE } from './device';
import type { Engine } from './Engine';
import { backOut, clamp, dist2, rand, turn, type XZ } from './util';

export class Enemy implements XZ {
  uid = 0;
  alive = false;
  kind: EnemyKind = 'grunt';
  wave = 1;
  x = 0; z = 0; yaw = 0; dist = 0; lane = 0;
  hp = 1; maxHp = 1; armor = 0; speed = 1;
  age = 0; hop = 0;
  slow = 0; slowT = 0; stunT = 0; frozenT = 0;
  hitT = 0; showBar = 0;
  shownDmg = 0; shownT = 0;
  /** Seconds until a boss next does its trick: a slam, or a dive under the boards. */
  trickT = 0;
  /** Below the boards, where only `dig` hits reach. `sink` is how far down it is drawn. */
  under = false;
  sink = 0;
  get radius(): number { return ENEMIES[this.kind].radius; }
  get height(): number { return ENEMIES[this.kind].height; }
  get boss(): boolean { return isBoss(this.kind); }
}

export interface HitOpts { slow?: number; slowTime?: number; stun?: number; freeze?: number; knock?: number; pierce?: boolean; color?: number;
  /** The part of a second this hit stands for. Beams tick, and armor must not count in full each time. */
  tick?: number;
  /** Reaches an enemy under the boards, and brings it up. */
  dig?: boolean }

const CAP: Record<EnemyKind, number> = { grunt: 70, runner: 70, tank: 50, swarm: 120, boss: 6, crab: 6 };
const TINT: Record<EnemyKind, number> = { grunt: 0x8257d8, runner: 0xf08a2e, tank: 0x8d9cb4, swarm: 0xdc3a7c, boss: 0xb92f5f, crab: 0xe0532f };
const SAND = 0xecd3a0;
const KINDS = Object.keys(CAP) as EnemyKind[];

/** How long a boss crouches before its trick. */
const WIND_UP = 0.55;

export class Enemies {
  readonly group = new THREE.Group();
  readonly list: Enemy[] = [];
  private free: Enemy[] = [];
  private uid = 1;
  private body = {} as Record<EnemyKind, THREE.InstancedMesh>;
  private key = {} as Record<EnemyKind, THREE.InstancedMesh | null>;
  private keyAt = {} as Record<EnemyKind, [number, number, number]>;
  private dummy = new THREE.Object3D();
  private keyDummy = new THREE.Object3D();
  private color = new THREE.Color();
  private probe: XZ = { x: 0, z: 0 };
  private game: Engine;

  constructor(game: Engine) {
    this.game = game;
    this.dummy.add(this.keyDummy);
    this.dummy.rotation.order = 'YXZ';
    for (const kind of KINDS) {
      const geo = ENEMY_GEO[kind]();
      const make = (g: THREE.BufferGeometry): THREE.InstancedMesh => {
        const m = new THREE.InstancedMesh(g, vinyl, CAP[kind]);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.setColorAt(0, this.color.set(1, 1, 1));
        m.count = 0;
        m.receiveShadow = true;
        m.castShadow = !PHONE; // phones make do with the soft patch underneath
        m.frustumCulled = false;
        this.group.add(m);
        return m;
      };
      this.body[kind] = make(geo.body);
      this.key[kind] = geo.key ? make(geo.key) : null;
      this.keyAt[kind] = geo.keyAt;
    }
  }

  spawn(kind: EnemyKind, wave: number): void {
    if (this.list.filter((e) => e.kind === kind).length >= CAP[kind]) return;
    const def = ENEMIES[kind];
    const e = this.free.pop() ?? new Enemy();
    Object.assign(e, {
      uid: this.uid++, alive: true, kind, wave, dist: 0, age: 0, hop: rand(0, 3), slow: 0, slowT: 0, stunT: 0, frozenT: 0, hitT: 0, showBar: 0, shownDmg: 0, shownT: 0,
      trickT: 6, under: false, sink: 0, lane: isBoss(kind) ? 0 : kind === 'swarm' ? rand(-0.62, 0.62) : rand(-0.3, 0.3),
      armor: def.armor * (1 + (wave - 1) * 0.12), speed: def.speed * rand(0.95, 1.05) * (1 + Math.max(0, wave - 10) * 0.015),
    });
    e.maxHp = e.hp = Math.round(def.hp * hpScale(wave) * this.game.map.tough);
    this.place(e);
    this.list.push(e);
    this.game.particles.confetti(e.x, 0.6, e.z, e.boss ? 24 : 4, TINT[kind]);
    if (e.boss) this.game.rig.shake(0.5);
  }

  private place(e: Enemy): void {
    const path = this.game.map.path;
    path.at(Math.min(e.dist + 0.35, path.length), this.probe);
    path.at(Math.max(0, e.dist - 0.35), e);
    const [dx, dz] = [this.probe.x - e.x, this.probe.z - e.z];
    const l = Math.hypot(dx, dz) || 1;
    const yaw = Math.atan2(dx, dz);
    e.yaw = e.age === 0 ? yaw : turn(e.yaw, yaw, 0.25);
    path.at(e.dist, e);
    e.x += (dz / l) * e.lane;
    e.z -= (dx / l) * e.lane;
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (!e.alive) { this.recycle(i); continue; }
      e.age += dt;
      e.hitT = Math.max(0, e.hitT - dt * 6);
      e.showBar = Math.max(0, e.showBar - dt);
      this.flushDamage(e, dt);
      e.sink = clamp(e.sink + (e.under ? dt : -dt) * 3.5, 0, 1);
      if (e.frozenT > 0) { e.frozenT -= dt; continue; }
      if (e.stunT > 0) { e.stunT -= dt; continue; }
      if (e.slowT > 0) e.slowT -= dt;
      else e.slow = 0;
      if (e.kind === 'boss') {
        e.trickT -= dt;
        if (e.trickT <= 0) this.slam(e);
      } else if (e.kind === 'crab') {
        e.trickT -= dt;
        if (e.trickT <= 0) { if (e.under) this.surface(e, 7); else this.dive(e); }
        if (e.under && Math.random() < dt * 22) this.game.particles.emit(e.x + rand(-0.5, 0.5), 0.3, e.z + rand(-0.5, 0.5), rand(-1, 1), rand(1, 2.4), rand(-1, 1), 0.5, 0.5, CELL.puff, SAND, 5, 0.4);
      }
      if (e.boss && !e.under && e.trickT < WIND_UP) continue; // stands still and crouches
      const step = e.speed * (1 - e.slow) * (e.under ? 1.8 : 1) * dt;
      e.dist += step;
      e.hop += step * (e.boss ? 1.7 : e.kind === 'tank' ? 2.6 : 3.4);
      if (e.dist >= this.game.map.path.length - 1.1) {
        this.game.leak(ENEMIES[e.kind].leak, e.boss);
        e.alive = false;
        this.recycle(i);
        continue;
      }
      this.place(e);
    }
  }
  private recycle(i: number): void {
    this.free.push(this.list[i]);
    this.list[i] = this.list[this.list.length - 1];
    this.list.pop();
  }

  private slam(e: Enemy): void {
    e.trickT = 7;
    const { particles, rig, audio, towers, hero } = this.game;
    rig.shake(0.7);
    audio.play('slam');
    particles.ring(e.x, e.z, 4.4, 0xff6b6b, 0.5);
    particles.confetti(e.x, 0.3, e.z, 14, 0xffffff, 5);
    towers.stun(e, 4.4, 2);
    hero.knockBack(e, 3.6);
  }
  /** Towers lose sight of it, and it hurries along until it comes up for air or the hero digs it out. */
  private dive(e: Enemy): void {
    e.under = true;
    e.trickT = 3.4;
    this.game.audio.play('dash');
    this.game.particles.confetti(e.x, 0.3, e.z, 22, SAND, 5);
    this.game.events.emit('dive');
  }
  private surface(e: Enemy, next: number): void {
    e.under = false;
    e.trickT = next;
    this.game.audio.play('boom');
    this.game.rig.shake(0.35);
    this.game.particles.confetti(e.x, 0.4, e.z, 26, SAND, 6);
    this.game.particles.ring(e.x, e.z, 2.4, SAND, 0.4);
  }

  damage(e: Enemy, amount: number, o: HitOpts = {}): void {
    if (!e.alive) return;
    if (e.under) {
      if (!o.dig) return;
      this.surface(e, 8);
      e.stunT = 1.2;
    }
    const dealt = o.pierce ? amount : Math.max(amount * 0.3, amount - e.armor * (o.tick ?? 1));
    e.hp -= dealt;
    e.hitT = 1;
    e.showBar = 2.5;
    e.shownDmg += dealt;
    const tough = e.boss ? 0.35 : 1;
    if (o.slow && o.slow * (e.boss ? 0.6 : 1) >= e.slow) {
      e.slow = o.slow * (e.boss ? 0.6 : 1);
      e.slowT = o.slowTime ?? 1.6;
    }
    if (o.stun) e.stunT = Math.max(e.stunT, o.stun * tough);
    if (o.freeze) e.frozenT = Math.max(e.frozenT, o.freeze * tough);
    if (o.knock) { e.dist = Math.max(0, e.dist - o.knock * (e.boss ? 0.15 : e.kind === 'tank' ? 0.5 : 1)); this.place(e); }
    if (e.hp <= 0) this.kill(e);
    else this.game.particles.hit(e.x, e.height * 0.6, e.z, o.color ?? TINT[e.kind]);
  }
  /** Hits within a quarter second are summed into one number, which keeps beams readable. */
  private flushDamage(e: Enemy, dt: number, force = false): void {
    e.shownT -= dt;
    if (e.shownDmg <= 0 || (e.shownT > 0 && !force)) return;
    const big = e.shownDmg > 60;
    this.game.particles.text(e.x, e.height + 0.2, e.z, e.shownDmg, big ? 0xffd93d : 0xffffff, big ? 0.78 : 0.56);
    e.shownDmg = 0;
    e.shownT = 0.24;
  }
  private kill(e: Enemy): void {
    e.alive = false;
    this.flushDamage(e, 0, true);
    const { particles, audio, rig } = this.game;
    const { boss } = e;
    particles.confetti(e.x, e.height * 0.5, e.z, boss ? 70 : e.kind === 'swarm' ? 5 : 10, TINT[e.kind], boss ? 8 : 4);
    if (boss) { rig.shake(1); particles.ring(e.x, e.z, 5, 0xffd93d, 0.7); audio.play('meteor'); }
    else audio.play('pop');
    this.game.reward(ENEMIES[e.kind].gold, e.x, e.height, e.z, boss);
  }

  /** The enemy closest to the core within range, optionally skipping some. Towers aim with this, so it misses any that are under the boards. */
  leader(p: XZ, range: number, skip?: Set<Enemy>): Enemy | null {
    let best: Enemy | null = null;
    for (const e of this.list) {
      if (e.alive && !e.under && (!best || e.dist > best.dist) && !skip?.has(e) && dist2(p, e) < (range + e.radius) ** 2) best = e;
    }
    return best;
  }
  nearest(p: XZ, range: number, skip?: Enemy): Enemy | null {
    let best: Enemy | null = null;
    let bd = Infinity;
    for (const e of this.list) {
      const d = dist2(p, e);
      if (e.alive && e !== skip && d < bd && d < (range + e.radius) ** 2) { best = e; bd = d; }
    }
    return best;
  }
  within(p: XZ, r: number): Enemy[] {
    return this.list.filter((e) => e.alive && dist2(p, e) < (r + e.radius) ** 2);
  }
  /** The spot with the most health packed around it, for the meteor. */
  densest(radius: number): XZ | null {
    let best: XZ | null = null;
    let score = 0;
    for (const e of this.list) {
      const s = this.within(e, radius).reduce((sum, o) => sum + o.hp, 0);
      if (e.alive && s > score) { score = s; best = { x: e.x, z: e.z }; }
    }
    return best;
  }
  freezeAll(seconds: number): void {
    for (const e of this.list) { if (e.under) this.surface(e, 7); e.frozenT = Math.max(e.frozenT, seconds); this.game.particles.frost(e.x, e.z, 0.8, 2); }
  }
  boss(): Enemy | null { return this.list.find((e) => e.boss && e.alive) ?? null; }
  save() { return this.list.filter((e) => e.alive).map((e) => ({ ...e })); }
  restore(saved: ReturnType<Enemies['save']>): void {
    for (const s of saved) this.list.push(Object.assign(this.free.pop() ?? new Enemy(), s, { uid: this.uid++ }));
  }
  clear(): void {
    this.free.push(...this.list);
    this.list.length = 0;
  }

  draw(time: number): void {
    const counts: Record<EnemyKind, number> = { grunt: 0, runner: 0, tank: 0, swarm: 0, boss: 0, crab: 0 };
    const { dummy: d, keyDummy: k, color, game: { particles } } = this;
    for (const e of this.list) {
      if (!e.alive) continue;
      const i = counts[e.kind]++;
      const held = e.frozenT > 0 || e.stunT > 0;
      const heavy = e.kind === 'tank' || e.boss;
      const bounce = Math.abs(Math.sin(e.hop));
      const grow = backOut(Math.min(1, e.age / 0.45));
      let squash = 1 + (bounce - 0.5) * (heavy ? 0.06 : 0.16) - e.hitT * 0.14;
      if (e.boss && !e.under && e.trickT < WIND_UP && !held) squash -= Math.sin(((WIND_UP - e.trickT) / WIND_UP) * Math.PI) * 0.3;
      const wide = 1 / Math.sqrt(squash);
      const down = e.sink * e.sink * (3 - 2 * e.sink) * (e.height - 0.75); // the flag stays in view
      d.position.set(e.x, 0.12 + bounce * (heavy ? 0.1 : 0.24) - down, e.z);
      d.rotation.set(e.kind === 'runner' ? 0.1 : 0, e.yaw, Math.sin(e.hop) * (heavy ? 0.045 : 0.13));
      d.scale.set(grow * wide, grow * squash, grow * wide);
      d.updateMatrix();
      if (e.frozenT > 0) color.setRGB(0.55, 1.05, 1.9);
      else if (e.slowT > 0) color.setRGB(0.75, 1, 1.35);
      else color.setRGB(1, 1, 1);
      color.addScalar(e.hitT * 1.1);
      this.game.contacts.add(e.x, 0.15, e.z, e.radius * 1.75 * grow, Math.max(0, d.position.y - 0.12));
      const mesh = this.body[e.kind];
      mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, color);
      const key = this.key[e.kind];
      if (key) {
        k.position.set(...this.keyAt[e.kind]);
        k.rotation.z = held ? 0 : time * 5;
        k.updateMatrix();
        k.matrixWorld.multiplyMatrices(d.matrix, k.matrix);
        key.setMatrixAt(i, k.matrixWorld);
        key.setColorAt(i, color);
      }
      const top = e.height + 0.45 - down;
      if (e.boss) particles.bar(e.x, top + 0.45, e.z, 3, 0.32, Math.max(0, e.hp / e.maxHp), 0xff6b6b);
      else if (e.showBar > 0) particles.bar(e.x, top, e.z, 0.5 + e.radius, 0.12, Math.max(0, e.hp / e.maxHp), 0x3fbf7f);
      if (e.stunT > 0 && e.frozenT <= 0) for (let s = 0; s < 3; s++) {
        const a = time * 6 + s * 2.1;
        particles.mark(e.x + Math.cos(a) * 0.5, top, e.z + Math.sin(a) * 0.5, 0.26, 0, CELL.star, 0xffd93d);
      }
    }
    for (const kind of KINDS) for (const mesh of [this.body[kind], this.key[kind]]) if (mesh) {
      mesh.count = counts[kind];
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
