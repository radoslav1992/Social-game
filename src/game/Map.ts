import * as THREE from 'three';
import { GLOSS, GLOW, MATTE, METAL, PAINT, surfaced, Toy, toyMesh, WOOD } from '../assets/Toy';
import { frame, grass, pebbles, tabletop, TABLE_SHADE, type Row } from '../assets/scenery';
import { CELL, contactTexture, groundTexture, shoreTexture, type Spot } from '../assets/textures';
import { THEMES } from '../assets/themes';
import { Water } from '../assets/water';
import { BOARDS, type BoardId } from './boards';
import { PALETTE as P } from './config';
import type { Particles } from './Particles';
import { clamp, dist2, rand, type XZ } from './util';

export const HALF_W = 13.4;
export const HALF_D = 8.5;
const RAIL = 0.95;
const TABLE_Y = -1.6;
/** How far below the water the bottom of a pool is. */
const DEEP = 0.5;

/** The route as evenly spaced samples, so position lookups are a single lerp. */
export class Path {
  readonly pts: XZ[] = [];
  readonly length: number;
  private static STEP = 0.1;

  constructor(route: [number, number][]) {
    const dense: XZ[] = [];
    const R = 1.3;
    route.forEach(([x, z], i) => {
      const prev = route[i - 1];
      const next = route[i + 1];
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

// Shared by every board, so that changing boards compiles nothing.
const glowMat = new THREE.MeshBasicMaterial({ color: P.markGold, transparent: true, depthWrite: false });
const crystalMat = new THREE.MeshPhysicalMaterial({
  color: 0x1a5fd0, emissive: P.markBlue, emissiveIntensity: 0.2, roughness: 0.05, metalness: 0.35, flatShading: true,
  clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.8, envMapIntensity: 1.9,
});
const groundMat = surfaced(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }));
const restMat = new THREE.MeshBasicMaterial({ color: 0x1a0d06, transparent: true, depthWrite: false });

export class GameMap {
  readonly id: BoardId;
  readonly path: Path;
  readonly pads: XZ[];
  readonly spot: XZ;
  readonly tough: number;
  readonly core: XZ;
  readonly group = new THREE.Group();
  private crystal: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private padGlow: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private occupied = new Set<number>();
  private hurt = 0;
  /** Only on boards that are under water. */
  private water: Water | null = null;
  /** Props that float, in a few sets so that they do not all rise and fall together. */
  private afloat: THREE.Mesh[] = [];

  constructor(id: BoardId) {
    const { route, pads, spot, tough } = BOARDS[id];
    this.id = id;
    this.path = new Path(route);
    this.pads = pads;
    this.spot = spot;
    this.tough = tough;
    const [x, z] = route[route.length - 1];
    this.core = { x, z };
    this.build();

    const glowGeo = new THREE.RingGeometry(1.04, 1.24, 48).rotateX(-Math.PI / 2);
    this.padGlow = new THREE.InstancedMesh(glowGeo, glowMat, pads.length);
    this.padGlow.frustumCulled = false;
    this.group.add(this.padGlow);
    this.refreshPads();

    this.crystal = new THREE.Mesh(gemstone(), crystalMat);
    this.crystal.castShadow = true;
    this.group.add(this.crystal);
  }

  private build(): void {
    let seed = 11;
    const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const { path } = this;
    const theme = THEMES[this.id];
    const { x: cx, z: cz } = this.core;
    /** Random places on the lawn, clear of everything the player needs to read. */
    const scatter = (count: number, edge: number, road: number, pad: number, apart: number, taken: XZ[] = []): XZ[] => {
      const out: XZ[] = [];
      for (let tries = 0; tries < count * 40 && out.length < count; tries++) {
        const s = { x: (rnd() * 2 - 1) * (HALF_W - edge), z: (rnd() * 2 - 1) * (HALF_D - edge) };
        const clear = path.distanceTo(s) > road && this.pads.every((q) => dist2(q, s) > pad * pad) && dist2(this.core, s) > (pad + 0.55) ** 2
          && [...out, ...taken].every((q) => dist2(q, s) > apart * apart);
        if (clear) out.push(s);
      }
      return out;
    };
    const plants = scatter(30, 0.95, 1.95, 2.1, 1.8, [this.spot, { x: this.spot.x + 1.8, z: this.spot.z + 0.6 }]);

    const t = new Toy();
    const rows: Row[] = [];
    const n = Math.floor(path.length / 0.63);
    for (let i = 0; i < n; i++) {
      const d = ((i + 0.5) / n) * path.length;
      const [a, b, p] = [path.at(d - 0.25, { x: 0, z: 0 }), path.at(d + 0.25, { x: 0, z: 0 }), path.at(d, { x: 0, z: 0 })];
      // Where a route crosses itself, the first strip laid is the one that stays.
      if (rows.some((r) => d - r.d > 4 && dist2(r, p) < 1.2 ** 2)) continue;
      rows.push({ ...p, d, yaw: Math.atan2(b.x - a.x, b.z - a.z) });
    }
    // Too low to throw a shadow worth drawing.
    const flat = new Toy();
    theme.route(flat, rows, rnd);

    for (const pad of this.pads) {
      flat.turn([[0, 0], [1.2, 0], [1.22, 0.05], [1.18, 0.12], [1.08, 0.14], [1.06, 0.11], [0, 0.11]], P.oak, { p: [pad.x, 0.03, pad.z], f: WOOD }, 40)
        .turn([[0.9, 0], [0.98, 0], [0.98, 0.03], [0.9, 0.03]], P.brass, { p: [pad.x, 0.135, pad.z], f: METAL }, 40)
        .box(0.8, 0.05, 0.22, 0xfff3d6, { p: [pad.x, 0.15, pad.z], f: PAINT }, 0.02)
        .box(0.22, 0.05, 0.8, 0xfff3d6, { p: [pad.x, 0.15, pad.z], f: PAINT }, 0.02);
    }

    const start = path.pts[0];
    for (const s of [-1, 1]) {
      t.box(0.66, 0.8, 0.66, P.red, { p: [start.x, 0.4, start.z + s * 1.3], f: PAINT }, 0.06)
        .cyl(0.27, 0.27, 0.8, P.yellow, { p: [start.x, 1.2, start.z + s * 1.3], f: PAINT }, 26)
        .box(0.66, 0.6, 0.66, P.blue, { p: [start.x, 1.9, start.z + s * 1.3], r: [0, 0.06 * s, 0], f: PAINT }, 0.06);
    }
    // The lintel is an arch block, cut from one piece.
    const arch: [number, number][] = [[-1.8, 0], [-1.8, 0.78], [1.8, 0.78], [1.8, 0]];
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; arch.push([Math.cos(a) * 0.86, Math.sin(a) * 0.5]); }
    t.plate(arch, 0.56, P.red, { p: [start.x, 2.2, start.z], r: [0, Math.PI / 2, 0], f: PAINT }, 0.05)
      .plate([[-0.62, 0], [0.62, 0], [0, 0.66]], 0.42, P.yellow, { p: [start.x, 3.04, start.z], r: [0, Math.PI / 2, 0], f: PAINT }, 0.04);

    t.turn([[0, 0], [1.56, 0], [1.6, 0.06], [1.6, 0.22], [1.5, 0.3], [1.44, 0.3], [1.44, 0.26], [0, 0.26]], P.oak, { p: [cx, 0, cz], f: WOOD }, 46)
      .turn([[0, 0], [1.22, 0], [1.24, 0.04], [1.18, 0.14], [1.18, 0.24], [1.24, 0.3], [1.2, 0.36], [0, 0.36]], 0xf0e6d4, { p: [cx, 0.26, cz], f: [0.3, 0, 0, 4] }, 46)
      .ring(0.86, 0.05, 0x6fb7ff, { p: [cx, 0.62, cz], r: [Math.PI / 2, 0, 0], f: GLOW }, 44)
      .turn([[0.94, 0], [1.02, 0], [1.02, 0.05], [0.94, 0.05]], P.brass, { p: [cx, 0.6, cz], f: METAL }, 46)
      .turn([[0, 0], [0.42, 0], [0.42, 0.06], [0.22, 0.16], [0.12, 0.3], [0, 0.3]], P.brass, { p: [cx, 0.6, cz], f: METAL }, 26);
    t.around(4, (a, i) => {
      const [px, pz] = [cx + Math.cos(a) * 1.34, cz + Math.sin(a) * 1.34];
      t.turn([[0, 0], [0.24, 0], [0.24, 0.1], [0.15, 0.16], [0.13, 0.36], [0.2, 0.46], [0.13, 0.56], [0.15, 0.78], [0.23, 0.84], [0.23, 0.92], [0, 0.92]], i % 2 ? P.red : P.yellow, { p: [px, 0.26, pz], f: PAINT }, 20)
        .ball(0.2, P.blue, { p: [px, 1.33, pz], f: GLOSS }, 20);
    }, Math.PI / 4);

    const shade: Spot[] = [...this.pads.map((p) => ({ ...p, r: 1.62 })), { x: cx, z: cz, r: 2.2 }, { x: start.x, z: start.z - 1.3, r: 0.75 }, { x: start.x, z: start.z + 1.3, r: 0.75 }];
    const floats = theme.water ? Array.from({ length: 5 }, () => new Toy()) : [];
    const stood = plants.map((s, i): Spot => ({ ...s, r: theme.prop(floats[i % 5] ?? t, s, i, rnd) }));
    shade.push(...stood);
    if (!theme.water) pebbles(flat, [...scatter(70, 0.3, 1.02, 1.3, 0.1).filter((p) => path.distanceTo(p) < 1.7), ...scatter(24, 0.3, 1.3, 1.35, 0.8)], rnd, theme.pebbles);
    theme.bits.draw(flat, scatter(theme.bits.count, 0.35, 1.5, 1.45, theme.bits.apart), rnd);
    this.group.add(toyMesh(t.geometry(0)));
    this.afloat = floats.map((f) => toyMesh(f.geometry(0)));
    if (floats.length) this.group.add(...this.afloat);

    const paved = toyMesh(flat.geometry(0));
    paved.castShadow = !!theme.water; // it falls on the bottom of the pool
    this.group.add(paved);

    if (theme.grass.count) {
      const lawn = toyMesh(new Toy().add(grass(scatter(theme.grass.count, 0.25, 1.2, 1.32, 0.22), rnd), theme.grass.color, { f: MATTE }).geometry(0));
      lawn.castShadow = false;
      this.group.add(lawn);
    }

    const field = new Toy().box(HALF_W * 2, 0.6, HALF_D * 2, 0xffffff, { p: [0, -0.3 - (theme.water ? DEEP : 0), 0], f: [0.95, 0, 0, theme.soft ? 3 : 4] }, 0.02, 1).geometry(0);
    const pos = field.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) uv.set([pos.getX(i) / (HALF_W * 2) + 0.5, 0.5 - pos.getZ(i) / (HALF_D * 2)], i * 2);
    field.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    groundMat.map = groundTexture(HALF_W, HALF_D, path.pts, shade, theme.ground);
    const ground = toyMesh(field, groundMat);
    ground.castShadow = false;
    if (theme.water) {
      const round = [...this.pads.map((p) => ({ ...p, r: 1.12 })), { x: cx, z: cz, r: 1.5 }, ...[-1, 1].map((s) => ({ x: start.x, z: start.z + s * 1.3, r: 0.32 })), ...stood.map((s) => ({ ...s, r: s.r * 0.72 }))];
      this.water = new Water(HALF_W, HALF_D, 0.02, shoreTexture(HALF_W, HALF_D, path.pts, round));
      this.group.add(this.water.mesh);
    }

    const rim = new Toy();
    frame(rim, HALF_W, HALF_D, RAIL, 0.26, TABLE_Y, theme.rail);
    const table = toyMesh(tabletop(TABLE_Y).geometry(0));
    table.castShadow = false;
    this.group.add(ground, toyMesh(rim.geometry(0.5)), table);

    // Soft shade where the board and the loose toys rest on the table.
    restMat.map ??= contactTexture();
    const rest = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), restMat, TABLE_SHADE.length + 1);
    const m = new THREE.Matrix4();
    TABLE_SHADE.forEach(([x, z, r], i) => rest.setMatrixAt(i, m.makeScale(r * 1.5, 1, r * 1.5).setPosition(x + 0.2, TABLE_Y + 0.02, z - 0.1)));
    rest.setMatrixAt(TABLE_SHADE.length, m.makeScale(HALF_W + 5.4, 1, HALF_D + 5).setPosition(0.6, TABLE_Y + 0.015, 0));
    rest.frustumCulled = false;
    this.group.add(rest);
  }

  setOccupied(pad: number, taken: boolean): void {
    if (taken) this.occupied.add(pad);
    else this.occupied.delete(pad);
    this.refreshPads();
  }
  clear(): void { this.occupied.clear(); this.refreshPads(); this.hurt = 0; }
  private refreshPads(): void {
    const m = new THREE.Matrix4();
    this.pads.forEach((p, i) => {
      const s = this.occupied.has(i) ? 0 : 1;
      m.makeScale(s, s, s).setPosition(p.x, 0.19, p.z);
      this.padGlow.setMatrixAt(i, m);
    });
    this.padGlow.instanceMatrix.needsUpdate = true;
  }
  hit(): void { this.hurt = 1; }
  /** True where someone on foot stands in water, off the route. */
  wet(p: XZ): boolean { return !!this.water && this.path.distanceTo(p) > 1; }
  /** Sets a ring spreading over the water, if there is any. */
  stir(at: XZ, power: number): void { this.water?.ring(at, power * 0.55); }
  /** The same, with drops flying up. */
  splash(particles: Particles, at: XZ, power = 1): void {
    if (!this.water) return;
    this.stir(at, Math.min(power, 1.6));
    for (let i = 0; i < 4 * power; i++) particles.emit(at.x + rand(-0.25, 0.25), 0.1, at.z + rand(-0.25, 0.25), rand(-1.4, 1.4) * power, rand(1.4, 3.4) * Math.sqrt(power), rand(-1.4, 1.4) * power, rand(0.3, 0.5), rand(0.14, 0.26), CELL.drop, 0xd9f4ff, 11);
  }
  weather(particles: Particles, dt: number): void {
    const { air } = THEMES[this.id];
    if (!air || Math.random() > dt * (air === 'snow' ? 11 : 2.6)) return;
    if (air === 'bubbles') {
      particles.emit(rand(-HALF_W, HALF_W), 0.2, rand(-HALF_D, HALF_D), rand(-0.3, 0.3), rand(0.5, 0.9), rand(-0.3, 0.3), rand(3, 5), rand(0.2, 0.46), CELL.bubble, [0xffffff, 0xffe4f4, 0xdff6ff][Math.floor(rand(0, 3))], 0);
      return;
    }
    particles.emit(rand(-HALF_W, HALF_W), rand(5, 7), rand(-HALF_D, HALF_D), rand(-0.5, 0.2), -1.1, rand(-0.3, 0.3), 5, rand(0.12, 0.26), CELL.flake, 0xffffff, 0);
  }
  /** Frees what this board alone was using. The next one sets its own ground picture. */
  dispose(): void {
    groundMat.map?.dispose();
    this.water?.dispose();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); });
  }

  update(time: number, dt: number): void {
    this.water?.update(time);
    this.afloat.forEach((m, i) => { m.position.y = Math.sin(time * 1.1 + i * 1.3) * 0.045; });
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    this.crystal.position.set(this.core.x + Math.sin(time * 60) * this.hurt * 0.12, 1.98 + Math.sin(time * 1.8) * 0.1, this.core.z);
    this.crystal.rotation.y = time * 0.7;
    this.crystal.material.emissive.setHex(P.markBlue).lerp(new THREE.Color(P.markRed), this.hurt);
    this.crystal.material.emissiveIntensity = 0.2 + Math.sin(time * 2.4) * 0.08 + this.hurt * 0.8;
    this.padGlow.material.opacity = 0.78 + Math.sin(time * 3) * 0.2;
  }
}

