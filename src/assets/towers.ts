import * as THREE from 'three';
import { GLOSS, GLOW, MATTE, METAL, PAINT, SATIN, Toy, toyMesh, WOOD, type Finish } from './Toy';
import { PALETTE as P, type SkinId, type TowerKind } from '../game/config';

interface Skin { a: number; b: number; c: number; trim: number; wood: number; metal: number; ice: number; bolt: number; fin: Finish; timber: Finish }
const SKINS: Record<SkinId, Skin> = {
  classic: { a: P.red, b: P.yellow, c: P.blue, trim: P.cream, wood: 0xb67a45, metal: 0xe6b050, ice: 0x9adcf5, bolt: 0x8d5fd3, fin: PAINT, timber: WOOD },
  candy: { a: 0xff7db8, b: 0x8fe8d0, c: 0xffa6d0, trim: 0xffffff, wood: 0xffd3e6, metal: 0xf2a3bd, ice: 0xb8fbe9, bolt: 0xf486d6, fin: GLOSS, timber: GLOSS },
  arcade: { a: 0x6a48f0, b: 0x1fd3d8, c: 0xf52f9d, trim: 0x2de2e6, wood: 0x2b2760, metal: 0x8f86e6, ice: 0x2de2e6, bolt: 0xf52f9d, fin: GLOSS, timber: SATIN },
  trophy: { a: 0xf0bd3c, b: 0xfff0bd, c: 0xc98d2b, trim: 0xffe39a, wood: 0x6b2f22, metal: 0xffcf57, ice: 0xfff3c4, bolt: 0xffe066, fin: METAL, timber: WOOD },
  circus: { a: 0xd62f3c, b: 0xfff3dc, c: 0x7b3fa6, trim: 0xf6c343, wood: 0x8c3040, metal: 0xf0b838, ice: 0xbfe6f7, bolt: 0xff9fd0, fin: GLOSS, timber: PAINT },
  space: { a: 0xf2f4f7, b: 0xf57c2e, c: 0x3e566f, trim: 0x45d1c5, wood: 0xaab6c4, metal: 0xdfe6ee, ice: 0x9ff0ff, bolt: 0x5ff0d8, fin: GLOSS, timber: SATIN },
  pirate: { a: 0x2c3e57, b: 0xc8402f, c: 0xefe0bd, trim: 0xe9b653, wood: 0x6d4326, metal: 0xdba23a, ice: 0x7fd9d6, bolt: 0xffd15c, fin: PAINT, timber: WOOD },
  jungle: { a: 0x4f9e3f, b: 0xf2a33c, c: 0x2c7a62, trim: 0xf4eccb, wood: 0x9a6a3c, metal: 0xc98b4a, ice: 0xb6f0d2, bolt: 0xc8f060, fin: PAINT, timber: WOOD },
};

export interface TowerModel { group: THREE.Group; base: THREE.Mesh; head: THREE.Mesh; muzzle: number }
interface Geo { base: THREE.BufferGeometry; head: THREE.BufferGeometry; headY: number; muzzle: number }

const CORD: Finish = [0.9, 0, 0, 3];

/** Shared plinth. Each tier stacks another painted block, so height reads as level. */
function plinth(t: Toy, s: Skin, tier: number, colors: number[]): number {
  t.turn([[0, 0], [0.98, 0], [1.02, 0.05], [1.02, 0.1], [0.95, 0.14], [0.95, 0.17], [0.99, 0.2], [0.96, 0.26], [0, 0.26]], s.wood, { f: s.timber }, 30);
  let y = 0.26;
  for (let i = 0; i <= tier; i++) {
    const w = 1.36 - i * 0.12;
    const yaw = i * 0.4;
    t.box(w, 0.42, w, colors[i % colors.length], { p: [0, y + 0.21, 0], r: [0, yaw, 0], f: s.fin }, 0.07);
    // A raised pale panel on each side, like the carved face of an alphabet block.
    t.around(4, (a) => t.box(w * 0.62, 0.2, 0.05, s.trim, { p: [Math.sin(a) * w * 0.49, y + 0.21, Math.cos(a) * w * 0.49], r: [0, a, 0], f: s.fin }, 0.02), yaw);
    y += 0.4;
  }
  if (tier >= 1) for (const a of [0, Math.PI]) {
    t.gear(0.3, 0.1, s.metal, { p: [Math.cos(a) * 0.76, 0.62, Math.sin(a) * 0.76], r: [0, Math.PI / 2 - a, 0], f: METAL });
  }
  if (tier >= 2) t.around(4, (a) => {
    t.turn([[0, 0], [0.13, 0], [0.13, 0.05], [0.07, 0.1], [0.1, 0.26], [0.06, 0.4], [0.12, 0.45], [0.12, 0.5], [0, 0.5]], s.trim, { p: [Math.cos(a) * 0.82, 0.24, Math.sin(a) * 0.82], f: s.fin }, 12)
      .ball(0.14, s.metal, { p: [Math.cos(a) * 0.82, 0.82, Math.sin(a) * 0.82], f: METAL }, 12);
  }, Math.PI / 4);
  return y;
}

