import * as THREE from 'three';
import { GLOSS, GLOW, MATTE, SATIN, Toy, toyMesh } from '../assets/Toy';
import { matTexture, woodTexture } from '../assets/textures';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE as P } from './config';
import { clamp, dist2, type XZ } from './util';

export const HALF_W = 13.4;
export const HALF_D = 8.5;
const WAYPOINTS: [number, number][] = [
  [-12.4, -4.8], [-6.5, -4.8], [-6.5, 4.2], [-1, 4.2], [-1, -4.4], [5, -4.4], [5, 3.7], [10.4, 3.7],
];
export const PADS: XZ[] = [
  { x: -9.6, z: -2.1 }, { x: -9.3, z: 2.2 }, { x: -3.75, z: -2.5 }, { x: -3.75, z: 1.4 }, { x: -3.75, z: 6.8 },
  { x: 2, z: -1.7 }, { x: 2, z: 2.1 }, { x: 2, z: -6.9 }, { x: 7.8, z: -2.7 }, { x: 7.8, z: 0.9 },
];

/** The route as evenly spaced samples, so position lookups are a single lerp. */
export class Path {
  readonly pts: XZ[] = [];
  readonly length: number;
  private static STEP = 0.1;

  constructor() {
    const dense: XZ[] = [];
    const R = 1.3;
    WAYPOINTS.forEach(([x, z], i) => {
      const prev = WAYPOINTS[i - 1];
      const next = WAYPOINTS[i + 1];
      if (!prev || !next) { dense.push({ x, z }); return; }
      const toward = ([ax, az]: [number, number]): XZ => {
        const l = Math.hypot(ax - x, az - z);
        return { x: x + ((ax - x) / l) * R, z: z + ((az - z) / l) * R };
      };
      const [a, b] = [toward(prev), toward(next)];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        dense.push({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * x + t * t * b.x, z: (1 - t) ** 2 * a.z + 2 * t * (1 - t) * z + t * t * b.z });
      }
    });
    let carry = 0;
    let total = 0;
    for (let i = 1; i < dense.length; i++) {
      const [a, b] = [dense[i - 1], dense[i]];
      const l = Math.sqrt(dist2(a, b));
      for (; carry < l; carry += Path.STEP) this.pts.push({ x: a.x + ((b.x - a.x) * carry) / l, z: a.z + ((b.z - a.z) * carry) / l });
      carry -= l;
      total += l;
    }
    this.length = total;
  }
  at(d: number, out: XZ): XZ {
    const f = clamp(d / Path.STEP, 0, this.pts.length - 1.001);
    const i = Math.floor(f);
    const [a, b] = [this.pts[i], this.pts[i + 1]];
    out.x = a.x + (b.x - a.x) * (f - i);
    out.z = a.z + (b.z - a.z) * (f - i);
    return out;
  }
  distanceTo(p: XZ): number {
    let best = Infinity;
    for (let i = 0; i < this.pts.length; i += 3) best = Math.min(best, dist2(p, this.pts[i]));
    return Math.sqrt(best);
  }
}

export class GameMap {
  readonly path = new Path();
  readonly group = new THREE.Group();
  readonly core: XZ = { x: WAYPOINTS[7][0], z: WAYPOINTS[7][1] };
  private crystal: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private padGlow: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private occupied = new Set<number>();
  private hurt = 0;

