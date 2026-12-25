import * as THREE from 'three';
import { CLOTH, GLOSS, MATTE, METAL, PAINT, SATIN, STONE, Toy, WOOD, type Finish } from './Toy';
import { PALETTE as P } from '../game/config';
import { PHONE } from '../game/device';

type Rnd = () => number;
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

/** The tray around the lawn: four oak rails with brass corners. */
export function frame(t: Toy, w: number, d: number, rail: number, top: number, bottom: number): void {
  const h = top - bottom;
  const y = (top + bottom) / 2;
  for (const s of [-1, 1]) {
    t.box((w + rail) * 2, h, rail, P.oak, { p: [0, y, s * (d + rail / 2)], f: WOOD }, 0.1, 3)
      .box(rail, h - 0.02, d * 2, 0xa27144, { p: [s * (w + rail / 2), y, 0], f: WOOD }, 0.1, 3);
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
export function paving(t: Toy, rows: { x: number; z: number; yaw: number }[], rnd: Rnd): void {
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
export function pebbles(t: Toy, spots: { x: number; z: number }[], rnd: Rnd): void {
  for (const p of spots) {
    const k = 0.05 + rnd() * 0.08;
    t.add(new THREE.IcosahedronGeometry(1, 0), rnd() > 0.5 ? 0xb7a990 : 0x9a9184, { p: [p.x, k * 0.3, p.z], r: [rnd() * 6, rnd() * 6, 0], s: [k, k * 0.7, k * 1.1], f: STONE });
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