/** A cut stone: table, crown and a deep pavilion. Every other ring is turned half a step, so the facets are triangles. */
function gemstone(): THREE.BufferGeometry {
  const N = 8;
  const rings: [radius: number, y: number][] = [[0.38, 0.95], [0.64, 0.72], [0.78, 0.36], [0.58, -0.14], [0.3, -0.66]];
  const at = (k: number, i: number): THREE.Vector3 => {
    const a = ((i + (k % 2) / 2) / N) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * rings[k][0], rings[k][1], Math.sin(a) * rings[k][0]);
  };
  const pos: number[] = [];
  const facet = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3): void => {
    const out = b.clone().sub(a).cross(d.clone().sub(a)).dot(a.clone().add(b).add(d)) > 0;
    for (const p of out ? [a, b, d] : [a, d, b]) pos.push(p.x, p.y, p.z);
  };
  const last = rings.length - 1;
  for (let i = 0; i < N; i++) {
    facet(new THREE.Vector3(0, 0.95, 0), at(0, i), at(0, i + 1));
    facet(new THREE.Vector3(0, -1.08, 0), at(last, i), at(last, i + 1));
    for (let k = 0; k < last; k++) {
      const s = k % 2;
      facet(at(k, i), at(k, i + 1), at(k + 1, i + s));
      facet(at(k + 1, i), at(k + 1, i + 1), at(k, i + 1 - s));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
