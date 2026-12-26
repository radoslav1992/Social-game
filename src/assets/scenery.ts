import * as THREE from 'three';
import { CLOTH, GLOSS, GLOW, MATTE, METAL, PAINT, SATIN, STONE, Toy, WOOD, type Finish } from './Toy';
import { PALETTE as P } from '../game/config';
import { PHONE } from '../game/device';

type Rnd = () => number;
/** One cross-strip of the route, `d` along it from the gate. */
export interface Row { x: number; z: number; yaw: number; d: number }
export interface Rail { long: number; short: number; finish: Finish;
  /** Two fat rings of vinyl instead of a wooden tray. */
  blown?: boolean }
const LEAF: Finish = [0.9, 0, 0, 0];
/** Phones get fewer, larger leaves. */
const LUSH = PHONE ? 0.55 : 1;
const GREENS = [0x4f7a2e, 0x5f8c36, 0x74993c, 0x416b34];

/** Collects loose triangles that carry their own shading. */
class Scraps {
  private pos: number[] = [];
  private nor: number[] = [];
  private tone: number[] = [];
  tri(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, tones: [number, number, number]): void {
    for (const p of [a, b, d]) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); }
    this.tone.push(...tones);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('shade', new THREE.Float32BufferAttribute(this.tone, 1));
    return g;
  }
}

/** A ball of clump foliage, as sold for model railways: a dark core under loose leaves. */
function foliage(r: number, rnd: Rnd): THREE.BufferGeometry {
  const s = new Scraps();
  const [n, u, w, at] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const count = Math.round((70 + r * 330) * LUSH);
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const a = i * 2.39996;
    const h = Math.sqrt(1 - y * y);
    n.set(Math.cos(a) * h, y, Math.sin(a) * h);
    const depth = 0.8 + rnd() * 0.32;
    at.copy(n).multiplyScalar(r * depth);
    u.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize();
    w.copy(n).cross(u).addScaledVector(n, (rnd() - 0.5) * 1.6).normalize();
    const size = (0.058 + rnd() * 0.036) / Math.sqrt(LUSH);
    // Lit from above and dark toward the middle, which reads as depth.
    const tone = (0.5 + 0.55 * (y * 0.5 + 0.5) + (depth - 0.94) * 2) * (0.72 + rnd() * 0.6);
    const p = [[0, -1.5], [0.72, 0], [0, 1.5], [-0.72, 0]].map(([x, z]) => at.clone().addScaledVector(u, x * size).addScaledVector(w, z * size));
    // Wind each leaf so that its front faces outward.
    if (u.clone().cross(w).dot(n) < 0) p.reverse();
    s.tri(p[0], p[1], p[2], n, [tone * 0.7, tone, tone * 1.2]);
    s.tri(p[0], p[2], p[3], n, [tone * 0.7, tone * 1.2, tone]);
  }
  return s.geometry();
}
function clump(t: Toy, x: number, y: number, z: number, r: number, color: number, rnd: Rnd): void {
  t.add(new THREE.IcosahedronGeometry(r * 0.86, 1), new THREE.Color(color).multiplyScalar(0.5).getHex(), { p: [x, y, z], f: LEAF })
    .add(foliage(r, rnd), color, { p: [x, y, z], f: LEAF });
}

/** A round-headed tree on a short trunk. */
export function tree(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const tint = GREENS[Math.floor(rnd() * GREENS.length)];
  t.turn([[0, 0], [0.17 * k, 0], [0.09 * k, 0.12 * k], [0.07 * k, 0.55 * k], [0, 0.6 * k]], 0x6e4a2e, { p: [x, 0, z], f: WOOD }, 10);
  clump(t, x, 0.86 * k, z, 0.5 * k, tint, rnd);
  for (let i = 0; i < 3; i++) {
    const a = rnd() * 1.2 + i * 2.1;
    clump(t, x + Math.cos(a) * 0.36 * k, (0.62 + rnd() * 0.24) * k, z + Math.sin(a) * 0.36 * k, 0.32 * k, tint, rnd);
  }
}
/** A low shrub, sometimes with berries. */
export function shrub(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const tint = GREENS[Math.floor(rnd() * GREENS.length)];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + rnd();
    clump(t, x + Math.cos(a) * 0.26 * k, 0.24 * k, z + Math.sin(a) * 0.26 * k, (0.3 + rnd() * 0.1) * k, tint, rnd);
  }
  if (rnd() > 0.5) for (let i = 0; i < 9; i++) {
    const a = rnd() * 6.28;
    t.ball(0.05, 0xd23c36, { p: [x + Math.cos(a) * 0.42 * k, (0.24 + rnd() * 0.32) * k, z + Math.sin(a) * 0.42 * k], f: GLOSS }, 7);
  }
}
/** Tufts of static grass, all in one geometry. */
export function grass(spots: { x: number; z: number }[], rnd: Rnd): THREE.BufferGeometry {
  const s = new Scraps();
  const [a, b, tip, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const p of spots) {
    const [tall, tone] = [0.12 + rnd() * 0.13, 0.85 + rnd() * 0.45];
    for (let i = 0; i < 11; i++) {
      const turn = rnd() * 6.283;
      const out = rnd() * 0.11;
      const [cx, cz] = [Math.cos(turn), Math.sin(turn)];
      const w = 0.022;
      a.set(p.x + cx * out - cz * w, 0, p.z + cz * out + cx * w);
      b.set(p.x + cx * out + cz * w, 0, p.z + cz * out - cx * w);
      const lean = 0.05 + rnd() * 0.13;
      tip.set(p.x + cx * (out + lean), tall * (0.7 + rnd() * 0.5), p.z + cz * (out + lean));
      // Lit like the ground they grow from, and drawn on both sides.
      n.set(cx * 0.35, 1, cz * 0.35).normalize();
      s.tri(a, b, tip, n, [tone * 0.72, tone * 0.72, tone * 1.35]);
      s.tri(b, a, tip, n, [tone * 0.72, tone * 0.72, tone * 1.35]);
    }
  }
  return s.geometry();
}

