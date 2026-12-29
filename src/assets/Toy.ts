import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PHONE } from '../game/device';
import { grainTexture } from './textures';

/** Which surface pattern a part shows. The order matches the tables in the shader below. */
const GRAIN = { plastic: 0, wood: 1, metal: 2, cloth: 3, stone: 4, paint: 5 } as const;
/** How many times the grain image repeats per world unit, in the same order. */
const DENSITY = [0.7, 0.3, 1.1, 1.15, 0.6, 0.42];

/** [roughness, metalness, glow, grain] baked per vertex, so one material covers every toy. */
export type Finish = readonly [number, number, number, number];
export const MATTE: Finish = [0.72, 0, 0, GRAIN.plastic];
export const SATIN: Finish = [0.46, 0, 0, GRAIN.plastic];
export const GLOSS: Finish = [0.2, 0, 0, GRAIN.plastic];
export const METAL: Finish = [0.3, 0.95, 0, GRAIN.metal];
/** Ground and polished steel, with none of the brushing. */
export const CHROME: Finish = [0.24, 0.7, 0, GRAIN.plastic];
export const GLOW: Finish = [0.35, 0, 0.8, GRAIN.plastic];
export const WOOD: Finish = [0.58, 0, 0, GRAIN.wood];
/** Enamel on wood: the grain just shows through, and corners are rubbed pale. */
export const PAINT: Finish = [0.36, 0, 0, GRAIN.paint];
export const CLOTH: Finish = [0.95, 0, 0, GRAIN.cloth];
export const STONE: Finish = [0.86, 0, 0, GRAIN.stone];

type V3 = [number, number, number];
interface Place { p?: V3; r?: V3; s?: V3 | number; f?: Finish }

/** Adds the baked finish and grain to a standard material. Geometry must come from a Toy. Copies drawn with a negative tint come out golden. */
export function surfaced(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  mat.vertexColors = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: grainTexture() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFinish; attribute vec2 aGrain;
        varying vec3 vFinish; varying vec2 vGrain; varying vec4 vPick; varying vec3 vAmp;
        // Channel weights, then how far the grain moves colour, roughness and height.
        const vec4 PICK[6] = vec4[6](vec4(0,0,0,1), vec4(1,0,0,0), vec4(0,1,0,0), vec4(0,0,1,0), vec4(0,0,.35,.65), vec4(.6,0,0,.4));
        const vec3 AMP[6] = vec3[6](vec3(.04,.18,.0012), vec3(.72,.28,.007), vec3(.09,.26,.0012), vec3(.7,.0,.024), vec3(.5,.2,.03), vec3(.14,.36,.004));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        int kind = int(aFinish.w + .5);
        vFinish = aFinish.xyz; vGrain = aGrain; vPick = PICK[kind]; vAmp = AMP[kind];
        #ifdef USE_INSTANCING_COLOR
          // A tint below zero asks for the same toy cast in polished gold, with its dark parts left dark.
          if (instanceColor.r < 0.) {
            float light = dot(color, vec3(.3, .59, .11));
            vColor.rgb = -instanceColor * vec3(1., .62, .14) * smoothstep(.004, .07, light) * (.62 + .5 * sqrt(light));
            vFinish.x = .3; vFinish.y = .82;
          }
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D grainMap;
        varying vec3 vFinish; varying vec2 vGrain; varying vec4 vPick; varying vec3 vAmp;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = dot(texture2D(grainMap, vGrain), vPick);
        diffuseColor.rgb *= max(0., 1. + (grain - .5) * vAmp.x);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.x + (.5 - grain) * vAmp.y, .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <normal_fragment_maps>', PHONE ? '' : `
        // The grain is also a height, in world units, so it catches the light at any zoom.
        vec2 dh = vec2(dot(texture2D(grainMap, vGrain + dFdx(vGrain)), vPick), dot(texture2D(grainMap, vGrain + dFdy(vGrain)), vPick)) - grain;
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * vAmp.z * (dh.x * r1 + dh.y * r2));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vFinish.z;');
  };
  return mat;
}
/** The single shared material: vertex colour plus per-vertex finish. */
export const vinyl = surfaced(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }));

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const c = new THREE.Color();
const v = new THREE.Vector3();