  constructor() {
    this.buildBoard();
    this.buildScenery();

    const glowGeo = new THREE.RingGeometry(0.98, 1.2, 36).rotateX(-Math.PI / 2);
    this.padGlow = new THREE.InstancedMesh(glowGeo, new THREE.MeshBasicMaterial({ color: P.yellow, transparent: true, depthWrite: false }), PADS.length);
    this.padGlow.frustumCulled = false;
    this.group.add(this.padGlow);
    this.refreshPads();

    this.crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.78),
      new THREE.MeshStandardMaterial({ color: 0x6fb0ff, emissive: P.blue, emissiveIntensity: 0.55, roughness: 0.2, flatShading: true }),
    );
    this.crystal.scale.set(1, 1.5, 1);
    this.crystal.castShadow = true;
    this.group.add(this.crystal);
  }

  private buildBoard(): void {
    const wood = woodTexture();
    const slab = new THREE.Mesh(new RoundedBoxGeometry(HALF_W * 2 + 1.7, 1.5, HALF_D * 2 + 1.7, 4, 0.36), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 }));
    slab.position.y = -0.87;
    const mat = matTexture();
    mat.repeat.set(1 / 5, 1 / 5);
    const top = new RoundedBoxGeometry(HALF_W * 2, 0.6, HALF_D * 2, 3, 0.16);
    const pos = top.attributes.position;
    const uv = top.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
    const field = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: mat, roughness: 0.7, color: new THREE.Color(0.74, 0.79, 0.85) }));
    field.position.y = -0.3;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x4a6a9a, opacity: 0.28 }));
    floor.position.y = -1.62;
    for (const m of [slab, field, floor]) { m.receiveShadow = true; this.group.add(m); }
    slab.castShadow = true;
  }

  private buildScenery(): void {
    let seed = 11;
    const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const t = new Toy();
    const p: XZ = { x: 0, z: 0 };
    const p2: XZ = { x: 0, z: 0 };

    for (let d = 0; d < this.path.length; d += 0.45) {
      this.path.at(d, p);
      t.cyl(1.14, 1.14, 0.03, 0x46a47c, { p: [p.x, 0.005, p.z], f: MATTE }, 18);
    }
    const tiles = Math.floor(this.path.length / 0.98);
    for (let i = 0; i < tiles; i++) {
      const d = ((i + 0.5) / tiles) * this.path.length;
      this.path.at(d - 0.2, p);
      this.path.at(d + 0.2, p2);
      const yaw = Math.atan2(p2.x - p.x, p2.z - p.z);
      this.path.at(d, p);
      t.box(1.74, 0.14, 0.8, i % 2 ? P.cream : 0xf7ecd2, { p: [p.x, 0.06, p.z], r: [0, yaw + (rnd() - 0.5) * 0.09, 0], f: SATIN }, 0.06);
    }

    for (const pad of PADS) {
      t.puck(1.18, 0.16, P.wood, { p: [pad.x, 0.07, pad.z], f: MATTE }, 28)
        .puck(0.96, 0.14, P.cream, { p: [pad.x, 0.12, pad.z], f: SATIN }, 28)
        .box(0.62, 0.05, 0.18, P.blue, { p: [pad.x, 0.2, pad.z], f: GLOSS }, 0.02)
        .box(0.18, 0.05, 0.62, P.blue, { p: [pad.x, 0.2, pad.z], f: GLOSS }, 0.02);
    }

    const start = this.path.pts[0];
    for (const s of [-1, 1]) {
      t.box(0.62, 0.8, 0.62, P.coral, { p: [start.x, 0.4, start.z + s * 1.3], f: GLOSS }, 0.1)
        .box(0.56, 0.8, 0.56, P.yellow, { p: [start.x, 1.18, start.z + s * 1.3], f: GLOSS }, 0.1)
        .box(0.62, 0.7, 0.62, P.blue, { p: [start.x, 1.92, start.z + s * 1.3], f: GLOSS }, 0.1);
    }
    t.box(0.75, 0.55, 3.5, P.coral, { p: [start.x, 2.5, start.z], f: GLOSS }, 0.16)
      .cone(0.42, 0.6, P.yellow, { p: [start.x, 3.05, start.z], f: GLOSS }, 4);

    const { x, z } = this.core;
    t.puck(1.5, 0.34, P.wood, { p: [x, 0.17, z], f: MATTE }, 32)
      .puck(1.2, 0.3, P.cream, { p: [x, 0.46, z], f: SATIN }, 32)
      .ring(1.06, 0.1, P.blue, { p: [x, 0.62, z], r: [Math.PI / 2, 0, 0], f: GLOW }, 32);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      t.box(0.42, 0.95, 0.42, i % 2 ? P.coral : P.yellow, { p: [x + Math.cos(a) * 1.28, 0.7, z + Math.sin(a) * 1.28], f: GLOSS }, 0.1)
        .ball(0.24, P.blue, { p: [x + Math.cos(a) * 1.28, 1.3, z + Math.sin(a) * 1.28], f: GLOSS }, 12);
    }

    const spots: XZ[] = [];
    for (let tries = 0; tries < 900 && spots.length < 30; tries++) {
      const s = { x: (rnd() * 2 - 1) * (HALF_W - 1), z: (rnd() * 2 - 1) * (HALF_D - 0.9) };
      const clear = this.path.distanceTo(s) > 1.95 && PADS.every((q) => dist2(q, s) > 4.4) && dist2(this.core, s) > 7
        && spots.every((q) => dist2(q, s) > 3.2) && dist2(MENU_SPOT, s) > 3;
      if (clear) spots.push(s);
    }
    const bricks = [P.coral, P.yellow, P.blue, P.cream];
    spots.forEach((s, i) => {
      if (i % 3 === 2) {
        const yaw = rnd() * 3;
        const n = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const col = bricks[(i + k) % 4];
          const [c, sn] = [Math.cos(yaw + k * 0.5), Math.sin(yaw + k * 0.5)];
          t.box(0.84, 0.32, 0.44, col, { p: [s.x, 0.16 + k * 0.33, s.z], r: [0, yaw + k * 0.5, 0], f: GLOSS }, 0.05);
          for (const o of [-0.2, 0.2]) t.cyl(0.11, 0.11, 0.09, col, { p: [s.x + c * o, 0.36 + k * 0.33, s.z - sn * o], f: GLOSS }, 10);
        }
      } else {
        const k = 0.75 + rnd() * 0.5;
        const [a, b] = i % 2 ? [0x3fae7d, 0x55c795] : [0x4fbf8a, 0x8fdc7a];
        t.ball(0.52 * k, a, { p: [s.x, 0.4 * k, s.z], f: MATTE }, 14)
          .ball(0.38 * k, b, { p: [s.x + 0.42 * k, 0.28 * k, s.z + 0.18 * k], f: MATTE }, 12)
          .ball(0.34 * k, b, { p: [s.x - 0.36 * k, 0.26 * k, s.z + 0.24 * k], f: MATTE }, 12);
        if (i % 4 === 0) t.ball(0.09, P.coral, { p: [s.x + 0.1, 0.72 * k, s.z + 0.38 * k], f: GLOSS }, 8).ball(0.09, P.coral, { p: [s.x - 0.25, 0.6 * k, s.z + 0.4 * k], f: GLOSS }, 8);
      }
    });
    this.group.add(toyMesh(t.geometry()));
  }

  setOccupied(pad: number, taken: boolean): void {
    if (taken) this.occupied.add(pad);
    else this.occupied.delete(pad);
    this.refreshPads();
  }
  clear(): void { this.occupied.clear(); this.refreshPads(); this.hurt = 0; }
  private refreshPads(): void {
    const m = new THREE.Matrix4();
    PADS.forEach((p, i) => {
      const s = this.occupied.has(i) ? 0 : 1;
      m.makeScale(s, s, s).setPosition(p.x, 0.17, p.z);
      this.padGlow.setMatrixAt(i, m);
    });
    this.padGlow.instanceMatrix.needsUpdate = true;
  }
  hit(): void { this.hurt = 1; }

  update(time: number, dt: number): void {
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    this.crystal.position.set(this.core.x + Math.sin(time * 60) * this.hurt * 0.12, 2.0 + Math.sin(time * 1.8) * 0.12, this.core.z);
    this.crystal.rotation.y = time * 0.7;
    this.crystal.material.emissive.setHex(P.blue).lerp(new THREE.Color(P.coral), this.hurt);
    this.crystal.material.emissiveIntensity = 0.5 + Math.sin(time * 2.4) * 0.12 + this.hurt * 0.8;
    this.padGlow.material.opacity = 0.62 + Math.sin(time * 3) * 0.3;
  }
}

/** Where the hero stands on the title screen. */
export const MENU_SPOT: XZ = { x: 7.8, z: 6.6 };
