import * as THREE from 'three';
import { FACE } from '../i18n';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}
function asMap(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Repeating value noise with its own cell count per axis, 0 to 1. */
function noise(size: number, cx: number, cy: number, rnd: () => number): Float32Array {
  const grid = Float32Array.from({ length: cx * cy }, rnd);
  const out = new Float32Array(size * size);
  const fade = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cy;
    const y0 = Math.floor(fy);
    const ty = fade(fy - y0);
    const [r0, r1] = [(y0 % cy) * cx, ((y0 + 1) % cy) * cx];
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cx;
      const x0 = Math.floor(fx);
      const tx = fade(fx - x0);
      const x1 = (x0 + 1) % cx;
      const top = grid[r0 + x0] + (grid[r0 + x1] - grid[r0 + x0]) * tx;
      out[y * size + x] = top + (grid[r1 + x0] + (grid[r1 + x1] - grid[r1 + x0]) * tx - top) * ty;
    }
  }
  return out;
}

let grain: THREE.DataTexture | null = null;
/** Four tiling height patterns in one image: wood grain, brushed metal, fibres, and lumps with pits. */
export function grainTexture(): THREE.DataTexture {
  if (grain) return grain;
  const S = 512;
  const rnd = seeded(97);
  const N = (cx: number, cy: number): Float32Array => noise(S, cx, cy, rnd);
  const [w1, w2, w3, pores] = [N(3, 26), N(5, 90), N(10, 240), N(14, 190)];
  const [b1, b2] = [N(5, 256), N(22, 256)];
  const [l1, l2, l3] = [N(9, 9), N(26, 26), N(90, 90)];

  const fibre = new Float32Array(S * S).fill(0.36);
  for (let i = 0; i < 17000; i++) {
    let [x, y] = [rnd() * S, rnd() * S];
    const a = rnd() * 6.283;
    const tone = 0.25 + rnd() * 0.75;
    for (let k = 0; k < 9; k++) {
      fibre[(Math.floor(y) & (S - 1)) * S + (Math.floor(x) & (S - 1))] = tone * (0.6 + k * 0.05);
      x += Math.cos(a);
      y += Math.sin(a);
    }
  }
  const data = new Uint8Array(S * S * 4);
  const byte = (v: number): number => Math.max(0, Math.min(255, v * 255));
  for (let i = 0; i < S * S; i++) {
    data[i * 4] = byte(0.12 + w1[i] * 0.36 + w2[i] * 0.28 + w3[i] * 0.2 - (pores[i] > 0.76 ? (pores[i] - 0.76) * 1.6 : 0));
    data[i * 4 + 1] = byte(0.5 + (b1[i] - 0.5) * 0.7 + (b2[i] - 0.5) * 0.4);
    data[i * 4 + 2] = byte(fibre[i]);
    data[i * 4 + 3] = byte(0.5 + (l1[i] - 0.5) * 0.45 + (l2[i] - 0.5) * 0.35 + (l3[i] - 0.5) * 0.45 - (l3[i] < 0.16 ? 0.22 : 0));
  }
  grain = new THREE.DataTexture(data, S, S);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.anisotropy = 8;
  grain.needsUpdate = true;
  return grain;
}