function crossbow(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.a, s.b, s.c]);
  base.puck(0.72, 0.18, s.wood, { p: [0, y + 0.08, 0], f: s.timber });
  base.around(8, (a) => base.box(0.24, 0.24, 0.14, s.trim, { p: [Math.sin(a) * 0.62, y + 0.25, Math.cos(a) * 0.62], r: [0, a, 0], f: s.fin }, 0.03));
  const head = new Toy()
    .turn([[0, -0.1], [0.27, -0.1], [0.27, -0.03], [0.17, 0.04], [0.17, 0.3], [0, 0.3]], s.wood, { f: s.timber }, 16)
    .ring(0.18, 0.035, s.metal, { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 18);
  const bows = tier === 2 ? [-0.24, 0.24] : [0];
  for (const x of bows) {
    head.box(0.26, 0.22, 1.42, s.wood, { p: [x, 0.38, 0.06], f: s.timber }, 0.05)
      .box(0.09, 0.03, 1.3, 0x4a2f1f, { p: [x, 0.495, 0.1], f: s.timber }, 0.01)
      .box(0.29, 0.25, 0.09, s.metal, { p: [x, 0.38, 0.5], f: METAL }, 0.02)
      .box(0.29, 0.25, 0.09, s.metal, { p: [x, 0.38, -0.42], f: METAL }, 0.02)
      .cyl(0.032, 0.032, 1.15, s.trim, { p: [x, 0.55, 0.25], r: [Math.PI / 2, 0, 0], f: WOOD }, 10)
      .cone(0.085, 0.28, P.steel, { p: [x, 0.55, 0.92], r: [Math.PI / 2, 0, 0], f: METAL }, 10);
    for (const t of [-1, 1]) head.box(0.02, 0.12, 0.24, s.a, { p: [x + t * 0.045, 0.6, -0.22], r: [0, 0, t * -0.7], f: SATIN }, 0.008);
  }
  const span = 0.62 + tier * 0.12;
  for (const d of [-1, 1]) {
    // Two leaves of sprung steel, thinner toward the tip, with a cord back to the nut.
    head.box(span, 0.17, 0.09, s.a, { p: [d * (span / 2 + 0.06), 0.4, 0.52], r: [0, d * 0.42, 0], f: s.fin }, 0.03)
      .box(span * 0.55, 0.12, 0.06, P.steel, { p: [d * (span * 0.28 + 0.06), 0.4, 0.6], r: [0, d * 0.36, 0], f: METAL }, 0.02)
      .puck(0.1, 0.24, s.metal, { p: [d * (span + 0.05), 0.4, 0.27], f: METAL }, 14)
      .cyl(0.02, 0.02, span + 0.26, 0xefe3c8, { p: [d * (span / 2 + 0.02), 0.44, -0.04], r: [0, d * -0.52, Math.PI / 2], f: CORD }, 6);
  }
  if (tier >= 1) head.gear(0.24, 0.08, s.metal, { p: [0.3 + (tier - 1) * 0.2, 0.4, -0.35], r: [0, Math.PI / 2, 0], f: METAL });
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.26, muzzle: 0.95 };
}

