import * as THREE from 'three';
import { GLOSS, GLOW, MATTE, METAL, SATIN, Toy } from './Toy';
import { PALETTE as P, type HeroId } from '../game/config';

/** Forward is +z. `weapon` pivots at the shoulder; `spinner` turns about y. */
export interface HeroModel { group: THREE.Group; body: THREE.Mesh; weapon: THREE.Mesh; spinner: THREE.Mesh | null }

const SKIN = 0xffd9b8;
const STEEL = 0xb9c8dd;

function eyes(t: Toy, y: number, z: number, gap: number, r = 0.085): Toy {
  for (const s of [-1, 1]) {
    t.ball(r, P.ink, { p: [s * gap, y, z], s: [1, 1.35, 0.6], f: GLOSS }, 10);
    t.ball(r * 0.36, 0xffffff, { p: [s * gap + r * 0.3, y + r * 0.5, z + r * 0.5], f: GLOW }, 6);
  }
  return t;
}

function captain(): HeroModel {
  const body = new Toy();
  for (const s of [-1, 1]) body.box(0.3, 0.26, 0.42, P.ink, { p: [s * 0.2, 0.13, 0.05] }, 0.1);
  body.cyl(0.36, 0.44, 0.62, P.blue, { p: [0, 0.55, 0], f: GLOSS })
    .ring(0.43, 0.06, P.yellow, { p: [0, 0.34, 0], r: [Math.PI / 2, 0, 0], f: METAL })
    .box(0.2, 0.18, 0.08, P.yellow, { p: [0, 0.36, 0.43], f: METAL }, 0.04)
    .ball(0.52, SKIN, { p: [0, 1.28, 0.05] }, 18)
    .dome(0.64, STEEL, { p: [0, 1.32, 0], s: [1, 1.05, 1], f: METAL }, 24)
    .ring(0.63, 0.075, STEEL, { p: [0, 1.33, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 26)
    .box(0.13, 0.42, 0.1, STEEL, { p: [0, 1.22, 0.59], f: METAL }, 0.05)
    .box(0.12, 0.2, 0.9, P.coral, { p: [0, 2.04, -0.05], r: [0.12, 0, 0] }, 0.06)
    .ball(0.22, P.coral, { p: [0, 2.08, -0.42], s: [0.55, 1.1, 1.1] }, 12);
  for (const s of [-1, 1]) body.ball(0.07, P.yellow, { p: [s * 0.52, 1.42, 0.38], f: METAL }, 8);
  eyes(body, 1.18, 0.54, 0.2);
  body.puck(0.5, 0.16, P.coral, { p: [0.62, 0.72, 0.3], r: [Math.PI / 2, 0, 0.0], f: GLOSS }, 26)
    .ring(0.45, 0.06, P.cream, { p: [0.62, 0.72, 0.37] }, 26)
    .ball(0.15, P.yellow, { p: [0.62, 0.72, 0.4], s: [1, 1, 0.7], f: METAL }, 12);
  const weapon = new Toy()
    .ball(0.15, SKIN, {}, 10)
    .pill(0.07, 0.2, 0x8a5a36, { p: [0, 0.05, 0] })
    .box(0.46, 0.12, 0.2, P.yellow, { p: [0, 0.2, 0], f: METAL }, 0.05)
    .box(0.26, 0.92, 0.12, 0xe6eefb, { p: [0, 0.72, 0], f: METAL }, 0.05)
    .cone(0.165, 0.2, 0xe6eefb, { p: [0, 1.25, 0], s: [1, 1, 0.45], f: METAL }, 4);
  return assemble(body, weapon, [-0.55, 0.72, 0.18], null);
}

function snowbot(): HeroModel {
  const [white, ice] = [0xf6fbff, 0x8fd3ff];
  const body = new Toy()
    .ball(0.5, white, { p: [0, 0.52, 0], s: [1, 0.95, 1], f: GLOSS }, 20)
    .ring(0.44, 0.09, P.blue, { p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0], f: SATIN }, 22)
    .ring(0.36, 0.1, P.coral, { p: [0, 0.94, 0], r: [Math.PI / 2, 0, 0], f: MATTE }, 20)
    .box(0.18, 0.4, 0.1, P.coral, { p: [0.24, 0.72, 0.42], r: [-0.25, 0, 0.12], f: MATTE }, 0.05)
    .ball(0.6, white, { p: [0, 1.42, 0], s: [1.05, 0.95, 1], f: GLOSS }, 22)
    .box(0.82, 0.46, 0.3, P.ink, { p: [0, 1.4, 0.43], f: GLOSS }, 0.15)
    .cyl(0.05, 0.05, 0.3, P.blue, { p: [0, 2.05, 0] }, 8);
  for (const s of [-1, 1]) {
    body.ball(0.1, ice, { p: [s * 0.18, 1.42, 0.56], s: [1, 1.3, 0.6], f: GLOW }, 10)
      .puck(0.2, 0.14, P.blue, { p: [s * 0.62, 1.42, 0], r: [0, 0, Math.PI / 2], f: GLOSS }, 16);
  }
  body.ball(0.17, white, { p: [0.58, 0.68, 0.12], f: GLOSS }, 12);
  const weapon = new Toy()
    .ball(0.17, white, { f: GLOSS }, 12)
    .cyl(0.17, 0.13, 0.42, P.blue, { p: [0, 0, 0.26], r: [Math.PI / 2, 0, 0], f: GLOSS }, 14)
    .ring(0.17, 0.05, ice, { p: [0, 0, 0.48], f: GLOW }, 14);
  const spin = new Toy().ball(0.13, ice, { f: GLOW }, 12);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    spin.box(0.5, 0.07, 0.16, ice, { p: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], r: [0.3, a, 0], f: GLOSS }, 0.03);
  }
  return assemble(body, weapon, [-0.58, 0.72, 0.12], { toy: spin, p: [0, 2.22, 0] });
}