/** The walnut table and the things left lying on it, well clear of the board. */
export function tabletop(y: number): Toy {
  const t = new Toy();
  const tones = [0x6d4427, 0x7a4d2d, 0x643d22, 0x744829, 0x6a4125, 0x7d5130];
  for (let i = 0; i < 17; i++) t.box(120, 1, 4.95, tones[(i * 5) % 6], { p: [(i % 3) * 7 - 7, y - 0.5, -32 + i * 5], f: [0.42, 0, 0, 1] }, 0.05, 1);

  const cube = (x: number, up: number, z: number, yaw: number, color: number, s = 1.9): void => {
    t.box(s, s, s, 0xd9a86c, { p: [x, y + up + s / 2, z], r: [0, yaw, 0], f: WOOD }, 0.12);
    t.around(4, (a) => t.box(s * 0.78, s * 0.78, 0.08, color, { p: [x + Math.sin(a + yaw) * s * 0.5, y + up + s / 2, z + Math.cos(a + yaw) * s * 0.5], r: [0, a + yaw, 0], f: PAINT }, 0.03)
      .box(s * 0.44, s * 0.44, 0.1, P.cream, { p: [x + Math.sin(a + yaw) * s * 0.51, y + up + s / 2, z + Math.cos(a + yaw) * s * 0.51], r: [0, a + yaw, 0], f: PAINT }, 0.03));
  };
  cube(-11.5, 0, -13.6, 0.3, P.red);
  cube(-9.2, 0, -14.2, -0.2, P.blue);
  cube(-10.4, 1.9, -13.9, 0.1, P.yellow);
  cube(-18.6, 0, 4.4, 0.5, P.green);
  cube(17.6, 0, -11.4, 0.7, 0x8d5fd3);

  // A tin mug of pencils.
  t.turn([[0, 0], [1.5, 0], [1.55, 0.08], [1.5, 0.16], [1.5, 2.9], [1.58, 3], [1.5, 3.08], [1.4, 3], [1.4, 0.3], [0, 0.3]], 0xdfe3e6, { p: [-1.5, y, -15], f: METAL }, 34)
    .turn([[1.505, 0.9], [1.52, 0.9], [1.52, 2.1], [1.505, 2.1]], P.red, { p: [-1.5, y, -15], f: PAINT }, 34);
  const pencil = (p: [number, number, number], r: [number, number, number], color: number): void => {
    const o = new THREE.Object3D();
    o.position.set(...p);
    o.rotation.set(...r);
    const at = (h: number): [number, number, number] => new THREE.Vector3(0, h, 0).applyEuler(o.rotation).add(o.position).toArray() as [number, number, number];
    t.add(new THREE.CylinderGeometry(0.2, 0.2, 4.6, 6), color, { p: at(0), r, f: PAINT })
      .cone(0.2, 0.55, 0xe4bd8a, { p: at(2.57), r, f: WOOD }, 6).cone(0.075, 0.21, color, { p: at(2.75), r, f: MATTE }, 6)
      .cyl(0.21, 0.21, 0.35, P.steel, { p: at(-2.45), r, f: METAL }, 12).cyl(0.19, 0.19, 0.3, 0xe08a8a, { p: at(-2.75), r, f: SATIN }, 12);
  };
  [P.yellow, P.blue, P.green, P.red].forEach((col, i) => pencil([-1.5 + Math.cos(i * 1.7) * 0.75, y + 3.1, -15 + Math.sin(i * 1.7) * 0.75], [Math.sin(i * 1.7) * 0.2, i, -Math.cos(i * 1.7) * 0.2], col));
  pencil([18.4, y + 0.18, 3.2], [Math.PI / 2, 0, 0.16], P.red);
  pencil([19.3, y + 0.18, 2.4], [Math.PI / 2, 0, -0.08], P.blue);
  pencil([-17.8, y + 0.18, -4], [Math.PI / 2, 0, 0.3], P.yellow);

  // A rubber ball and a spinning top.
  t.ball(1.7, P.blue, { p: [6.6, y + 1.7, -14.6], f: SATIN }, 34)
    .turn([[1.66, -0.28], [1.72, -0.24], [1.72, 0.24], [1.66, 0.28]], P.cream, { p: [6.6, y + 1.7, -14.6], r: [0.5, 0, 0.4], f: SATIN }, 40)
    .turn([[0, 0], [0.06, 0.05], [0.12, 0.5], [0.95, 1.15], [1.1, 1.35], [1.0, 1.55], [0.3, 1.8], [0.1, 1.9], [0.09, 2.5], [0.14, 2.6], [0, 2.68]], P.red, { p: [12.4, y + 0.06, -13.2], r: [0, 0, 0.42], f: PAINT }, 30)
    .turn([[1.0, 1.24], [1.115, 1.33], [1.09, 1.42], [1.0, 1.5]], P.yellow, { p: [12.4, y + 0.06, -13.2], r: [0, 0, 0.42], f: PAINT }, 30);
  return t;
}
/** Where the table's loose things press against it, as [x, z, radius]. */
export const TABLE_SHADE: [number, number, number][] = [
  [-10.3, -13.8, 3.4], [-18.6, 4.4, 1.9], [17.6, -11.4, 1.9], [-1.5, -15, 2.4], [6.6, -14.6, 1.6], [12.4, -13.2, 1.1],
  [18.4, 3.2, 0.9], [18.4, 1.6, 0.7], [18.4, 4.8, 0.7], [19.3, 2.4, 0.9], [-17.8, -4, 0.9],
];

