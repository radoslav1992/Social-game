import * as THREE from 'three';
import { PHONE } from '../game/device';
import type { XZ } from '../game/util';
import { waveTexture } from './textures';

/** How many rings can be spreading over the water at once. */
const RINGS = PHONE ? 6 : 14;

const VERTEX = `
  varying vec2 vAt;`;
const FRAGMENT = `
  varying vec2 vAt;
  uniform sampler2D waves; uniform sampler2D shore; uniform vec2 half_; uniform float now; uniform vec4 rings[${RINGS}];
  // Set while the colour is worked out, and used again for the shine and the slope.
  float foam;
  /** Two sheets of ripples sliding over each other, then every ring that something has made. */
  vec2 slope(vec2 p) {
    vec2 g = texture2D(waves, p * .13 + vec2(now * .021, now * .013)).xy + texture2D(waves, p * .31 - vec2(now * .034, now * -.022)).xy * .7 - .85;
    g *= .3;
    for (int i = 0; i < ${RINGS}; i++) {
      float age = now - rings[i].z;
      if (age < 0. || age > 2.4) continue;
      vec2 d = p - rings[i].xy;
      float far = length(d) + .001, off = far - .25 - age * 1.7;
      g += d / far * cos(off * 11.) * exp(-abs(off) * 4.5) * (1. - age / 2.4) * rings[i].w;
    }
    return g;
  }
  /** Light gathered into a net on the bottom: only where two moving nets agree. */
  float net(vec2 p) {
    float a = texture2D(waves, p * .15 + vec2(now * .017, -now * .011)).z, b = texture2D(waves, p * .19 + vec2(-now * .013, now * .019) + .4).z;
    return min(a, b);
  }`;

/** Shallow water with a floor under it: ripples, moving light, and foam along whatever stands or floats in it. */
export class Water {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private uniforms: { now: { value: number }; rings: { value: THREE.Vector4[] }; waves: { value: THREE.Texture }; shore: { value: THREE.Texture }; half_: { value: THREE.Vector2 } };
  private next = 0;

  /** `shore` is a picture of the board that gets brighter toward anything the water meets. */
  constructor(halfW: number, halfD: number, level: number, shore: THREE.Texture) {
    this.uniforms = {
      now: { value: 0 }, rings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -9, 0)) },
      waves: { value: waveTexture() }, shore: { value: shore }, half_: { value: new THREE.Vector2(halfW, halfD) },
    };
    const mat = new THREE.MeshStandardMaterial({ color: 0x2fa9d8, roughness: 0.06, transparent: true, envMapIntensity: 1.15 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${VERTEX}`).replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = position.xz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${FRAGMENT}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 lean = slope(vAt);
          float near = texture2D(shore, vAt / half_ * vec2(.5, -.5) + .5).r;
          float froth = texture2D(waves, vAt * .55 + lean * .12 + now * .012).w;
          foam = smoothstep(.6, .84, near + (froth - .5) * .55 + sin(now * 1.3 + vAt.x * 1.9 + vAt.y * 1.3) * .05) * .85;
          // What lies on the bottom shifts with the slope above it, which is what makes it look deep.
          float light = net(vAt + lean * .5 + vec2(.2, -.35));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .5, .72), near * .35) + vec3(.75, .95, .85) * light * .8;
          diffuseColor.a = .46 + light * .22;
          diffuseColor = mix(diffuseColor, vec4(.93, .98, 1., .92), foam);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .7, foam);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(-lean.x, 1., -lean.y, 0.)).xyz);');
    };
    const geo = new THREE.PlaneGeometry(halfW * 2 + 0.5, halfD * 2 + 0.5).rotateX(-Math.PI / 2).translate(0, level, 0);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -1; // under every other see-through thing
  }
  /** Sets a ring spreading. The oldest one gives way. */
  ring(at: XZ, power: number): void {
    this.uniforms.rings.value[this.next].set(at.x, at.z, this.uniforms.now.value, power);
    this.next = (this.next + 1) % RINGS;
  }
  update(time: number): void { this.uniforms.now.value = time; }
  dispose(): void {
    this.uniforms.shore.value.dispose();
    this.mesh.material.dispose();
  }
}
