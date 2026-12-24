import * as THREE from 'three';
import type { AudioEngine } from '../audio/AudioEngine';
import { PALETTE, START_GOLD, START_LIVES, TOWERS, type HeroId, type SkinId, type TowerKind } from './config';
import { CameraRig, type Insets } from './CameraRig';
import { Enemies } from './Enemies';
import { Hero } from './Hero';
import { GameMap, MENU_SPOT, PADS } from './Map';
import { Particles } from './Particles';
import { Powerups } from './Powerups';
import { Projectiles } from './Projectiles';
import { Towers, type Tower } from './Towers';
import { clamp, Emitter, type XZ } from './util';
import { WaveManager } from './WaveManager';

export type Mode = 'menu' | 'battle' | 'won' | 'lost';
export type EngineEvents = {
  waveStart: [wave: number, boss: boolean];
  waveCleared: [wave: number];
  bossDown: [];
  won: [];
  lost: [];
  padTap: [pad: number, tower: Tower | null];
  emptyTap: [];
  frame: [];
  resize: [];
};

export class Engine {
  readonly events = new Emitter<EngineEvents>();
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly map = new GameMap();
  readonly particles = new Particles();
  readonly audio: AudioEngine;
  readonly waves = new WaveManager(this);
  readonly enemies = new Enemies(this);
  readonly projectiles = new Projectiles(this);
  readonly towers = new Towers(this);
  readonly hero = new Hero(this);
  readonly powerups = new Powerups(this);

  mode: Mode = 'menu';
  paused = false;
  speed = 1;
  gold = START_GOLD;
  lives = START_LIVES;
  /** Screen-space stick direction, length up to 1. Written by keyboard and joystick. */
  readonly input = { x: 0, y: 0 };

  private canvas: HTMLCanvasElement;
  private insets: () => Insets;
  private range = new THREE.Group();
  private rangeNext: THREE.Mesh;
  private time = 0;
  private last = 0;
  private ratio: number;
  private slowFor = 0;
  private lookYaw = 0.42;

