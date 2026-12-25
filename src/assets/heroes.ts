import * as THREE from 'three';
import { CHROME, CLOTH, GLOSS, GLOW, MATTE, METAL, PAINT, SATIN, Toy } from './Toy';
import { PALETTE as P, type HeroId } from '../game/config';

/** Forward is +z. `weapon` pivots at the shoulder; `spinner` turns about y. */
export interface HeroModel { group: THREE.Group; body: THREE.Mesh; weapon: THREE.Mesh; spinner: THREE.Mesh | null }

const SKIN = 0xf2c49c;
const STEEL = 0xc9d0da;
const LEATHER = 0x6b4128;

function eyes(t: Toy, y: number, z: number, gap: number, r = 0.085): Toy {
  for (const s of [-1, 1]) {
    t.ball(r, 0x1d1b26, { p: [s * gap, y, z], s: [1, 1.35, 0.6], f: GLOSS }, 14);
    t.ball(r * 0.34, 0xffffff, { p: [s * gap + r * 0.3, y + r * 0.5, z + r * 0.5], f: GLOW }, 8);
  }
  return t;
}
/** Laced boots with a proper sole. */
function boots(t: Toy, color: number): Toy {
  for (const s of [-1, 1]) {
    t.box(0.29, 0.08, 0.46, 0x2a1c14, { p: [s * 0.2, 0.04, 0.06], f: MATTE }, 0.035)
      .box(0.26, 0.17, 0.42, color, { p: [s * 0.2, 0.15, 0.06], f: SATIN }, 0.08)
      .cyl(0.13, 0.13, 0.2, color, { p: [s * 0.2, 0.26, -0.02], f: SATIN }, 14);
    for (const z of [0.12, 0.2]) t.box(0.15, 0.025, 0.035, 0xe8dcc0, { p: [s * 0.2, 0.24, z], f: CLOTH }, 0.01);
  }
  return t;
}

