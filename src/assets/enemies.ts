import * as THREE from 'three';
import { CLOTH, GLOSS, GLOW, MATTE, METAL, PAINT, SATIN, STONE, Toy, WOOD, type Finish } from './Toy';
import { PALETTE as P, type EnemyKind } from '../game/config';

/** `key` is a wind-up key drawn as a second instanced mesh, spinning about its local z. `flat` lays it down, so that it turns like a wheel. */
export interface EnemyGeo { body: THREE.BufferGeometry; key: THREE.BufferGeometry | null; keyAt: [number, number, number]; flat?: boolean }

const DARK = 0x1d1b26;

function face(t: Toy, y: number, z: number, gap: number, r: number): void {
  for (const s of [-1, 1]) {
    t.ball(r, 0xfaf7f0, { p: [s * gap, y, z], s: [1, 1.1, 0.6], f: GLOSS }, 12)
      .ball(r * 0.52, DARK, { p: [s * gap * 0.86, y - r * 0.1, z + r * 0.42], f: GLOSS }, 10)
      .ball(r * 0.16, 0xffffff, { p: [s * gap * 0.86 + r * 0.18, y + r * 0.14, z + r * 0.82], f: GLOW }, 6)
      .box(r * 2.1, r * 0.5, r * 0.6, DARK, { p: [s * gap, y + r * 0.95, z + r * 0.35], r: [0, 0, s * 0.42], f: SATIN }, 0.03);
  }
}
function windKey(size: number): THREE.BufferGeometry {
  const t = new Toy().cyl(0.055 * size, 0.055 * size, 0.44 * size, P.steel, { p: [0, 0, -0.1 * size], r: [Math.PI / 2, 0, 0], f: METAL }, 10);
  for (const s of [-1, 1]) t.ring(0.17 * size, 0.055 * size, P.brass, { p: [s * 0.22 * size, 0, -0.34 * size], s: [1, 1, 0.7], f: METAL }, 16);
  return t.geometry(0);
}

