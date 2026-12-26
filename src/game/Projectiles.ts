import * as THREE from 'three';
import { GLOSS, GLOW, METAL, PAINT, Toy, vinyl, WOOD } from '../assets/Toy';
import { CELL } from '../assets/textures';
import { PALETTE as P } from './config';
import type { Engine } from './Engine';
import type { Enemy, HitOpts } from './Enemies';
import { dist2 } from './util';

export type ShotKind = 'bolt' | 'ball' | 'slush' | 'snow' | 'spark' | 'rocket' | 'card';

interface Shot {
  kind: ShotKind; target: Enemy | null; uid: number;
  sx: number; sy: number; sz: number; tx: number; ty: number; tz: number;
  x: number; y: number; z: number;
  t: number; dur: number; arc: number; damage: number; splash: number; hit: HitOpts;
  /** Whom a card has been to, and how many more it will visit. */
  hops: number; been: Enemy[];
}
/** How far a card can hop, and what each hop leaves of its damage. With nobody else about, it comes round once more for the same enemy. */
const HOP = { reach: 3.4, keep: 0.8, again: 0.6 };
const SPEED: Record<ShotKind, number> = { bolt: 20, ball: 11, slush: 12, snow: 16, spark: 19, rocket: 13, card: 17 };
const ARC: Record<ShotKind, number> = { bolt: 0, ball: 1.7, slush: 1.1, snow: 0.5, spark: 0, rocket: 3.2, card: 0.25 };
const TRAIL: Record<ShotKind, [number, number, number]> = {
  bolt: [CELL.soft, 0xfff8e7, 0.2], ball: [CELL.puff, 0xffffff, 0.34], slush: [CELL.soft, 0x9fe3ff, 0.34], snow: [CELL.soft, 0xffffff, 0.3], spark: [CELL.spark, 0x6ff3ff, 0.4], rocket: [CELL.spark, 0xffc14d, 0.5], card: [CELL.spark, 0xffe9a8, 0.3],
};
const KINDS = Object.keys(SPEED) as ShotKind[];
const CAP = 48;

/** Shots fly along a fixed-duration arc toward a target that may still be moving. */
export class Projectiles {
  readonly group = new THREE.Group();
  private live: Shot[] = [];
  private free: Shot[] = [];
  private mesh = {} as Record<ShotKind, THREE.InstancedMesh>;
  private dummy = new THREE.Object3D();
  private game: Engine;

  constructor(game: Engine) {
    this.game = game;
    const geo: Record<ShotKind, Toy> = {
      bolt: new Toy().cyl(0.05, 0.05, 0.75, 0xc68b59, { r: [Math.PI / 2, 0, 0] }, 6).cone(0.13, 0.28, 0xffd93d, { p: [0, 0, 0.45], r: [Math.PI / 2, 0, 0], f: METAL }, 8)
        .box(0.3, 0.04, 0.22, 0xff6b6b, { p: [0, 0, -0.34] }, 0.015),
      ball: new Toy().ball(0.27, 0x3a4670, { f: GLOSS }, 12),
      slush: new Toy().ball(0.24, 0x9fe3ff, { f: GLOW }, 10).ball(0.13, 0xffffff, { p: [0.12, 0.12, 0], f: GLOSS }, 8),
      snow: new Toy().ball(0.21, 0xffffff, { f: GLOSS }, 10),
      rocket: new Toy().cyl(0.12, 0.12, 0.5, P.red, { r: [Math.PI / 2, 0, 0], f: PAINT }, 12).cyl(0.125, 0.125, 0.1, P.cream, { p: [0, 0, 0.06], r: [Math.PI / 2, 0, 0], f: PAINT }, 12)
        .cone(0.17, 0.3, P.yellow, { p: [0, 0, 0.4], r: [Math.PI / 2, 0, 0], f: PAINT }, 12).cyl(0.02, 0.02, 0.9, P.oak, { p: [0, -0.12, -0.32], r: [Math.PI / 2, 0, 0], f: WOOD }, 6),
      // A playing card, flat to the ground, so that it can spin.
      card: new Toy().box(0.36, 0.03, 0.52, 0xfffaf0, { f: GLOSS }, 0.012).box(0.26, 0.034, 0.4, 0xd9483f, { f: GLOSS }, 0.012).box(0.2, 0.038, 0.33, 0xfffaf0, { f: GLOSS }, 0.012).gem(0.09, 0xd9483f, { s: [1, 0.3, 1.3], f: GLOSS }),
      spark: new Toy().gem(0.2, 0x6ff3ff, { s: [0.7, 0.7, 1.8], f: GLOW }),
    };
    for (const k of KINDS) {
      const m = new THREE.InstancedMesh(geo[k].geometry(), vinyl, CAP);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = k === 'ball' || k === 'rocket';
      this.mesh[k] = m;
      this.group.add(m);
    }
  }

