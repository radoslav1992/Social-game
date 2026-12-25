import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Distance from the camera, in world units, for a pixel of the depth image. */
const DEPTH = `
  uniform sampler2D tDepth; uniform vec2 clip;
  float dist(vec2 uv) { float d = texture2D(tDepth, uv).x; return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }`;

/** Shade where surfaces meet, measured from the depth image. */
const SHADE = `
  varying vec2 vUv; uniform mat4 unproject; uniform vec2 texel; uniform float reach;
  ${DEPTH}
  vec3 at(vec2 uv) { vec4 p = unproject * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2. - 1., 1.); return p.xyz / p.w; }
  void main() {
    vec3 p = at(vUv);
    if (-p.z > 150.) { gl_FragColor = vec4(1.); return; }
    vec2 dx = vec2(texel.x, 0.), dy = vec2(0., texel.y);
    vec3 r = at(vUv + dx) - p, l = p - at(vUv - dx), t = at(vUv + dy) - p, b = p - at(vUv - dy);
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.);
    float spin = (cell.x * 4. + mod(cell.y * 5. + cell.x * 7., 16.)) * .3927;
    vec2 size = vec2(texel.x / texel.y, 1.) * reach / -p.z;
    float sum = 0.;
    for (int i = 0; i < 12; i++) {
      float k = (float(i) + .5) / 12.;
      float a = spin + float(i) * 2.39996;
      vec3 v = at(vUv + vec2(cos(a), sin(a)) * size * k) - p;
      float vv = dot(v, v);
      sum += max(0., dot(v, n) - .02 - .0012 * -p.z) / (vv + .06) * step(vv, 2.2);
    }
    gl_FragColor = vec4(vec3(1. / (1. + sum * .3)), 1.);
  }`;
/** Averages the 4 by 4 pattern above without letting shade leak across edges. */
const SMOOTH = `
  varying vec2 vUv; uniform sampler2D tShade; uniform vec2 texel;
  ${DEPTH}
  void main() {
    float d = dist(vUv), sum = 0., w = 0.;
    for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
      vec2 uv = vUv + (vec2(x, y) + .5) * texel;
      float k = max(1e-3, 1. - abs(dist(uv) - d) * 2.5);
      sum += texture2D(tShade, uv).x * k; w += k;
    }
    gl_FragColor = vec4(vec3(sum / w), 1.);
  }`;
/** Half-size copy holding colour, and how far out of focus each pixel is. */
const FOCUS = `
  varying vec2 vUv; uniform sampler2D tScene; uniform vec4 focus; uniform float blur;
  ${DEPTH}
  void main() {
    float d = dist(vUv);
    float coc = blur * max(smoothstep(focus.z, focus.w, d), 1. - smoothstep(focus.x, focus.y, d));
    gl_FragColor = vec4(min(texture2D(tScene, vUv).rgb, vec3(6.)), coc);
  }`;
/** Gathers a disc of neighbours. Sharp pixels never smear into blurred ones. */
const BOKEH = `
  varying vec2 vUv; uniform sampler2D tFocus; uniform vec2 texel; uniform float radius;
  void main() {
    vec4 mid = texture2D(tFocus, vUv);
    vec3 sum = mid.rgb; float w = 1.;
    for (int i = 1; i < 40; i++) {
      float r = sqrt(float(i) / 40.), a = float(i) * 2.39996;
      vec4 s = texture2D(tFocus, vUv + vec2(cos(a), sin(a)) * r * radius * mid.a * texel);
      float k = smoothstep(0., .25, s.a) * (.5 + dot(s.rgb, vec3(.35)));
      sum += s.rgb * k; w += k;
    }
    gl_FragColor = vec4(sum / w, mid.a);
  }`;
const BLOOM = `
  varying vec2 vUv; uniform sampler2D tFrom; uniform vec2 along; uniform float cut;
  void main() {
    vec3 sum = vec3(0.);
    float w = 0.;
    for (int i = -6; i <= 6; i++) {
      float k = exp(-float(i * i) / 14.);
      vec3 c = min(texture2D(tFrom, vUv + along * float(i)).rgb, vec3(8.));
      sum += c * smoothstep(cut, cut * 1.6 + .001, max(c.r, max(c.g, c.b))) * k; w += k;
    }
    gl_FragColor = vec4(sum / w, 1.);
  }`;