function captain(): HeroModel {
  const body = boots(new Toy(), LEATHER);
  body.turn([[0, 0.24], [0.45, 0.24], [0.48, 0.28], [0.41, 0.46], [0.37, 0.72], [0.3, 0.88], [0, 0.9]], 0x2c62b4, { f: CLOTH }, 26)
    .turn([[0.36, 0.4], [0.45, 0.4], [0.46, 0.42], [0.45, 0.5], [0.43, 0.52], [0.36, 0.52]], LEATHER, { f: SATIN }, 26)
    .box(0.19, 0.17, 0.05, P.brass, { p: [0, 0.46, 0.44], f: METAL }, 0.03)
    .box(0.1, 0.08, 0.06, LEATHER, { p: [0, 0.46, 0.45], f: SATIN }, 0.02)
    .ring(0.33, 0.07, 0xe9dcc2, { p: [0, 0.86, 0], r: [Math.PI / 2, 0, 0], f: CLOTH }, 24)
    .ball(0.52, SKIN, { p: [0, 1.28, 0.05], f: SATIN }, 24)
    .ball(0.075, 0xe9a987, { p: [0, 1.1, 0.56], f: SATIN }, 12)
    .dome(0.64, STEEL, { p: [0, 1.34, 0], s: [1, 1.05, 1], f: METAL }, 32)
    .turn([[0.6, 1.26], [0.67, 1.26], [0.69, 1.28], [0.69, 1.38], [0.67, 1.4], [0.62, 1.4]], P.brass, { f: METAL }, 34)
    .plate([[-0.06, 0.2], [0.06, 0.2], [0.075, -0.24], [0, -0.3], [-0.075, -0.24]], 0.05, STEEL, { p: [0, 1.28, 0.66], f: METAL }, 0.02)
    .box(0.09, 0.07, 1.16, P.brass, { p: [0, 2.0, -0.06], r: [0.03, 0, 0], f: METAL }, 0.03);
  body.around(12, (a) => body.ball(0.032, STEEL, { p: [Math.sin(a) * 0.69, 1.33, Math.cos(a) * 0.69], f: METAL }, 8), 0.26);
  // The crest is a brush: rows of bristle tufts, longest at the crown.
  for (let i = 0; i < 13; i++) {
    const k = i / 12;
    const lean = (k - 0.42) * 1.5;
    const tall = 0.3 + Math.sin(k * Math.PI) * 0.16;
    body.box(0.13 - (i % 2) * 0.025, tall, 0.075, i % 3 ? 0xc93a34 : 0xa82a28, { p: [(i % 2) * 0.02 - 0.01, 2.06 + Math.cos(lean) * tall * 0.4 - k * 0.06, 0.42 - k * 0.98], r: [-lean * 0.6, 0, 0], f: CLOTH }, 0.03, 1);
  }
  eyes(body, 1.18, 0.54, 0.2);
  for (const s of [-1, 1]) {
    body.ball(0.2, STEEL, { p: [s * 0.4, 0.8, 0.02], s: [1, 0.8, 1.1], f: METAL }, 16)
      .ring(0.19, 0.025, P.brass, { p: [s * 0.42, 0.72, 0.02], r: [Math.PI / 2, s * 0.3, 0], f: METAL }, 18);
  }
  // Planked shield, rimmed and bossed in metal.
  const sh = 0.36;
  for (let i = -2; i <= 2; i++) {
    const h = Math.sqrt(0.47 * 0.47 - (i * 0.185) ** 2) * 2;
    body.box(0.18, h, 0.08, i % 2 ? 0xc23d36 : 0xd04a40, { p: [0.62 + i * 0.185, 0.72, sh], f: PAINT }, 0.02, 1);
  }
  body.ring(0.49, 0.055, STEEL, { p: [0.62, 0.72, sh], f: METAL }, 34)
    .turn([[0, 0], [0.2, 0], [0.2, 0.03], [0.14, 0.05], [0.11, 0.13], [0, 0.17]], P.brass, { p: [0.62, 0.72, sh + 0.04], r: [Math.PI / 2, 0, 0], f: METAL }, 22);
  body.around(8, (a) => body.ball(0.03, P.brass, { p: [0.62 + Math.cos(a) * 0.49, 0.72 + Math.sin(a) * 0.49, sh + 0.05], f: METAL }, 8));
  const weapon = new Toy()
    .ball(0.15, LEATHER, { s: [1, 0.95, 1.05], f: SATIN }, 14)
    .turn([[0.1, -0.24], [0.16, -0.22], [0.15, -0.1], [0.1, -0.06]], LEATHER, { r: [0.5, 0, 0], f: SATIN }, 14)
    .cyl(0.05, 0.055, 0.34, 0x3a2418, { p: [0, 0.04, 0], f: CLOTH }, 12)
    .ball(0.085, P.brass, { p: [0, -0.17, 0], f: METAL }, 12)
    .box(0.5, 0.075, 0.11, P.brass, { p: [0, 0.2, 0], f: METAL }, 0.03)
    .plate([[-0.1, 0], [0.1, 0], [0.115, 0.92], [0, 1.16], [-0.115, 0.92]], 0.025, 0xf0f4f8, { p: [0, 0.22, 0], f: CHROME }, 0.03)
    .box(0.035, 0.72, 0.1, 0xaeb7c2, { p: [0, 0.62, 0], f: METAL }, 0.012);
  for (const s of [-1, 1]) weapon.ball(0.055, P.brass, { p: [s * 0.25, 0.2, 0], f: METAL }, 10);
  return assemble(body, weapon, [-0.55, 0.72, 0.18], null);
}

