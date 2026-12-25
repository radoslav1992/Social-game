import * as THREE from 'three';
import { HALF_D, HALF_W } from './Map';
import { clamp, ease, lerp, type XZ } from './util';

export interface Insets { top: number; right: number; bottom: number; left: number }
interface Pose { pos: THREE.Vector3; look: THREE.Vector3; ox: number; oy: number }
const pose = (): Pose => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), ox: 0, oy: 0 });

/**
 * Frames the whole board inside whatever screen area the HUD leaves free. On portrait
 * screens the board is viewed from its short end, so the long axis runs up the display.
 */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 160);
  portrait = false;
  /** What the title screen looks at. */
  spot: XZ = { x: 0, z: 0 };
  /** The strip of a portrait title screen that is free for the hero, as fractions of its height. */
  hole = { top: 0.28, bottom: 0.6 };
  private w = 1;
  private h = 1;
  private battle = pose();
  private menu = pose();
  private now = pose();
  private blend = 0;
  private want = 0;
  private trauma = 0;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');

  resize(w: number, h: number, insets: Insets): void {
    this.w = w;
    this.h = h;
    this.portrait = h > w;
    this.camera.aspect = w / h;
    this.camera.clearViewOffset();
    this.fit(insets);
  }
  toBattle(on: boolean, instant = false): void {
    this.want = on ? 1 : 0;
    if (instant) this.blend = this.want;
  }
  /** 1 on the title screen, 0 once the whole board is in view. */
  get closeness(): number { return 1 - ease(this.blend); }
  /** True once it has finished moving between the title screen and the board. */
  get settled(): boolean { return this.blend === this.want; }
  /** How far the camera is from what it is looking at. */
  get subject(): number { return this.now.pos.distanceTo(this.now.look); }
  shake(amount: number): void { this.trauma = Math.min(1.1, Math.max(this.trauma, amount)); }

  /** Turns a screen-space direction (x right, y up) into board x/z. */
  toWorld(x: number, y: number): { x: number; z: number } {
    return this.portrait ? { x: -y, z: -x } : { x, z: -y };
  }

  private fit(ins: Insets): void {
    const cam = this.camera;
    const pitch = THREE.MathUtils.degToRad(this.portrait ? 60 : 53);
    const dir = this.portrait
      ? new THREE.Vector3(Math.cos(pitch), Math.sin(pitch), 0)
      : new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const free = { w: (this.w - ins.left - ins.right) / this.w, h: (this.h - ins.top - ins.bottom) / this.h };
    const corners: THREE.Vector3[] = [];
    for (const x of [-HALF_W - 0.95, HALF_W + 0.95]) for (const z of [-HALF_D - 0.95, HALF_D + 0.95]) {
      corners.push(new THREE.Vector3(x, -1.2, z), new THREE.Vector3(x, 0.6, z));
    }
    const v = new THREE.Vector3();
    const box = new THREE.Box2();
    const measure = (d: number): void => {
      cam.position.copy(dir).multiplyScalar(d);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      box.makeEmpty();
      for (const c of corners) { v.copy(c).project(cam); box.expandByPoint(new THREE.Vector2(v.x, v.y)); }
    };
    let [lo, hi] = [18, 140];
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      measure(mid);
      if ((box.max.x - box.min.x) / 2 <= free.w && (box.max.y - box.min.y) / 2 <= free.h) hi = mid;
      else lo = mid;
    }
    measure(hi);
    this.battle.pos.copy(cam.position);
    this.battle.look.set(0, 0, 0);
    this.battle.ox = (box.min.x + box.max.x) / 4 - (ins.left - ins.right) / 2 / this.w;
    this.battle.oy = -(box.min.y + box.max.y) / 4 - (ins.top - ins.bottom) / 2 / this.h;
  }

  update(dt: number, time: number): void {
    const drift = this.reduced.matches ? 0 : Math.sin(time * 0.22) * 0.22;
    const a = 0.42 + drift;
    const wide = !this.portrait;
    const { spot, hole, menu: m } = this;
    // Upright screens stand the hero, about 2.6 units with a little air, between the title and the card.
    const d = wide ? 9.6 : clamp(2.6 / ((hole.bottom - hole.top) * 0.536), 9.6, 21);
    m.look.set(spot.x, 1.15, spot.z);
    m.pos.set(spot.x + Math.sin(a) * d, 1.15 + d * (wide ? 0.266 : 0.235), spot.z + Math.cos(a) * d);
    m.ox = wide ? -0.2 : 0;
    m.oy = wide ? 0.02 : 0.5 - (hole.top + hole.bottom) / 2;

    const rate = dt / (this.reduced.matches ? 0.01 : 1.3);
    this.blend = this.want > this.blend ? Math.min(1, this.blend + rate) : Math.max(this.want, this.blend - rate);
    const k = ease(this.blend);
    const [n, b] = [this.now, this.battle];
    n.pos.lerpVectors(m.pos, b.pos, k);
    n.look.lerpVectors(m.look, b.look, k);
    n.ox = lerp(m.ox, b.ox, k);
    n.oy = lerp(m.oy, b.oy, k);

    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.reduced.matches ? 0 : this.trauma * this.trauma * 0.016;
    const cam = this.camera;
    cam.position.copy(n.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(n.look);
    cam.setViewOffset(this.w, this.h, (n.ox + Math.sin(time * 71) * s) * this.w, (n.oy + Math.cos(time * 83) * s) * this.h, this.w, this.h);
    cam.updateMatrixWorld();
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h };
  }
}
