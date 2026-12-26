import * as THREE from 'three';
import { Toy, toyMesh, METAL, PAINT, SATIN } from '../assets/Toy';
import { contactTexture } from '../assets/textures';
import { PALETTE as P } from './config';
import { PHONE } from './device';
import { HALF_D, HALF_W } from './Map';
import { damp } from './util';

/** How the room is lit at one moment of the day. */
interface Sky {
  sun: THREE.Color; power: number; at: THREE.Vector3;
  /** The faint light from behind, and how much the room itself gives back. */
  back: THREE.Color; fill: number; env: number;
  /** How bright the room looks behind the board. */
  room: number;
  /** How brightly the string of lights burns. */
  bulbs: number;
}
const sky = (sun: number, power: number, at: [number, number, number], back: number, fill: number, env: number, room: number, bulbs: number): Sky =>
  ({ sun: new THREE.Color(sun), power, at: new THREE.Vector3(...at), back: new THREE.Color(back), fill, env, room, bulbs });

/** A day lasts twenty waves. The campaign's ten run from morning to dusk, and Endless Mode goes on through the night. */
const DAY = 20;
const NIGHT = 12;
const HOURS: [hour: number, Sky][] = [
  [0, sky(0xffe6c4, 3.1, [-13, 19, 10.5], 0xbcd4ff, 0.55, 0.82, 1, 0)],
  [3, sky(0xfff1dc, 3.35, [-7, 23, 8.5], 0xcfe0ff, 0.6, 0.88, 1.06, 0)],
  [6, sky(0xffcf92, 3.2, [-16, 14.5, 9.5], 0xc4c8ff, 0.6, 0.74, 0.94, 0.15)],
  [8, sky(0xffa262, 2.7, [-18, 10.5, 8.5], 0xa9aaff, 0.75, 0.56, 0.62, 0.8)],
  [9, sky(0x93a4ff, 1.75, [-13, 18, 7], 0xff8f4a, 1.15, 0.42, 0.3, 1)],
  [15, sky(0x869cff, 1.8, [-11, 19, 8], 0xff8f4a, 1.15, 0.42, 0.26, 1)],
  [17, sky(0xffc3b4, 2.3, [-16, 13, 10], 0xb9c8ff, 0.7, 0.62, 0.72, 0.4)],
];
/** On the title screen it is a late afternoon, with the lights already on. */
const TITLE = sky(0xffd6a2, 3.1, [-14, 17, 10.5], 0xc4ccff, 0.62, 0.78, 0.94, 0.75);

/** Where the string hangs from. The near side of the board has none, to keep the view clear. */
const POLES: [x: number, z: number][] = (() => {
  const [x, z] = [HALF_W + 0.5, HALF_D + 0.5];
  const across = [-1, -0.5, 0, 0.5, 1].map((k): [number, number] => [k * x, -z]);
  return [[-x, z], [-x, z / 3], [-x, -z / 3], ...across, [x, -z / 3], [x, z / 3], [x, z]];
})();
const TOP = 1.62;
const SAG = 0.42;
const PER_SPAN = PHONE ? 6 : 8;
const GLASS = [0xffd27a, 0xff6a55, 0xffd27a, 0x6fb0ff, 0xffd27a, 0x74d088];