function sparky(): HeroModel {
  const [denim, hair] = [0x3d6fd1, 0x8a4b2f];
  const body = new Toy();
  for (const s of [-1, 1]) body.box(0.3, 0.26, 0.44, 0x8a5a36, { p: [s * 0.2, 0.13, 0.05] }, 0.1);
  body.cyl(0.34, 0.42, 0.6, denim, { p: [0, 0.54, 0], f: MATTE })
    .box(0.42, 0.34, 0.12, denim, { p: [0, 0.68, 0.32], f: MATTE }, 0.05)
    .cyl(0.35, 0.36, 0.14, P.coral, { p: [0, 0.84, 0], f: MATTE })
    .ball(0.52, SKIN, { p: [0, 1.3, 0.02] }, 18)
    .ball(0.3, hair, { p: [0, 1.12, -0.36], f: MATTE }, 12)
    .dome(0.62, P.yellow, { p: [0, 1.42, 0], f: GLOSS }, 24)
    .puck(0.72, 0.1, P.yellow, { p: [0, 1.42, 0.08], f: GLOSS }, 26)
    .box(0.16, 0.14, 0.95, 0xf2b600, { p: [0, 2.0, -0.02], f: GLOSS }, 0.06)
    .cyl(0.17, 0.2, 0.14, P.ink, { p: [0, 1.66, 0.55], r: [Math.PI / 2 - 0.3, 0, 0] }, 14)
    .ball(0.14, 0xfff6c9, { p: [0, 1.68, 0.6], f: GLOW }, 12)
    .ball(0.15, SKIN, { p: [0.52, 0.66, 0.16] }, 10);
  eyes(body, 1.24, 0.5, 0.19);
  const weapon = new Toy()
    .ball(0.15, SKIN, {}, 10)
    .pill(0.1, 0.95, P.coral, { p: [0, 0.42, 0], f: GLOSS })
    .cyl(0.24, 0.24, 0.3, STEEL, { p: [0, 1.1, 0], r: [Math.PI / 2, 0, 0], f: METAL }, 14)
    .box(0.2, 0.5, 0.3, STEEL, { p: [-0.26, 1.36, 0], r: [0, 0, 0.22], f: METAL }, 0.06)
    .box(0.2, 0.5, 0.3, STEEL, { p: [0.26, 1.36, 0], r: [0, 0, -0.22], f: METAL }, 0.06)
    .ball(0.17, 0x6ff3ff, { p: [0, 1.42, 0], f: GLOW }, 12);
  return assemble(body, weapon, [-0.54, 0.66, 0.16], null);
}

function assemble(body: Toy, weapon: Toy, at: [number, number, number], spin: { toy: Toy; p: [number, number, number] } | null): HeroModel {
  const group = new THREE.Group();
  const b = body.mesh();
  const w = weapon.mesh();
  w.position.set(...at);
  b.add(w);
  let spinner: THREE.Mesh | null = null;
  if (spin) {
    spinner = spin.toy.mesh();
    spinner.position.set(...spin.p);
    b.add(spinner);
  }
  group.add(b);
  return { group, body: b, weapon: w, spinner };
}

const BUILD: Record<HeroId, () => HeroModel> = { captain, snowbot, sparky };
const cache = new Map<HeroId, HeroModel>();
export function heroModel(id: HeroId): HeroModel {
  let model = cache.get(id);
  if (!model) cache.set(id, (model = BUILD[id]()));
  return model;
}