function cannon(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.c, s.a, s.b]);
  base.puck(0.68, 0.16, s.wood, { p: [0, y + 0.06, 0], f: s.timber }, 26);
  const k = 1 + tier * 0.13;
  const tilt = Math.PI / 2 - 0.28;
  const at = { p: [0, 0.5, -0.14] as [number, number, number], r: [tilt, 0, 0] as [number, number, number], f: METAL };
  const barrel: [number, number][] = [
    [0, -0.62], [0.07, -0.6], [0.1, -0.54], [0.06, -0.48], [0.1, -0.44], [0.3, -0.4], [0.43, -0.28], [0.46, -0.16], [0.46, -0.02], [0.49, 0], [0.49, 0.1], [0.45, 0.12],
    [0.42, 0.42], [0.45, 0.44], [0.45, 0.52], [0.41, 0.54], [0.37, 0.86], [0.41, 0.92], [0.47, 0.98], [0.47, 1.08], [0.42, 1.13], [0.32, 1.13], [0.29, 1.06], [0.28, 0.8],
  ];
  const head = new Toy().turn(barrel.map(([r, h]) => [r * k, h * k]), s.metal, at, 28)
    .turn([[0, 0.8 * k], [0.29 * k, 0.8 * k], [0.29 * k, 0.82 * k], [0, 0.82 * k]], 0x15131a, { ...at, f: MATTE }, 18)
    .cyl(0.09, 0.09, 1.1 * k, P.steel, { p: [0, 0.42, 0.06], r: [0, 0, Math.PI / 2], f: METAL }, 14)
    .box(0.6 * k, 0.12, 0.8, s.wood, { p: [0, 0.06, -0.05], f: s.timber }, 0.04);
  for (const d of [-1, 1]) {
    const x = d * 0.5 * k;
    head.box(0.15, 0.42, 0.86, s.a, { p: [x, 0.22, -0.04], f: s.fin }, 0.05)
      .turn([[0, -0.05], [0.3, -0.05], [0.33, -0.03], [0.33, 0.03], [0.3, 0.05], [0.24, 0.05], [0.23, 0.02], [0, 0.02]], s.wood, { p: [x + d * 0.13, 0.2, 0], r: [0, 0, -d * Math.PI / 2], f: s.timber }, 20)
      .ring(0.31, 0.035, P.steel, { p: [x + d * 0.13, 0.2, 0], r: [0, Math.PI / 2, 0], f: METAL }, 22)
      .ball(0.08, s.metal, { p: [x + d * 0.17, 0.2, 0], f: METAL }, 10);
    head.around(4, (a) => head.box(0.04, 0.46, 0.06, s.b, { p: [x + d * 0.16, 0.2, 0], r: [a / 2, 0, 0], f: s.fin }, 0.015));
  }
  if (tier >= 1) head.ring(0.44 * k, 0.05, s.b, { p: [0, 0.5 + Math.sin(0.28) * 0.28 * k, -0.14 + 0.28 * k * 0.96], r: [-0.28, 0, 0], f: GLOSS }, 26);
  if (tier >= 2) head.gem(0.17, s.c, { p: [0, 1.16, -0.02], f: GLOW }).cyl(0.11, 0.14, 0.12, s.metal, { p: [0, 1.0, -0.02], f: METAL }, 12);
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.14, muzzle: 1.15 };
}

function freeze(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.trim, s.c, s.a]);
  const k = 1 + tier * 0.1;
  const head = new Toy()
    .turn([[0, 0], [0.58, 0], [0.6, 0.04], [0.55, 0.3], [0.5, 0.36], [0, 0.36]], s.c, { f: GLOSS }, 26)
    .turn([[0, 0.32], [0.43, 0.32], [0.46, 0.36], [0.55 * k, 1.05], [0.6 * k, 1.08], [0.6 * k, 1.14], [0.55 * k, 1.16], [0, 1.16]], s.ice, { f: [0.08, 0, 0.12, 0] }, 28)
    .cyl(0.14, 0.17, 0.42, s.a, { p: [0, 0.55, 0.62], r: [Math.PI / 2, 0, 0], f: GLOSS }, 18)
    .ring(0.16, 0.045, s.metal, { p: [0, 0.55, 0.84], f: METAL }, 20)
    .box(0.05, 0.3, 0.07, s.metal, { p: [0, 0.8, 0.58], r: [0.3, 0, 0], f: METAL }, 0.02)
    .ball(0.07, s.a, { p: [0, 0.96, 0.63], f: GLOSS }, 10);
  // Shaved ice: a heap of small rough lumps, clear blue where the syrup soaked in.
  let h = 0.31;
  const rnd = (): number => (h = (h * 9301 + 0.49297) % 1);
  for (let i = 0; i < 46; i++) {
    const up = Math.sqrt(rnd());
    const a = i * 2.4;
    const r = Math.cos(up * 1.45) * 0.47 * k;
    head.add(new THREE.IcosahedronGeometry(0.1 + rnd() * 0.06, 1), rnd() > 0.7 ? s.ice : 0xf7fcff, { p: [Math.cos(a) * r, 1.12 + up * 0.46 * k, Math.sin(a) * r], r: [rnd() * 6, rnd() * 6, 0], f: [0.3, 0, 0.16, 0] });
  }
  for (let i = 0; i < 5; i++) head.cyl(0.055, 0.055, 0.2, i % 2 ? 0xffffff : s.a, { p: [-0.19 - i * 0.058, 1.46 + i * 0.19, -0.08 + i * 0.02], r: [0.1, 0, 0.3], f: GLOSS }, 12);
  if (tier >= 1) for (const x of [-1, 1]) {
    head.turn([[0, 0], [0.2, 0], [0.21, 0.03], [0.21, 0.55], [0.15, 0.68], [0.07, 0.72], [0.07, 0.8], [0, 0.8]], s.a, { p: [x * 0.75, 0.1, -0.15], f: GLOSS }, 18)
      .ring(0.21, 0.025, s.metal, { p: [x * 0.75, 0.3, -0.15], r: [Math.PI / 2, 0, 0], f: METAL }, 18)
      .cyl(0.035, 0.035, 0.34, P.steel, { p: [x * 0.62, 0.86, -0.13], r: [0, 0, Math.PI / 2], f: METAL }, 10);
  }
  if (tier >= 2) head.around(6, (a) => head.cone(0.1, 0.55, s.ice, { p: [Math.cos(a) * 0.56, 1.4, Math.sin(a) * 0.56], r: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], f: [0.08, 0, 0.4, 0] }, 6));
  return { base: base.geometry(), head: head.geometry(), headY: y - 0.02, muzzle: 0.95 };
}

