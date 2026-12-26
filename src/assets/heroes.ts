import * as THREE from 'three';
import { CHROME, CLOTH, GLOSS, GLOW, MATTE, METAL, PAINT, SATIN, Toy, WOOD, type Finish } from './Toy';
import { PALETTE as P, type HeroId } from '../game/config';
import { rabbitHead } from './enemies';

/** How a hero attacks: swinging an arm, kicking back a gun, or lunging with the whole head. */
export type Pose = 'swing' | 'recoil' | 'bite';
/** Forward is +z. `weapon` pivots at the shoulder, or the neck, and `rest` is where; `spinner` turns about y, and sits `perch` high. */
export interface HeroModel { group: THREE.Group; body: THREE.Mesh; weapon: THREE.Mesh; spinner: THREE.Mesh | null; perch: number; pose: Pose; rest: THREE.Vector3 }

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
  return assemble(body, weapon, [-0.55, 0.72, 0.18], 'swing');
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
  return assemble(body, weapon, [-0.58, 0.72, 0.12], 'recoil', { toy: spin, p: [0, 2.24, 0] });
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
  return assemble(body, weapon, [-0.54, 0.66, 0.16], 'swing');
}

/** A clockwork dinosaur in enamelled green, with a neckerchief so nobody takes it for one of the enemy. */
function rex(): HeroModel {
  const [green, dark, belly, bone] = [0x58a843, 0x3d7d31, 0xeadfae, 0xfff6df];
  const body = new Toy()
    .ball(0.52, green, { p: [0, 0.86, -0.02], s: [0.94, 1.08, 1], f: GLOSS }, 28)
    .ball(0.44, belly, { p: [0, 0.8, 0.15], s: [0.8, 1.02, 0.94], f: SATIN }, 24)
    .ball(0.36, green, { p: [0, 1.26, 0.1], s: [1, 1.1, 1], f: GLOSS }, 22);
  for (let i = 0; i < 3; i++) body.ring(0.36 - i * 0.03, 0.012, 0xcdbd86, { p: [0, 0.62 + i * 0.16, 0.17 + i * 0.012], s: [0.8, 1, 1], r: [Math.PI / 2 - 0.2, 0, 0], f: SATIN }, 26);
  for (let i = 0; i < 8; i++) body.ball(0.33 - i * 0.036, i % 2 ? dark : green, { p: [0, 0.6 - i * 0.05 + i * i * 0.016, -0.42 - i * 0.15], f: GLOSS }, 16);
  // Plates down the spine and along the tail.
  const spine: [number, number, number][] = [[1.52, -0.22, 0.19], [1.26, -0.49, 0.23], [0.96, -0.62, 0.2], [0.79, -0.86, 0.15], [0.66, -1.1, 0.12]];
  spine.forEach(([y, z, r], i) => body.add(new THREE.ConeGeometry(r, r * 1.7, 4), P.yellow, { p: [0, y, z], r: [-0.95 + i * 0.12, 0, 0], s: [0.32, 1, 1], f: GLOSS }));
  for (const s of [-1, 1]) {
    body.ball(0.28, green, { p: [s * 0.33, 0.52, -0.02], s: [0.76, 1.15, 1.05], f: GLOSS }, 18)
      .puck(0.1, 0.05, P.brass, { p: [s * 0.55, 0.56, -0.02], r: [0, 0, Math.PI / 2], f: METAL }, 14)
      .cyl(0.12, 0.13, 0.24, dark, { p: [s * 0.33, 0.2, 0], f: GLOSS }, 14)
      .box(0.31, 0.15, 0.5, green, { p: [s * 0.33, 0.08, 0.12], f: GLOSS }, 0.07);
    for (const o of [-0.1, 0, 0.1]) body.cone(0.042, 0.13, bone, { p: [s * 0.33 + o, 0.06, 0.41], r: [Math.PI / 2, 0, 0], f: SATIN }, 8);
    // Very small arms.
    body.pill(0.07, 0.17, green, { p: [s * 0.4, 1.02, 0.4], r: [1.05, 0, s * 0.25], f: GLOSS })
      .ball(0.075, dark, { p: [s * 0.37, 0.98, 0.53], f: GLOSS }, 10);
    for (const o of [-0.03, 0.03]) body.cone(0.022, 0.08, bone, { p: [s * 0.37 + o, 0.94, 0.59], r: [2.1, 0, 0], f: SATIN }, 6);
  }
  body.ring(0.36, 0.075, 0xd0423a, { p: [0, 1.24, 0.11], r: [Math.PI / 2 + 0.22, 0, 0], f: CLOTH }, 26)
    .plate([[-0.27, 0.05], [0.27, 0.05], [0.02, -0.34], [-0.02, -0.34]], 0.03, 0xd0423a, { p: [0, 1.17, 0.5], r: [-0.18, 0, 0], f: CLOTH }, 0.02)
    .ball(0.09, 0xd0423a, { p: [0.05, 1.27, -0.27], f: CLOTH }, 10);
  // The head is the weapon. It pivots at the neck.
  const head = new Toy()
    .ball(0.44, green, { p: [0, 0.32, 0.08], s: [1, 0.92, 1], f: GLOSS }, 26)
    .box(0.62, 0.36, 0.66, green, { p: [0, 0.27, 0.5], f: GLOSS }, 0.16, 4)
    .box(0.54, 0.1, 0.6, 0x7d2430, { p: [0, 0.07, 0.42], r: [0.12, 0, 0], f: MATTE }, 0.04)
    .box(0.56, 0.14, 0.64, dark, { p: [0, -0.04, 0.4], r: [0.16, 0, 0], f: GLOSS }, 0.06, 3)
    .box(0.24, 0.05, 0.4, 0xe88a8a, { p: [0, 0.06, 0.44], r: [0.14, 0, 0], f: SATIN }, 0.02);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) head.cone(0.045, 0.12, bone, { p: [s * 0.27, 0.08, 0.3 + i * 0.12], r: [Math.PI, 0, 0], f: GLOSS }, 8);
    for (let i = 0; i < 4; i++) head.cone(0.035, 0.09, bone, { p: [s * 0.24, 0.06 - i * 0.012, 0.34 + i * 0.11], f: GLOSS }, 8);
    head.ball(0.035, dark, { p: [s * 0.12, 0.38, 0.81], f: MATTE }, 8)
      .ball(0.15, bone, { p: [s * 0.24, 0.55, 0.3], f: GLOSS }, 16)
      .ball(0.085, 0x1d1b26, { p: [s * 0.27, 0.57, 0.4], f: GLOSS }, 14)
      .ball(0.03, 0xffffff, { p: [s * 0.27 + 0.03, 0.61, 0.47], f: GLOW }, 8)
      .box(0.24, 0.07, 0.17, dark, { p: [s * 0.25, 0.7, 0.33], r: [0.15, 0, s * -0.3], f: GLOSS }, 0.03);
  }
  for (const x of [-0.16, 0, 0.16]) head.cone(0.045, 0.12, bone, { p: [x, 0.08, 0.8], r: [Math.PI, 0, 0], f: GLOSS }, 8);
  head.add(new THREE.ConeGeometry(0.2, 0.34, 4), P.yellow, { p: [0, 0.78, -0.12], r: [-0.55, 0, 0], s: [0.32, 1, 1], f: GLOSS });
  const key = new Toy().cyl(0.045, 0.045, 0.42, P.steel, { p: [0, -0.08, 0], f: METAL }, 10);
  for (const s of [-1, 1]) key.ring(0.15, 0.045, P.brass, { p: [s * 0.18, 0.2, 0], f: METAL }, 18);
  return assemble(body, head, [0, 1.36, 0.12], 'bite', { toy: key, p: [0, 1.42, -0.5] });
}