export const OAK_RAIL: Rail = { long: P.oak, short: 0xa27144, finish: WOOD };
export const BLOWN_RAIL: Rail = { long: 0x2f7fd6, short: 0xf7f2e8, finish: GLOSS, blown: true };
export const paintedRail = (long: number, short: number): Rail => ({ long, short, finish: PAINT });
/** Two inflated rings stacked up, in panels of two colours with a welded seam between them. */
function tubes(t: Toy, w: number, d: number, rail: number, top: number, bottom: number, a: number, b: number): void {
  const VINYL: Finish = [0.13, 0, 0, 0];
  const [r, bend] = [0.5, 1];
  const [cx, cz] = [w + rail / 2, d + rail / 2];
  [bottom + r, top - r].forEach((y, layer) => {
    let n = layer;
    const seam = (x: number, z: number, yaw: number): void => { t.add(new THREE.TorusGeometry(r * 0.992, 0.022, 4, 22), 0xdfe8ee, { p: [x, y, z], r: [0, yaw, 0], f: VINYL }); };
    for (const s of [-1, 1]) {
      for (const [half, along] of [[cx - bend, true], [cz - bend, false]] as const) {
        const parts = Math.round(half / 1.5);
        const len = (half * 2) / parts;
        for (let i = 0; i < parts; i++) {
          const q = -half + len * (i + 0.5);
          t.add(new THREE.CylinderGeometry(r, r, len, 26, 1, true), n++ % 2 ? a : b, { p: along ? [q, y, s * cz] : [s * cx, y, q], r: along ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], f: VINYL });
          seam(along ? q - len / 2 : s * cx, along ? s * cz : q - len / 2, along ? Math.PI / 2 : 0);
        }
        seam(along ? half : s * cx, along ? s * cz : half, along ? Math.PI / 2 : 0);
      }
      for (const e of [-1, 1]) t.add(new THREE.TorusGeometry(bend, r, 26, 12, Math.PI / 2).rotateX(Math.PI / 2).rotateY(-Math.atan2(e, s) + Math.PI / 4), layer ? a : b, { p: [s * (cx - bend), y, e * (cz - bend)], f: VINYL });
    }
    // The valve it was blown up through.
    t.cyl(0.1, 0.13, 0.14, 0xf7f2e8, { p: [w * (layer ? 0.42 : -0.5), y + r * 0.55, cz + r * 0.84], r: [1, 0, 0], f: GLOSS }, 14).cyl(0.075, 0.075, 0.1, P.red, { p: [w * (layer ? 0.42 : -0.5), y + r * 0.6, cz + r * 0.95], r: [1, 0, 0], f: GLOSS }, 12);
  });
}
/** The tray around the board: four rails with brass corners. */
export function frame(t: Toy, w: number, d: number, rail: number, top: number, bottom: number, { long, short, finish: f, blown }: Rail): void {
  if (blown) { tubes(t, w, d, rail, top + 0.04, bottom, long, short); return; }
  const h = top - bottom;
  const y = (top + bottom) / 2;
  for (const s of [-1, 1]) {
    t.box((w + rail) * 2, h, rail, long, { p: [0, y, s * (d + rail / 2)], f }, 0.1, 3)
      .box(rail, h - 0.02, d * 2, short, { p: [s * (w + rail / 2), y, 0], f }, 0.1, 3);
    for (const z of [-1, 1]) {
      const [cx, cz] = [s * (w + rail / 2), z * (d + rail / 2)];
      t.box(rail + 0.1, 0.05, rail + 0.1, P.brass, { p: [cx, top + 0.01, cz], f: METAL }, 0.02)
        .box(1.3, h * 0.62, 0.06, P.brass, { p: [s * (w + rail - 0.6), y + 0.1, z * (d + rail + 0.01)], f: METAL }, 0.03)
        .box(0.06, h * 0.62, 1.3, P.brass, { p: [s * (w + rail + 0.01), y + 0.1, z * (d + rail - 0.6)], f: METAL }, 0.03);
      for (const o of [-0.24, 0.24]) t.puck(0.09, 0.05, P.steel, { p: [cx + o * s, top + 0.045, cz - o * z], f: METAL }, 12);
    }
  }
}

