import type * as THREE from 'three';
import { GLOSS, GLOW, MATTE, METAL, SATIN, Toy } from './Toy';
import { PALETTE as P, type EnemyKind } from '../game/config';

/** `key` is a wind-up key drawn as a second instanced mesh, spinning about its local z. */
export interface EnemyGeo { body: THREE.BufferGeometry; key: THREE.BufferGeometry | null; keyAt: [number, number, number] }

function face(t: Toy, y: number, z: number, gap: number, r: number): void {
  for (const s of [-1, 1]) {
    t.ball(r, 0xffffff, { p: [s * gap, y, z], s: [1, 1.1, 0.6], f: GLOSS }, 10)
      .ball(r * 0.52, P.ink, { p: [s * gap * 0.86, y - r * 0.1, z + r * 0.42], f: GLOSS }, 8)
      .box(r * 2.1, r * 0.5, r * 0.6, P.ink, { p: [s * gap, y + r * 0.95, z + r * 0.35], r: [0, 0, s * 0.42] }, 0.03);
  }
}
function windKey(size: number, color: number): THREE.BufferGeometry {
  const t = new Toy().cyl(0.07 * size, 0.07 * size, 0.4 * size, color, { p: [0, 0, -0.1 * size], r: [Math.PI / 2, 0, 0], f: METAL }, 8);
  for (const s of [-1, 1]) t.ring(0.19 * size, 0.07 * size, color, { p: [s * 0.24 * size, 0, -0.32 * size], f: METAL }, 12);
  return t.geometry();
}