function snowbot(): HeroModel {
  const [white, ice, trim] = [0xf1f5f8, 0x7fd0ff, P.blue];
  const body = new Toy()
    .ball(0.5, white, { p: [0, 0.52, 0], s: [1, 0.95, 1], f: GLOSS }, 28)
    .turn([[0.44, 0.1], [0.52, 0.14], [0.55, 0.22], [0.53, 0.32], [0.46, 0.36]], trim, { f: GLOSS }, 28)
    .ring(0.503, 0.008, 0x8d99a6, { p: [0, 0.56, 0], r: [Math.PI / 2, 0, 0], f: MATTE }, 30)
    .cyl(0.13, 0.13, 0.06, 0x27303c, { p: [0, 0.6, 0.47], r: [Math.PI / 2, 0, 0], f: GLOSS }, 20)
    .ball(0.085, ice, { p: [0, 0.6, 0.49], s: [1, 1, 0.4], f: GLOW }, 14)
    .ball(0.6, white, { p: [0, 1.42, 0], s: [1.05, 0.95, 1], f: GLOSS }, 30)
    .ring(0.6, 0.008, 0x8d99a6, { p: [0, 1.62, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 1], f: MATTE }, 32)
    // The visor and its rim are flattened balls, so they follow the curve of the head.
    .ball(1, P.steel, { p: [0, 1.4, 0.32], s: [0.52, 0.34, 0.33], f: METAL }, 34)
    .ball(1, 0x11151d, { p: [0, 1.4, 0.34], s: [0.5, 0.27, 0.36], f: [0.06, 0, 0, 0] }, 34)
    .turn([[0, 0], [0.13, 0], [0.13, 0.04], [0.05, 0.08], [0.04, 0.26], [0, 0.26]], STEEL, { p: [0, 1.95, 0], f: METAL }, 16)
    .box(0.17, 0.42, 0.07, 0xc23d36, { p: [0.24, 0.72, 0.43], r: [-0.25, 0, 0.12], f: CLOTH }, 0.03);
  // Knitted scarf: three fat strands around the neck.
  for (let i = 0; i < 3; i++) body.ring(0.37 - i * 0.012, 0.062, i === 1 ? 0xeee3cf : 0xc23d36, { p: [0, 0.87 + i * 0.075, 0], r: [Math.PI / 2 + 0.05, 0, 0], f: CLOTH }, 26);
  for (let i = 0; i < 3; i++) body.cyl(0.014, 0.014, 0.1, 0xc23d36, { p: [0.17 + i * 0.05, 0.49, 0.5], f: CLOTH }, 6);
  for (const s of [-1, 1]) {
    body.ball(0.1, ice, { p: [s * 0.18, 1.41, 0.655], r: [0, s * 0.3, 0], s: [1, 1.3, 0.5], f: GLOW }, 14)
      .puck(0.21, 0.12, trim, { p: [s * 0.62, 1.42, 0], r: [0, 0, Math.PI / 2], f: GLOSS }, 22)
      .puck(0.11, 0.17, STEEL, { p: [s * 0.63, 1.42, 0], r: [0, 0, Math.PI / 2], f: METAL }, 16);
  }
  body.ball(0.17, trim, { p: [0.58, 0.68, 0.12], f: GLOSS }, 16).cyl(0.07, 0.07, 0.16, STEEL, { p: [0.48, 0.69, 0.08], r: [0, 0, Math.PI / 2], f: METAL }, 12);
  const weapon = new Toy()
    .ball(0.17, trim, { f: GLOSS }, 16)
    .turn([[0, 0.02], [0.13, 0.02], [0.13, 0.12], [0.17, 0.16], [0.17, 0.4], [0.2, 0.46], [0.2, 0.5], [0.14, 0.5], [0.13, 0.3], [0, 0.3]], STEEL, { r: [Math.PI / 2, 0, 0], f: METAL }, 20)
    .ring(0.17, 0.035, ice, { p: [0, 0, 0.42], f: GLOW }, 18);
  const spin = new Toy().ball(0.11, STEEL, { f: METAL }, 14);
  spin.around(3, (a) => spin.box(0.52, 0.03, 0.15, trim, { p: [Math.cos(a) * 0.32, 0, -Math.sin(a) * 0.32], r: [0.3, a, 0], f: GLOSS }, 0.014));
  return assemble(body, weapon, [-0.58, 0.72, 0.12], { toy: spin, p: [0, 2.24, 0] });
}