/** A hat brim folded up on three sides, from a flat ring. Drawn on both faces. */
function tricorn(inner: number, outer: number): THREE.BufferGeometry {
  const [N, K] = [48, 4];
  const at = (i: number, k: number): THREE.Vector3 => {
    const a = (i / N) * Math.PI * 2;
    // One corner points straight ahead.
    const fold = 0.5 - 0.5 * Math.cos(a * 3);
    const q = k / K;
    const r = inner + (outer - inner) * q * (1 - fold * 0.5);
    return new THREE.Vector3(Math.sin(a) * r, q * q * fold * 0.42 + q * 0.04, Math.cos(a) * r);
  };
  const pos: number[] = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) {
    const [a, b, c, d] = [at(i, k), at(i + 1, k), at(i, k + 1), at(i + 1, k + 1)];
    for (const p of [a, c, b, b, c, d]) pos.push(p.x, p.y, p.z);
    for (const p of [a, b, c, b, d, c]) pos.push(p.x, p.y - 0.035, p.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** A pirate with a peg leg, a hook and a blunderbuss, and a parrot who sees everything. */
function pip(): HeroModel {
  const [coat, felt, beard, skin, gold] = [0x7a2234, 0x33241f, 0xc65f22, 0xd9a06c, P.brass];
  const body = new Toy()
    // One boot, one peg.
    .box(0.29, 0.08, 0.46, 0x2a1c14, { p: [0.2, 0.04, 0.06], f: MATTE }, 0.035).box(0.26, 0.17, 0.42, LEATHER, { p: [0.2, 0.15, 0.06], f: SATIN }, 0.08)
    .turn([[0, 0], [0.13, 0], [0.17, 0.16], [0.19, 0.18], [0.18, 0.24], [0, 0.24]], LEATHER, { p: [0.2, 0.17, -0.02], f: SATIN }, 16)
    .turn([[0, 0], [0.07, 0], [0.075, 0.04], [0.055, 0.08], [0.09, 0.26], [0.13, 0.3], [0.13, 0.36], [0, 0.36]], 0xb98b57, { p: [-0.2, 0, 0], f: PAINT }, 14)
    .turn([[0, 0.24], [0.4, 0.24], [0.43, 0.3], [0.4, 0.42], [0, 0.44]], 0x2c3350, { f: CLOTH }, 26);
  // Striped jersey.
  for (let i = 0; i < 5; i++) {
    const r = (h: number): number => 0.405 - Math.max(0, h - 0.62) * 0.34;
    const [a, b] = [0.42 + i * 0.095, 0.42 + (i + 1) * 0.095];
    body.turn([[0.2, a], [r(a), a], [r(b), b], [0.2, b]], i % 2 ? 0xf3ead8 : 0xc23d36, { f: CLOTH }, 26);
  }
  // The coat hangs open at the front, so it is most of a tube.
  const tail = (r0: number, y0: number, r1: number, y1: number, gap: number, color: number): void => {
    const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 28, 1, true, gap, Math.PI * 2 - gap * 2);
    body.add(g, color, { p: [0, (y0 + y1) / 2, 0], f: CLOTH });
  };
  tail(0.56, 0.16, 0.455, 0.56, 0.85, coat);
  tail(0.455, 0.56, 0.36, 0.92, 0.6, coat);
  body.turn([[0.36, 0.4], [0.47, 0.4], [0.475, 0.43], [0.465, 0.5], [0.36, 0.5]], 0x2b1c14, { f: SATIN }, 26)
    .box(0.22, 0.18, 0.05, gold, { p: [0, 0.45, 0.46], f: METAL }, 0.03).box(0.12, 0.09, 0.06, 0x2b1c14, { p: [0, 0.45, 0.47], f: SATIN }, 0.02)
    .ball(0.52, skin, { p: [0, 1.28, 0.04], f: SATIN }, 24)
    .ball(0.085, 0xc98552, { p: [0, 1.17, 0.56], f: SATIN }, 12)
    // Eye patch, on the side away from the parrot, and its strap.
    .ball(0.13, 0x1b1716, { p: [-0.19, 1.25, 0.49], s: [1, 1.1, 0.42], f: SATIN }, 14)
    .ring(0.525, 0.017, 0x1b1716, { p: [0, 1.32, 0.03], r: [Math.PI / 2 - 0.12, 0.34, 0], f: SATIN }, 34)
    .ball(0.085, 0x1d1b26, { p: [0.19, 1.24, 0.53], s: [1, 1.35, 0.6], f: GLOSS }, 14).ball(0.029, 0xffffff, { p: [0.215, 1.28, 0.575], f: GLOW }, 8)
    .box(0.2, 0.045, 0.06, beard, { p: [0.2, 1.41, 0.52], r: [0, 0, -0.16], f: CLOTH }, 0.02)
    // The hat: crown, folded brim, braid and badge.
    .turn([[0.5, 0], [0.53, 0.02], [0.5, 0.2], [0.36, 0.42], [0.16, 0.5], [0, 0.51]], felt, { p: [0, 1.48, 0], f: CLOTH }, 28)
    .turn([[0.525, 0.02], [0.55, 0.03], [0.54, 0.1], [0.515, 0.11]], gold, { p: [0, 1.48, 0], f: METAL }, 28)
    .add(tricorn(0.5, 1.02), felt, { p: [0, 1.48, 0], f: CLOTH });
  body.around(3, (a) => body.ball(0.055, gold, { p: [Math.sin(a) * 1.0, 1.51, Math.cos(a) * 1.0], f: METAL }, 10));
  for (const s of [-1, 1]) {
    // Skull and crossbones, on the fold each side of the front.
    const [bx, bz] = [Math.sin(s * 1.047) * 0.74, Math.cos(s * 1.047) * 0.74];
    body.ball(0.085, 0xf6efe0, { p: [bx, 1.8, bz], s: [1, 0.95, 0.7], r: [0, s * 1.047, 0], f: SATIN }, 12);
    for (const d of [-1, 1]) body.cyl(0.018, 0.018, 0.26, 0xf6efe0, { p: [bx, 1.73, bz], r: [0, s * 1.047, d * 1.05], f: SATIN }, 6);
  }
  // Beard: a mass of curls and two braids.
  for (let i = 0; i < 15; i++) {
    const [u, row] = [((i % 5) - 2) / 2, Math.floor(i / 5)];
    body.ball(0.135 - row * 0.012, i % 2 ? beard : 0xb4531b, { p: [u * (0.4 - row * 0.09), 1.07 - row * 0.12 + u * u * 0.12, 0.42 + row * 0.04 - u * u * 0.16], f: CLOTH }, 10);
  }
  for (const s of [-1, 1]) {
    body.ball(0.12, 0xb4531b, { p: [s * 0.12, 1.12, 0.55], r: [0, 0, s * 0.4], s: [1.5, 0.62, 0.8], f: CLOTH }, 12);
    for (let i = 0; i < 3; i++) body.ball(0.062 - i * 0.008, beard, { p: [s * 0.1, 0.76 - i * 0.075, 0.52], f: CLOTH }, 8);
    body.ball(0.04, gold, { p: [s * 0.1, 0.55, 0.52], f: METAL }, 8)
      .ball(0.17, coat, { p: [s * 0.4, 0.78, 0.02], f: CLOTH }, 14);
    for (let i = 0; i < 3; i++) body.ball(0.034, gold, { p: [s * (0.27 + i * 0.045), 0.84 - i * 0.14, 0.31 + i * 0.03], f: METAL }, 8);
  }
  // Left arm, cuff and hook.
  body.pill(0.1, 0.2, coat, { p: [0.53, 0.62, 0.1], r: [0.6, 0, 0.35], f: CLOTH }).cyl(0.13, 0.12, 0.12, gold, { p: [0.59, 0.5, 0.22], r: [1.0, 0, 0.2], f: METAL }, 16)
    .add(new THREE.TorusGeometry(0.1, 0.028, 8, 16, 4.2), STEEL, { p: [0.61, 0.42, 0.38], r: [0, Math.PI / 2, 2.4], f: METAL });
  // The parrot.
  body.ball(0.13, 0x2f9e58, { p: [0.5, 1.06, -0.04], r: [-0.25, 0, 0], s: [0.9, 1.35, 1], f: SATIN }, 14)
    .ball(0.1, 0xe0483c, { p: [0.5, 1.26, 0.02], f: SATIN }, 14).cone(0.045, 0.11, 0xf6c044, { p: [0.5, 1.25, 0.13], r: [1.9, 0, 0], f: GLOSS }, 8)
    .box(0.09, 0.3, 0.04, 0x2f6fc4, { p: [0.5, 0.86, -0.17], r: [0.35, 0, 0], f: SATIN }, 0.02);
  for (const s of [-1, 1]) body.ball(0.024, 0x1d1b26, { p: [0.5 + s * 0.07, 1.29, 0.08], f: GLOSS }, 8).ball(0.1, 0xf0b429, { p: [0.5 + s * 0.11, 1.05, -0.06], s: [0.3, 1.1, 0.8], f: SATIN }, 10);
  const gun = new Toy()
    .ball(0.14, skin, { f: SATIN }, 14)
    .turn([[0.1, -0.2], [0.17, -0.18], [0.17, -0.08], [0.1, -0.05]], gold, { r: [0.5, 0, 0], f: METAL }, 14)
    .box(0.13, 0.17, 0.56, 0x8a5631, { p: [0, 0.03, -0.02], r: [-0.14, 0, 0], f: WOOD }, 0.05)
    .turn([[0, -0.05], [0.1, -0.05], [0.115, 0], [0.095, 0.05], [0.09, 0.4], [0.13, 0.56], [0.22, 0.68], [0.235, 0.7], [0.21, 0.72], [0.12, 0.6], [0.1, 0.52], [0, 0.5]], gold, { p: [0, 0.14, 0.08], r: [Math.PI / 2, 0, 0], f: METAL }, 24)
    .turn([[0, 0.51], [0.1, 0.51], [0.11, 0.53], [0, 0.53]], 0x15131a, { p: [0, 0.14, 0.09], r: [Math.PI / 2, 0, 0], f: MATTE }, 18)
    .ring(0.105, 0.02, STEEL, { p: [0, 0.14, 0.26], f: METAL }, 18).ring(0.105, 0.02, STEEL, { p: [0, 0.14, 0.42], f: METAL }, 18)
    .box(0.04, 0.12, 0.06, STEEL, { p: [0.06, 0.25, 0.06], r: [-0.5, 0, 0], f: METAL }, 0.015);
  return assemble(body, gun, [-0.56, 0.7, 0.18], 'recoil');
}

/** An astronaut in a launch suit, with a rocket pack and a ray gun off the cover of an old comic. */
function cosmo(): HeroModel {
  const [suit, white, skin, teal] = [0xf0752b, 0xf3f1ea, 0x8f5a3a, 0x2fa8a0];
  const body = boots(new Toy(), 0xe8e4da)
    .turn([[0, 0.24], [0.42, 0.24], [0.45, 0.3], [0.41, 0.48], [0.4, 0.7], [0.32, 0.88], [0, 0.9]], suit, { f: CLOTH }, 26)
    .turn([[0.36, 0.38], [0.45, 0.38], [0.46, 0.41], [0.45, 0.47], [0.36, 0.48]], white, { f: SATIN }, 26)
    .turn([[0.3, 0.84], [0.4, 0.84], [0.43, 0.88], [0.43, 0.94], [0.39, 0.98], [0.3, 0.98]], STEEL, { f: METAL }, 30)
    // Controls on the chest.
    .box(0.36, 0.24, 0.1, white, { p: [0, 0.68, 0.39], r: [-0.12, 0, 0], f: GLOSS }, 0.04)
    .ball(0.035, 0xff5a4a, { p: [-0.1, 0.72, 0.45], f: GLOW }, 8).ball(0.035, 0xffd34d, { p: [0, 0.72, 0.45], f: GLOW }, 8).ball(0.035, 0x6ff3ff, { p: [0.1, 0.72, 0.45], f: GLOW }, 8)
    .box(0.24, 0.035, 0.03, 0x4a5260, { p: [0, 0.64, 0.45], f: MATTE }, 0.01)
    // The face looks out of an open helmet.
    .ball(0.47, skin, { p: [0, 1.36, 0.08], f: SATIN }, 26)
    .ball(0.07, 0x7d4a2e, { p: [0, 1.26, 0.55], f: SATIN }, 12)
    .ball(0.61, white, { p: [0, 1.4, -0.14], f: GLOSS }, 32)
    .ring(0.5, 0.125, white, { p: [0, 1.38, 0.19], f: GLOSS }, 36)
    .ring(0.43, 0.035, P.brass, { p: [0, 1.38, 0.3], f: METAL }, 34)
    // Visor, pushed up out of the way.
    .add(new THREE.SphereGeometry(0.66, 26, 10, 0, Math.PI * 2, 0, 0.95), 0xe9ae35, { p: [0, 1.42, -0.04], r: [0.5, 0, 0], f: [0.08, 0.95, 0, 0] })
    .box(0.13, 0.05, 0.9, suit, { p: [0, 2.05, -0.2], r: [-0.18, 0, 0], f: GLOSS }, 0.02)
    // Rocket pack.
    .box(0.56, 0.56, 0.26, white, { p: [0, 0.74, -0.46], f: GLOSS }, 0.09, 3);
  for (let i = 0; i < 9; i++) body.ball(0.1, 0x2a1a14, { p: [-0.32 + i * 0.08, 1.7 - Math.abs(i - 4) * 0.035, 0.38 - Math.abs(i - 4) * 0.02], f: CLOTH }, 9);
  for (const s of [-1, 1]) {
    body.turn([[0, -0.32], [0.1, -0.32], [0.16, -0.24], [0.16, 0.2], [0.1, 0.36], [0, 0.42]], teal, { p: [s * 0.2, 0.78, -0.62], f: GLOSS }, 18)
      .turn([[0.06, 0.1], [0.15, -0.04], [0.13, -0.05], [0.05, 0.06]], P.brass, { p: [s * 0.2, 0.42, -0.62], f: METAL }, 16)
      .puck(0.15, 0.12, teal, { p: [s * 0.62, 1.4, -0.08], r: [0, 0, Math.PI / 2], f: GLOSS }, 20)
      .ball(0.17, suit, { p: [s * 0.4, 0.78, 0.02], f: CLOTH }, 14);
  }
  body.pill(0.1, 0.16, suit, { p: [0.52, 0.64, 0.1], r: [0.5, 0, 0.35], f: CLOTH }).ball(0.13, white, { p: [0.57, 0.52, 0.2], f: SATIN }, 14);
  eyes(body, 1.36, 0.5, 0.17, 0.075);
  const gun = new Toy()
    .ball(0.14, white, { f: SATIN }, 14)
    .box(0.09, 0.24, 0.12, 0x3a3f4c, { p: [0, -0.02, 0.02], r: [0.3, 0, 0], f: SATIN }, 0.03)
    .turn([[0, -0.16], [0.09, -0.14], [0.16, 0], [0.17, 0.14], [0.12, 0.28], [0.06, 0.34], [0.05, 0.58], [0, 0.58]], teal, { p: [0, 0.15, 0.1], r: [Math.PI / 2, 0, 0], f: GLOSS }, 22)
    .add(new THREE.ConeGeometry(0.15, 0.26, 4), suit, { p: [0, 0.34, 0.02], r: [-0.7, 0, 0], s: [0.22, 1, 1], f: GLOSS });
  for (const [z, r] of [[0.46, 0.12], [0.55, 0.1], [0.64, 0.08]]) gun.ring(r, 0.018, P.brass, { p: [0, 0.15, z], f: METAL }, 18);
  gun.ball(0.075, 0xff7fdc, { p: [0, 0.15, 0.72], f: GLOW }, 14);
  const radar = new Toy().cyl(0.02, 0.02, 0.22, STEEL, { p: [0, -0.1, 0], f: METAL }, 8)
    .turn([[0, 0], [0.05, 0.005], [0.12, 0.05], [0.14, 0.085], [0.11, 0.05], [0, 0.02]], white, { p: [0, 0.03, 0], r: [1.1, 0, 0], f: GLOSS }, 18).ball(0.03, 0xff5a4a, { p: [0, 0.06, 0.1], f: GLOW }, 8);
  return assemble(body, gun, [-0.58, 0.7, 0.16], 'recoil', { toy: radar, p: [0.34, 2.06, -0.2] });
}

/** A five-pointed star made of gems, facing out from the middle of the model. */
function star(t: Toy, r: number, color: number, [x, y, z]: [number, number, number], yaw: number, f: Finish): Toy {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566;
    t.gem(r, color, { p: [x - Math.sin(a) * r * 0.7 * Math.cos(yaw), y + Math.cos(a) * r * 0.7, z + Math.sin(a) * r * 0.7 * Math.sin(yaw)], r: [0, yaw, a], s: [0.5, 1.15, 0.45], f });
  }
  return t;
}
/** A stage magician out of a magic set, with somebody living in his hat. */
function presto(): HeroModel {
  const [coat, lining, waist, skin, hair, white] = [0x43307a, 0xc23d36, 0xe0a83a, 0xd59a6a, 0x231a24, 0xf7f2e8];
  const body = boots(new Toy(), 0x241d2e)
    .turn([[0, 0.24], [0.38, 0.24], [0.41, 0.3], [0.4, 0.44], [0, 0.46]], 0x2a2438, { f: CLOTH }, 26)
    .turn([[0, 0.4], [0.415, 0.4], [0.425, 0.46], [0.4, 0.66], [0.31, 0.9], [0, 0.92]], waist, { f: CLOTH }, 26)
    .plate([[-0.13, 0.17], [0.13, 0.17], [0.02, -0.16], [-0.02, -0.16]], 0.04, white, { p: [0, 0.74, 0.35], r: [-0.3, 0, 0], f: CLOTH }, 0.015)
    .ball(0.055, lining, { p: [0, 0.88, 0.42], f: CLOTH }, 10);
  for (const s of [-1, 1]) body.cone(0.1, 0.19, lining, { p: [s * 0.11, 0.88, 0.41], r: [0, 0, s * Math.PI / 2], f: CLOTH }, 12);
  for (let i = 0; i < 2; i++) body.ball(0.03, P.brass, { p: [0, 0.56 - i * 0.1, 0.42], f: METAL }, 8);
  // Tailcoat and cape: open shells, each with an inside of its own.
  const shell = (outline: [number, number][], gap: number, color: number, inside: number): void => {
    const cut = (o: [number, number][], c: number): void => { body.add(new THREE.LatheGeometry(o.map(([x, y]) => new THREE.Vector2(x, y)), 34, gap, Math.PI * 2 - gap * 2), c, { f: CLOTH }); };
    cut(outline, color);
    cut(outline.map(([x, y]): [number, number] => [x - 0.022, y]).reverse(), inside);
  };
  shell([[0.47, 0.3], [0.45, 0.5], [0.42, 0.68], [0.33, 0.92]], 0.5, coat, coat);
  shell([[0.74, 0.1], [0.68, 0.24], [0.6, 0.5], [0.5, 0.78], [0.38, 0.95]], 1.15, coat, lining);
  shell([[0.38, 0.92], [0.46, 1.02], [0.6, 1.24], [0.64, 1.36]], 1.35, coat, lining);
  body.around(9, (a, i) => { if (i > 1 && i < 8) star(body, 0.065, P.yellow, [Math.sin(a) * (0.7 - (i % 2) * 0.1), 0.26 + (i % 2) * 0.28, Math.cos(a) * (0.7 - (i % 2) * 0.1)], a, GLOSS); });
  body.ball(0.52, skin, { p: [0, 1.28, 0.05], f: SATIN }, 24)
    .ball(0.085, 0xc08152, { p: [0, 1.2, 0.57], f: SATIN }, 12);
  eyes(body, 1.27, 0.53, 0.19, 0.08);
  for (const s of [-1, 1]) {
    // Eyebrows that know something, sideburns, a waxed moustache.
    body.box(0.2, 0.05, 0.06, hair, { p: [s * 0.2, 1.46 + (s > 0 ? 0.03 : 0), 0.5], r: [0, 0, s * 0.3], f: CLOTH }, 0.02)
      .ball(0.12, hair, { p: [s * 0.47, 1.34, 0.12], s: [0.6, 1.5, 1.1], f: CLOTH }, 12)
      .ball(0.085, hair, { p: [s * 0.11, 1.1, 0.55], r: [0, 0, -s * 0.12], s: [1.7, 0.62, 0.7], f: CLOTH }, 12)
      .add(new THREE.TorusGeometry(0.085, 0.026, 8, 16, 4), hair, { p: [s * 0.29, 1.17, 0.5], r: [0, s * 0.5, s > 0 ? -2.1 : Math.PI + 2.1 - 4], f: CLOTH })
      .ball(0.17, coat, { p: [s * 0.4, 0.78, 0.02], f: CLOTH }, 14);
  }
  body.cone(0.075, 0.2, hair, { p: [0, 0.94, 0.5], r: [Math.PI + 0.15, 0, 0], f: CLOTH }, 12)
    // The hat is open on top.
    .turn([[0, 0], [0.52, 0], [0.82, 0.03], [0.86, 0.07], [0.82, 0.1], [0.5, 0.09], [0.47, 0.13], [0.465, 0.32], [0.53, 0.5], [0.54, 0.53], [0.5, 0.54], [0.43, 0.3], [0, 0.28]], 0x2a2140, { p: [0, 1.57, -0.02], r: [-0.06, 0, 0], f: CLOTH }, 34)
    .turn([[0.44, 0.1], [0.5, 0.11], [0.485, 0.24], [0.44, 0.25]], lining, { p: [0, 1.57, -0.02], r: [-0.06, 0, 0], f: SATIN }, 34)
    .box(0.17, 0.17, 0.05, P.brass, { p: [0, 1.77, 0.47], r: [-0.06, 0, 0], f: METAL }, 0.03).box(0.09, 0.09, 0.06, lining, { p: [0, 1.77, 0.475], r: [-0.06, 0, 0], f: SATIN }, 0.02);
  // Left arm, with a fan of cards.
  body.pill(0.1, 0.2, coat, { p: [0.53, 0.62, 0.12], r: [0.6, 0, 0.35], f: CLOTH }).cyl(0.13, 0.12, 0.08, white, { p: [0.59, 0.51, 0.24], r: [1, 0, 0.2], f: CLOTH }, 16)
    .ball(0.135, white, { p: [0.61, 0.46, 0.34], f: SATIN }, 14);
  for (let i = 0; i < 4; i++) {
    const a = (1.5 - i) * 0.34;
    const [cx, cy] = [0.62 - Math.sin(a) * 0.3, 0.48 + Math.cos(a) * 0.3];
    body.box(0.25, 0.36, 0.02, white, { p: [cx, cy, 0.44 + i * 0.018], r: [0, 0, a], f: GLOSS }, 0.008)
      .gem(0.06, i % 2 ? hair : 0xd9483f, { p: [cx, cy, 0.455 + i * 0.018], r: [0, 0, a], s: [1, 1.35, 0.2], f: GLOSS });
  }
  const wand = new Toy()
    .ball(0.14, white, { f: SATIN }, 14)
    .turn([[0.1, -0.22], [0.16, -0.2], [0.15, -0.1], [0.1, -0.06]], white, { r: [0.5, 0, 0], f: CLOTH }, 14)
    .cyl(0.035, 0.04, 0.86, 0x1d1826, { p: [0, 0.3, 0], f: GLOSS }, 12)
    .cyl(0.042, 0.042, 0.15, white, { p: [0, 0.76, 0], f: GLOSS }, 12).cyl(0.046, 0.046, 0.13, white, { p: [0, -0.14, 0], f: GLOSS }, 12);
  star(wand, 0.1, 0xffe07a, [0, 0.95, 0], 0, GLOW);
  return assemble(body, wand, [-0.64, 0.7, 0.2], 'swing', { toy: rabbitHead(new Toy(), 0, 0.74), p: [0, 1.88, -0.04] });
}

function assemble(body: Toy, weapon: Toy, at: [number, number, number], pose: Pose, spin: { toy: Toy; p: [number, number, number] } | null = null): HeroModel {
  const group = new THREE.Group();
  const b = body.mesh();
  const w = weapon.mesh();
  w.position.set(...at);
  w.receiveShadow = pose === 'bite'; // the rest are too thin: their own shadow would leave teeth along the edge
  b.add(w);
  let spinner: THREE.Mesh | null = null;
  if (spin) {
    spinner = spin.toy.mesh();
    spinner.position.set(...spin.p);
    b.add(spinner);
  }
  group.add(b);
  return { group, body: b, weapon: w, spinner, perch: spin?.p[1] ?? 0, pose, rest: w.position.clone() };
}

const BUILD: Record<HeroId, () => HeroModel> = { captain, snowbot, sparky, rex, pip, cosmo, presto };
const cache = new Map<HeroId, HeroModel>();
export function heroModel(id: HeroId): HeroModel {
  let model = cache.get(id);
  if (!model) cache.set(id, (model = BUILD[id]()));
  return model;
}