/** Hand-cut paving across the route: rows of two or three stones with sand between. */
export function paving(t: Toy, rows: Row[], rnd: Rnd): void {
  const tones = [0xd8cab0, 0xcfbfa2, 0xe0d3ba, 0xc9bda8];
  rows.forEach((r, i) => {
    const cuts = i % 2 ? [0.5 + (rnd() - 0.5) * 0.16] : [0.32 + rnd() * 0.06, 0.65 + rnd() * 0.06];
    const edges = [0, ...cuts, 1];
    const W = 1.86;
    for (let k = 1; k < edges.length; k++) {
      const [a, b] = [(edges[k - 1] - 0.5) * W, (edges[k] - 0.5) * W];
      const mid = (a + b) / 2;
      t.box(b - a - 0.07, 0.16, 0.56 + rnd() * 0.05, tones[Math.floor(rnd() * 4)], {
        p: [r.x + Math.cos(r.yaw) * mid, 0.05 + rnd() * 0.022, r.z - Math.sin(r.yaw) * mid], r: [(rnd() - 0.5) * 0.03, r.yaw + (rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.03], f: STONE,
      }, 0.055, 1);
    }
  });
}
export function pebbles(t: Toy, spots: { x: number; z: number }[], rnd: Rnd, [pale, dark]: [number, number]): void {
  for (const p of spots) {
    const k = 0.05 + rnd() * 0.08;
    t.add(new THREE.IcosahedronGeometry(1, 0), rnd() > 0.5 ? pale : dark, { p: [p.x, k * 0.3, p.z], r: [rnd() * 6, rnd() * 6, 0], s: [k, k * 0.7, k * 1.1], f: STONE });
  }
}
export function flowers(t: Toy, spots: { x: number; z: number }[], rnd: Rnd): void {
  for (const p of spots) {
    const h = 0.14 + rnd() * 0.1;
    const col = [0xfaf5ea, 0xf2c53d, 0xe88aa8][Math.floor(rnd() * 3)];
    t.add(new THREE.CylinderGeometry(0.008, 0.01, h, 3), 0x5b8436, { p: [p.x, h / 2, p.z], f: MATTE });
    for (let i = 0; i < 5; i++) t.add(new THREE.OctahedronGeometry(0.034), col, { p: [p.x + Math.cos(i * 1.257) * 0.04, h, p.z + Math.sin(i * 1.257) * 0.04], s: [1, 0.4, 1], f: CLOTH });
    t.add(new THREE.OctahedronGeometry(0.026), 0xe0a020, { p: [p.x, h + 0.012, p.z], f: CLOTH });
  }
}

// ---- the sandpit ----
const SAND = 0xd9b67c;

/** Driftwood planks laid across the route, each held by a nail at either end. */
export function boardwalk(t: Toy, rows: Row[], rnd: Rnd): void {
  const tones = [0xb59b7c, 0xa88d6d, 0xc0a888, 0x9c8264, 0xb39670];
  for (const r of rows) {
    const yaw = r.yaw + (rnd() - 0.5) * 0.07;
    const [half, y] = [0.9 + rnd() * 0.08, 0.07 + rnd() * 0.02];
    t.box(half * 2, 0.12, 0.55, tones[Math.floor(rnd() * 5)], { p: [r.x, y, r.z], r: [0, yaw, (rnd() - 0.5) * 0.02], f: WOOD }, 0.03, 1);
    for (const s of [-1, 1]) t.puck(0.035, 0.03, 0x6d6a66, { p: [r.x + Math.cos(yaw) * (half - 0.14) * s, y + 0.065, r.z - Math.sin(yaw) * (half - 0.14) * s], f: METAL }, 7);
  }
}
/** A few bucket-shaped turrets, the tallest with a paper flag. */
export function sandcastle(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const turn = rnd() * 6;
  const turret = (tx: number, tz: number, r: number, h: number): void => {
    t.turn([[0, 0], [r * 1.2, 0], [r * 1.02, h * 0.06], [r * 0.84, h * 0.86], [r * 0.9, h * 0.88], [r * 0.88, h], [0, h]], SAND, { p: [tx, 0, tz], f: STONE }, 18);
    t.around(6, (a) => t.box(r * 0.36, h * 0.16, r * 0.24, SAND, { p: [tx + Math.sin(a) * r * 0.74, h * 1.06, tz + Math.cos(a) * r * 0.74], r: [0, a, 0], f: STONE }, 0.02));
  };
  const at = (a: number, d: number): [number, number] => [x + Math.cos(turn + a) * d * k, z + Math.sin(turn + a) * d * k];
  t.turn([[0, 0], [0.86 * k, 0], [0.7 * k, 0.1 * k], [0, 0.14 * k]], SAND, { p: [x, 0, z], f: STONE }, 20);
  turret(...at(0, 0.1), 0.34 * k, 0.86 * k);
  turret(...at(2.2, 0.5), 0.23 * k, 0.5 * k);
  turret(...at(4.3, 0.5), 0.23 * k, 0.42 * k);
  const [fx, fz] = at(0, 0.1);
  t.cyl(0.016, 0.016, 0.6 * k, 0xd8b98a, { p: [fx, 1.14 * k, fz], f: WOOD }, 6)
    .plate([[0, 0], [0.32, 0.1], [0, 0.2]], 0.01, [P.red, P.blue, P.yellow][Math.floor(rnd() * 3)], { p: [fx, 1.22 * k, fz], r: [0, turn, 0], f: CLOTH }, 0.004);
}
/** A toy palm: a ringed trunk with a lean, and cut-paper fronds. */
export function palm(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const [turn, lean] = [rnd() * 6.28, 0.16 + rnd() * 0.16];
  const [lx, lz] = [Math.cos(turn), Math.sin(turn)];
  const N = 7;
  const spine = (h: number): [number, number] => [x + lx * lean * h * h * k, z + lz * lean * h * h * k];
  for (let i = 0; i < N; i++) {
    const h = i / N;
    const r = (0.12 - h * 0.05) * k;
    const [px, pz] = spine(h);
    t.turn([[0, 0], [r * 0.82, 0], [r * 1.12, 0.17 * k], [0, 0.19 * k]], i % 2 ? 0x9a7148 : 0x8a6440, { p: [px, h * 1.2 * k, pz], r: [lz * lean * h * 1.4, 0, -lx * lean * h * 1.4], f: WOOD }, 9);
  }
  const [hx, hz] = spine(1);
  const top = 1.2 * k;
  const s = new Scraps();
  const n = new THREE.Vector3();
  const fronds = 8;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * 6.283 + rnd() * 0.4;
    const [cx, cz, long, up] = [Math.cos(a), Math.sin(a), (0.72 + rnd() * 0.2) * k, (0.2 + rnd() * 0.16) * k];
    const rib = (q: number, side: number, drop: number): THREE.Vector3 =>
      new THREE.Vector3(hx + cx * long * q - cz * side, top + up * Math.sin(q * 2.6) - q * q * 0.34 * k - drop, hz + cz * long * q + cx * side);
    const leaflets = 9;
    for (let j = 0; j < leaflets; j++) {
      const q = 0.04 + (j / leaflets) * 0.94;
      const wide = Math.sin(Math.PI * (0.16 + q * 0.8)) * 0.27 * k;
      const tone = (0.72 + rnd() * 0.5) * (0.75 + q * 0.4);
      for (const side of [-1, 1]) {
        const [p0, p1, tip] = [rib(q, 0, 0), rib(Math.min(1, q + 0.14), 0, 0), rib(Math.min(1.12, q + 0.17), side * wide, 0.07 * k)];
        n.set(cx * 0.25 - cz * side * 0.35, 1, cz * 0.25 + cx * side * 0.35).normalize();
        s.tri(p0, p1, tip, n, [tone * 0.8, tone * 0.8, tone * 1.15]);
        s.tri(p1, p0, tip, n, [tone * 0.8, tone * 0.8, tone * 1.15]);
      }
    }
  }
  t.add(s.geometry(), 0x5d9a3c, { f: LEAF });
  t.around(3, (a) => t.ball(0.085 * k, 0x7a4d2a, { p: [hx + Math.cos(a) * 0.1 * k, top - 0.03, hz + Math.sin(a) * 0.1 * k], f: SATIN }, 10));
}
/** A bucket lying where it was dropped, or standing, with its spade beside it. */
export function bucket(t: Toy, x: number, z: number, color: number, rnd: Rnd): void {
  const yaw = rnd() * 6;
  t.turn([[0, 0], [0.3, 0], [0.4, 0.62], [0.45, 0.63], [0.45, 0.7], [0.37, 0.7], [0.28, 0.08], [0, 0.08]], color, { p: [x, 0, z], f: GLOSS }, 24)
    .turn([[0, 0], [0.33, 0], [0.35, 0.05], [0, 0.12]], SAND, { p: [x, 0.42, z], f: STONE }, 18)
    .ring(0.42, 0.016, P.steel, { p: [x, 0.62, z], r: [0.5, yaw, 0], f: METAL }, 26);
  const [sx, sz] = [x + Math.cos(yaw) * 0.66, z + Math.sin(yaw) * 0.66];
  const other = color === P.yellow ? P.blue : P.yellow;
  t.cyl(0.035, 0.035, 0.56, other, { p: [sx, 0.44, sz], r: [0.22, yaw, 0], f: GLOSS }, 10)
    .box(0.24, 0.32, 0.03, other, { p: [sx - Math.sin(yaw) * 0.07, 0.1, sz - Math.cos(yaw) * 0.07], r: [0.22, yaw, 0], f: GLOSS }, 0.014)
    .cyl(0.035, 0.035, 0.2, other, { p: [sx + Math.sin(yaw) * 0.06, 0.72, sz + Math.cos(yaw) * 0.06], r: [Math.PI / 2, 0, yaw], f: GLOSS }, 10);
}
/** Starfish and cockles. */
export function shells(t: Toy, spots: { x: number; z: number }[], rnd: Rnd): void {
  spots.forEach((p, i) => {
    const yaw = rnd() * 6;
    if (i % 3 === 0) {
      const star = Array.from({ length: 10 }, (_, j): [number, number] => { const r = j % 2 ? 0.07 : 0.19; return [Math.cos(j * 0.6283) * r, Math.sin(j * 0.6283) * r]; });
      t.plate(star, 0.03, i % 2 ? 0xe07b45 : 0xd65f52, { p: [p.x, 0.045, p.z], r: [-Math.PI / 2, 0, yaw], f: CLOTH }, 0.02);
    } else {
      const color = [0xf6e7d6, 0xeab9a4, 0xf3d9b8][i % 3];
      t.dome(0.1, color, { p: [p.x, 0, p.z], s: [1, 0.6, 1], f: SATIN }, 12);
      t.around(5, (a) => t.box(0.018, 0.014, 0.1, color, { p: [p.x + Math.sin(a) * 0.055, 0.052, p.z + Math.cos(a) * 0.055], r: [0.55, a, 0], f: SATIN }, 0.005), yaw);
    }
  });
}