/** Moves the light along as the waves go by, and hangs a string of coloured lights that comes on toward evening. */
export class Daylight {
  readonly group = new THREE.Group();
  private scene: THREE.Scene;
  private sun: THREE.DirectionalLight;
  private back: THREE.DirectionalLight;
  private now: Sky = sky(0, 0, [0, 0, 0], 0, 0, 0, 0, 0);
  private want: Sky = TITLE;
  private asked: number | null | undefined;
  private glow = { value: 0 };
  private halo: THREE.PointsMaterial;
  private pools: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, back: THREE.DirectionalLight) {
    this.scene = scene;
    this.sun = sun;
    this.back = back;

    const rig = new Toy();
    for (const [x, z] of POLES) {
      rig.turn([[0, 0], [0.17, 0], [0.17, 0.06], [0.08, 0.12], [0.055, 0.2], [0.045, TOP - 0.26], [0.09, TOP - 0.2], [0.09, TOP - 0.14], [0, TOP - 0.12]], P.cream, { p: [x, 0.26, z], f: PAINT }, 12)
        .ball(0.12, P.red, { p: [x, TOP + 0.2, z], f: SATIN }, 12);
    }
    const at: THREE.Vector3[] = [];
    for (let i = 1; i < POLES.length; i++) {
      const [[ax, az], [bx, bz]] = [POLES[i - 1], POLES[i]];
      const point = (k: number): THREE.Vector3 => new THREE.Vector3(ax + (bx - ax) * k, TOP + 0.16 - SAG * 4 * k * (1 - k), az + (bz - az) * k);
      const line = Array.from({ length: 11 }, (_, k) => point(k / 10));
      rig.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 12, 0.018, 4), 0x2f4a38, { f: SATIN });
      for (let k = 0; k < PER_SPAN; k++) {
        const p = point((k + 0.5) / PER_SPAN);
        rig.cyl(0.035, 0.045, 0.09, P.brass, { p: [p.x, p.y - 0.03, p.z], f: METAL }, 7);
        at.push(p.setY(p.y - 0.14));
      }
    }
    const strung = toyMesh(rig.geometry(0));
    strung.receiveShadow = false;

    // Dark glass by day. The bulb's own colour lights it from inside.
    const glass = new THREE.MeshStandardMaterial({ roughness: 0.12, envMapIntensity: 1.3 });
    glass.onBeforeCompile = (shader) => {
      shader.uniforms.glow = this.glow;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float glow;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * glow;');
    };
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.105, 9, 7).scale(1, 1.25, 1), glass, at.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const tints: number[] = [];
    at.forEach((p, i) => {
      bulbs.setMatrixAt(i, m.makeTranslation(p));
      bulbs.setColorAt(i, c.setHex(GLASS[i % GLASS.length]));
      tints.push(c.r, c.g, c.b);
    });
    bulbs.frustumCulled = false;

    const soft = contactTexture();
    const spots = new THREE.BufferGeometry().setFromPoints(at);
    spots.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
    this.halo = new THREE.PointsMaterial({ size: 1.9, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const halo = new THREE.Points(spots, this.halo);
    halo.frustumCulled = false;

    // What the lights throw on the board below them.
    this.pools = new THREE.MeshBasicMaterial({ map: soft, color: 0xffb765, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.pools, POLES.length - 1);
    for (let i = 1; i < POLES.length; i++) {
      const [[ax, az], [bx, bz]] = [POLES[i - 1], POLES[i]];
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      const along = Math.abs(bx - ax) > Math.abs(bz - az);
      pools.setMatrixAt(i - 1, m.makeScale(along ? 4.6 : 3.4, 1, along ? 3.4 : 4.4).setPosition(x - Math.sign(x) * (along ? 0 : 1.2), 0.22, z + (along ? 1.2 : 0)));
    }
    pools.frustumCulled = false;
    this.group.add(strung, bulbs, halo, pools);
    this.set(null, true);
  }

  /** The time of day for a wave, or the title screen's when there is no battle. `night` holds the clock at midnight. */
  set(wave: number | null, instant = false, night = false): void {
    const hour = wave === null ? null : night ? NIGHT : Math.max(0, wave - 1) % DAY;
    if (hour !== this.asked) {
      this.asked = hour;
      this.want = hour === null ? TITLE : skyAt(hour);
    }
    if (instant) this.blend(1);
  }
  private blend(k: number): void {
    const { now, want } = this;
    now.sun.lerp(want.sun, k);
    now.back.lerp(want.back, k);
    now.at.lerp(want.at, k);
    for (const f of ['power', 'fill', 'env', 'room', 'bulbs'] as const) now[f] += (want[f] - now[f]) * k;
  }
  update(dt: number, time: number): void {
    this.blend(damp(0.7, dt));
    const { now, sun, back, scene } = this;
    sun.color.copy(now.sun);
    sun.intensity = now.power;
    sun.position.copy(now.at);
    back.color.copy(now.back);
    back.intensity = now.fill;
    scene.environmentIntensity = now.env;
    scene.backgroundIntensity = now.room;
    const lit = now.bulbs * (0.96 + Math.sin(time * 2.1) * 0.04);
    this.glow.value = lit * 2;
    this.halo.opacity = lit * 0.55;
    this.pools.opacity = lit * lit * 0.34;
  }
}

function skyAt(hour: number): Sky {
  const next = HOURS.findIndex(([h]) => h > hour);
  const [h0, a] = HOURS[(next < 0 ? HOURS.length : next) - 1];
  const [h1, b] = next < 0 ? [DAY, HOURS[0][1]] : HOURS[next];
  const k = (hour - h0) / (h1 - h0);
  const mix = (x: number, y: number): number => x + (y - x) * k;
  return {
    sun: a.sun.clone().lerp(b.sun, k), back: a.back.clone().lerp(b.back, k), at: a.at.clone().lerp(b.at, k),
    power: mix(a.power, b.power), fill: mix(a.fill, b.fill), env: mix(a.env, b.env), room: mix(a.room, b.room), bulbs: mix(a.bulbs, b.bulbs),
  };
}