/** Moulded vinyl monster. */
function grunt(): EnemyGeo {
  const [skin, belly, dark] = [0x8257d8, 0xc3a5f3, 0x5a37a6];
  const t = new Toy();
  for (const s of [-1, 1]) t.ball(0.17, dark, { p: [s * 0.21, 0.1, 0.08], s: [1, 0.65, 1.35], f: SATIN }, 12).ball(0.12, skin, { p: [s * 0.45, 0.5, 0.12], s: [0.8, 1.3, 0.9], f: SATIN }, 10);
  t.turn([[0, 0.12], [0.38, 0.12], [0.45, 0.2], [0.42, 0.42], [0.34, 0.7], [0, 0.72]], skin, { f: SATIN }, 18)
    .ball(0.3, belly, { p: [0, 0.38, 0.22], s: [1, 1, 0.75], f: SATIN }, 14)
    .ball(0.52, skin, { p: [0, 0.94, 0], s: [1, 0.9, 1], f: SATIN }, 20);
  for (const s of [-1, 1]) t.turn([[0, 0], [0.13, 0], [0.1, 0.12], [0.04, 0.26], [0, 0.3]], 0xf0e2c2, { p: [s * 0.3, 1.3, 0], r: [0, 0, -s * 0.4], f: SATIN }, 10);
  t.box(0.32, 0.07, 0.1, DARK, { p: [0, 0.7, 0.46], f: MATTE }, 0.03);
  for (const s of [-1, 1]) t.cone(0.035, 0.08, 0xfffaf0, { p: [s * 0.08, 0.7, 0.515], r: [Math.PI, 0, 0], f: GLOSS }, 6);
  face(t, 0.98, 0.42, 0.2, 0.15);
  return { body: t.geometry(), key: null, keyAt: [0, 0, 0] };
}
/** Clockwork mouse in pressed, lacquered tin. */
function runner(): EnemyGeo {
  const [tin, lacquer]: [number, typeof METAL] = [0xf08a2e, [0.24, 0.45, 0, 2]];
  const t = new Toy()
    .ball(0.42, tin, { p: [0, 0.46, 0], s: [0.85, 0.85, 1.35], f: lacquer }, 20)
    .ring(0.362, 0.014, 0x9c5a1c, { p: [0, 0.4, 0], r: [Math.PI / 2, 0, 0], s: [1, 1.56, 1], f: METAL }, 24)
    .ball(0.09, 0xc93a34, { p: [0, 0.48, 0.6], f: GLOSS }, 10)
    .cyl(0.02, 0.035, 0.66, 0x5b3a22, { p: [0, 0.44, -0.74], r: [-Math.PI / 2 + 0.5, 0, 0], f: SATIN }, 8);
  for (const s of [-1, 1]) {
    t.puck(0.23, 0.05, tin, { p: [s * 0.3, 0.88, 0.08], r: [Math.PI / 2, 0, 0], f: lacquer }, 18)
      .puck(0.15, 0.07, 0xffd9b5, { p: [s * 0.3, 0.88, 0.085], r: [Math.PI / 2, 0, 0], f: SATIN }, 14);
    for (const y of [-0.05, 0.05]) t.cyl(0.008, 0.008, 0.3, 0x2c2622, { p: [s * 0.2, 0.46 + y, 0.56], r: [0, 0, Math.PI / 2 + s * y * 4], f: SATIN }, 5);
    for (const z of [-0.28, 0.28]) t.puck(0.18, 0.1, 0x26222a, { p: [s * 0.34, 0.18, z], r: [0, 0, Math.PI / 2], f: MATTE }, 16).puck(0.09, 0.13, P.brass, { p: [s * 0.34, 0.18, z], r: [0, 0, Math.PI / 2], f: METAL }, 12);
  }
  face(t, 0.62, 0.42, 0.15, 0.12);
  return { body: t.geometry(), key: windKey(0.9), keyAt: [0, 0.85, -0.42] };
}
/** Die-cast tank, riveted, on rubber tracks. */
function tank(): EnemyGeo {
  const [steel, dark] = [0x8d9cb4, 0x5c6d8a];
  const t = new Toy()
    .box(1.1, 0.72, 1.15, steel, { p: [0, 0.62, 0], f: METAL }, 0.12)
    .dome(0.56, dark, { p: [0, 0.98, -0.05], f: METAL }, 24)
    .box(1.2, 0.13, 1.24, dark, { p: [0, 0.94, 0], f: METAL }, 0.05)
    .turn([[0, 0], [0.18, 0], [0.18, 0.05], [0.12, 0.09], [0.05, 0.4], [0, 0.44]], P.brass, { p: [0, 1.44, -0.05], f: METAL }, 14);
  t.around(10, (a) => t.ball(0.035, P.steel, { p: [Math.sin(a) * 0.55, 1.06, Math.cos(a) * 0.55 - 0.05], f: METAL }, 6));
  for (const s of [-1, 1]) {
    t.box(0.28, 0.46, 1.32, 0x25232b, { p: [s * 0.54, 0.24, 0], f: MATTE }, 0.2, 3);
    for (let i = 0; i < 7; i++) t.box(0.3, 0.04, 0.07, 0x3a3742, { p: [s * 0.54, 0.47, -0.48 + i * 0.16], f: MATTE }, 0.015, 1);
    for (const z of [-0.4, 0, 0.4]) t.puck(0.15, 0.06, P.steel, { p: [s * 0.68, 0.24, z], r: [0, 0, Math.PI / 2], f: METAL }, 14);
    for (const z of [-0.45, 0.45]) t.ball(0.055, P.brass, { p: [s * 0.5, 1.01, z], f: METAL }, 8);
  }
  face(t, 0.66, 0.58, 0.23, 0.16);
  return { body: t.geometry(), key: windKey(1.2), keyAt: [0, 0.75, -0.58] };
}
/** Enamelled beetle. */
function swarm(): EnemyGeo {
  const t = new Toy()
    .ball(0.32, 0xdc3a7c, { p: [0, 0.3, -0.04], s: [1, 0.85, 1.1], f: GLOSS }, 16)
    .box(0.018, 0.02, 0.6, 0x7d1c43, { p: [0, 0.565, -0.06], f: MATTE }, 0.006, 1)
    .ball(0.2, DARK, { p: [0, 0.3, 0.26], f: GLOSS }, 12);
  for (const s of [-1, 1]) {
    t.ball(0.08, 0xffffff, { p: [s * 0.1, 0.4, 0.4], f: GLOW }, 8).ball(0.035, DARK, { p: [s * 0.1, 0.4, 0.475], f: GLOSS }, 6)
      .cyl(0.014, 0.014, 0.3, DARK, { p: [s * 0.12, 0.58, 0.28], r: [0.3, 0, -s * 0.4], f: SATIN }, 5)
      .ball(0.045, P.yellow, { p: [s * 0.18, 0.72, 0.33], f: GLOSS }, 7);
    for (const [y, z, r] of [[0.5, -0.02, 0.075], [0.42, -0.22, 0.06], [0.36, 0.08, 0.055]]) t.ball(r, 0xf6e3d0, { p: [s * (0.33 - y * 0.32), y, z], s: [1, 0.5, 1], f: GLOSS }, 7);
    for (const z of [-0.16, 0.02, 0.18]) t.cyl(0.018, 0.018, 0.22, DARK, { p: [s * 0.3, 0.1, z], r: [0, 0, s * 0.6], f: SATIN }, 5);
  }
  return { body: t.geometry(0.2), key: null, keyAt: [0, 0, 0] };
}
/** Jack-in-the-box: painted plank crate, steel spring, vinyl jester king. */
function boss(): EnemyGeo {
  const [box, skin, brass] = [0xb92f5f, 0x6d3cc0, 0xe0ab3c];
  const t = new Toy().box(1.96, 1.2, 1.76, 0x7d1c43, { p: [0, 0.82, 0], f: PAINT }, 0.08);
  for (const a of [0, 1, 2, 3]) {
    const [sx, sz, w] = a % 2 ? [Math.sign(a - 2), 0, 1.76] : [0, 1 - a, 1.96];
    for (let i = 0; i < 4; i++) {
      const o = (i - 1.5) * (w / 4);
      t.box(w / 4 - 0.02, 1.16, 0.09, i % 2 ? box : P.yellow, { p: [sx * 0.98 + (sz ? o : 0), 0.82, sz * 0.88 + (sx ? o : 0)], r: [0, sx ? Math.PI / 2 : 0, 0], f: PAINT }, 0.03, 1);
    }
  }
  for (const [y, h] of [[1.44, 0.15], [0.24, 0.17]]) t.box(2.18, h, 1.98, 0x8c5a30, { p: [0, y, 0], f: WOOD }, 0.05);
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0.26, 1.42]) t.box(0.3, 0.24, 0.3, brass, { p: [x * 0.97, y, z * 0.87], f: METAL }, 0.06).ball(0.045, P.steel, { p: [x * 0.92, y, z * 1.03], f: METAL }, 8);
  for (let i = 0; i < 6; i++) t.ring(0.46 - i * 0.012, 0.045, P.steel, { p: [0, 1.56 + i * 0.1, 0], r: [Math.PI / 2 + 0.09, 0, 0], f: METAL }, 24);
  // Ruffled felt collar.
  t.around(12, (a, i) => t.ball(0.2, i % 2 ? P.yellow : P.cream, { p: [Math.cos(a) * 0.62, 1.98, Math.sin(a) * 0.62 + 0.05], s: [1, 0.55, 1], f: CLOTH }, 8));
  t.ball(0.92, skin, { p: [0, 2.62, 0.05], s: [1.1, 0.88, 1], f: SATIN }, 30)
    .box(0.86, 0.24, 0.18, 0x1a0f22, { p: [0, 2.26, 0.83], f: MATTE }, 0.1, 3)
    .ball(0.17, 0xc93a34, { p: [0, 2.56, 1.0], f: GLOSS }, 16);
  for (let i = -1.5; i <= 1.5; i++) t.box(0.15, 0.13, 0.06, 0xf6ead0, { p: [i * 0.18, 2.31, 0.92], f: GLOSS }, 0.03);
  for (const s of [-1, 1]) {
    t.ball(0.28, P.cream, { p: [s * 1.22, 1.5, 0.45], f: CLOTH }, 14);
    for (let i = 0; i < 5; i++) t.ring(0.13, 0.035, P.steel, { p: [s * (0.92 + i * 0.05), 1.88 - i * 0.07, 0.1 + i * 0.06], r: [0.9, s * 0.5, 0], f: METAL }, 14);
  }
  t.turn([[0.5, 0], [0.62, 0], [0.64, 0.05], [0.6, 0.1], [0.6, 0.24], [0.64, 0.28], [0.6, 0.32], [0.5, 0.32]], brass, { p: [0, 3.22, 0], f: METAL }, 30)
    .dome(0.52, 0x9c2348, { p: [0, 3.36, 0], s: [1, 0.55, 1], f: CLOTH }, 20);
  t.around(6, (a) => t.turn([[0, 0], [0.15, 0], [0.07, 0.24], [0.03, 0.36], [0, 0.38]], brass, { p: [Math.cos(a) * 0.56, 3.5, Math.sin(a) * 0.56], f: METAL }, 10)
    .ball(0.075, P.red, { p: [Math.cos(a) * 0.56, 3.9, Math.sin(a) * 0.56], f: [0.1, 0, 0.3, 0] }, 10));
  face(t, 2.76, 0.84, 0.36, 0.27);
  return { body: t.geometry(), key: windKey(2.4), keyAt: [0, 1.0, -0.95] };
}