// ---- the snow ----
const POWDER: Finish = [0.92, 0, 0.03, 3];
const FROST = 0xf3f8fc;

/** Blocks of pond ice, with snow pushed up along both sides. */
export function icepath(t: Toy, rows: Row[], rnd: Rnd): void {
  const tones = [0x8cc0de, 0x79b2d6, 0x9ccbe4, 0x84bada];
  rows.forEach((r, i) => {
    const cut = i % 2 ? 0.5 + (rnd() - 0.5) * 0.2 : 0.34 + rnd() * 0.32;
    const W = 1.84;
    for (const [a, b] of [[-W / 2, (cut - 0.5) * W], [(cut - 0.5) * W, W / 2]]) {
      const mid = (a + b) / 2;
      t.box(b - a - 0.06, 0.16, 0.57 + rnd() * 0.03, tones[Math.floor(rnd() * 4)], {
        p: [r.x + Math.cos(r.yaw) * mid, 0.05 + rnd() * 0.02, r.z - Math.sin(r.yaw) * mid], r: [(rnd() - 0.5) * 0.02, r.yaw + (rnd() - 0.5) * 0.04, 0], f: [0.16, 0, 0.05, 4],
      }, 0.05, 1);
    }
    for (const s of [-1, 1]) if (rnd() > 0.35) {
      const [out, k] = [1.0 + rnd() * 0.12, 0.13 + rnd() * 0.12];
      const [px, pz] = [r.x + Math.cos(r.yaw) * out * s, r.z - Math.sin(r.yaw) * out * s];
      if (rows.some((o) => Math.hypot(o.x - px, o.z - pz) < 0.8)) continue; // not where the route crosses itself
      t.add(new THREE.IcosahedronGeometry(1, 1), FROST, { p: [px, 0, pz], r: [0, rnd() * 6, 0], s: [k * 1.5, k * 0.8, k * 1.7], f: POWDER });
    }
  });
}
/** A fir with snow lying on every tier. */
export function pine(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const green = [0x2f6b46, 0x3a7a4a, 0x2a6152][Math.floor(rnd() * 3)];
  t.cyl(0.07 * k, 0.1 * k, 0.3 * k, 0x6e4a2e, { p: [x, 0.14 * k, z], f: WOOD }, 9);
  for (let i = 0; i < 4; i++) {
    const [r, h, y] = [(0.62 - i * 0.13) * k, (0.56 - i * 0.05) * k, (0.24 + i * 0.32) * k];
    const N = 11;
    const turn = rnd() * 6;
    // The skirt dips between the branches, and the snow reaches almost to their tips.
    const tier = (radius: number, top: number, drop: number): THREE.BufferGeometry => {
      const s = new Scraps();
      const tip = new THREE.Vector3(0, top, 0);
      const rim = Array.from({ length: N * 2 }, (_, j) => {
        const a = turn + (j / (N * 2)) * Math.PI * 2;
        const q = j % 2 ? 0.74 : 1;
        return new THREE.Vector3(Math.sin(a) * radius * q, (j % 2 ? 0.1 : 0) * h - drop, Math.cos(a) * radius * q);
      });
      rim.forEach((a, j) => {
        const b = rim[(j + 1) % rim.length];
        const n = b.clone().sub(a).cross(tip.clone().sub(a)).normalize();
        s.tri(a, b, tip, n, [0.72, 0.72, 1.12]);
      });
      return s.geometry();
    };
    t.add(tier(r, h, 0), green, { p: [x, y, z], f: LEAF })
      .add(tier(r * 0.8, h * 1.02, -0.05 * k), FROST, { p: [x, y + 0.02 * k, z], f: POWDER });
  }
}
/** A snow house with a tunnel for a door. */
export function igloo(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const yaw = 0.2 + rnd() * 0.8;
  const R = 0.72 * k;
  t.dome(R, 0xeaf3fa, { p: [x, 0, z], f: POWDER }, 26);
  for (const h of [0.24, 0.5, 0.74]) t.ring(Math.sqrt(1 - h * h) * R + 0.004, 0.012, 0xa9c8dd, { p: [x, h * R, z], r: [Math.PI / 2, 0, 0], f: MATTE }, 30);
  for (let i = 0; i < 3; i++) t.around(9, (a) => {
    const lat = [0.12, 0.38, 0.63][i];
    const c = Math.sqrt(1 - lat * lat) * R + 0.004;
    t.box(0.014, R * 0.25, 0.014, 0xa9c8dd, { p: [x + Math.sin(a) * c, lat * R, z + Math.cos(a) * c], r: [-lat, a, 0], f: MATTE }, 0.004, 1);
  }, i * 0.35);
  const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)];
  t.cyl(0.3 * k, 0.3 * k, 0.44 * k, 0xdfecf6, { p: [x + sx * R, 0.1 * k, z + sz * R], r: [Math.PI / 2, 0, -yaw], f: POWDER }, 20)
    .cyl(0.21 * k, 0.21 * k, 0.46 * k, 0x1f3a52, { p: [x + sx * R * 1.02, 0.09 * k, z + sz * R * 1.02], r: [Math.PI / 2, 0, -yaw], f: MATTE }, 18);
}
/** A wrapped present, or two, with ribbon and a bow. */
export function gift(t: Toy, x: number, z: number, color: number, ribbon: number, rnd: Rnd): void {
  const parcel = (px: number, pz: number, w: number, h: number, yaw: number, c1: number, c2: number): void => {
    t.box(w, h, w, c1, { p: [px, h / 2, pz], r: [0, yaw, 0], f: PAINT }, 0.02)
      .box(w * 0.2, h + 0.02, w + 0.02, c2, { p: [px, h / 2, pz], r: [0, yaw, 0], f: SATIN }, 0.01, 1)
      .box(w + 0.02, h + 0.02, w * 0.2, c2, { p: [px, h / 2, pz], r: [0, yaw, 0], f: SATIN }, 0.01, 1);
    for (const s of [-1, 1]) t.ring(w * 0.15, w * 0.045, c2, { p: [px + Math.cos(yaw) * s * w * 0.15, h + w * 0.08, pz - Math.sin(yaw) * s * w * 0.15], r: [0.9, yaw, s * 0.4], f: SATIN }, 14);
  };
  const yaw = rnd() * 3;
  parcel(x, z, 0.6, 0.46, yaw, color, ribbon);
  parcel(x + Math.cos(yaw + 1) * 0.58, z + Math.sin(yaw + 1) * 0.58, 0.34, 0.3, yaw + 0.7, ribbon, color);
}
/** A crossed pair of striped canes. */
export function canes(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const yaw = rnd() * 1.2 - 0.6;
  const [cx, cz] = [Math.cos(yaw), -Math.sin(yaw)];
  for (const s of [-1, 1]) {
    // Points up the stick and round the hook, painted in turns.
    const at = (i: number): [number, number] => {
      if (i <= 9) return [s * (0.26 - i * 0.04), i * 0.1];
      const a = ((i - 9) / 5) * Math.PI;
      return [s * (-0.1 - 0.15 * (1 - Math.cos(a))), 0.9 + Math.sin(a) * 0.17];
    };
    for (let i = 0; i < 14; i++) {
      const [[ax, ay], [bx, by]] = [at(i), at(i + 1)];
      t.cyl(0.062 * k, 0.062 * k, (Math.hypot(bx - ax, by - ay) + 0.02) * k, i % 2 ? 0xfbf6ee : 0xd63a35, {
        p: [x + cx * ((ax + bx) / 2) * k + s * 0.05 * -cz, ((ay + by) / 2) * k, z + cz * ((ax + bx) / 2) * k + s * 0.05 * cx], r: [0, yaw, -Math.atan2(bx - ax, by - ay)], f: GLOSS,
      }, 10);
    }
  }
  t.add(new THREE.IcosahedronGeometry(1, 1), FROST, { p: [x, 0, z], s: [0.42 * k, 0.12 * k, 0.34 * k], f: POWDER });
}
/** Soft lumps where snow has fallen from the trees. */
export function lumps(t: Toy, spots: { x: number; z: number }[], rnd: Rnd): void {
  for (const p of spots) {
    const k = 0.1 + rnd() * 0.16;
    t.add(new THREE.IcosahedronGeometry(1, 1), FROST, { p: [p.x, -k * 0.1, p.z], r: [0, rnd() * 6, 0], s: [k * 1.4, k * 0.6, k], f: POWDER });
  }
}

