import * as THREE from 'three';
import { CELL, spriteAtlas } from '../assets/textures';
import { PHONE } from './device';
import { rand } from './util';

const FLOATS = { iPos: 3, iRect: 4, iMeta: 2, iCol: 4 } as const;
type Attr = keyof typeof FLOATS;

/** Camera-facing sprites in one instanced draw call: particles, digits, health bars, lightning. */
class SpriteBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private attrs: Record<Attr, THREE.InstancedBufferAttribute>;
  private n = 0;
  private cap: number;

  constructor(cap: number, atlas: THREE.Texture, depthTest: boolean, order: number) {
    this.cap = cap;
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    geo.setAttribute('uv', quad.attributes.uv);
    const make = (name: Attr): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * FLOATS[name]), FLOATS[name]);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
    this.attrs = { iPos: make('iPos'), iRect: make('iRect'), iMeta: make('iMeta'), iCol: make('iCol') };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest, uniforms: { map: { value: atlas } },
      vertexShader: `
        attribute vec3 iPos; attribute vec4 iRect; attribute vec2 iMeta; attribute vec4 iCol;
        varying vec2 vUv; varying vec4 vCol;
        void main() {
          vec4 mv = viewMatrix * vec4(iPos, 1.0);
          float c = cos(iMeta.x), s = sin(iMeta.x);
          vec2 p = position.xy * iRect.zw;
          mv.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y) + iRect.xy;
          gl_Position = projectionMatrix * mv;
          vUv = (vec2(mod(iMeta.y, 8.0), floor(iMeta.y / 8.0)) + vec2(uv.x, 1.0 - uv.y)) / 8.0;
          vCol = iCol;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
        void main() {
          vec4 t = texture2D(map, vUv) * vCol;
          if (t.a < 0.01) discard;
          gl_FragColor = t;
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  begin(): void { this.n = 0; }
  push(x: number, y: number, z: number, ox: number, oy: number, w: number, h: number, rot: number, cell: number, color: number, alpha: number): void {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.attrs.iPos.setXYZ(i, x, y, z);
    this.attrs.iRect.setXYZW(i, ox, oy, w, h);
    this.attrs.iMeta.setXY(i, rot, cell);
    this.attrs.iCol.setXYZW(i, ((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, alpha);
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of Object.values(this.attrs)) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; rot: number; vr: number; g: number; cell: number; color: number }
interface Txt { x: number; y: number; z: number; dx: number; life: number; max: number; text: string; value: number; color: number; size: number; coin: boolean }
interface Ring { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; life: number; max: number; to: number }

const CONFETTI = [0xff6b6b, 0xffd93d, 0x4d96ff, 0xfff8e7, 0x7ed4ad];
/** The two colours a firework bursts into. */
const SHOW: [number, number][] = [[0xff3d62, 0xffd34d], [0x2f9dff, 0xf4fbff], [0xff4fc4, 0xffe27a], [0x35d873, 0xffd34d], [0x9a5bff, 0x7ff0ff]];

export class Particles {
  readonly group = new THREE.Group();
  /** Lamps for bangs and flashes. Phones go without, since every lamp costs time on every part of the picture. */
  readonly lamps: THREE.PointLight[] = PHONE ? [] : [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 9, 1.6));
  private world: SpriteBatch;
  private overlay: SpriteBatch;
  private pool: P[] = [];
  private live = 0;
  private texts: Txt[] = [];
  private liveTexts = 0;
  private rings: Ring[] = [];
  private va = new THREE.Vector3();
  private vb = new THREE.Vector3();

  constructor() {
    const atlas = spriteAtlas();
    this.world = new SpriteBatch(900, atlas, true, 5);
    this.overlay = new SpriteBatch(700, atlas, false, 9);
    this.group.add(this.world.mesh, this.overlay.mesh);
    for (let i = 0; i < 600; i++) this.pool.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, grow: 0, rot: 0, vr: 0, g: 0, cell: 0, color: 0 });
    for (let i = 0; i < 70; i++) this.texts.push({ x: 0, y: 0, z: 0, dx: 0, life: 0, max: 1, text: '', value: 0, color: 0, size: 1, coin: false });
    const geo = new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.rings.push({ mesh, life: 0, max: 1, to: 1 });
    }
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, cell: number, color: number, g = 9, grow = 0): void {
    if (this.live >= this.pool.length) return;
    const p = this.pool[this.live++];
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = p.max = life; p.size = size; p.cell = cell; p.color = color; p.g = g; p.grow = grow;
    // Drops and bubbles keep their shine on top.
    const upright = cell === CELL.bubble || cell === CELL.drop;
    p.rot = upright ? 0 : rand(0, 6.28); p.vr = upright ? 0 : rand(-9, 9);
  }
  private spray(n: number, speed: number, up: number, fn: (vx: number, vy: number, vz: number, i: number) => void): void {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28);
      const s = rand(0.35, 1) * speed;
      fn(Math.cos(a) * s, rand(0.4, 1) * up, Math.sin(a) * s, i);
    }
  }
  hit(x: number, y: number, z: number, color: number): void {
    this.spray(4, 3, 4, (vx, vy, vz, i) => this.emit(x, y, z, vx, vy, vz, rand(0.25, 0.45), rand(0.16, 0.28), i === 0 ? CELL.spark : CELL.chip, i === 0 ? 0xffffff : color, 12));
  }
  confetti(x: number, y: number, z: number, n: number, color?: number, speed = 4): void {
    this.spray(n, speed, speed * 1.7, (vx, vy, vz, i) =>
      this.emit(x, y, z, vx, vy, vz, rand(0.5, 1), rand(0.2, 0.36), i % 5 === 0 ? CELL.star : CELL.chip, color !== undefined && i % 2 ? color : CONFETTI[i % 5], 14));
  }
  /** Lights up whatever is close for a moment. */
  flash(x: number, y: number, z: number, color: number, power: number): void {
    const lamp = this.lamps.reduce((a, b) => (b.intensity < a.intensity ? b : a), this.lamps[0]);
    if (!lamp) return;
    lamp.position.set(x, y, z);
    lamp.color.setHex(color);
    lamp.intensity = power;
  }
  explosion(x: number, z: number, radius: number): void {
    this.flash(x, 1.3, z, 0xffa548, 14 * radius);
    this.emit(x, 0.5, z, 0, 0, 0, 0.2, radius * 1.8, CELL.soft, 0xfff3b0, 0, radius * 4);
    this.spray(7, radius * 1.7, 2.4, (vx, vy, vz, i) => this.emit(x, 0.4, z, vx, vy, vz, rand(0.35, 0.6), rand(0.5, 0.9), CELL.puff, i % 3 ? 0xfff8e7 : 0xffb25e, 2, -0.6));
    this.confetti(x, 0.4, z, 6, 0xff9a3d, radius * 2.4);
    this.ring(x, z, radius, 0xffd93d, 0.32);
  }
  /** Stars flying out in a ball, in two colours, no two rockets quite alike. */
  firework(x: number, y: number, z: number, radius: number): void {
    const [a, b] = SHOW[Math.floor(Math.random() * SHOW.length)];
    this.flash(x, y + 0.8, z, a, 30 + radius * 20);
    this.emit(x, y, z, 0, 0, 0, 0.14, radius * 1.4, CELL.soft, 0xffffff, 0, radius * 6);
    this.emit(x, y, z, 0, 0, 0, 0.42, radius * 2.2, CELL.soft, a, 0, radius * 2.4);
    const n = Math.round(26 + radius * 12);
    for (let i = 0; i < n; i++) {
      const up = 1 - (1.6 * (i + 0.5)) / n;
      const [h, turn] = [Math.sqrt(Math.max(0, 1 - up * up)), i * 2.39996];
      const inner = i % 3 === 0;
      const v = (0.7 + radius) * (inner ? 2.6 : 4.4) * rand(0.88, 1.08);
      this.emit(x, y, z, Math.cos(turn) * h * v, up * v * 0.9 + 1.2, Math.sin(turn) * h * v, rand(0.5, 0.9), inner ? rand(0.42, 0.6) : rand(0.5, 0.8), inner ? CELL.star : CELL.spark, inner ? b : a, 4, -0.35);
    }
    this.ring(x, z, radius, a, 0.35);
  }
  frost(x: number, z: number, radius: number, n = 6): void {
    this.ring(x, z, radius, 0xbdeeff, 0.45);
    this.spray(n, radius * 1.8, 3, (vx, vy, vz) => this.emit(x, 0.4, z, vx, vy, vz, rand(0.4, 0.8), rand(0.26, 0.46), CELL.flake, 0xe6f9ff, 5));
  }
  dust(x: number, z: number): void {
    this.emit(x + rand(-0.2, 0.2), 0.15, z + rand(-0.2, 0.2), rand(-0.5, 0.5), rand(0.4, 1), rand(-0.5, 0.5), 0.35, 0.32, CELL.puff, 0xffffff, 0, 0.5);
  }
  ring(x: number, z: number, radius: number, color: number, life = 0.4): void {
    const r = this.rings.find((k) => k.life <= 0);
    if (!r) return;
    r.life = r.max = life;
    r.to = radius;
    r.mesh.material.color.setHex(color);
    r.mesh.position.set(x, 0.2, z);
    r.mesh.scale.setScalar(0.1);
    r.mesh.visible = true;
  }
  text(x: number, y: number, z: number, value: number, color = 0xffffff, size = 0.5, coin = false): void {
    if (coin) {
      // Gold earned at nearly the same time and place adds up in one number, instead of a pile nobody can read.
      for (let i = 0; i < this.liveTexts; i++) {
        const t = this.texts[i];
        if (!t.coin || t.max - t.life > 0.35 || (t.x - x) ** 2 + (t.z - z) ** 2 > 2.4 ** 2) continue;
        t.value += value;
        t.text = `+${t.value}`;
        t.size = Math.max(size, Math.min(0.75, t.size + 0.04));
        return;
      }
    }
    if (this.liveTexts >= this.texts.length) return;
    const t = this.texts[this.liveTexts++];
    t.x = x; t.y = y; t.z = z; t.dx = rand(-0.35, 0.35);
    t.life = t.max = coin ? 0.9 : 0.65;
    t.value = Math.max(1, Math.round(value));
    t.text = (coin ? '+' : '') + t.value;
    t.color = color; t.size = size; t.coin = coin;
  }

  clear(): void {
    this.live = this.liveTexts = 0;
    for (const r of this.rings) { r.life = 0; r.mesh.visible = false; }
    for (const l of this.lamps) l.intensity = 0;
  }

  update(dt: number): void {
    for (const l of this.lamps) l.intensity = Math.max(0, l.intensity * (1 - 9 * dt) - dt * 4);
    for (let i = this.live - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pool[i] = this.pool[--this.live];
        this.pool[this.live] = p;
        continue;
      }
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.vr * dt;
      p.size = Math.max(0.02, p.size + p.grow * dt);
      if (p.y < 0.1 && p.vy < 0) { p.y = 0.1; p.vy *= -0.4; p.vx *= 0.6; p.vz *= 0.6; }
    }
    for (let i = this.liveTexts - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts[i] = this.texts[--this.liveTexts];
        this.texts[this.liveTexts] = t;
      }
    }
    for (const r of this.rings) if (r.life > 0) {
      r.life -= dt;
      const k = 1 - Math.max(0, r.life) / r.max;
      r.mesh.scale.setScalar(Math.max(0.1, r.to * (1 - (1 - k) ** 3)));
      r.mesh.material.opacity = 0.85 * (1 - k * k);
      r.mesh.visible = r.life > 0;
    }
  }

  /** Between beginDraw and endDraw, other systems may add bars, marks and bolts. */
  beginDraw(): void { this.world.begin(); this.overlay.begin(); }
  bar(x: number, y: number, z: number, w: number, h: number, frac: number, color: number): void {
    const b = h * 0.38;
    this.overlay.push(x, y, z, 0, 0, w + b * 2, h + b * 2, 0, CELL.solid, 0x2e1f16, 1);
    this.overlay.push(x, y, z, 0, 0, w, h, 0, CELL.solid, 0xf3e6cb, 1);
    this.overlay.push(x, y, z, (-w * (1 - frac)) / 2, 0, w * frac, h, 0, CELL.solid, color, 1);
  }
  mark(x: number, y: number, z: number, size: number, rot: number, cell: number, color: number, alpha = 1): void {
    this.world.push(x, y, z, 0, 0, size, size, rot, cell, color, alpha);
  }
  /** Jagged lightning, rebuilt every frame so it crackles. */
  bolt(a: THREE.Vector3, b: THREE.Vector3, view: THREE.Matrix4, color: number, width: number): void {
    const N = 7;
    const [p, n] = [this.va, this.vb];
    let [px, py, pz] = [a.x, a.y, a.z];
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const j = i === N ? 0 : 0.3;
      const [qx, qy, qz] = [a.x + (b.x - a.x) * t + rand(-j, j), a.y + (b.y - a.y) * t + rand(-j, j), a.z + (b.z - a.z) * t + rand(-j, j)];
      this.streak(p.set(px, py, pz), n.set(qx, qy, qz), view, color, width);
      [px, py, pz] = [qx, qy, qz];
    }
    this.mark(b.x, b.y, b.z, rand(0.5, 0.9), rand(0, 6), CELL.spark, 0xffffff);
  }
  /** One straight glowing line with a white middle. Overwrites the two points it is given. */
  streak(a: THREE.Vector3, b: THREE.Vector3, view: THREE.Matrix4, color: number, width: number, alpha = 1): void {
    const [x, y, z] = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
    a.applyMatrix4(view);
    b.applyMatrix4(view);
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const [len, rot] = [Math.hypot(dx, dy) + width * 0.5, Math.atan2(dy, dx)];
    this.world.push(x, y, z, 0, 0, len, width, rot, CELL.solid, color, 0.9 * alpha);
    this.world.push(x, y, z, 0, 0, len, width * 0.4, rot, CELL.solid, 0xffffff, alpha);
  }
  endDraw(): void {
    for (let i = 0; i < this.live; i++) {
      const p = this.pool[i];
      this.world.push(p.x, p.y, p.z, 0, 0, p.size, p.size, p.rot, p.cell, p.color, Math.min(1, (p.life / p.max) * 2.2));
    }
    for (let i = 0; i < this.liveTexts; i++) {
      const t = this.texts[i];
      const k = 1 - t.life / t.max;
      const s = t.size * (k < 0.18 ? 0.5 + (k / 0.18) * 0.75 : 1.25 - Math.min(0.25, (k - 0.18) * 1.2));
      const y = t.y + k * 1.1;
      const alpha = Math.min(1, (1 - k) * 3);
      const step = s * 0.56;
      const total = t.text.length + (t.coin ? 1.2 : 0);
      let ox = -((total - 1) * step) / 2;
      if (t.coin) { this.overlay.push(t.x + t.dx, y, t.z, ox, 0, s * 0.85, s * 0.85, 0, CELL.coin, 0xffffff, alpha); ox += step * 1.2; }
      for (const ch of t.text) {
        this.overlay.push(t.x + t.dx, y, t.z, ox, 0, s, s, 0, ch === '+' ? CELL.plus : +ch, t.color, alpha);
        ox += step;
      }
    }
    this.world.end();
    this.overlay.end();
  }
}