let waves: THREE.DataTexture | null = null;
/** For water, tiling: the slope of a rippled surface, the net of light it throws on the bottom, and froth. */
export function waveTexture(): THREE.DataTexture {
  if (waves) return waves;
  const S = 256;
  const rnd = seeded(41);
  const [h1, h2, f1, f2] = [noise(S, 7, 7, rnd), noise(S, 15, 15, rnd), noise(S, 12, 12, rnd), noise(S, 40, 40, rnd)];
  const height = (x: number, y: number): number => { const i = (y & (S - 1)) * S + (x & (S - 1)); return h1[i] * 0.65 + h2[i] * 0.35; };
  // The net runs along the lines that are equally far from two of these points.
  const C = 6;
  const points = Array.from({ length: C * C }, (): [number, number] => [0.12 + rnd() * 0.76, 0.12 + rnd() * 0.76]);
  const net = (x: number, y: number): number => {
    const [px, py] = [(x / S) * C, (y / S) * C];
    let [a, b] = [9, 9];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [cx, cy] = [Math.floor(px) + i, Math.floor(py) + j];
      const p = points[((cy + C) % C) * C + ((cx + C) % C)];
      const d = Math.hypot(cx + p[0] - px, cy + p[1] - py);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return Math.max(0, 1 - (b - a) * 2.6) ** 2.2;
  };
  const data = new Uint8Array(S * S * 4);
  const byte = (v: number): number => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    data.set([byte(0.5 + (height(x + 2, y) - height(x - 2, y)) * 3), byte(0.5 + (height(x, y + 2) - height(x, y - 2)) * 3), byte(net(x, y)), byte(f1[i] * 0.55 + f2[i] * 0.45)], i * 4);
  }
  waves = new THREE.DataTexture(data, S, S);
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
  waves.magFilter = THREE.LinearFilter;
  waves.minFilter = THREE.LinearMipmapLinearFilter;
  waves.generateMipmaps = true;
  waves.needsUpdate = true;
  return waves;
}
/** The board from above, brighter the closer the water is to the edge of something. */
export function shoreTexture(halfW: number, halfD: number, route: { x: number; z: number }[], round: Spot[]): THREE.CanvasTexture {
  const W = 512;
  const k = W / (halfW * 2);
  const [c, x] = canvas(W, Math.round(halfD * 2 * k));
  x.fillStyle = '#000';
  x.fillRect(0, 0, W, c.height);
  x.setTransform(k, 0, 0, k, halfW * k, halfD * k);
  x.lineJoin = 'round';
  // Wide and dim first, then narrower and brighter.
  const N = 10;
  for (let i = 0; i < N; i++) {
    const out = 0.62 * (1 - i / (N - 1));
    const tone = Math.round(((i + 1) / N) * 230);
    x.strokeStyle = x.fillStyle = `rgb(${tone},${tone},${tone})`;
    x.lineWidth = (1.0 + out) * 2;
    x.beginPath();
    for (const p of route) x.lineTo(p.x, p.z);
    x.stroke();
    for (const s of round) { x.beginPath(); x.arc(s.x, s.z, s.r + out, 0, 7); x.fill(); }
    x.lineWidth = Math.max(0.05, out * 1.1);
    x.strokeRect(-halfW, -halfD, halfW * 2, halfD * 2);
  }
  return new THREE.CanvasTexture(c);
}

export interface Spot { x: number; z: number; r: number }
type RGB = [number, number, number];
/** Colours written as text are 'r,g,b' unless they say rgba. */
export interface Ground {
  /** The ground in its hollows and on its rises, and what the driest patches add. */
  low: RGB; high: RGB; dry: RGB;
  /** The worn edge of the route, the bed under it, and the shade beneath things. */
  edge: string; bed: string; dark: string;
  /** Dimples and scuffs, each with a lit side and a shaded side. */
  dimples?: { count: number; shade: string; lit: string; strength: number };
  specks?: { count: number; dark: string; light: string };
  craters?: number;
  /** Footprints that wander across it. */
  tracks?: string;
  /** Square tiles of this size, with grout of this colour. */
  tiles?: { size: number; grout: string };
}
/**
 * The whole board in one picture: the bare ground, the bed under the path, and
 * soft darkness wherever something stands. Drawn in board units.
 */
