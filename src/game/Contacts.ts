import * as THREE from 'three';
import { contactTexture } from '../assets/textures';

/** Soft dark patches under everything that moves, so that it sits on the board rather than over it. */
export class Contacts {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private m = new THREE.Matrix4();
  private n = 0;
  private cap = 260;

  constructor() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x140d08, map: contactTexture(), transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, this.cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  begin(): void { this.n = 0; }
  /** `lift` is how far off the ground the thing is: higher means smaller here, since the light creeps in. */
  add(x: number, y: number, z: number, r: number, lift = 0): void {
    if (this.n >= this.cap) return;
    const s = r / (1 + lift * 0.9);
    this.mesh.setMatrixAt(this.n++, this.m.makeScale(s, 1, s).setPosition(x, y, z));
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