const FINISH = `
  varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tShade; uniform sampler2D tBokeh; uniform sampler2D tBloom; uniform float blur;
  ${DEPTH}
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb * mix(vec3(.16, .1, .07), vec3(1.), texture2D(tShade, vUv).x);
    if (blur > 0.) { vec4 b = texture2D(tBokeh, vUv); c = mix(c, b.rgb, smoothstep(.06, .4, b.a)); }
    gl_FragColor = vec4(c + texture2D(tBloom, vUv).rgb * .35, 1.);
    gl_FragDepth = texture2D(tDepth, vUv).x;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/**
 * Finishes the picture the way a camera would: shade in the creases, a soft glow around
 * bright things, and shallow focus on the title screen. Sprites are drawn afterwards, sharp.
 */
export class Lens {
  private scene: THREE.WebGLRenderTarget;
  private shade: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private soft: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private bloom: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private quad = new FullScreenQuad();
  private clip = { value: new THREE.Vector2() };
  private depth: { value: THREE.Texture | null };
  private pass: Record<'shade' | 'smooth' | 'focus' | 'bokeh' | 'bloom' | 'finish', THREE.ShaderMaterial>;
  private size = new THREE.Vector2();
  private renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const target = (type: THREE.TextureDataType, extra: object = {}): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, ...extra });
    this.scene = target(THREE.HalfFloatType, { samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.shade = [target(THREE.UnsignedByteType), target(THREE.UnsignedByteType)];
    this.soft = [target(THREE.HalfFloatType), target(THREE.HalfFloatType)];
    this.bloom = [target(THREE.HalfFloatType), target(THREE.HalfFloatType)];
    this.depth = { value: this.scene.depthTexture };
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { tDepth: this.depth, clip: this.clip, ...uniforms }, depthTest: false, depthWrite: false });
    const texel = { value: new THREE.Vector2() };
    const blur = { value: 0 };
    this.pass = {
      shade: make(SHADE, { unproject: { value: new THREE.Matrix4() }, texel, reach: { value: 1 } }),
      smooth: make(SMOOTH, { tShade: { value: this.shade[0].texture }, texel }),
      focus: make(FOCUS, { tScene: { value: this.scene.texture }, focus: { value: new THREE.Vector4() }, blur }),
      bokeh: make(BOKEH, { tFocus: { value: this.soft[0].texture }, texel, radius: { value: 1 } }),
      bloom: make(BLOOM, { tFrom: { value: null }, along: { value: new THREE.Vector2() }, cut: { value: 0 } }),
      finish: make(FINISH, { tScene: { value: this.scene.texture }, tShade: { value: this.shade[1].texture }, tBokeh: { value: this.soft[1].texture }, tBloom: { value: this.bloom[1].texture }, blur }),
    };
    this.pass.finish.depthTest = this.pass.finish.depthWrite = true;
    this.pass.finish.depthFunc = THREE.AlwaysDepth;
  }

  private run(pass: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = pass;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }
  /** `blur` runs from 0 (everything sharp) to 1; `subject` is how far away the sharp part is. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, sprites: THREE.Object3D, blur: number, subject: number): void {
    const { renderer, pass } = this;
    const { x: w, y: h } = renderer.getDrawingBufferSize(this.size);
    const [hw, hh, qw, qh] = [Math.ceil(w / 2), Math.ceil(h / 2), Math.ceil(w / 4), Math.ceil(h / 4)];
    if (this.scene.width !== w || this.scene.height !== h) {
      this.scene.setSize(w, h);
      for (const t of [...this.shade, ...this.soft]) t.setSize(hw, hh);
      for (const t of this.bloom) t.setSize(qw, qh);
    }
    sprites.visible = false;
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    sprites.visible = true;

    this.clip.value.set(camera.near, camera.far);
    const s = pass.shade.uniforms;
    s.unproject.value.copy(camera.projectionMatrixInverse);
    s.texel.value.set(1 / hw, 1 / hh);
    s.reach.value = camera.projectionMatrix.elements[5] * 0.5 * 0.85;
    this.run(pass.shade, this.shade[0]);
    this.run(pass.smooth, this.shade[1]);

    pass.finish.uniforms.blur.value = blur;
    if (blur > 0) {
      pass.focus.uniforms.focus.value.set(subject * 0.45, subject * 0.75, subject * 1.12, subject * 2.6);
      this.run(pass.focus, this.soft[0]);
      pass.bokeh.uniforms.radius.value = hh * 0.02;
      this.run(pass.bokeh, this.soft[1]);
    }
    const b = pass.bloom.uniforms;
    b.tFrom.value = this.scene.texture;
    b.along.value.set(1 / qw, 0);
    b.cut.value = 1.15;
    this.run(pass.bloom, this.bloom[0]);
    b.tFrom.value = this.bloom[0].texture;
    b.along.value.set(0, 1 / qh);
    b.cut.value = 0;
    this.run(pass.bloom, this.bloom[1]);

    this.run(pass.finish, null);
    renderer.autoClear = false;
    renderer.render(sprites, camera);
    renderer.autoClear = true;
  }
  dispose(): void {
    for (const t of [this.scene, ...this.shade, ...this.soft, ...this.bloom]) t.dispose();
    for (const p of Object.values(this.pass)) p.dispose();
    this.quad.dispose();
  }
}
