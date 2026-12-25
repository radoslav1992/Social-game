import * as THREE from 'three';
import { GLOSS, METAL, PAINT, Toy, vinyl } from '../assets/Toy';
import { CELL } from '../assets/textures';
import { PALETTE as P } from './config';
import type { Engine } from './Engine';
import type { Enemy } from './Enemies';
import { rand, type XZ } from './util';

interface Run {
  /** Where it was thrown from. */
  sx: number; sy: number; sz: number;
  x: number; y: number; z: number;
  hop: number; dist: number; left: number; damage: number;
  struck: Set<number>;
}
const HOP = 0.28;
const SPEED = 7.5;
const REACH = 0.7;
const CAP = 40;

/** Spinning tops. Each hops onto the route and runs up it toward the gate, hitting everything it meets once. */
export class Tops {
  readonly mesh: THREE.InstancedMesh;
  private live: Run[] = [];
  private dummy = new THREE.Object3D();
  private game: Engine;

  constructor(game: Engine) {
    this.game = game;
    const toy = new Toy().turn([[0, 0], [0.04, 0.03], [0.09, 0.2], [0.42, 0.4], [0.47, 0.5], [0.42, 0.6], [0.16, 0.7], [0.07, 0.74], [0.06, 0.98], [0.1, 1.02], [0, 1.08]], P.red, { f: PAINT }, 22)
      .turn([[0.44, 0.44], [0.485, 0.49], [0.485, 0.52], [0.44, 0.57]], P.yellow, { f: GLOSS }, 22)
      .ball(0.05, P.steel, { p: [0, 0.03, 0], f: METAL }, 8);
    // Off-centre studs, or the spin would not show.
    toy.around(3, (a) => toy.ball(0.07, P.cream, { p: [Math.cos(a) * 0.3, 0.66, Math.sin(a) * 0.3], f: GLOSS }, 8));
    this.mesh = new THREE.InstancedMesh(toy.geometry(), vinyl, CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.dummy.rotation.order = 'ZXY';
  }

  /** Lands just ahead of the target, so that it meets the target first and then whoever follows. */
  launch(from: XZ, y: number, target: Enemy, run: number, damage: number): void {
    if (this.live.length >= CAP) return;
    const dist = Math.min(this.game.map.path.length - 1.5, target.dist + target.speed * HOP + 0.5);
    this.live.push({ sx: from.x, sy: y, sz: from.z, x: from.x, y, z: from.z, hop: 0, dist, left: run, damage, struck: new Set() });
  }
  update(dt: number): void {
    const { map: { path }, enemies, particles } = this.game;
    const at = { x: 0, z: 0 };
    for (let i = this.live.length - 1; i >= 0; i--) {
      const r = this.live[i];
      if (r.hop < HOP) {
        r.hop = Math.min(HOP, r.hop + dt);
        const k = r.hop / HOP;
        path.at(r.dist, at);
        r.x = r.sx + (at.x - r.sx) * k;
        r.z = r.sz + (at.z - r.sz) * k;
        r.y = r.sy + (0.14 - r.sy) * k + Math.sin(k * Math.PI) * 0.8;
        continue;
      }
      const step = Math.min(r.left, SPEED * dt);
      r.dist -= step;
      r.left -= step;
      path.at(r.dist, r);
      if (Math.random() < dt * 24) particles.emit(r.x, 0.16, r.z, rand(-0.6, 0.6), rand(0.3, 1), rand(-0.6, 0.6), 0.3, 0.3, CELL.puff, 0xffffff, 0, 0.4);
      for (const e of enemies.within(r, REACH)) if (!r.struck.has(e.uid) && !e.under) {
        r.struck.add(e.uid);
        enemies.damage(e, r.damage, { color: P.yellow });
      }
      if (r.left > 0 && r.dist > 0) continue;
      particles.confetti(r.x, 0.4, r.z, 5, P.red, 2.5);
      this.live[i] = this.live[this.live.length - 1];
      this.live.pop();
    }
  }
  draw(time: number): void {
    const d = this.dummy;
    this.live.forEach((r, i) => {
      // It wobbles harder as it runs out of spin.
      const lean = 0.08 + 0.3 * Math.max(0, 1 - r.left / 1.6) * (r.hop < HOP ? 0 : 1);
      d.position.set(r.x, r.y, r.z);
      d.rotation.set(Math.sin(time * 11 + i) * lean, time * 26, Math.cos(time * 11 + i) * lean);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
      this.game.contacts.add(r.x, 0.15, r.z, 0.6, Math.max(0, r.y - 0.14));
    });
    this.mesh.count = this.live.length;
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear(): void { this.live.length = 0; }
}