function tesla(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.bolt, s.c, s.b]);
  base.turn([[0, 0], [0.5, 0], [0.5, 0.07], [0.42, 0.11], [0.3, 0.13], [0.26, 0.2], [0.26, 0.74], [0.36, 0.78], [0.36, 0.86], [0, 0.86]], s.wood, { p: [0, y - 0.02, 0], f: s.timber }, 22);
  // Bright copper wound tight around the post.
  for (let i = 0; i < 9; i++) base.ring(0.285, 0.036, 0xd9793f, { p: [0, y + 0.2 + i * 0.062, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 22);
  base.around(3, (a) => base.turn([[0, 0], [0.09, 0], [0.06, 0.05], [0.1, 0.08], [0.06, 0.13], [0.1, 0.16], [0.05, 0.22], [0, 0.22]], 0xf4efe6, { p: [Math.cos(a) * 0.46, y + 0.03, Math.sin(a) * 0.46], f: GLOSS }, 12), 0.5);
  const k = 1 + tier * 0.13;
  const head = new Toy()
    .ball(0.44 * k, s.bolt, { p: [0, 0.42 * k, 0], f: [0.07, 0, 0.42, 0] }, 26)
    .turn([[0, -0.08], [0.3, -0.08], [0.32, 0], [0.24, 0.1], [0, 0.1]], s.metal, { f: METAL }, 22)
    .ring(0.6 * k, 0.06, s.metal, { p: [0, 0.4 * k, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 34)
    .ring(0.445 * k, 0.03, s.metal, { p: [0, 0.42 * k, 0], f: METAL }, 30);
  head.around(3 + tier, (a) => head.ball(0.11, s.b, { p: [Math.cos(a) * 0.6 * k, 0.4 * k, Math.sin(a) * 0.6 * k], f: GLOW }, 12)
    .cyl(0.03, 0.03, 0.2 * k, s.metal, { p: [Math.cos(a) * 0.5 * k, 0.4 * k, Math.sin(a) * 0.5 * k], r: [0, -a, Math.PI / 2], f: METAL }, 8));
  if (tier >= 1) head.turn([[0, 0], [0.12, 0], [0.05, 0.08], [0.035, 0.4], [0, 0.4]], s.metal, { p: [0, 0.82 * k, 0], f: METAL }, 12).ball(0.14, s.b, { p: [0, 1.24 * k, 0], f: GLOW }, 14);
  if (tier >= 2) head.ring(0.76 * k, 0.045, 0xd9793f, { p: [0, 0.4 * k, 0], r: [Math.PI / 2 + 0.35, 0, 0], f: METAL }, 36);
  return { base: base.geometry(), head: head.geometry(0), headY: y + 0.84, muzzle: 0 };
}

/** The outline of a spinning top, standing on its point. */
const TOP: [number, number][] = [[0, 0], [0.05, 0.04], [0.1, 0.2], [0.42, 0.42], [0.47, 0.52], [0.42, 0.62], [0.16, 0.72], [0.07, 0.76], [0.06, 1.02], [0.11, 1.06], [0, 1.12]];

/** A launching ramp with a top held ready in its cradle. */
function top(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.b, s.a, s.c]);
  base.puck(0.7, 0.16, s.wood, { p: [0, y + 0.06, 0], f: s.timber }, 26);
  const k = 0.92 + tier * 0.12;
  const head = new Toy()
    .box(0.98, 0.14, 1.5, s.wood, { p: [0, 0.16, 0.08], r: [0.13, 0, 0], f: s.timber }, 0.04)
    .box(0.4, 0.03, 1.44, s.trim, { p: [0, 0.24, 0.1], r: [0.13, 0, 0], f: s.fin }, 0.012);
  const spin = (x: number, py: number, z: number, r: number, color: number): void => {
    head.turn(TOP.map(([a, b]) => [a * r, b * r]), color, { p: [x, py, z], f: s.fin }, 26)
      .turn([[0.44, 0.46], [0.485, 0.51], [0.485, 0.54], [0.44, 0.59]].map(([a, b]): [number, number] => [a * r, b * r]), s.metal, { p: [x, py, z], f: METAL }, 26);
  };
  spin(0, 0.22, 0.16, k, s.a);
  for (const d of [-1, 1]) {
    head.box(0.12, 0.26, 1.5, s.c, { p: [d * 0.46, 0.26, 0.08], r: [0.13, 0, 0], f: s.fin }, 0.04)
      .box(0.13, 1.02 + tier * 0.12, 0.16, s.wood, { p: [d * 0.46, 0.72, -0.4], f: s.timber }, 0.03)
      .ball(0.1, s.metal, { p: [d * 0.46, 1.3 + tier * 0.06, -0.4], f: METAL }, 12)
      // The arms that let go of it.
      .box(0.08, 0.08, 0.6, s.metal, { p: [d * 0.34, 0.9 + tier * 0.05, -0.12], r: [0, d * -0.55, 0], f: METAL }, 0.03);
  }
  head.box(1.06, 0.13, 0.15, s.a, { p: [0, 1.18 + tier * 0.06, -0.4], f: s.fin }, 0.04)
    .cyl(0.02, 0.02, 0.44, 0xefe3c8, { p: [0.2, 0.95, -0.52], f: CORD }, 6)
    .ring(0.1, 0.025, s.metal, { p: [0.2, 0.68, -0.52], f: METAL }, 16);
  if (tier >= 1) {
    head.gear(0.24, 0.08, s.metal, { p: [0.58, 0.4, -0.2], r: [0, Math.PI / 2, 0], f: METAL });
    for (const d of [-1, 1]) spin(d * 0.3, 0.3, -0.72, 0.42, d > 0 ? s.c : s.b);
    head.box(1.0, 0.1, 0.4, s.wood, { p: [0, 0.27, -0.74], f: s.timber }, 0.03);
  }
  if (tier >= 2) {
    head.plate([[-0.5, 0], [0.5, 0], [0.34, 0.26], [0.17, 0.12], [0, 0.4], [-0.17, 0.12], [-0.34, 0.26]], 0.08, s.metal, { p: [0, 1.36, -0.4], f: METAL }, 0.025)
      .gem(0.12, s.c, { p: [0, 1.5, -0.33], f: GLOW });
  }
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.14, muzzle: 0.8 };
}