/**
 * Spins a [radius, height] outline, listed bottom to top, around y. Gentle bends are shaded
 * smooth and sharp ones stay crisp, which is what makes a turned edge catch a highlight.
 */
function turned(outline: [number, number][], seg: number): THREE.BufferGeometry {
  const n = outline.length - 1;
  const flat = Array.from({ length: n }, (_, i): [number, number] => {
    const [dr, dy] = [outline[i + 1][0] - outline[i][0], outline[i + 1][1] - outline[i][1]];
    const l = Math.hypot(dr, dy) || 1;
    return [dy / l, -dr / l];
  });
  const cap = (i: number): boolean => outline[i][0] === 0 || outline[i + 1][0] === 0;
  const normalAt = (i: number, j: number): [number, number] => {
    const [a, b] = [flat[i], flat[j]];
    if (!b || cap(i) || cap(j) || a[0] * b[0] + a[1] * b[1] < 0.79) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  const pos: number[] = [];
  const nor: number[] = [];
  for (let i = 0; i < n; i++) {
    const [lo, hi] = [outline[i], outline[i + 1]];
    const [nl, nh] = [normalAt(i, i - 1), normalAt(i, i + 1)];
    for (let k = 0; k < seg; k++) {
      const [a0, a1] = [(k / seg) * Math.PI * 2, ((k + 1) / seg) * Math.PI * 2];
      const put = (p: [number, number], nn: [number, number], a: number): void => {
        pos.push(Math.sin(a) * p[0], p[1], Math.cos(a) * p[0]);
        nor.push(Math.sin(a) * nn[0], nn[1], Math.cos(a) * nn[0]);
      };
      if (lo[0] > 0) { put(lo, nl, a0); put(lo, nl, a1); put(hi, nh, a1); }
      if (hi[0] > 0) { put(lo, nl, a0); put(hi, nh, a1); put(hi, nh, a0); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Accumulates chunky primitives and merges them into one draw call. */
export class Toy {
  private parts: THREE.BufferGeometry[] = [];

  /** An optional `shade` attribute on the geometry (one float per vertex) multiplies the colour. */
  add(geo: THREE.BufferGeometry, color: number, { p = [0, 0, 0], r = [0, 0, 0], s = 1, f = SATIN }: Place = {}): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const shade = g.attributes.shade;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const sv: V3 = typeof s === 'number' ? [s, s, s] : s;
    g.scale(...sv);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const fin = new Float32Array(n * 4);
    c.setHex(color);
    const wear = f === PAINT || f === WOOD ? 0.3 : 0;
    const nor = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      let k = shade ? shade.getX(i) : 1;
      // Rounded box corners are the only normals that lean between axes in local space.
      if (wear && geo instanceof RoundedBoxGeometry) k *= 1 + wear * (1 - Math.max(Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i)))) * 2.4;
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
      fin.set(f, i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFinish', new THREE.BufferAttribute(fin, 4));
    g.setAttribute('aGrain', this.grain(g, DENSITY[f[3]]));
    m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), v.set(1, 1, 1));
    g.applyMatrix4(m);
    this.parts.push(g);
    return this;
  }
  /** Projects the grain from the nearest side of each triangle, running along the part's longest axis. */
  private grain(g: THREE.BufferGeometry, density: number): THREE.BufferAttribute {
    const pos = g.attributes.position;
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(v).toArray();
    const order = [0, 1, 2].sort((a, b) => size[b] - size[a]);
    const out = new Float32Array(pos.count * 2);
    // A different cut of the image for every part, so that no two planks match.
    const seed = this.parts.length * 0.377 + pos.count * 0.0131;
    const [a, b, d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1).sub(a);
      d.fromBufferAttribute(pos, i + 2).sub(a);
      const f = b.cross(d).toArray().map(Math.abs);
      const face = f.indexOf(Math.max(...f));
      const [u, w] = order.filter((x) => x !== face);
      for (let k = i; k < i + 3; k++) {
        const at = [pos.getX(k), pos.getY(k), pos.getZ(k)];
        out[k * 2] = at[u] * density + seed;
        out[k * 2 + 1] = at[w] * density + seed * 1.7;
      }
    }
    return new THREE.BufferAttribute(out, 2);
  }
  /** Small parts get a single bevel step, since their corners are only ever a pixel or two wide. */
  box(w: number, h: number, d: number, color: number, at?: Place, radius = 0.09, seg = Math.min(w, h, d) < 0.3 ? 1 : 2): this {
    return this.add(new RoundedBoxGeometry(w, h, d, seg, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), color, at);
  }
  ball(r: number, color: number, at?: Place, seg = 16): this {
    return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), color, at);
  }
  dome(r: number, color: number, at?: Place, seg = 18): this {
    return this.add(new THREE.SphereGeometry(r, seg, 7, 0, Math.PI * 2, 0, Math.PI / 2), color, at);
  }
  /** Any lathe-turned shape: a [radius, height] outline from bottom to top. */
  turn(outline: [number, number][], color: number, at?: Place, seg = 20): this {
    return this.add(turned(outline, seg), color, at);
  }
  cyl(top: number, bottom: number, h: number, color: number, at?: Place, seg = 18): this {
    const b = Math.min(0.035, h / 5, top * 0.35, bottom * 0.35);
    return this.turn([[0, -h / 2], [bottom - b, -h / 2], [bottom, -h / 2 + b], [top, h / 2 - b], [top - b, h / 2], [0, h / 2]], color, at, seg);
  }
  /** A disc with a soft rolled lip, for turned wood and moulded plastic. */
  puck(r: number, h: number, color: number, at?: Place, seg = 22): this {
    const b = Math.min(0.08, h / 2.2);
    const [i, o] = [b * 0.293, b * 0.707];
    return this.turn([[0, -h / 2], [r - b, -h / 2], [r - b + o, -h / 2 + i], [r, -h / 2 + b], [r, h / 2 - b], [r - b + o, h / 2 - i], [r - b, h / 2], [0, h / 2]], color, at, seg);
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
  /** A bevelled plate cut from a flat [x, y] outline, facing z. */
  plate(outline: [number, number][], depth: number, color: number, at?: Place, bevel = 0.03): this {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
    geo.translate(0, 0, -depth / 2);
    return this.add(geo, color, at);
  }
  gear(r: number, h: number, color: number, at: Place = {}, teeth = 8): this {
    const n = teeth * 4;
    const outline = Array.from({ length: n }, (_, i): [number, number] => {
      const rr = i % 4 < 2 ? r : r * 0.78;
      const a = (i / n) * Math.PI * 2;
      return [Math.cos(a) * rr, Math.sin(a) * rr];
    });
    return this.plate(outline, h, color, at).puck(r * 0.32, h * 1.7, color, { ...at, r: [(at.r?.[0] ?? 0) + Math.PI / 2, at.r?.[1] ?? 0, at.r?.[2] ?? 0] }, 12);
  }
  /** Runs `fn` for `n` places evenly spaced around a circle. */
  around(n: number, fn: (angle: number, i: number) => void, from = 0): this {
    for (let i = 0; i < n; i++) fn(from + (i / n) * Math.PI * 2, i);
    return this;
  }

  /** Merges the parts. `settle` darkens the lowest stretch, where light rarely reaches. */
  geometry(settle = 0.3): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((g) => g.dispose());
    this.parts = [];
    merged.computeBoundingSphere();
    if (settle > 0) {
      merged.computeBoundingBox();
      const { position: pos, color: col } = merged.attributes;
      const low = merged.boundingBox!.min.y;
      for (let i = 0; i < pos.count; i++) {
        const k = 0.62 + 0.38 * Math.min(1, (pos.getY(i) - low) / settle);
        col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
      }
    }
    return merged;
  }
  mesh(): THREE.Mesh {
    return toyMesh(this.geometry());
  }
}

export function toyMesh(geo: THREE.BufferGeometry, mat: THREE.Material = vinyl): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