  fire(kind: ShotKind, x: number, y: number, z: number, target: Enemy, damage: number, splash: number, hit: HitOpts = {}, hops = 0): void {
    if (this.live.length >= CAP * 3) return;
    const s = this.free.pop() ?? ({} as Shot);
    const d = Math.hypot(target.x - x, target.z - z);
    Object.assign(s, { kind, target, uid: target.uid, sx: x, sy: y, sz: z, x, y, z, tx: target.x, ty: target.height * 0.5, tz: target.z,
      t: 0, dur: Math.max(0.08, d / SPEED[kind]), arc: ARC[kind], damage, splash, hit, hops, been: [target] });
    this.live.push(s);
  }

  /** Drops a cannonball on a spot from high up, whoever is there by then. */
  lob(from: { x: number; y: number; z: number }, to: { x: number; z: number }, dur: number, damage: number, splash: number, hit: HitOpts): void {
    if (this.live.length >= CAP * 3) return;
    const s = this.free.pop() ?? ({} as Shot);
    Object.assign(s, { kind: 'ball', target: null, uid: 0, sx: from.x, sy: from.y, sz: from.z, x: from.x, y: from.y, z: from.z, tx: to.x, ty: 0.3, tz: to.z, t: 0, dur, arc: 5.5, damage, splash, hit, hops: 0, been: [] });
    this.live.push(s);
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i];
      if (s.target && (!s.target.alive || s.target.uid !== s.uid)) s.target = null;
      if (s.target) { s.tx = s.target.x; s.tz = s.target.z; }
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      s.x = s.sx + (s.tx - s.sx) * k;
      s.y = s.sy + (s.ty - s.sy) * k + Math.sin(k * Math.PI) * s.arc;
      s.z = s.sz + (s.tz - s.sz) * k;
      const [cell, color, size] = TRAIL[s.kind];
      if (Math.random() < dt * (s.kind === 'rocket' ? 70 : 40)) this.game.particles.emit(s.x, s.y, s.z, 0, 0, 0, 0.22, size, cell, color, 0, -size * 2);
      if (k >= 1) {
        this.land(s);
        if (s.hops > 0 && this.hop(s)) continue;
        this.live[i] = this.live[this.live.length - 1];
        this.live.pop();
        this.free.push(s);
      }
    }
  }
  /** Sends a card on to the nearest enemy it has not been to. */
  private hop(s: Shot): boolean {
    let next: Enemy | null = null;
    let near = HOP.reach ** 2;
    for (const e of this.game.enemies.within(s, HOP.reach)) {
      const d = dist2(s, e);
      if (d < near && !s.been.includes(e)) { next = e; near = d; }
    }
    const again = !next && s.been.length === 1 && s.target?.alive ? s.target : null;
    next ??= again;
    if (!next) return false;
    s.been.push(next);
    Object.assign(s, { target: next, uid: next.uid, sx: s.x, sy: s.y, sz: s.z, tx: next.x, ty: next.height * 0.5, tz: next.z, t: 0,
      dur: again ? 0.32 : Math.max(0.1, Math.sqrt(near) / SPEED[s.kind]), arc: again ? 1.6 : 0.9, damage: s.damage * (again ? HOP.again : HOP.keep), hops: again ? 0 : s.hops - 1 });
    this.game.audio.play('card');
    return true;
  }
  private land(s: Shot): void {
    const { enemies, particles, audio } = this.game;
    if (s.splash > 0) {
      for (const e of enemies.within({ x: s.x, z: s.z }, s.splash)) enemies.damage(e, s.damage, s.hit);
      if (s.kind === 'ball') { particles.explosion(s.x, s.z, s.splash); audio.play('boom'); }
      else if (s.kind === 'rocket') { particles.firework(s.x, 1.5, s.z, s.splash); audio.play('firework'); }
      else if (s.kind === 'snow') particles.frost(s.x, s.z, s.splash, 3);
      else { particles.frost(s.x, s.z, s.splash); audio.play('shatter'); }
    } else if (s.target) enemies.damage(s.target, s.damage, s.hit);
  }

  draw(): void {
    const n: Record<ShotKind, number> = { bolt: 0, ball: 0, slush: 0, snow: 0, spark: 0, rocket: 0, card: 0 };
    const d = this.dummy;
    for (const s of this.live) {
      if (n[s.kind] >= CAP) continue;
      d.position.set(s.x, s.y, s.z);
      d.lookAt(s.tx, s.ty + (s.arc ? s.arc * Math.cos((s.t / s.dur) * Math.PI) : 0), s.tz);
      if (s.kind === 'card') d.rotateY(s.t * 26);
      d.updateMatrix();
      this.mesh[s.kind].setMatrixAt(n[s.kind]++, d.matrix);
    }
    for (const k of KINDS) {
      this.mesh[k].count = n[k];
      this.mesh[k].visible = n[k] > 0;
      this.mesh[k].instanceMatrix.needsUpdate = true;
    }
  }
  clear(): void { this.free.push(...this.live); this.live.length = 0; }
}