function sparky(): HeroModel {
  const [denim, hair, hat] = [0x33568f, 0x6e3a22, 0xf0b11f];
  const body = boots(new Toy(), 0x8a5631);
  body.turn([[0, 0.24], [0.42, 0.24], [0.44, 0.28], [0.4, 0.5], [0.37, 0.7], [0, 0.72]], denim, { f: CLOTH }, 26)
    .turn([[0.3, 0.66], [0.375, 0.68], [0.34, 0.82], [0.26, 0.92], [0, 0.92]], 0xc9473c, { f: CLOTH }, 26)
    .box(0.44, 0.34, 0.06, denim, { p: [0, 0.68, 0.36], r: [-0.12, 0, 0], f: CLOTH }, 0.03)
    .box(0.24, 0.15, 0.04, 0x2b4a7d, { p: [0, 0.64, 0.4], r: [-0.12, 0, 0], f: CLOTH }, 0.02)
    .cyl(0.022, 0.022, 0.22, hat, { p: [0.05, 0.74, 0.42], r: [-0.1, 0, -0.1], f: PAINT }, 8)
    .turn([[0.36, 0.36], [0.44, 0.36], [0.45, 0.4], [0.43, 0.46], [0.36, 0.46]], LEATHER, { f: SATIN }, 26)
    .box(0.17, 0.2, 0.14, LEATHER, { p: [0.4, 0.36, 0.14], r: [0, 0.6, 0], f: SATIN }, 0.04)
    .ball(0.52, SKIN, { p: [0, 1.3, 0.02], f: SATIN }, 24)
    .ball(0.075, 0xe9a987, { p: [0, 1.17, 0.53], f: SATIN }, 12)
    .dome(0.62, hat, { p: [0, 1.44, 0], f: GLOSS }, 32)
    .turn([[0.58, 1.4], [0.7, 1.39], [0.74, 1.41], [0.74, 1.44], [0.68, 1.47], [0.6, 1.5]], hat, { p: [0, 0, 0.05], f: GLOSS }, 32)
    .cyl(0.17, 0.2, 0.12, 0x2a2d36, { p: [0, 1.68, 0.56], r: [Math.PI / 2 - 0.3, 0, 0], f: SATIN }, 20)
    .ring(0.17, 0.03, STEEL, { p: [0, 1.7, 0.62], r: [-0.3, 0, 0], f: METAL }, 20)
    .ball(0.145, 0xfff2bf, { p: [0, 1.7, 0.6], s: [1, 1, 0.6], f: GLOW }, 16)
    .ball(0.15, LEATHER, { p: [0.52, 0.66, 0.16], f: SATIN }, 14);
  for (const x of [-0.16, 0, 0.16]) body.box(0.07, 0.07, 1.0 - Math.abs(x) * 1.6, hat, { p: [x, 2.05 - Math.abs(x) * 0.22, -0.03], f: GLOSS }, 0.03);
  for (const s of [-1, 1]) body.box(0.07, 0.36, 0.05, denim, { p: [s * 0.19, 0.8, 0.31], r: [-0.4, 0, 0], f: CLOTH }, 0.02).puck(0.04, 0.03, P.brass, { p: [s * 0.18, 0.8, 0.385], r: [Math.PI / 2, 0, 0], f: METAL }, 12);
  body.around(9, (a, i) => { if (i > 0) body.ball(0.17, hair, { p: [Math.sin(a) * 0.44, 1.2 - (i % 2) * 0.09, Math.cos(a) * 0.44], f: CLOTH }, 10); }, 0);
  eyes(body, 1.26, 0.5, 0.19);
  const weapon = new Toy()
    .ball(0.15, LEATHER, { f: SATIN }, 14)
    .turn([[0, -0.2], [0.09, -0.2], [0.11, -0.16], [0.09, -0.1], [0.085, 0.36], [0.1, 0.4], [0.07, 0.44], [0, 0.44]], 0xc23d36, { p: [0, 0.05, 0], f: GLOSS }, 16)
    .box(0.11, 0.66, 0.07, STEEL, { p: [0, 0.72, 0], f: METAL }, 0.025)
    .plate([[-0.16, 0], [0.16, 0], [0.31, 0.22], [0.3, 0.56], [0.17, 0.62], [0.15, 0.3], [-0.15, 0.3], [-0.17, 0.62], [-0.3, 0.56], [-0.31, 0.22]], 0.1, STEEL, { p: [0, 0.98, 0], f: METAL }, 0.03)
    .ball(0.13, 0x6ff3ff, { p: [0, 1.44, 0], f: GLOW }, 16);
  return assemble(body, weapon, [-0.54, 0.66, 0.16], null);
}

function assemble(body: Toy, weapon: Toy, at: [number, number, number], spin: { toy: Toy; p: [number, number, number] } | null): HeroModel {
  const group = new THREE.Group();
  const b = body.mesh();
  const w = weapon.mesh();
  w.position.set(...at);
  w.receiveShadow = false; // too thin: its own shadow would leave teeth along the edge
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