/** A hand pump off an old fire engine: a tank under pressure, a brass nozzle and a rocking handle. */
function pump(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.c, s.trim, s.a]);
  base.puck(0.72, 0.16, s.wood, { p: [0, y + 0.06, 0], f: s.timber }, 28);
  const k = 1 + tier * 0.09;
  const head = new Toy()
    .turn([[0, 0], [0.46, 0], [0.46, 0.05], [0.4, 0.08], [0, 0.08]], s.metal, { f: METAL }, 26)
    .turn([[0, 0.08], [0.36, 0.08], [0.41, 0.13], [0.41, 0.66 * k], [0.36, 0.78 * k], [0.2, 0.87 * k], [0, 0.9 * k]].map(([r, h]): [number, number] => [r * k, h]), s.a, { p: [0, 0, -0.12], f: GLOSS }, 28);
  for (const h of [0.2, 0.58 * k]) head.turn([[0.4 * k, h], [0.435 * k, h + 0.01], [0.435 * k, h + 0.06], [0.4 * k, h + 0.07]], s.metal, { p: [0, 0, -0.12], f: METAL }, 28);
  // The gauge faces out to the side, where the nozzle does not hide it.
  head.puck(0.15, 0.08, s.metal, { p: [0.41 * k, 0.4, -0.08], r: [0, 0, Math.PI / 2], f: METAL }, 20).puck(0.115, 0.1, 0xfdf8ec, { p: [0.415 * k, 0.4, -0.08], r: [0, 0, Math.PI / 2], f: SATIN }, 20)
    .box(0.02, 0.1, 0.02, 0xd23c36, { p: [0.415 * k + 0.055, 0.43, -0.05], r: [0.7, 0, 0], f: SATIN }, 0.006)
    // Handle: a beam on a post, with a grip at the back.
    .cyl(0.05, 0.06, 0.34, s.metal, { p: [0, 0.98 * k, -0.12], f: METAL }, 12)
    .box(0.09, 0.08, 0.9, s.wood, { p: [0, 1.14 * k, -0.36], r: [-0.22, 0, 0], f: s.timber }, 0.025)
    .cyl(0.045, 0.045, 0.5, s.b, { p: [0, 1.05 * k, -0.78], r: [0, 0, Math.PI / 2], f: GLOSS }, 12).ball(0.075, s.metal, { p: [0, 1.17 * k, -0.12], f: METAL }, 12);
  const nozzles = tier === 2 ? [-0.2, 0.2] : [0];
  for (const x of nozzles) {
    head.cyl(0.13, 0.13, 0.26, s.metal, { p: [x, 0.5, 0.34], r: [Math.PI / 2 - 0.22, 0, 0], f: METAL }, 18)
      .turn([[0, 0], [0.12, 0], [0.1, 0.12], [0.075, 0.5], [0.095, 0.52], [0.095, 0.58], [0.06, 0.6], [0.045, 0.56], [0, 0.56]], s.metal, { p: [x, 0.53, 0.44], r: [Math.PI / 2 - 0.22, 0, 0], f: METAL }, 20)
      .turn([[0.106, 0.14], [0.13, 0.15], [0.12, 0.24], [0.094, 0.25]], s.b, { p: [x, 0.53, 0.44], r: [Math.PI / 2 - 0.22, 0, 0], f: GLOSS }, 20);
  }
  if (tier >= 1) {
    // Glass tanks at the sides, full to the brim.
    for (const d of [-1, 1]) {
      const at: [number, number, number] = [d * 0.62, 0.02, -0.28];
      head.turn([[0, 0.06], [0.17, 0.06], [0.18, 0.1], [0.18, 0.6], [0, 0.62]], 0x5cc6f0, { p: at, f: [0.06, 0, 0.3, 0] }, 20)
        .turn([[0, 0], [0.2, 0], [0.2, 0.08], [0, 0.09]], s.metal, { p: at, f: METAL }, 20).turn([[0, 0.58], [0.2, 0.58], [0.2, 0.66], [0.08, 0.72], [0, 0.72]], s.metal, { p: at, f: METAL }, 20)
        .cyl(0.035, 0.035, 0.3, s.metal, { p: [d * 0.5, 0.34, -0.2], r: [0, 0, Math.PI / 2], f: METAL }, 10);
    }
  }
  if (tier >= 2) head.gear(0.24, 0.07, s.metal, { p: [0, 0.98 * k, 0.16], f: METAL }).ball(0.1, s.b, { p: [0, 1.32 * k, -0.12], f: GLOW }, 14);
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.14, muzzle: 1.02 };
}