/** Hermit crab: pressed tin, with a sandcastle for a shell. The flag is all that shows when it dives. */
function crab(): EnemyGeo {
  const [tin, dark, sand]: [number, number, number] = [0xe0532f, 0xa5341a, 0xe2c48c];
  const lacquer: typeof METAL = [0.24, 0.45, 0, 2];
  const t = new Toy()
    .ball(1.1, tin, { p: [0, 0.66, 0], s: [1.12, 0.52, 0.94], f: lacquer }, 28)
    .ball(1.0, 0xf6c79a, { p: [0, 0.5, 0.04], s: [1.08, 0.36, 0.9], f: SATIN }, 22)
    .ring(1.13, 0.05, P.brass, { p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0], s: [1.08, 0.91, 1], f: METAL }, 36);
  t.around(16, (a) => t.ball(0.045, P.steel, { p: [Math.sin(a) * 1.12, 0.74, Math.cos(a) * 0.94], f: METAL }, 6));
  for (const s of [-1, 1]) {
    for (const [z, yaw] of [[0.32, 0.35], [-0.14, 0], [-0.58, -0.4]]) {
      const [x, zz] = [s * (1.34 + Math.abs(yaw) * -0.1), z + yaw * 0.5];
      t.cyl(0.09, 0.11, 0.62, dark, { p: [x, 0.62, zz], r: [0, 0, s * -1.05], f: lacquer }, 10)
        .cyl(0.09, 0.03, 0.62, tin, { p: [s * 1.62, 0.36, zz + yaw * 0.12], r: [0, 0, s * 0.28], f: lacquer }, 10)
        .ball(0.12, P.brass, { p: [s * 1.6, 0.68, zz + yaw * 0.06], f: METAL }, 10);
    }
    // The left claw is the big one, as on a real hermit crab.
    const k = s < 0 ? 1.25 : 0.95;
    const [cx, cz] = [s * 0.98, 1.22];
    t.cyl(0.13, 0.15, 0.6, dark, { p: [s * 0.94, 0.62, 0.86], r: [1.25, 0, 0], f: lacquer }, 12)
      .ball(0.36 * k, tin, { p: [cx, 0.7, cz], s: [0.85, 0.75, 1.1], f: lacquer }, 18)
      .turn([[0, 0], [0.2 * k, 0], [0.19 * k, 0.16 * k], [0.12 * k, 0.4 * k], [0.03, 0.58 * k], [0, 0.6 * k]], tin, { p: [cx - 0.13 * k, 0.76, cz + 0.2], r: [1.35, 0, 0.18], f: lacquer }, 12)
      .turn([[0, 0], [0.14 * k, 0], [0.13 * k, 0.14 * k], [0.08 * k, 0.32 * k], [0.03, 0.46 * k], [0, 0.48 * k]], 0xf6c79a, { p: [cx + 0.17 * k, 0.62, cz + 0.2], r: [1.45, 0, -0.2], f: SATIN }, 12);
    t.cyl(0.05, 0.07, 0.42, dark, { p: [s * 0.3, 1.1, 0.78], r: [0.25, 0, s * -0.12], f: lacquer }, 10);
  }
  face(t, 1.4, 0.84, 0.33, 0.21);
  t.box(0.4, 0.07, 0.08, DARK, { p: [0, 0.72, 1.04], f: MATTE }, 0.03);
  const turret = (x: number, y: number, z: number, r: number, h: number): void => {
    t.turn([[0, 0], [r * 1.1, 0], [r * 1.02, h * 0.06], [r * 0.84, h * 0.86], [r * 0.9, h * 0.88], [r * 0.88, h], [0, h]], sand, { p: [x, y, z], f: STONE }, 20);
    t.around(7, (a) => t.box(r * 0.34, r * 0.3, r * 0.24, sand, { p: [x + Math.sin(a) * r * 0.74, y + h + r * 0.12, z + Math.cos(a) * r * 0.74], r: [0, a, 0], f: STONE }, 0.02));
  };
  turret(0, 0.98, -0.22, 0.66, 0.92);
  turret(-0.62, 0.86, -0.26, 0.34, 0.62);
  turret(0.62, 0.86, -0.3, 0.34, 0.5);
  t.box(0.26, 0.36, 0.1, 0x8a6a3c, { p: [0, 1.3, 0.38], r: [-0.16, 0, 0], f: MATTE }, 0.05)
    .cyl(0.025, 0.025, 0.95, 0xd8b98a, { p: [0, 2.4, -0.22], f: WOOD }, 8)
    .ball(0.05, P.brass, { p: [0, 2.9, -0.22], f: METAL }, 8)
    .plate([[0, 0], [0.62, 0.2], [0, 0.4]], 0.02, P.blue, { p: [0.02, 2.44, -0.22], f: CLOTH }, 0.006);
  return { body: t.geometry(), key: windKey(1.7), keyAt: [0, 0.78, -0.95] };
}