// ---- the moon ----
const DUST = 0x9d9fb0;
/** Deck plates with lamps let into both edges. */
export function decking(t: Toy, rows: Row[], rnd: Rnd): void {
  const tones = [0x6d7390, 0x636985, 0x767c99];
  rows.forEach((r, i) => {
    const at = (o: number, y: number): [number, number, number] => [r.x + Math.cos(r.yaw) * o, y, r.z - Math.sin(r.yaw) * o];
    t.box(1.84, 0.13, 0.585, tones[Math.floor(rnd() * 3)], { p: at(0, 0.06 + rnd() * 0.008), r: [0, r.yaw, 0], f: [0.45, 0.35, 0, 2] }, 0.035, 1);
    if (i % 2) t.box(0.12, 0.02, 0.34, 0xf0c04a, { p: at(0, 0.135), r: [0, r.yaw, 0], f: PAINT }, 0.008, 1);
    for (const s of [-1, 1]) {
      if (i % 3 === 0) t.puck(0.07, 0.05, 0x7fe9ff, { p: at(s * 0.76, 0.14), f: [0.3, 0, 1.1, 0] }, 12);
      else t.puck(0.032, 0.03, P.steel, { p: at(s * 0.76, 0.135), f: METAL }, 7);
    }
  });
}
/** The thrown-up rim of a crater. The hollow itself is painted on the ground. */
export function crater(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  t.turn([[1.02 * k, -0.02], [0.98 * k, 0.02], [0.76 * k, 0.1 * k], [0.6 * k, 0.19 * k], [0.46 * k, 0.13 * k], [0.36 * k, -0.02]], DUST, { p: [x, 0, z], f: STONE }, 26);
  for (let i = 0; i < 5; i++) {
    const [a, r] = [rnd() * 6.28, (0.06 + rnd() * 0.1) * k];
    t.add(new THREE.IcosahedronGeometry(1, 0), rnd() > 0.5 ? 0x8a8c9e : 0xb0b2c0, { p: [x + Math.cos(a) * 0.72 * k, 0.12 * k, z + Math.sin(a) * 0.72 * k], r: [rnd() * 6, rnd() * 6, 0], s: [r, r * 0.8, r], f: STONE });
  }
}
/** A tin rocket on three fins. */
export function rocket(t: Toy, x: number, z: number, k: number, color: number, rnd: Rnd): void {
  const yaw = rnd() * 2;
  t.turn([[0, 0.24], [0.16, 0.24], [0.27, 0.42], [0.31, 0.72], [0.27, 1.06], [0.2, 1.26]].map(([r, h]): [number, number] => [r * k, h * k]), 0xf2efe6, { p: [x, 0, z], f: [0.24, 0.2, 0, 2] }, 24)
    .turn([[0.2, 1.26], [0.13, 1.44], [0.04, 1.6], [0, 1.62]].map(([r, h]): [number, number] => [r * k, h * k]), color, { p: [x, 0, z], f: GLOSS }, 24)
    .turn([[0.27, 0.42], [0.285, 0.42], [0.302, 0.52], [0.28, 0.52]].map(([r, h]): [number, number] => [r * k, h * k]), color, { p: [x, 0, z], f: GLOSS }, 24)
    .turn([[0.05, 0.3], [0.16, 0.1], [0.14, 0.1], [0.03, 0.26]].map(([r, h]): [number, number] => [r * k, h * k]), P.brass, { p: [x, 0, z], f: METAL }, 18)
    .ring(0.1 * k, 0.025 * k, P.brass, { p: [x + Math.sin(yaw) * 0.29 * k, 0.86 * k, z + Math.cos(yaw) * 0.29 * k], r: [0, yaw, 0], f: METAL }, 20)
    .ball(0.09 * k, 0x7fe9ff, { p: [x + Math.sin(yaw) * 0.27 * k, 0.86 * k, z + Math.cos(yaw) * 0.27 * k], s: [1, 1, 1], f: [0.1, 0, 0.35, 0] }, 14);
  t.around(3, (a) => t.plate([[0.2, 0.5], [0.42, 0.28], [0.52, 0], [0.42, 0], [0.24, 0.26]].map(([r, h]): [number, number] => [r * k, h * k]), 0.05 * k, color, { p: [x, 0, z], r: [0, a, 0], f: GLOSS }, 0.012), yaw);
}
/** A listening dish on a stubby mast. */
export function dish(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const yaw = 0.2 + rnd() * 0.9;
  const tilt = 0.75;
  t.puck(0.36 * k, 0.12 * k, 0x5a607c, { p: [x, 0.06 * k, z], f: METAL }, 24).cyl(0.07 * k, 0.11 * k, 0.56 * k, 0x8b90a6, { p: [x, 0.36 * k, z], f: METAL }, 14).ball(0.12 * k, P.brass, { p: [x, 0.66 * k, z], f: METAL }, 14);
  const up = (h: number): [number, number, number] => [x + Math.sin(yaw) * Math.sin(tilt) * h * k, (0.68 + Math.cos(tilt) * h) * k, z + Math.cos(yaw) * Math.sin(tilt) * h * k];
  // Rotation order is x, then y, so the bowl is turned as a tilted thing and then swung round.
  const o = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt))));
  const r: [number, number, number] = [o.x, o.y, o.z];
  t.turn([[0, 0], [0.24, 0.05], [0.48, 0.2], [0.6, 0.36], [0.63, 0.35], [0.5, 0.16], [0.26, 0.0], [0, -0.05]].reverse().map(([a, h]): [number, number] => [a * k, h * k]), 0xeceff4, { p: up(0), r, f: SATIN }, 28)
    .turn([[0, 0.02], [0.24, 0.07], [0.48, 0.22], [0.59, 0.36]].reverse().map(([a, h]): [number, number] => [a * k, h * k]), 0xc9cfdb, { p: up(0), r, f: SATIN }, 28)
    .cyl(0.02 * k, 0.03 * k, 0.5 * k, P.steel, { p: up(0.27), r, f: METAL }, 8).ball(0.065 * k, 0xff6a5a, { p: up(0.55), f: GLOW }, 12);
}
/** Crystals pushing up through the dust. */
export function crystals(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const color = [0x9a6bff, 0x4fd6e8, 0xff7fc4][Math.floor(rnd() * 3)];
  for (let i = 0; i < 6; i++) {
    const [a, d, h] = [i * 1.05 + rnd(), i ? 0.2 + rnd() * 0.16 : 0, (i ? 0.34 + rnd() * 0.32 : 0.86) * k];
    const lean = i ? 0.32 : 0.05;
    t.add(new THREE.CylinderGeometry(0.75, 1, 1, 6), color, { p: [x + Math.cos(a) * d * k, h * 0.42, z + Math.sin(a) * d * k], r: [Math.sin(a) * lean, 0, -Math.cos(a) * lean], s: [0.13 * k, h, 0.13 * k], f: [0.1, 0, 0.32, 0] })
      .add(new THREE.ConeGeometry(0.75, 1, 6), color, { p: [x + Math.cos(a) * (d * k + Math.sin(lean) * h * 0.5), h * 0.42 + Math.cos(lean) * h * 0.62, z + Math.sin(a) * (d * k + Math.sin(lean) * h * 0.5)], r: [Math.sin(a) * lean, 0, -Math.cos(a) * lean], s: [0.13 * k, h * 0.26, 0.13 * k], f: [0.1, 0, 0.42, 0] });
  }
  t.add(new THREE.IcosahedronGeometry(1, 0), DUST, { p: [x, 0, z], r: [0, rnd() * 6, 0], s: [0.4 * k, 0.13 * k, 0.36 * k], f: STONE });
}