/** A rack of paper fireworks on sticks, leaning at the sky. */
function rocket(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.a, s.trim, s.c]);
  base.puck(0.72, 0.16, s.wood, { p: [0, y + 0.06, 0], f: s.timber }, 28);
  const head = new Toy().puck(0.5, 0.1, s.metal, { p: [0, 0.05, 0], f: METAL }, 26);
  const lean = 0.72;
  /** A point `h` along a rocket that leans over by `a` to the side, and `out` from its middle toward the front. */
  const along = (x: number, a: number, h: number, out = 0): [number, number, number] => {
    const [up, side] = [Math.cos(a) * h, -Math.sin(a) * h];
    return [x + side, 0.34 + up * Math.cos(lean) - out * Math.sin(lean), -0.42 + up * Math.sin(lean) + out * Math.cos(lean)];
  };
  const one = (x: number, a: number, k: number, paint: number, band: number): void => {
    const r: [number, number, number] = [lean, 0, a];
    head.cyl(0.026, 0.026, 1.25 * k, s.wood, { p: along(x, a, 0.28 * k, -0.17 * k), r, f: WOOD }, 7)
      .turn([[0, 0], [0.15, 0], [0.17, 0.02], [0.17, 0.72], [0, 0.72]].map(([q, h]): [number, number] => [q * k, h * k]), paint, { p: along(x, a, 0), r, f: s.fin }, 18)
      .turn([[0.24, 0.7], [0.23, 0.74], [0.02, 1.14], [0, 1.15]].map(([q, h]): [number, number] => [q * k, h * k]), band, { p: along(x, a, 0), r, f: s.fin }, 18)
      .puck(0.235 * k, 0.03, band, { p: along(x, a, 0.71 * k), r, f: s.fin }, 18);
    for (const h of [0.14, 0.36, 0.58]) head.turn([[0.17, 0], [0.18, 0.01], [0.18, 0.07], [0.17, 0.08]].map(([q, g]): [number, number] => [q * k, (g + h) * k]), s.trim, { p: along(x, a, 0), r, f: s.fin }, 18);
    head.cyl(0.014, 0.014, 0.2 * k, 0xefe3c8, { p: along(x, a, -0.08 * k), r: [lean + 0.5, 0, a], f: CORD }, 5).ball(0.036, 0xffa52e, { p: along(x, a, -0.18 * k, 0.05), f: GLOW }, 7);
  };
  const paints = [s.a, s.c, s.b];
  const fan = [1, 3, 5][tier];
  const k = [1.12, 0.98, 0.92][tier];
  for (let i = 0; i < fan; i++) {
    const o = i - (fan - 1) / 2;
    one(o * 0.29, -o * 0.17, k * (1 - Math.abs(o) * 0.05), paints[(i + 1) % 3 === 0 ? 2 : i % 2], paints[(i + 2) % 3]);
  }
  const w = 0.44 + tier * 0.16;
  for (const h of [0.1, 0.56]) head.box(w * 2 + 0.16, 0.09, 0.12, s.wood, { p: along(0, 0, h, -0.3), r: [lean, 0, 0], f: s.timber }, 0.03);
  for (const d of [-1, 1]) {
    head.box(0.11, 0.84, 0.1, s.wood, { p: along(d * w, 0, 0.3, -0.34), r: [lean, 0, 0], f: s.timber }, 0.03)
      .box(0.1, 0.62, 0.1, s.wood, { p: [d * w, 0.36, 0.2], r: [-0.12, 0, 0], f: s.timber }, 0.03)
      .ball(0.07, s.metal, { p: along(d * w, 0, 0.72, -0.34), f: METAL }, 10);
  }
  if (tier >= 1) head.box(w * 2 + 0.3, 0.16, 0.22, s.b, { p: [0, 0.17, -0.42], f: s.fin }, 0.04);
  if (tier >= 2) head.gear(0.2, 0.07, s.metal, { p: [w + 0.12, 0.42, 0.18], r: [0, Math.PI / 2, 0], f: METAL }).gear(0.2, 0.07, s.metal, { p: [-w - 0.12, 0.42, 0.18], r: [0, Math.PI / 2, 0], f: METAL });
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.14, muzzle: 0.7 };
}

