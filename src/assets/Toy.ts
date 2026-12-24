import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** [roughness, metalness, glow] baked per vertex, so one material covers every toy. */
export type Finish = readonly [number, number, number];
export const MATTE: Finish = [0.7, 0, 0];
export const SATIN: Finish = [0.45, 0, 0];
export const GLOSS: Finish = [0.25, 0, 0];
export const METAL: Finish = [0.3, 0.55, 0];
export const GLOW: Finish = [0.35, 0, 0.75];

type V3 = [number, number, number];
interface Place { p?: V3; r?: V3; s?: V3 | number; f?: Finish }

/** The single shared vinyl material: vertex colour plus per-vertex finish. */
export const vinyl = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
vinyl.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aFinish;\nvarying vec3 vFinish;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = aFinish;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFinish;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vFinish.z;');
};

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const c = new THREE.Color();

/** Accumulates chunky primitives and merges them into one draw call. */
export class Toy {
  private parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: number, { p = [0, 0, 0], r = [0, 0, 0], s = 1, f = SATIN }: Place = {}): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const sv: V3 = typeof s === 'number' ? [s, s, s] : s;
    m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), new THREE.Vector3(...sv));
    g.applyMatrix4(m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const fin = new Float32Array(n * 3);
    c.setHex(color);
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      fin.set(f, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFinish', new THREE.BufferAttribute(fin, 3));
    this.parts.push(g);
    return this;
  }
  box(w: number, h: number, d: number, color: number, at?: Place, radius = 0.09): this {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), color, at);
  }
  ball(r: number, color: number, at?: Place, seg = 16): this {
    return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), color, at);
  }
  dome(r: number, color: number, at?: Place, seg = 18): this {
    return this.add(new THREE.SphereGeometry(r, seg, 7, 0, Math.PI * 2, 0, Math.PI / 2), color, at);
  }
  cyl(top: number, bottom: number, h: number, color: number, at?: Place, seg = 18): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, seg), color, at);
  }
  /** A cylinder with a soft rolled lip, for turned-wood and moulded-plastic discs. */
  puck(r: number, h: number, color: number, at?: Place, seg = 22): this {
    const b = Math.min(0.08, h / 2.2);
    const pts = [[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, h / 2 - b], [r - b, h / 2], [0, h / 2]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    return this.add(new THREE.LatheGeometry(pts, seg), color, at);
  }
  cone(r: number, h: number, color: number, at?: Place, seg = 14): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, at);
  }
  ring(r: number, tube: number, color: number, at?: Place, seg = 20): this {
    return this.add(new THREE.TorusGeometry(r, tube, 8, seg), color, at);
  }
  pill(r: number, len: number, color: number, at?: Place): this {
    return this.add(new THREE.CapsuleGeometry(r, len, 4, 12), color, at);
  }
  gem(r: number, color: number, at?: Place): this {
    return this.add(new THREE.OctahedronGeometry(r), color, at);
  }
  gear(r: number, h: number, color: number, at: Place = {}, teeth = 8): this {
    const shape = new THREE.Shape();
    const n = teeth * 4;
    for (let i = 0; i <= n; i++) {
      const rr = i % 4 < 2 ? r : r * 0.78;
      const a = (i / n) * Math.PI * 2;
      if (i) shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else shape.moveTo(rr, 0);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
    geo.translate(0, 0, -h / 2);
    return this.add(geo, color, at);
  }

  geometry(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((g) => g.dispose());
    this.parts = [];
    merged.computeBoundingSphere();
    return merged;
  }
  mesh(): THREE.Mesh {
    return toyMesh(this.geometry());
  }
}

export function toyMesh(geo: THREE.BufferGeometry): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, vinyl);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
