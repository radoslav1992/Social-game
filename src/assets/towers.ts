import * as THREE from 'three';
import { GLOSS, GLOW, MATTE, METAL, SATIN, Toy, toyMesh, type Finish } from './Toy';
import type { SkinId, TowerKind } from '../game/config';

interface Skin { a: number; b: number; c: number; trim: number; wood: number; metal: number; ice: number; bolt: number; fin: Finish }
const SKINS: Record<SkinId, Skin> = {
  classic: { a: 0xff6b6b, b: 0xffd93d, c: 0x4d96ff, trim: 0xfff8e7, wood: 0xc68b59, metal: 0xe0a93a, ice: 0x9fe3ff, bolt: 0xb38bff, fin: SATIN },
  candy: { a: 0xff8fc7, b: 0xa5f2df, c: 0xffb3d9, trim: 0xffffff, wood: 0xffd9ec, metal: 0xff7ab8, ice: 0xc9fff1, bolt: 0xff9de0, fin: GLOSS },
  arcade: { a: 0x7b5cff, b: 0x2de2e6, c: 0xff3cac, trim: 0x2de2e6, wood: 0x35306b, metal: 0x5a4fb8, ice: 0x2de2e6, bolt: 0xff3cac, fin: GLOSS },
  trophy: { a: 0xf4c542, b: 0xfff0bd, c: 0xc9902f, trim: 0xffe9a3, wood: 0x7a3b2e, metal: 0xffd15c, ice: 0xfff3c4, bolt: 0xffe066, fin: METAL },
};

export interface TowerModel { group: THREE.Group; base: THREE.Mesh; head: THREE.Mesh; muzzle: number }
interface Geo { base: THREE.BufferGeometry; head: THREE.BufferGeometry; headY: number; muzzle: number }

/** Shared plinth. Each tier stacks another coloured block, so height reads as level. */
function plinth(t: Toy, s: Skin, tier: number, colors: number[]): number {
  t.puck(1.0, 0.26, s.wood, { p: [0, 0.13, 0], f: MATTE }, 26);
  let y = 0.26;
  for (let i = 0; i <= tier; i++) {
    const w = 1.36 - i * 0.12;
    t.box(w, 0.42, w, colors[i % colors.length], { p: [0, y + 0.21, 0], r: [0, i * 0.4, 0], f: s.fin }, 0.12);
    y += 0.4;
  }
  if (tier >= 1) for (const a of [0, Math.PI]) {
    t.gear(0.3, 0.12, s.metal, { p: [Math.cos(a) * 0.72, 0.62, Math.sin(a) * 0.72], r: [0, Math.PI / 2 - a, 0], f: METAL });
  }
  if (tier >= 2) for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    t.cyl(0.11, 0.11, 0.5, s.trim, { p: [Math.cos(a) * 0.82, 0.48, Math.sin(a) * 0.82], f: s.fin }, 10)
      .ball(0.16, s.b, { p: [Math.cos(a) * 0.82, 0.8, Math.sin(a) * 0.82], f: GLOSS }, 10);
  }
  return y;
}

function crossbow(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.a, s.b, s.c]);
  base.puck(0.72, 0.18, s.wood, { p: [0, y + 0.08, 0], f: MATTE });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    base.box(0.22, 0.26, 0.16, s.trim, { p: [Math.cos(a) * 0.62, y + 0.26, Math.sin(a) * 0.62], r: [0, -a + Math.PI / 2, 0], f: s.fin }, 0.05);
  }
  const head = new Toy().cyl(0.2, 0.26, 0.4, s.wood, { p: [0, 0.1, 0], f: MATTE }, 12);
  const bows = tier === 2 ? [-0.24, 0.24] : [0];
  for (const x of bows) {
    head.box(0.28, 0.26, 1.35, s.wood, { p: [x, 0.38, 0.1], f: SATIN }, 0.08)
      .cyl(0.05, 0.05, 1.1, s.trim, { p: [x, 0.56, 0.25], r: [Math.PI / 2, 0, 0] }, 8)
      .cone(0.13, 0.3, s.metal, { p: [x, 0.56, 0.9], r: [Math.PI / 2, 0, 0], f: METAL }, 10);
  }
  const span = 0.62 + tier * 0.12;
  for (const d of [-1, 1]) {
    head.pill(0.11, span, s.a, { p: [d * (span / 2 + 0.06), 0.42, 0.52], r: [0, d * 0.42, Math.PI / 2], f: GLOSS })
      .ball(0.16, s.b, { p: [d * (span + 0.14), 0.42, 0.28], f: GLOSS }, 10)
      .cyl(0.025, 0.025, span + 0.35, s.trim, { p: [d * (span / 2 + 0.06), 0.46, -0.05], r: [0, d * -0.62, Math.PI / 2] }, 6);
  }
  if (tier >= 1) head.gear(0.24, 0.1, s.metal, { p: [0.3 + (tier - 1) * 0.2, 0.4, -0.35], r: [0, Math.PI / 2, 0], f: METAL });
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.22, muzzle: 0.95 };
}