const SNOW: Finish = [0.9, 0, 0.04, 3];
/** A snowball that grew legs and found a hat. */
function snowling(): EnemyGeo {
  const wool = 0x1f8a96;
  const t = new Toy()
    .ball(0.34, 0xeaf4fb, { p: [0, 0.38, 0], f: SNOW }, 18)
    .dome(0.315, wool, { p: [0, 0.47, -0.03], s: [1, 1.05, 1], r: [-0.12, 0, 0], f: CLOTH }, 16)
    .ring(0.31, 0.055, 0xe9563f, { p: [0, 0.48, -0.02], r: [Math.PI / 2 - 0.12, 0, 0], f: CLOTH }, 20)
    .ball(0.1, 0xe9563f, { p: [0, 0.84, -0.07], f: CLOTH }, 9)
    .cone(0.045, 0.2, 0xf08a2e, { p: [0, 0.36, 0.41], r: [Math.PI / 2, 0, 0], f: SATIN }, 8);
  for (const s of [-1, 1]) {
    t.ball(0.11, 0x3b2a22, { p: [s * 0.15, 0.08, 0.05], s: [1, 0.7, 1.4], f: SATIN }, 10)
      .ball(0.05, DARK, { p: [s * 0.12, 0.42, 0.29], f: GLOSS }, 8)
      .box(0.12, 0.03, 0.03, DARK, { p: [s * 0.13, 0.5, 0.3], r: [0, 0, s * 0.45], f: SATIN }, 0.01, 1)
      .cyl(0.018, 0.012, 0.26, 0x6b4a30, { p: [s * 0.4, 0.44, 0.03], r: [0, 0, s * -1.1], f: WOOD }, 5);
  }
  return { body: t.geometry(0.15), key: null, keyAt: [0, 0, 0] };
}
/** One-eyed visitor in soft vinyl, wound up like the rest of them. */
function alien(): EnemyGeo {
  const [skin, dark, suit] = [0x7cc84a, 0x4f9430, 0x6a55c8];
  const t = new Toy()
    .turn([[0, 0.1], [0.3, 0.1], [0.36, 0.18], [0.33, 0.42], [0.2, 0.6], [0, 0.62]], suit, { f: SATIN }, 18)
    .ring(0.23, 0.05, P.steel, { p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 20)
    .ball(0.44, skin, { p: [0, 0.95, 0], s: [1.12, 0.88, 1], f: SATIN }, 22)
    .ball(0.24, 0xfaf7f0, { p: [0, 1.0, 0.34], s: [1, 1, 0.6], f: GLOSS }, 18)
    .ball(0.12, 0x5a2fa0, { p: [0, 0.98, 0.45], s: [1, 1, 0.6], f: GLOSS }, 14)
    .ball(0.06, DARK, { p: [0, 0.98, 0.51], f: GLOSS }, 10)
    .ball(0.03, 0xffffff, { p: [0.06, 1.05, 0.53], f: GLOW }, 6)
    .box(0.42, 0.08, 0.14, dark, { p: [0, 1.19, 0.36], r: [0.2, 0, 0], f: SATIN }, 0.04)
    .box(0.22, 0.05, 0.08, DARK, { p: [0, 0.72, 0.38], f: MATTE }, 0.02);
  for (const s of [-1, 1]) {
    t.ball(0.14, dark, { p: [s * 0.17, 0.08, 0.07], s: [1, 0.6, 1.4], f: SATIN }, 10)
      .ball(0.09, skin, { p: [s * 0.36, 0.38, 0.1], s: [0.8, 1.3, 1], f: SATIN }, 10)
      .cyl(0.022, 0.03, 0.32, dark, { p: [s * 0.24, 1.38, 0], r: [0, 0, s * -0.42], f: SATIN }, 8)
      .ball(0.08, 0xffe066, { p: [s * 0.31, 1.55, 0], f: GLOW }, 10);
  }
  return { body: t.geometry(), key: windKey(0.8), keyAt: [0, 0.4, -0.36] };
}
/** Three great snowballs in a stolen top hat. */
function snowman(): EnemyGeo {
  const t = new Toy()
    .ball(1.18, 0xe6f1f9, { p: [0, 0.98, 0], s: [1.04, 0.9, 1], f: SNOW }, 32)
    .ball(0.86, 0xeef6fb, { p: [0, 2.08, 0.02], s: [1.04, 0.92, 1], f: SNOW }, 28)
    .ball(0.64, 0xf4f9fc, { p: [0, 2.96, 0.06], f: SNOW }, 26)
    .cone(0.12, 0.66, 0xf08a2e, { p: [0, 2.94, 0.92], r: [Math.PI / 2, 0, 0], f: SATIN }, 12)
    .turn([[0, 0], [0.8, 0], [0.84, 0.03], [0.8, 0.08], [0.52, 0.1], [0.5, 0.16], [0.54, 0.78], [0.5, 0.82], [0, 0.82]], 0x2b2733, { p: [0.04, 3.4, 0.0], r: [-0.1, 0, -0.1], f: SATIN }, 30)
    .turn([[0.51, 0.12], [0.545, 0.13], [0.55, 0.28], [0.51, 0.29]], 0xd0423a, { p: [0.04, 3.4, 0.0], r: [-0.1, 0, -0.1], f: CLOTH }, 30);
  for (let i = 0; i < 3; i++) t.ring(0.62 - i * 0.02, 0.1, i === 1 ? P.cream : 0xd0423a, { p: [0, 2.5 + i * 0.09, 0.05], r: [Math.PI / 2 + 0.06, 0, 0], f: CLOTH }, 28);
  t.box(0.28, 0.78, 0.1, 0xd0423a, { p: [0.36, 2.12, 0.86], r: [-0.12, 0, 0.12], f: CLOTH }, 0.04).box(0.26, 0.1, 0.11, P.cream, { p: [0.4, 1.82, 0.9], r: [-0.12, 0, 0.12], f: CLOTH }, 0.03);
  for (const [y, z] of [[2.3, 0.82], [1.95, 0.88], [1.3, 1.13], [0.92, 1.19]]) t.add(new THREE.IcosahedronGeometry(0.1, 0), DARK, { p: [-0.05, y, z], f: SATIN });
  // A crooked coal grin.
  for (let i = -3; i <= 3; i++) t.add(new THREE.IcosahedronGeometry(0.055, 0), DARK, { p: [i * 0.095, 2.7 + i * i * 0.012 + i * 0.012, 0.64 - Math.abs(i) * 0.025], f: SATIN });
  for (const s of [-1, 1]) {
    t.cyl(0.07, 0.045, 1.1, 0x6b4a30, { p: [s * 1.22, 2.3, 0.18], r: [0.2, 0, s * -1.05], f: WOOD }, 8);
    for (const a of [-0.5, 0.1, 0.65]) t.cyl(0.035, 0.02, 0.36, 0x6b4a30, { p: [s * (1.78 + Math.cos(a) * 0.1), 2.6 + Math.sin(a) * 0.16, 0.28], r: [0.2, 0, s * (a - 1.2)], f: WOOD }, 6);
    t.puck(0.24, 0.12, 0x6b4a30, { p: [s * 0.62, 0.08, 0.5], f: WOOD }, 14);
  }
  face(t, 3.08, 0.58, 0.24, 0.15);
  return { body: t.geometry(), key: windKey(2), keyAt: [0, 1.2, -1.12] };
}
/** Tin saucer with its pilot sitting up in the cockpit. The ring of lamps is the part that spins. */
function saucer(): EnemyGeo {
  const [hull, dark, skin] = [0x8fb8c4, 0x4d6f86, 0x7cc84a];
  const lacquer: Finish = [0.22, 0.6, 0, 2];
  const t = new Toy()
    .turn([[0, 0.1], [0.5, 0.12], [0.62, 0.22], [1.2, 0.42], [1.72, 0.66], [1.78, 0.74], [1.72, 0.82], [1.1, 1.04], [0.86, 1.12], [0, 1.14]], hull, { f: lacquer }, 40)
    .turn([[0, 0], [0.42, 0], [0.5, 0.06], [0.42, 0.12], [0, 0.12]], 0x7fffe4, { p: [0, 0.03, 0], f: GLOW }, 26)
    .turn([[0.8, 1.06], [0.9, 1.08], [0.92, 1.2], [0.84, 1.26], [0.78, 1.2]], P.brass, { f: METAL }, 34)
    // The pilot.
    .turn([[0, 0], [0.36, 0], [0.34, 0.2], [0.2, 0.4], [0, 0.42]], 0x6a2f8f, { p: [0, 1.1, 0], f: CLOTH }, 18)
    .ball(0.56, skin, { p: [0, 1.88, 0.02], s: [1.12, 0.9, 1], f: SATIN }, 26)
    .box(0.34, 0.08, 0.1, DARK, { p: [0, 1.56, 0.47], f: MATTE }, 0.03)
    // Windscreen frame.
    .ring(0.72, 0.035, P.steel, { p: [0, 1.22, 0.28], r: [-0.62, 0, 0], f: METAL }, 30);
  t.around(8, (a) => t.box(0.05, 0.03, 0.8, dark, { p: [Math.sin(a) * 1.28, 0.99, Math.cos(a) * 1.28], r: [0.34, a, 0], f: lacquer }, 0.012));
  t.around(3, (a) => t.cyl(0.05, 0.09, 0.36, dark, { p: [Math.sin(a) * 0.86, 0.2, Math.cos(a) * 0.86], r: [Math.cos(a) * -0.3, 0, Math.sin(a) * 0.3], f: lacquer }, 10)
    .ball(0.12, P.brass, { p: [Math.sin(a) * 0.9, 0.05, Math.cos(a) * 0.9], s: [1, 0.6, 1], f: METAL }, 12), 0.5);
  for (const s of [-1, 1]) t.cyl(0.03, 0.045, 0.5, 0x4f9430, { p: [s * 0.32, 2.42, 0], r: [0, 0, s * -0.4], f: SATIN }, 8).ball(0.12, 0xff7fdc, { p: [s * 0.42, 2.68, 0], f: GLOW }, 12);
  face(t, 1.95, 0.5, 0.24, 0.18);
  const lamps = new Toy();
  lamps.around(12, (a, i) => lamps.ball(0.13, i % 2 ? 0xffd34d : 0xff5fa8, { p: [Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0], s: [1, 1, 0.8], f: GLOW }, 10));
  return { body: t.geometry(), key: lamps.geometry(0), keyAt: [0, 0.86, 0], flat: true };
}

export const ENEMY_GEO: Record<EnemyKind, () => EnemyGeo> = { grunt, runner, tank, swarm, snowling, alien, boss, crab, snowman, saucer };
