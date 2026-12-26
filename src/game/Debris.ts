import * as THREE from 'three';
import { GLOSS, METAL, Toy, vinyl } from '../assets/Toy';
import { PHONE } from './device';
import type { Engine } from './Engine';
import { rand } from './util';

interface Piece { shape: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; sx: number; sz: number; size: number; life: number; color: number }

const CAP = PHONE ? 24 : 60;
const FLOOR = 0.16;

/** The bricks, cogs and springs that a clockwork enemy comes apart into. */
export class Debris {
  readonly group = new THREE.Group();
  private live: Piece[] = [];
  private meshes: THREE.InstancedMesh[];
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private game: Engine;

  constructor(game: Engine) {
    this.game = game;
    const brick = new Toy().box(0.3, 0.17, 0.2, 0xffffff, { f: GLOSS }, 0.02);
    for (const s of [-0.07, 0.07]) brick.cyl(0.045, 0.045, 0.05, 0xffffff, { p: [s, 0.105, 0], f: GLOSS }, 10);
    const cog = new Toy().gear(0.15, 0.05, 0xe0b04a, { f: METAL }, 7);
    const coil = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => new THREE.Vector3(Math.cos(i * 1.05) * 0.085, i * 0.0145 - 0.17, Math.sin(i * 1.05) * 0.085)));
    const spring = new Toy().add(new THREE.TubeGeometry(coil, 44, 0.018, 5), 0xc9ced6, { f: METAL });
    this.meshes = [brick, cog, spring].map((toy) => {
      const m = new THREE.InstancedMesh(toy.geometry(0), vinyl, CAP);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, this.color.set(1, 1, 1));
      m.count = 0;
      m.castShadow = !PHONE;
      m.receiveShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    });
  }

  burst(x: number, y: number, z: number, color: number, n: number, speed = 1): void {
    for (let i = 0; i < n && this.live.length < CAP; i++) {
      const a = rand(0, 6.28);
      const out = rand(1, 3) * speed;
      const shape = i % 5 === 1 ? 1 : i % 5 === 3 ? 2 : 0;
      this.live.push({
        shape, x, y, z, vx: Math.cos(a) * out, vy: rand(3.5, 6.5) * Math.sqrt(speed), vz: Math.sin(a) * out, rx: rand(0, 6), ry: a, rz: 0, sx: rand(-12, 12), sz: rand(-12, 12),
        size: rand(0.75, 1.15), life: rand(1.1, 1.8), color: shape ? 0xffffff : color,
      });
    }
  }
  clear(): void { this.live.length = 0; }

  update(dt: number): void {
    const { map, particles } = this.game;
    this.live = this.live.filter((p) => {
      p.life -= dt;
      p.vy -= 17 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += p.sx * dt; p.rz += p.sz * dt;
      if (p.y < FLOOR && p.vy < 0) {
        if (map.wet(p)) { map.splash(particles, p, 0.5); return false; }
        p.y = FLOOR;
        const hard = p.vy < -1.6;
        p.vy = hard ? p.vy * -0.42 : 0;
        const grip = hard ? 0.62 : 0.2;
        p.vx *= grip; p.vz *= grip; p.sx *= grip; p.sz *= grip;
      }
      return p.life > 0;
    });
  }
  draw(): void {
    const n = [0, 0, 0];
    const d = this.dummy;
    for (const p of this.live) {
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.rx, p.ry, p.rz);
      d.scale.setScalar(p.size * Math.min(1, p.life * 4));
      d.updateMatrix();
      const m = this.meshes[p.shape];
      m.setMatrixAt(n[p.shape], d.matrix);
      m.setColorAt(n[p.shape]++, this.color.setHex(p.color));
    }
    this.meshes.forEach((m, i) => {
      m.count = n[i];
      m.visible = n[i] > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }
}