  constructor(canvas: HTMLCanvasElement, audio: AudioEngine, insets: () => Insets) {
    this.canvas = canvas;
    this.audio = audio;
    this.insets = insets;
    this.ratio = Math.min(window.devicePixelRatio, 2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(PALETTE.sky);
    this.light(this.scene, true);

    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false }));
    const edge = new THREE.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2);
    const rim = new THREE.Mesh(edge, new THREE.MeshBasicMaterial({ color: PALETTE.blue, transparent: true, opacity: 0.95, depthWrite: false }));
    this.rangeNext = new THREE.Mesh(edge, new THREE.MeshBasicMaterial({ color: PALETTE.yellow, transparent: true, opacity: 0.95, depthWrite: false }));
    disc.renderOrder = 2;
    rim.renderOrder = this.rangeNext.renderOrder = 3;
    this.range.add(disc, rim, this.rangeNext);
    this.range.visible = false;
    this.range.position.y = 0.19;

    this.scene.add(this.map.group, this.towers.group, this.enemies.group, this.projectiles.group, this.hero.group, this.powerups.group, this.particles.group, this.range);
    this.toMenu(true);
    window.addEventListener('resize', () => this.resize());
  }

  /** Key, fill and rim lights, a hemisphere fill, and softbox reflections for the vinyl gloss. */
  private light(scene: THREE.Scene, shadows: boolean): void {
    const key = new THREE.DirectionalLight(0xfff1dc, 2.15);
    key.position.set(-9, 21, 10);
    if (shadows) {
      key.castShadow = true;
      const size = matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
      key.shadow.mapSize.set(size, size);
      Object.assign(key.shadow.camera, { left: -18, right: 18, top: 15, bottom: -15, near: 2, far: 50 });
      key.shadow.bias = -0.0006;
      key.shadow.normalBias = 0.06;
      key.shadow.radius = 4;
    }
    const fill = new THREE.DirectionalLight(0xfff6ea, 0.75);
    fill.position.set(14, 10, 8);
    const rim = new THREE.DirectionalLight(0xffffff, 0.8);
    rim.position.set(4, 9, -16);
    scene.add(key, fill, rim, new THREE.HemisphereLight(0xffffff, 0xf0dcc0, 1.15));

    const studio = new THREE.Scene();
    studio.background = new THREE.Color(0xb4b4b4);
    const box = (x: number, y: number, z: number, w: number, h: number, power: number): void => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      studio.add(m);
    };
    box(-6, 8, 5, 6, 5, 7);
    box(8, 5, 3, 3, 7, 3);
    box(0, 5, -9, 9, 2, 4);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    scene.environment = pmrem.fromScene(studio, 0.03).texture;
    scene.environmentIntensity = 0.32;
    pmrem.dispose();
  }

  /** Renders models to small images for the menus, one per turn so that callers can pause between them. */
  *portraits(models: { group: THREE.Object3D; bg: string; yaw?: number }[]): Generator<string> {
    const scene = new THREE.Scene();
    this.light(scene, false);
    const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
    for (const { group, bg, yaw = 0.5 } of models) {
      // Set every time, because the window may have been resized during a pause.
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(224, 224, false);
      const parent = group.parent;
      scene.background = new THREE.Color(bg);
      scene.add(group);
      group.position.set(0, 0, 0);
      group.rotation.y = yaw;
      const s = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere());
      const d = (s.radius * 0.76) / Math.sin(THREE.MathUtils.degToRad(13));
      cam.position.set(s.center.x, s.center.y + d * 0.36, s.center.z + d * 0.93);
      cam.lookAt(s.center);
      this.renderer.render(scene, cam);
      const url = this.canvas.toDataURL('image/png');
      scene.remove(group);
      parent?.add(group);
      yield url;
    }
    scene.environment?.dispose();
    this.renderer.setPixelRatio(this.ratio);
  }

  start(): void {
    this.resize();
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }
  resize(): void {
    const [w, h] = [window.innerWidth, window.innerHeight];
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.rig.resize(w, h, this.insets());
    this.events.emit('resize');
  }

  // ---- match flow ----
  private wipe(): void {
    this.enemies.clear();
    this.projectiles.clear();
    this.towers.clear();
    this.powerups.clear();
    this.particles.clear();
    this.map.clear();
    this.showRange(null);
    this.audio.stopBeat();
  }
  toMenu(instant = false): void {
    this.wipe();
    this.mode = 'menu';
    this.paused = false;
    this.waves.reset(false);
    this.hero.reset(MENU_SPOT.x, MENU_SPOT.z, this.lookYaw);
    this.rig.toBattle(false, instant);
  }
  startBattle(hero: HeroId, skin: SkinId, endless: boolean): void {
    this.wipe();
    this.gold = START_GOLD;
    this.lives = START_LIVES;
    this.paused = false;
    this.waves.reset(endless);
    if (this.hero.id !== hero) this.hero.setModel(hero);
    this.towers.setSkin(skin);
    this.hero.reset(MENU_SPOT.x, MENU_SPOT.z, this.lookYaw);
    this.mode = 'battle';
    this.rig.toBattle(true);
  }
  continueEndless(): void {
    this.waves.endless = true;
    this.waves.countdown = 12;
    this.mode = 'battle';
  }
  win(): void {
    this.mode = 'won';
    this.audio.stopBeat();
    this.audio.play('win');
    for (let i = 0; i < 5; i++) this.particles.confetti(this.map.core.x - i * 4, 2, this.map.core.z - i, 30, undefined, 8);
    this.events.emit('won');
  }
  leak(damage: number, boss: boolean): void {
    if (this.mode !== 'battle') return;
    this.lives = Math.max(0, this.lives - damage);
    this.map.hit();
    this.rig.shake(boss ? 0.9 : 0.3);
    this.audio.play('leak');
    this.particles.confetti(this.map.core.x, 1.6, this.map.core.z, 10, PALETTE.coral);
    if (this.lives > 0) return;
    this.mode = 'lost';
    this.audio.stopBeat();
    this.audio.play('lose');
    this.events.emit('lost');
  }
  addGold(n: number): void { this.gold += n; }
  reward(gold: number, x: number, y: number, z: number, boss: boolean): void {
    this.addGold(gold);
    this.particles.text(x, y + 0.5, z, gold, 0xffd93d, boss ? 1 : 0.5, true);
    this.audio.play('coin');
    if (boss) this.events.emit('bossDown');
  }

  // ---- towers ----
  build(pad: number, kind: TowerKind): boolean {
    const cost = TOWERS[kind].tiers[0].cost;
    if (this.towers.at(pad) || this.gold < cost) return false;
    this.gold -= cost;
    this.towers.build(pad, kind);
    return true;
  }
  upgrade(t: Tower): boolean {
    if (!t.next || this.gold < t.next.cost) return false;
    this.gold -= t.next.cost;
    this.towers.upgrade(t);
    return true;
  }
  sell(t: Tower): void {
    this.addGold(t.sellValue);
    this.particles.text(t.x, 2, t.z, t.sellValue, 0xffd93d, 0.7, true);
    this.towers.remove(t);
    this.audio.play('sell');
  }
  showRange(at: XZ | null, range = 0, next = 0): void {
    this.range.visible = !!at;
    if (!at) return;
    this.range.position.x = at.x;
    this.range.position.z = at.z;
    this.range.scale.set(range, 1, range);
    this.rangeNext.visible = next > 0;
    this.rangeNext.scale.setScalar(next / range || 1);
  }
  /** Where a pad sits on screen, for anchoring its menu. */
  padScreen(pad: number): { x: number; y: number } { return this.rig.project(PADS[pad].x, 0.6, PADS[pad].z); }

  /** Picks the pad or tower nearest a tap, with a generous thumb-sized radius. */
  tap(x: number, y: number): void {
    if (this.mode !== 'battle' || this.paused) return;
    let best = -1;
    let bd = Infinity;
    PADS.forEach((p, i) => {
      const a = this.rig.project(p.x, 0.1, p.z);
      const edge = this.rig.project(p.x + (this.rig.portrait ? 0 : 1.3), 0.1, p.z + (this.rig.portrait ? 1.3 : 0));
      const reach = Math.max(26, Math.hypot(edge.x - a.x, edge.y - a.y));
      const top = this.towers.at(i) ? this.rig.project(p.x, 2, p.z) : a;
      const t = clamp((y - top.y) / (a.y - top.y || 1), 0, 1);
      const d = Math.hypot(x - (top.x + (a.x - top.x) * t), y - (top.y + (a.y - top.y) * t));
      if (d < reach && d < bd) { bd = d; best = i; }
    });
    if (best < 0) this.events.emit('emptyTap');
    else this.events.emit('padTap', best, this.towers.at(best) ?? null);
  }

  private move(): XZ {
    const l = Math.hypot(this.input.x, this.input.y);
    const k = l > 1 ? 1 / l : 1;
    return this.rig.toWorld(this.input.x * k, this.input.y * k);
  }
  abilityQ(): boolean { return this.mode === 'battle' && !this.paused && this.hero.abilityQ(this.move()); }
  abilityE(): boolean { return this.mode === 'battle' && !this.paused && this.hero.abilityE(); }

  // ---- loop ----
  step(dt: number): void {
    if (this.mode === 'battle') {
      this.waves.update(dt);
      this.hero.update(dt, this.move());
      this.towers.update(dt);
      this.enemies.update(dt);
    }
    this.projectiles.update(dt);
    this.powerups.update(dt);
    this.particles.update(dt);
  }

  private frame(now: number): void {
    const real = Math.min(0.1, (now - this.last) / 1000);
    this.adapt((now - this.last) / 1000);
    this.last = now;
    if (!this.paused) {
      let left = real * (this.mode === 'battle' ? this.speed : 1);
      this.time += real;
      while (left > 0) {
        const dt = Math.min(left, 1 / 30);
        this.step(dt);
        left -= dt;
      }
    }
    this.map.update(this.time, real);
    this.rig.update(real, this.time);
    this.hero.draw(this.time, this.paused ? 0 : real);
    this.particles.beginDraw();
    this.enemies.draw(this.time);
    this.towers.draw(this.time, this.rig.camera.matrixWorldInverse);
    this.projectiles.draw();
    this.particles.endDraw();
    this.beat();
    this.renderer.render(this.scene, this.rig.camera);
    this.events.emit('frame');
  }

  private beat(): void {
    const boss = this.mode === 'battle' ? this.enemies.boss() : null;
    if (boss) this.audio.startBeat();
    else this.audio.stopBeat();
    this.audio.update(!this.paused, boss ? Math.max(boss.dist / this.map.path.length, 1 - boss.hp / boss.maxHp) : 0);
  }

  /** Drops render resolution a notch when a device cannot hold about 50 FPS for two seconds. */
  private adapt(dt: number): void {
    if (dt > 0.25 || this.ratio <= 1) return;
    this.slowFor = dt > 0.0205 ? this.slowFor + dt : Math.max(0, this.slowFor - dt * 2);
    if (this.slowFor < 2) return;
    this.slowFor = 0;
    this.ratio = Math.max(1, this.ratio - 0.25);
    this.renderer.setPixelRatio(this.ratio); // the layout is unchanged, so no 'resize' event
  }
}