function grunt(): EnemyGeo {
  const t = new Toy();
  for (const s of [-1, 1]) t.box(0.26, 0.2, 0.4, 0x5b3fa8, { p: [s * 0.2, 0.1, 0.05] }, 0.08);
  t.cyl(0.3, 0.44, 0.5, 0x8a63e6, { p: [0, 0.4, 0], f: GLOSS }, 14)
    .ball(0.52, 0x9d78f2, { p: [0, 0.92, 0], s: [1, 0.92, 1], f: GLOSS }, 14);
  for (const s of [-1, 1]) t.cone(0.13, 0.3, P.cream, { p: [s * 0.32, 1.38, 0], r: [0, 0, -s * 0.35] }, 8);
  t.box(0.3, 0.08, 0.1, P.ink, { p: [0, 0.68, 0.45] }, 0.03);
  face(t, 0.98, 0.42, 0.2, 0.15);
  return { body: t.geometry(), key: null, keyAt: [0, 0, 0] };
}
function runner(): EnemyGeo {
  const t = new Toy()
    .ball(0.42, 0xff9a3d, { p: [0, 0.46, 0], s: [0.85, 0.85, 1.35], f: GLOSS }, 14)
    .ball(0.1, P.coral, { p: [0, 0.48, 0.62], f: GLOSS }, 8)
    .cyl(0.035, 0.035, 0.6, 0xe0762a, { p: [0, 0.42, -0.72], r: [Math.PI / 2 - 0.5, 0, 0] }, 6);
  for (const s of [-1, 1]) {
    t.puck(0.24, 0.1, 0xff9a3d, { p: [s * 0.3, 0.9, 0.08], r: [Math.PI / 2, 0, 0], f: SATIN }, 14)
      .puck(0.15, 0.12, 0xffd0a1, { p: [s * 0.3, 0.9, 0.1], r: [Math.PI / 2, 0, 0] }, 12);
    for (const z of [-0.28, 0.28]) t.puck(0.18, 0.12, P.ink, { p: [s * 0.34, 0.18, z], r: [0, 0, Math.PI / 2] }, 12);
  }
  face(t, 0.62, 0.42, 0.15, 0.12);
  return { body: t.geometry(), key: windKey(0.9, P.yellow), keyAt: [0, 0.85, -0.42] };
}
function tank(): EnemyGeo {
  const [steel, dark] = [0x8296b8, 0x56698f];
  const t = new Toy()
    .box(1.1, 0.72, 1.15, steel, { p: [0, 0.62, 0], f: METAL }, 0.16)
    .dome(0.56, dark, { p: [0, 0.95, -0.05], f: METAL }, 16)
    .box(1.2, 0.16, 1.24, dark, { p: [0, 0.94, 0], f: METAL }, 0.07)
    .cone(0.16, 0.4, P.yellow, { p: [0, 1.6, -0.05], f: METAL }, 10);
  for (const s of [-1, 1]) {
    t.box(0.28, 0.44, 1.3, P.ink, { p: [s * 0.54, 0.24, 0], f: MATTE }, 0.14);
    for (const z of [-0.4, 0.4]) t.ball(0.08, P.yellow, { p: [s * 0.44, 1.05, z], f: METAL }, 8);
  }
  face(t, 0.66, 0.58, 0.23, 0.16);
  return { body: t.geometry(), key: windKey(1.2, P.coral), keyAt: [0, 0.75, -0.58] };
}
function swarm(): EnemyGeo {
  const t = new Toy()
    .ball(0.32, 0xff5fa8, { p: [0, 0.3, -0.04], s: [1, 0.85, 1.1], f: GLOSS }, 12)
    .ball(0.2, P.ink, { p: [0, 0.3, 0.26] }, 10);
  for (const s of [-1, 1]) {
    t.ball(0.09, 0xffffff, { p: [s * 0.1, 0.4, 0.4], f: GLOW }, 8)
      .ball(0.07, P.cream, { p: [s * 0.16, 0.5, -0.1] }, 6)
      .cyl(0.02, 0.02, 0.3, P.ink, { p: [s * 0.12, 0.58, 0.28], r: [0.3, 0, -s * 0.4] }, 5)
      .ball(0.06, P.yellow, { p: [s * 0.18, 0.72, 0.33], f: GLOW }, 6);
  }
  return { body: t.geometry(), key: null, keyAt: [0, 0, 0] };
}
function boss(): EnemyGeo {
  const [box, trim, skin] = [0xd63d73, P.yellow, 0x7a45c9];
  const t = new Toy()
    .box(2.1, 1.25, 1.9, box, { p: [0, 0.82, 0], f: GLOSS }, 0.2)
    .box(2.24, 0.24, 2.04, trim, { p: [0, 1.42, 0], f: METAL }, 0.1)
    .box(2.24, 0.22, 2.04, trim, { p: [0, 0.26, 0], f: METAL }, 0.1)
    .add(new Toy().gem(0.34, 0xfff8e7, {}).geometry(), P.cream, { p: [0, 0.84, 0.95], s: [1, 1, 0.35], f: GLOSS });
  for (let i = 0; i < 3; i++) t.ring(0.5 - i * 0.04, 0.09, 0xd8dff0, { p: [0, 1.62 + i * 0.16, 0], r: [Math.PI / 2 + 0.08, 0, 0], f: METAL }, 18);
  t.ball(0.92, skin, { p: [0, 2.6, 0.05], s: [1.1, 0.88, 1], f: GLOSS }, 22)
    .box(0.86, 0.26, 0.2, P.ink, { p: [0, 2.24, 0.82] }, 0.1);
  for (let i = -1; i <= 1; i++) t.cone(0.1, 0.2, P.cream, { p: [i * 0.24, 2.3, 0.94], r: [Math.PI, 0, 0], f: GLOSS }, 6);
  for (const s of [-1, 1]) {
    t.ball(0.3, skin, { p: [s * 1.22, 1.5, 0.45], f: GLOSS }, 12)
      .pill(0.13, 0.5, 0xd8dff0, { p: [s * 1.06, 1.72, 0.2], r: [0.5, 0, s * 0.6], f: METAL });
  }
  t.cyl(0.62, 0.56, 0.3, trim, { p: [0, 3.38, 0], f: METAL }, 18);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    t.cone(0.17, 0.4, trim, { p: [Math.cos(a) * 0.5, 3.66, Math.sin(a) * 0.5], f: METAL }, 6)
      .ball(0.09, P.coral, { p: [Math.cos(a) * 0.5, 3.88, Math.sin(a) * 0.5], f: GLOW }, 8);
  }
  face(t, 2.72, 0.84, 0.36, 0.27);
  return { body: t.geometry(), key: windKey(2.4, P.blue), keyAt: [0, 1.0, -0.95] };
}

export const ENEMY_GEO: Record<EnemyKind, () => EnemyGeo> = { grunt, runner, tank, swarm, boss };