/** An open music box. The dancer gets a carousel around them, then a canopy over it. */
function music(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.c, s.b, s.a]);
  base.box(1.3, 0.62, 1.12, s.a, { p: [0, y + 0.3, 0], f: s.fin }, 0.05)
    .box(1.4, 0.09, 1.22, s.wood, { p: [0, y + 0.03, 0], f: s.timber }, 0.03)
    .box(1.38, 0.08, 1.2, s.wood, { p: [0, y + 0.6, 0], f: s.timber }, 0.03)
    .box(0.96, 0.32, 0.05, 0x2a1c14, { p: [0, y + 0.32, 0.555], f: MATTE }, 0.02)
    // The pinned cylinder and the steel comb it plays.
    .cyl(0.13, 0.13, 0.86, s.metal, { p: [0, y + 0.34, 0.56], r: [0, 0, Math.PI / 2], f: METAL }, 20)
    .box(0.8, 0.03, 0.1, P.steel, { p: [0, y + 0.18, 0.62], r: [0.3, 0, 0], f: METAL }, 0.01)
    // The lid, propped open, with a mirror inside.
    .box(1.36, 0.08, 1.02, s.a, { p: [0, y + 1.02, -0.76], r: [-1.3, 0, 0], f: s.fin }, 0.03)
    .box(1.1, 0.03, 0.78, 0xdfeaf2, { p: [0, y + 1.03, -0.7], r: [-1.3, 0, 0], f: [0.06, 1, 0, 0] }, 0.01)
    .cyl(0.035, 0.035, 0.34, P.steel, { p: [0.8, y + 0.34, 0.1], r: [0, 0, Math.PI / 2], f: METAL }, 10)
    .box(0.05, 0.3, 0.07, s.metal, { p: [0.95, y + 0.46, 0.1], f: METAL }, 0.02)
    .cyl(0.05, 0.05, 0.18, s.b, { p: [1.03, y + 0.6, 0.1], r: [0, 0, Math.PI / 2], f: GLOSS }, 12);
  for (let i = 0; i < 26; i++) base.ball(0.018, P.steel, { p: [-0.38 + ((i * 7) % 13) * 0.063, y + 0.34 + Math.sin(i * 2.4) * 0.12, 0.56 + Math.abs(Math.cos(i * 2.4)) * 0.13], f: METAL }, 5);
  for (const x of [-1, 1]) for (const z of [-1, 1]) base.box(0.16, 0.16, 0.16, s.metal, { p: [x * 0.6, y + 0.08, z * 0.51], f: METAL }, 0.04);

  const head = new Toy().puck(0.44 + tier * 0.03, 0.1, s.metal, { p: [0, 0.05, 0], f: METAL }, 28).puck(0.32, 0.05, s.trim, { p: [0, 0.12, 0], f: s.fin }, 24);
  // Dancer: on one toe, arms in a ring overhead.
  head.cyl(0.03, 0.02, 0.3, 0xf2c49c, { p: [0, 0.28, 0], f: SATIN }, 10)
    .cyl(0.026, 0.026, 0.26, 0xf2c49c, { p: [0, 0.36, -0.1], r: [1.1, 0, 0], f: SATIN }, 8)
    .turn([[0, 0], [0.31, 0], [0.33, 0.02], [0.2, 0.09], [0.08, 0.17], [0, 0.18]], s.b, { p: [0, 0.4, 0], f: [0.6, 0, 0.12, 3] }, 22)
    .turn([[0, 0], [0.24, 0], [0.26, 0.02], [0.08, 0.1], [0, 0.1]], s.trim, { p: [0, 0.48, 0], f: [0.6, 0, 0.12, 3] }, 22)
    .turn([[0.05, 0], [0.09, 0.12], [0.1, 0.2], [0.04, 0.25], [0, 0.25]], s.a, { p: [0, 0.52, 0], f: SATIN }, 16)
    .ball(0.12, 0xf2c49c, { p: [0, 0.88, 0], f: SATIN }, 16)
    .ball(0.125, 0x5a3420, { p: [0, 0.9, -0.025], f: SATIN }, 16)
    .ball(0.06, 0x5a3420, { p: [0, 1.04, -0.03], f: SATIN }, 10)
    .ring(0.17, 0.026, 0xf2c49c, { p: [0, 0.95, 0.02], r: [0.15, 0, 0], s: [1, 1.35, 1], f: SATIN }, 22);
  if (tier >= 1) head.around(4, (a, i) => {
    const [px, pz] = [Math.cos(a) * 0.62, Math.sin(a) * 0.62];
    head.cyl(0.025, 0.025, 1.1 + tier * 0.18, s.metal, { p: [px, 0.6 + tier * 0.09, pz], f: METAL }, 8)
      .ball(0.13, i % 2 ? s.a : s.b, { p: [px, 0.56 + (i % 2) * 0.22, pz], s: [0.8, 0.9, 1.2], f: GLOSS }, 14)
      .ball(0.07, i % 2 ? s.a : s.b, { p: [px + Math.sin(a) * 0.13, 0.7 + (i % 2) * 0.22, pz - Math.cos(a) * 0.13], f: GLOSS }, 10);
  }, Math.PI / 4).puck(0.72, 0.08, s.wood, { p: [0, 0.02, 0], f: s.timber }, 30).ring(0.62, 0.03, s.metal, { p: [0, 1.14 + tier * 0.18, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 30);
  if (tier >= 2) {
    // Panels of the canopy, in two paints.
    head.around(12, (a, i) => {
      const [b, r] = [a + Math.PI / 6, 0.78];
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(Math.sin(a) * r, 1.46, Math.cos(a) * r), new THREE.Vector3(Math.sin(b) * r, 1.46, Math.cos(b) * r), new THREE.Vector3(0, 2.02, 0)]);
      g.computeVertexNormals();
      head.add(g, i % 2 ? s.trim : s.a, { f: s.fin });
      head.ball(0.05, s.metal, { p: [Math.sin(a) * r, 1.44, Math.cos(a) * r], f: METAL }, 8);
    }).puck(0.78, 0.05, s.wood, { p: [0, 1.45, 0], f: s.timber }, 30).ball(0.1, s.b, { p: [0, 2.05, 0], f: GLOW }, 12);
  }
  return { base: base.geometry(), head: head.geometry(0), headY: y + 0.64, muzzle: 0 };
}

const BUILD: Record<TowerKind, (s: Skin, tier: number) => Geo> = { crossbow, cannon, freeze, tesla, top, pump, rocket, music };
const cache = new Map<string, Geo>();

export function towerModel(kind: TowerKind, tier: number, skin: SkinId): TowerModel {
  const key = `${kind}${tier}${skin}`;
  let geo = cache.get(key);
  if (!geo) cache.set(key, (geo = BUILD[kind](SKINS[skin], tier)));
  const group = new THREE.Group();
  const base = toyMesh(geo.base);
  const head = toyMesh(geo.head);
  head.position.y = geo.headY;
  group.add(base, head);
  return { group, base, head, muzzle: geo.muzzle };
}
