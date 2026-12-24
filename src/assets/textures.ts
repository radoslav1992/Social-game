import * as THREE from 'three';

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

export function woodTexture(): THREE.CanvasTexture {
  const [c, x] = canvas(1024, 256);
  const rnd = seeded(7);
  x.fillStyle = '#C68B59';
  x.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 70; i++) {
    const y = rnd() * 256;
    const amp = 2 + rnd() * 7;
    const ph = rnd() * 6;
    x.strokeStyle = rnd() > 0.5 ? `rgba(120,70,35,${0.08 + rnd() * 0.16})` : `rgba(255,214,164,${0.08 + rnd() * 0.14})`;
    x.lineWidth = 1 + rnd() * 4;
    x.beginPath();
    for (let px = 0; px <= 1024; px += 32) x.lineTo(px, y + Math.sin((px / 1024) * Math.PI * 4 + ph) * amp);
    x.stroke();
  }
  return asMap(c);
}

/** Moulded play-mat: soft tone blotches with a faint grid of embossed dots. */
export function matTexture(): THREE.CanvasTexture {
  const [c, x] = canvas(512, 512);
  const rnd = seeded(21);
  x.fillStyle = '#7ED4AD';
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26; i++) {
    const [px, py, r] = [rnd() * 512, rnd() * 512, 40 + rnd() * 90];
    const tone = rnd() > 0.5 ? '148,226,190' : '104,196,154';
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      const gr = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r);
      gr.addColorStop(0, `rgba(${tone},.4)`);
      gr.addColorStop(1, `rgba(${tone},0)`);
      x.fillStyle = gr;
      x.fillRect(0, 0, 512, 512);
    }
  }
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const [px, py] = [i * 64 + 32, j * 64 + 32];
    x.fillStyle = 'rgba(66,150,112,.28)';
    x.beginPath(); x.arc(px, py + 2, 7, 0, 7); x.fill();
    x.fillStyle = 'rgba(166,236,204,.75)';
    x.beginPath(); x.arc(px, py - 1, 6, 0, 7); x.fill();
  }
  return asMap(c);
}

/** Cells of the 8x8 sprite atlas. 0-9 are the digits. */
export const CELL = { star: 10, soft: 11, chip: 12, ringlet: 13, flake: 14, coin: 15, puff: 16, solid: 17, spark: 18, plus: 19, swirl: 20 } as const;

export function spriteAtlas(): THREE.CanvasTexture {
  const S = 128;
  const [c, x] = canvas(S * 8, S * 8);
  const at = (cell: number, draw: () => void): void => {
    x.save();
    x.translate((cell % 8) * S + S / 2, Math.floor(cell / 8) * S + S / 2);
    draw();
    x.restore();
  };
  const ink = '#27335A';
  const text = (s: string) => (): void => {
    x.font = "900 104px 'Grandstander Variable', 'Arial Rounded MT Bold', sans-serif";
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