// ---- the paddling pool ----
const RUBBER: Finish = [0.16, 0, 0, 0];
/** Part of a ring lying flat. */
const arc = (r: number, tube: number, from: number, length: number, seg = 5): THREE.BufferGeometry => new THREE.TorusGeometry(r, tube, 12, seg, length).rotateX(Math.PI / 2).rotateY(-from);

/** Foam mats that lock together, between two lines of swimming floats. */
export function mats(t: Toy, rows: Row[], rnd: Rnd): void {
  const tones = [0xf6ecd8, 0xf3b29a];
  rows.forEach((r, i) => {
    const at = (o: number, y: number): [number, number, number] => [r.x + Math.cos(r.yaw) * o, y, r.z - Math.sin(r.yaw) * o];
    for (const s of [-1, 1]) {
      const color = tones[(Math.floor(i / 2) + (s > 0 ? 1 : 0)) % 2];
      t.box(0.83, 0.17, 0.615, color, { p: at(s * 0.42, 0.045 + rnd() * 0.008), r: [0, r.yaw, 0], f: [0.86, 0, 0, 3] }, 0.03, 1);
      if (rows.some((o) => o !== r && Math.abs(o.d - r.d) > 1.5 && Math.hypot(o.x - at(s * 1.06, 0)[0], o.z - at(s * 1.06, 0)[2]) < 1.05)) continue; // not across another stretch
      t.ball(0.115, i % 4 < 2 ? 0x2c5fb8 : 0xfbf6ec, { p: at(s * 1.06, 0.06), r: [0, r.yaw, 0], s: [1, 1, 2.1], f: RUBBER }, 8);
    }
  });
}
/** A swimming ring in two colours. */
export function swimRing(t: Toy, x: number, z: number, k: number, color: number, rnd: Rnd): void {
  const turn = rnd() * 6;
  t.around(8, (a, i) => t.add(arc(0.56 * k, 0.21 * k, a, Math.PI / 4), i % 2 ? 0xfbf6ec : color, { p: [x, 0.09 * k, z], f: RUBBER }), turn);
}
/** A swimming ring that thinks it is a flamingo. */
export function flamingo(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const [pink, yaw] = [0xf57fa6, 0.2 + rnd() * 1.1];
  const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (out: number, y: number, side = 0): [number, number, number] => [x + (sx * out + sz * side) * k, y * k, z + (sz * out - sx * side) * k];
  t.add(new THREE.TorusGeometry(0.56 * k, 0.21 * k, 14, 30).rotateX(Math.PI / 2), pink, { p: [x, 0.09 * k, z], f: RUBBER });
  // The neck is an S of overlapping balls.
  for (let i = 0; i <= 15; i++) {
    const q = i / 15;
    t.ball((0.15 - q * 0.05) * k, pink, { p: at(0.62 + Math.sin(q * Math.PI * 1.35) * 0.2 - q * 0.1, 0.2 + q * 1.05), f: RUBBER }, 9);
  }
  t.ball(0.165 * k, pink, { p: at(0.46, 1.32), f: RUBBER }, 16).ball(0.1 * k, 0xfbf6ec, { p: at(0.61, 1.27), f: RUBBER }, 12)
    .add(new THREE.ConeGeometry(0.075 * k, 0.22 * k, 12), 0x2b2330, { p: at(0.7, 1.17), r: [2.5, yaw, 0], f: RUBBER });
  for (const s of [-1, 1]) t.ball(0.032 * k, 0x1d1b26, { p: at(0.53, 1.37, s * 0.14), f: GLOSS }, 8)
    .ball(0.27 * k, 0xef6694, { p: at(-0.12, 0.34, s * 0.56), r: [0.25, yaw, 0], s: [0.4, 0.7, 1.25], f: RUBBER }, 14);
}
/** A tin-toy yacht with a cloth sail. */
export function sailboat(t: Toy, x: number, z: number, k: number, color: number, rnd: Rnd): void {
  const yaw = 0.7 + rnd() * 1.4;
  const at = (out: number, y: number): [number, number, number] => [x + Math.sin(yaw) * out * k, y * k, z + Math.cos(yaw) * out * k];
  const turn: [number, number, number] = [0, yaw + Math.PI / 2, 0];
  t.add(new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), color, { p: at(0, 0.24), r: turn, s: [0.74 * k, 0.32 * k, 0.29 * k], f: GLOSS })
    .add(new THREE.CylinderGeometry(1, 1, 1, 22), 0xf7f2e8, { p: at(0, 0.255), r: turn, s: [0.76 * k, 0.05 * k, 0.31 * k], f: GLOSS })
    .add(new THREE.CylinderGeometry(1, 1, 1, 22), 0xc99561, { p: at(0, 0.27), r: turn, s: [0.68 * k, 0.05 * k, 0.24 * k], f: WOOD })
    .cyl(0.022 * k, 0.028 * k, 1.5 * k, 0x9a6b40, { p: at(0.08, 1.0), f: WOOD }, 8)
    .plate([[-0.03, 0.42], [-0.66, 0.44], [-0.05, 1.62]].map(([a, b]): [number, number] => [a * k, b * k]), 0.02, 0xfdfaf0, { p: at(0.08, 0), r: [0, yaw - Math.PI / 2, 0], f: CLOTH }, 0.006)
    .plate([[0.05, 0.4], [0.5, 0.36], [0.05, 1.38]].map(([a, b]): [number, number] => [a * k, b * k]), 0.02, color, { p: at(0.08, 0), r: [0, yaw - Math.PI / 2, 0], f: CLOTH }, 0.006)
    .plate([[0, 1.62], [-0.2, 1.69], [0, 1.76]].map(([a, b]): [number, number] => [a * k, b * k]), 0.012, P.yellow, { p: at(0.08, 0), r: [0, yaw - Math.PI / 2, 0], f: CLOTH }, 0.004);
}
/** Six panels, a white cap at each end. */
export function beachBall(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const tilt: [number, number, number] = [0.5 + rnd() * 0.5, rnd() * 6, rnd() * 0.6];
  const colors = [P.red, 0xfbf6ec, P.yellow, 0xfbf6ec, 0x2f7fd6, 0xfbf6ec];
  const [r, p] = [0.52 * k, [x, 0.4 * k, z] as [number, number, number]];
  colors.forEach((color, i) => t.add(new THREE.SphereGeometry(r, 7, 20, (i / 6) * Math.PI * 2, Math.PI / 3), color, { p, r: tilt, f: RUBBER }));
  for (const s of [0, 1]) t.add(new THREE.SphereGeometry(r * 1.006, 18, 3, 0, Math.PI * 2, s ? Math.PI - 0.24 : 0, 0.24), 0xfbf6ec, { p, r: tilt, f: RUBBER });
}
/** A plain rubber duck, on nobody's side. */
export function bathDuck(t: Toy, x: number, z: number, k: number, rnd: Rnd): void {
  const yaw = rnd() * 1.6 - 0.2;
  const at = (out: number, y: number, side = 0): [number, number, number] => [x + (Math.sin(yaw) * out + Math.cos(yaw) * side) * k, y * k, z + (Math.cos(yaw) * out - Math.sin(yaw) * side) * k];
  t.ball(0.44 * k, 0xffd23c, { p: at(0, 0.22), r: [0, yaw, 0], s: [0.95, 0.76, 1.2], f: RUBBER }, 20).cone(0.17 * k, 0.34 * k, 0xffd23c, { p: at(-0.5, 0.42), r: [-0.85, yaw, 0], f: RUBBER }, 12)
    .ball(0.3 * k, 0xffd23c, { p: at(0.24, 0.72), f: RUBBER }, 18).ball(0.15 * k, 0xf28a22, { p: at(0.54, 0.67), r: [0, yaw, 0], s: [1, 0.38, 1], f: RUBBER }, 12);
  for (const s of [-1, 1]) t.ball(0.045 * k, 0x1d1b26, { p: at(0.47, 0.82, s * 0.13), f: GLOSS }, 8).ball(0.23 * k, 0xf5bf25, { p: at(-0.06, 0.3, s * 0.38), r: [0, yaw, 0], s: [0.36, 0.66, 1.15], f: RUBBER }, 12);
}
/** Lily leaves of green felt, some with a flower. */
export function lilies(t: Toy, spots: { x: number; z: number }[], rnd: Rnd): void {
  spots.forEach((p, i) => {
    const [r, turn] = [0.2 + rnd() * 0.16, rnd() * 6.28];
    const leaf: [number, number][] = [[0, 0]];
    for (let k = 0; k <= 14; k++) { const a = 0.3 + (k / 14) * 5.7; leaf.push([Math.cos(a) * r, Math.sin(a) * r]); }
    t.plate(leaf, 0.015, [0x4f9a4a, 0x67ad52, 0x3f8a55][i % 3], { p: [p.x, 0.035, p.z], r: [-Math.PI / 2, 0, turn], f: CLOTH }, 0.008);
    if (i % 3) return;
    for (const [n, out, tone] of [[7, 0.085, 0xf7a8c4], [5, 0.045, 0xfde3ec]] as const) {
      t.around(n, (a) => t.ball(0.055, tone, { p: [p.x + Math.cos(a) * out, 0.09 + (0.085 - out) * 0.5, p.z + Math.sin(a) * out], r: [0, -a, 0.6], s: [1.25, 0.35, 0.7], f: SATIN }, 7), i);
    }
    t.ball(0.035, 0xf6c044, { p: [p.x, 0.13, p.z], f: SATIN }, 7);
  });
}