export function groundTexture(halfW: number, halfD: number, route: { x: number; z: number }[], shade: Spot[], look: Ground): THREE.CanvasTexture {
  const W = 1536;
  const k = W / (halfW * 2);
  const [c, x] = canvas(W, Math.round(halfD * 2 * k));
  const rnd = seeded(21);

  // Broad drifts of colour come from noise on a small canvas, scaled up.
  const S = 256;
  const [n1, n2] = [noise(S, 7, 5, rnd), noise(S, 24, 16, rnd)];
  const [small, sx] = canvas(S, S);
  const img = sx.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const t = Math.max(0, Math.min(1, n1[i] * 0.65 + n2[i] * 0.55 - 0.1));
    const dry = Math.max(0, n2[i] - 0.66) * 1.5;
    img.data.set([...look.low.map((v, c) => v + t * (look.high[c] - v) + dry * look.dry[c]), 255], i * 4);
  }
  sx.putImageData(img, 0, 0);
  x.drawImage(small, 0, 0, c.width, c.height);

  x.setTransform(k, 0, 0, k, halfW * k, halfD * k);
  const blob = (px: number, pz: number, r: number, rgb: string, a: number, core = 0): void => {
    const g = x.createRadialGradient(px, pz, r * core, px, pz, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.beginPath();
    x.arc(px, pz, r, 0, 7);
    x.fill();
  };
  const { dimples, specks, craters = 0, tracks, tiles, edge, bed, dark } = look;
  if (tiles) {
    const { size, grout } = tiles;
    for (let tz = -halfD; tz < halfD; tz += size) for (let tx = -halfW; tx < halfW; tx += size) {
      x.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${rnd() * 0.16})` : `rgba(0,40,90,${rnd() * 0.16})`;
      x.fillRect(tx, tz, size, size);
      x.strokeStyle = grout;
      x.lineWidth = 0.05;
      x.strokeRect(tx, tz, size, size);
    }
  }
  if (dimples) for (let i = 0; i < dimples.count; i++) {
    const [px, pz, r] = [(rnd() * 2 - 1) * halfW, (rnd() * 2 - 1) * halfD, 0.12 + rnd() * 0.3];
    blob(px + r * 0.3, pz - r * 0.3, r, dimples.shade, 0.17 * dimples.strength);
    blob(px - r * 0.3, pz + r * 0.3, r, dimples.lit, 0.24 * dimples.strength);
  }
  for (let i = 0; i < craters; i++) {
    // The window is to the left, so the far wall of each bowl catches the light and the near one is dark.
    const [px, pz, r] = [(rnd() * 2 - 1) * halfW, (rnd() * 2 - 1) * halfD, 0.14 + rnd() ** 2 * 0.5];
    blob(px, pz, r * 1.35, dimples?.lit ?? edge, 0.4, 0.6);
    blob(px, pz, r, dark, 0.42, 0.5);
    blob(px + r * 0.3, pz - r * 0.2, r * 0.62, dimples?.lit ?? edge, 0.3);
  }
  if (specks) for (let i = 0; i < specks.count; i++) {
    x.fillStyle = i % 3 ? specks.dark : specks.light;
    x.fillRect((rnd() * 2 - 1) * halfW, (rnd() * 2 - 1) * halfD, 0.03, 0.03);
  }
  if (tracks) for (let k = 0; k < 7; k++) {
    let [px, pz, a] = [(rnd() * 2 - 1) * halfW, (rnd() * 2 - 1) * halfD, rnd() * 6.28];
    x.fillStyle = tracks;
    for (let i = 0; i < 26; i++) {
      a += (rnd() - 0.5) * 0.35;
      px += Math.cos(a) * 0.3;
      pz += Math.sin(a) * 0.3;
      const side = i % 2 ? 0.08 : -0.08;
      x.beginPath();
      x.ellipse(px - Math.sin(a) * side, pz + Math.cos(a) * side, 0.075, 0.045, a, 0, 7);
      x.fill();
    }
  }
  // The trodden edge fades into the ground around it, then the bed with a ragged edge of its own.
  route.forEach((p, i) => { if (i % 6 === 0) blob(p.x + (rnd() - 0.5) * 0.5, p.z + (rnd() - 0.5) * 0.5, 1.5 + rnd() * 0.35, edge, 0.3, 0.5); });
  route.forEach((p, i) => { if (i % 2 === 0) blob(p.x + (rnd() - 0.5) * 0.22, p.z + (rnd() - 0.5) * 0.22, 1.12 + rnd() * 0.16, bed, 0.62, 0.86); });
  for (const s of shade) blob(s.x, s.z, s.r, dark, 0.62, 0.45);
  // A little shade along the inside of the wooden rim.
  for (const [ax, az, bx, bz] of [[-1, 0, 1, 0], [1, 0, -1, 0], [0, -1, 0, 1], [0, 1, 0, -1]]) {
    const g = x.createLinearGradient(ax * halfW, az * halfD, ax * halfW + bx * 0.8, az * halfD + bz * 0.8);
    g.addColorStop(0, `rgba(${dark},.55)`);
    g.addColorStop(1, `rgba(${dark},0)`);
    x.fillStyle = g;
    x.fillRect(-halfW, -halfD, halfW * 2, halfD * 2);
  }
  const t = asMap(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** The room behind the table, far out of focus: a lit window, a shelf of toys, warm walls. */
export function roomTexture(): THREE.CanvasTexture {
  const [W, H] = [1024, 512];
  const [c, x] = canvas(W, H);
  const rnd = seeded(5);
  const wall = x.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#e9d9c0');
  wall.addColorStop(0.46, '#d3b893');
  wall.addColorStop(0.56, '#8a6547');
  wall.addColorStop(1, '#3b281b');
  x.fillStyle = wall;
  x.fillRect(0, 0, W, H);
  const glow = (px: number, py: number, rx: number, ry: number, rgb: string, a: number, core = 0): void => {
    // Drawn three times so the picture joins up where it wraps.
    for (const o of [-W, 0, W]) {
      x.save();
      x.translate(px + o, py);
      x.scale(rx, ry);
      const g = x.createRadialGradient(0, 0, core, 0, 0, 1);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = g;
      x.fillRect(-1, -1, 2, 2);
      x.restore();
    }
  };
  glow(40, 210, 190, 170, '255,244,214', 0.95);
  for (const [px, py] of [[8, 190], [66, 190], [8, 244], [66, 244]]) glow(px, py, 36, 34, '255,253,240', 0.95, 0.5);
  const toys = ['226,92,84', '242,190,58', '74,130,214', '92,170,120', '236,226,204', '168,120,206'];
  for (let i = 0; i < 46; i++) glow(130 + i * 9.5 + rnd() * 6, 250 - rnd() * 15, 8 + rnd() * 9, 9 + rnd() * 12, toys[Math.floor(rnd() * toys.length)], 0.8, 0.45);
  glow(330, 272, 330, 9, '74,46,28', 0.85, 0.3);
  const t = asMap(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

/** A soft round shadow for things that move. */
export function contactTexture(): THREE.CanvasTexture {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 0.8], [0.4, 0.55], [0.75, 0.14], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Cells of the 8x8 sprite atlas. 0-9 are the digits. */
export const CELL = { star: 10, soft: 11, chip: 12, ringlet: 13, flake: 14, coin: 15, puff: 16, solid: 17, spark: 18, plus: 19, swirl: 20, note: 21, bubble: 22, drop: 23 } as const;

export function spriteAtlas(): THREE.CanvasTexture {
  const S = 128;
  const [c, x] = canvas(S * 8, S * 8);
  const at = (cell: number, draw: () => void): void => {
    x.save();
    x.translate((cell % 8) * S + S / 2, Math.floor(cell / 8) * S + S / 2);
    draw();
    x.restore();
  };
  const ink = '#2E1F16';
  const text = (s: string) => (): void => {
    x.font = `900 104px '${FACE}', 'Arial Rounded MT Bold', sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 20;
    x.strokeStyle = ink;
    x.strokeText(s, 0, 6);
    x.fillStyle = '#fff';
    x.fillText(s, 0, 6);
  };
  const star = (points: number, outer: number, inner: number): void => {
    x.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 ? inner : outer;
      const a = (i / points) * Math.PI - Math.PI / 2;
      x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    x.closePath();
  };
  for (let d = 0; d < 10; d++) at(d, text(String(d)));
  at(CELL.plus, text('+'));
  x.fillStyle = '#fff';
  at(CELL.star, () => { x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = '#fff'; star(5, 48, 24); x.fill(); x.stroke(); });
  at(CELL.spark, () => { star(4, 58, 13); x.fill(); });
  at(CELL.soft, () => {
    const gr = x.createRadialGradient(0, 0, 0, 0, 0, 60);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(-64, -64, S, S);
  });
  at(CELL.chip, () => { x.beginPath(); x.roundRect(-42, -26, 84, 52, 14); x.fill(); });
  at(CELL.ringlet, () => { x.lineWidth = 14; x.strokeStyle = '#fff'; x.beginPath(); x.arc(0, 0, 46, 0, 7); x.stroke(); });
  at(CELL.flake, () => {
    x.lineWidth = 11; x.lineCap = 'round'; x.strokeStyle = '#fff';
    for (let i = 0; i < 6; i++) {
      x.rotate(Math.PI / 3);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -52); x.moveTo(-15, -44); x.lineTo(0, -29); x.lineTo(15, -44); x.stroke();
    }
  });
  at(CELL.coin, () => {
    x.fillStyle = ink; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.fill();
    x.fillStyle = '#FFD93D'; x.beginPath(); x.arc(0, 0, 44, 0, 7); x.fill();
    x.fillStyle = '#F2A900'; x.beginPath(); x.roundRect(-9, -24, 18, 48, 8); x.fill();
  });
  at(CELL.puff, () => {
    for (const [a, b, r] of [[-20, 8, 26], [18, 12, 28], [0, -14, 30], [0, 10, 30]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
  });
  at(CELL.solid, () => { x.fillRect(-64, -64, S, S); });
  at(CELL.note, () => {
    x.lineWidth = 10; x.lineCap = 'round'; x.strokeStyle = '#fff';
    x.beginPath(); x.moveTo(-14, 30); x.lineTo(-14, -34); x.lineTo(32, -44); x.lineTo(32, 20); x.stroke();
    x.lineWidth = 16; x.beginPath(); x.moveTo(-14, -28); x.lineTo(32, -38); x.stroke();
    for (const [a, b] of [[-28, 32], [18, 22]]) { x.beginPath(); x.ellipse(a, b, 18, 13, -0.35, 0, 7); x.fill(); }
  });
  at(CELL.bubble, () => {
    const film = x.createRadialGradient(0, 0, 26, 0, 0, 56);
    film.addColorStop(0, 'rgba(255,255,255,.05)');
    film.addColorStop(0.75, 'rgba(255,255,255,.3)');
    film.addColorStop(0.94, 'rgba(255,255,255,.95)');
    film.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = film;
    x.beginPath(); x.arc(0, 0, 56, 0, 7); x.fill();
    x.fillStyle = '#fff';
    x.beginPath(); x.ellipse(-22, -24, 13, 8, -0.8, 0, 7); x.fill();
    x.beginPath(); x.arc(24, 26, 4, 0, 7); x.fill();
  });
  at(CELL.drop, () => {
    const lit = x.createRadialGradient(-10, 2, 4, 0, 12, 40);
    lit.addColorStop(0, '#fff');
    lit.addColorStop(1, 'rgba(255,255,255,.72)');
    x.fillStyle = lit;
    x.beginPath(); x.moveTo(0, -52); x.bezierCurveTo(12, -22, 34, -4, 34, 18); x.arc(0, 18, 34, 0, Math.PI); x.bezierCurveTo(-34, -4, -12, -22, 0, -52); x.fill();
  });
  at(CELL.swirl, () => {
    x.lineWidth = 13; x.lineCap = 'round'; x.strokeStyle = '#fff'; x.beginPath();
    for (let a = 0; a < 13; a += 0.3) x.lineTo(Math.cos(a) * a * 3.7, Math.sin(a) * a * 3.7);
    x.stroke();
  });
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.anisotropy = 2;
  return t;
}