function cannon(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.c, s.a, s.b]);
  base.puck(0.64, 0.16, s.trim, { p: [0, y + 0.06, 0], f: s.fin });
  const k = 1 + tier * 0.13;
  const tilt = Math.PI / 2 - 0.28;
  const head = new Toy()
    .box(0.26, 0.5, 0.7, s.a, { p: [-0.42 * k, 0.24, 0], f: s.fin }, 0.09)
    .box(0.26, 0.5, 0.7, s.a, { p: [0.42 * k, 0.24, 0], f: s.fin }, 0.09)
    .ball(0.46 * k, s.metal, { p: [0, 0.5, -0.18], f: METAL }, 18)
    .cyl(0.44 * k, 0.4 * k, 0.95 * k, s.metal, { p: [0, 0.66, 0.36 * k], r: [tilt, 0, 0], f: METAL }, 20)
    .ring(0.44 * k, 0.11, s.metal, { p: [0, 0.79, 0.82 * k], r: [-0.28, 0, 0], f: METAL }, 22)
    .cyl(0.31 * k, 0.31 * k, 0.05, 0x27335a, { p: [0, 0.8, 0.86 * k], r: [tilt, 0, 0], f: MATTE }, 18)
    .ring(0.43 * k, 0.06, s.b, { p: [0, 0.6, 0.12], r: [-0.28, 0, 0], f: GLOSS }, 22)
    .ball(0.13, s.a, { p: [0, 0.42, -0.72 * k], f: GLOSS }, 10);
  if (tier >= 1) for (const x of [-1, 1]) head.gear(0.27, 0.1, s.b, { p: [x * 0.62 * k, 0.45, 0], r: [0, Math.PI / 2, 0], f: METAL });
  if (tier >= 2) head.gem(0.2, s.c, { p: [0, 1.22, 0], f: GLOW }).ring(0.52 * k, 0.07, s.a, { p: [0, 0.72, 0.56 * k], r: [-0.28, 0, 0], f: GLOSS }, 22);
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.12, muzzle: 1.15 };
}

function freeze(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.trim, s.c, s.a]);
  const k = 1 + tier * 0.1;
  const head = new Toy()
    .cyl(0.5, 0.56, 0.36, s.c, { p: [0, 0.18, 0], f: GLOSS }, 20)
    .cyl(0.56 * k, 0.44, 0.85, s.ice, { p: [0, 0.74, 0], f: GLOSS }, 22)
    .ball(0.52 * k, 0xffffff, { p: [0, 1.18, 0], s: [1, 0.72, 1], f: GLOSS }, 18)
    .ball(0.32 * k, s.ice, { p: [0.1, 1.5, 0], s: [1, 0.8, 1], f: GLOSS }, 14)
    .ring(0.57 * k, 0.08, s.trim, { p: [0, 1.14, 0], r: [Math.PI / 2, 0, 0], f: GLOSS }, 24)
    .cyl(0.055, 0.055, 1.0, s.a, { p: [-0.24, 1.72, -0.1], r: [0.1, 0, 0.3], f: GLOSS }, 8)
    .cyl(0.14, 0.17, 0.5, s.a, { p: [0, 0.55, 0.62], r: [Math.PI / 2, 0, 0], f: GLOSS }, 14)
    .ring(0.16, 0.06, s.b, { p: [0, 0.55, 0.86], f: GLOSS }, 16);
  if (tier >= 1) for (const x of [-1, 1]) {
    head.cyl(0.2, 0.2, 0.6, s.a, { p: [x * 0.72, 0.45, -0.15], f: GLOSS }, 14).dome(0.2, s.b, { p: [x * 0.72, 0.75, -0.15], f: GLOSS }, 14);
  }
  if (tier >= 2) for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    head.cone(0.12, 0.5, s.ice, { p: [Math.cos(a) * 0.5, 1.55, Math.sin(a) * 0.5], r: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], f: GLOW }, 6);
  }
  return { base: base.geometry(), head: head.geometry(), headY: y - 0.02, muzzle: 0.95 };
}

function tesla(s: Skin, tier: number): Geo {
  const base = new Toy();
  const y = plinth(base, s, tier, [s.bolt, s.c, s.b]);
  base.cyl(0.24, 0.34, 0.9, s.wood, { p: [0, y + 0.42, 0], f: MATTE }, 14);
  for (let i = 0; i < 3; i++) base.ring(0.38 - i * 0.05, 0.075, s.metal, { p: [0, y + 0.18 + i * 0.25, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 20);
  const k = 1 + tier * 0.13;
  const head = new Toy()
    .ball(0.46 * k, s.bolt, { p: [0, 0.42 * k, 0], f: [0.25, 0, 0.35] }, 20)
    .ring(0.6 * k, 0.09, s.metal, { p: [0, 0.4 * k, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 26)
    .ball(0.09, 0x27335a, { p: [-0.16 * k, 0.5 * k, 0.42 * k], f: GLOSS }, 8)
    .ball(0.09, 0x27335a, { p: [0.16 * k, 0.5 * k, 0.42 * k], f: GLOSS }, 8);
  for (let i = 0; i < 3 + tier; i++) {
    const a = (i / (3 + tier)) * Math.PI * 2;
    head.ball(0.12, s.b, { p: [Math.cos(a) * 0.6 * k, 0.4 * k, Math.sin(a) * 0.6 * k], f: GLOW }, 10);
  }
  if (tier >= 1) head.cyl(0.05, 0.05, 0.4, s.metal, { p: [0, 1.02 * k, 0], f: METAL }, 8).ball(0.15, s.b, { p: [0, 1.24 * k, 0], f: GLOW }, 12);
  if (tier >= 2) head.ring(0.76 * k, 0.06, s.a, { p: [0, 0.4 * k, 0], r: [Math.PI / 2 + 0.35, 0, 0], f: GLOSS }, 28);
  return { base: base.geometry(), head: head.geometry(), headY: y + 0.8, muzzle: 0 };
}

const BUILD: Record<TowerKind, (s: Skin, tier: number) => Geo> = { crossbow, cannon, freeze, tesla };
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
