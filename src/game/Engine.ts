import * as THREE from 'three';
import type { AudioEngine } from '../audio/AudioEngine';
import { PALETTE, TOWERS, type EnemyKind, type HeroId, type SkinId, type TowerKind } from './config';
import { PHONE } from './device';
import { roomTexture } from '../assets/textures';
import { CameraRig, type Insets } from './CameraRig';
import { Contacts } from './Contacts';
import { Daylight } from './Daylight';
import { Debris } from './Debris';
import { Enemies } from './Enemies';
import { Hero } from './Hero';
import { Lens } from './Lens';
import type { BoardId } from './boards';
import type { Level } from './levels';
import { extraGold, extraLives, type Bench } from './workshop';
import { daily, PLAIN, type Twist } from './daily';
import { GameMap } from './Map';
import { Particles } from './Particles';
import { Powerups } from './Powerups';
import { Projectiles } from './Projectiles';
import { Tops } from './Tops';
import { Towers, type Tower } from './Towers';
import { clamp, Emitter, type XZ } from './util';
import { WaveManager } from './WaveManager';

export type Mode = 'menu' | 'battle' | 'won' | 'lost';
export type EngineEvents = {
  waveStart: [wave: number, boss: boolean];
  waveCleared: [wave: number];
  bossDown: [];
  /** A boss has begun a trick that only a hero can spoil. */
  trick: [kind: EnemyKind];
  won: [];
  lost: [];
  padTap: [pad: number, tower: Tower | null];
  built: [];
  emptyTap: [];
  frame: [];
  resize: [];
};

/** Everything needed to pick a battle up again. Shots in the air are left out. */
export type Snapshot = ReturnType<Engine['save']>;

/** Seconds a restored battle waits, so the player can take in the board. */
const HOLD = 2.5;

export class Engine {
  readonly events = new Emitter<EngineEvents>();
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  map: GameMap;
  readonly particles = new Particles();
  readonly contacts = new Contacts();
  readonly day: Daylight;
  readonly audio: AudioEngine;
  readonly waves = new WaveManager(this);
  readonly enemies = new Enemies(this);
  readonly projectiles = new Projectiles(this);
  readonly tops = new Tops(this);
  readonly debris = new Debris(this);
  readonly towers = new Towers(this);
  readonly hero = new Hero(this);
  readonly powerups = new Powerups(this);

  mode: Mode = 'menu';
  paused = false;
  speed = 1;
  gold = PLAIN.startGold;
  lives = PLAIN.lives;
  /** The day whose challenge this is, or null for an ordinary battle, and what that changes. */
  challenge: number | null = null;
  twist: Twist = PLAIN;
  level: Level = 1;
  /** What the player's workshop adds to this battle. The daily challenge is fought without it. */
  bench: Bench = {};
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
  private lens: Lens | null = null;
  private lookYaw = 0.42;
  private hold = 0;

  constructor(canvas: HTMLCanvasElement, audio: AudioEngine, insets: () => Insets, board: BoardId) {
    this.map = new GameMap(board);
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
    this.scene.background = roomTexture();
    this.day = new Daylight(this.scene, ...this.light(this.scene, true));

    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false }));
    const edge = new THREE.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2);
    const rim = new THREE.Mesh(edge, new THREE.MeshBasicMaterial({ color: PALETTE.markBlue, transparent: true, opacity: 0.95, depthWrite: false }));
    this.rangeNext = new THREE.Mesh(edge, new THREE.MeshBasicMaterial({ color: PALETTE.markGold, transparent: true, opacity: 0.95, depthWrite: false }));
    disc.renderOrder = 2;
    rim.renderOrder = this.rangeNext.renderOrder = 3;
    this.range.add(disc, rim, this.rangeNext);
    this.range.visible = false;
    this.range.position.y = 0.19;

    this.scene.add(this.map.group, this.day.group, this.towers.group, this.enemies.group, this.projectiles.group, this.tops.mesh, this.hero.group, this.powerups.group, this.debris.group, ...this.particles.lamps, this.contacts.mesh, this.particles.group, this.range);
    // Phones keep the plain picture, which spares the battery. Others lose it if they cannot keep up.
    if (!PHONE) this.lens = new Lens(this.renderer);
    this.toMenu(true);
    window.addEventListener('resize', () => this.resize());
  }

  /** One tall window for the main light, and a small model of the room to fill the shade and reflect in the metal. */
  private light(scene: THREE.Scene, shadows: boolean): [sun: THREE.DirectionalLight, back: THREE.DirectionalLight] {
    const sun = new THREE.DirectionalLight(0xffe6c4, 3.1);
    sun.position.set(-13, 19, 10.5);
    if (shadows) {
      sun.castShadow = true;
      const size = PHONE ? 1536 : 2048;
      sun.shadow.mapSize.set(size, size);
      Object.assign(sun.shadow.camera, { left: -16.5, right: 16.5, top: 13.5, bottom: -13.5, near: 2, far: 50 });
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.05;
      sun.shadow.radius = 3;
    }
    const back = new THREE.DirectionalLight(0xbcd4ff, 0.55);
    back.position.set(9, 8, -15);
    scene.add(sun, back);

    const room = new THREE.Scene();
    room.background = new THREE.Color(0.34, 0.31, 0.28);
    const panel = (x: number, y: number, z: number, w: number, h: number, r: number, g: number, b: number): void => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    panel(0, 9, 0, 22, 22, 0.75, 0.72, 0.68);
    panel(0, -7, 0, 30, 30, 0.3, 0.19, 0.12);
    // The window, in four panes.
    for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) panel(-7.5 + x * 1.15, 4.6 + y * 3, 6.5 + x * 1.3, 2.9, 2.6, 15, 14, 12.4);
    panel(9, 3.5, 2, 2.4, 5, 3.4, 2.5, 1.6);
    panel(1, 4, -10, 9, 1.6, 2.2, 2.4, 2.9);
    // A pale wall behind the camera, so that brass facing us has something to shine with.
    panel(4, 3.5, 11, 13, 7, 1.15, 1.05, 0.92);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    scene.environment = pmrem.fromScene(room, 0.02).texture;
    scene.environmentIntensity = 0.82;
    pmrem.dispose();
    return [sun, back];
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
    this.tops.clear();
    this.debris.clear();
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
    this.challenge = null;
    this.twist = PLAIN;
    this.level = 1;
    this.bench = {};
    this.paused = false;
    this.waves.reset(false);
    this.toSpot();
    this.rig.toBattle(false, instant);
  }
  private toSpot(): void {
    const { spot } = this.map;
    this.rig.spot = spot;
    this.hero.reset(spot.x, spot.z, this.lookYaw);
  }
  /** Swaps the board on the title screen. Only one is kept at a time, to spare phones the memory. */
  setBoard(id: BoardId): void {
    if (this.map.id === id || this.mode !== 'menu') return;
    this.scene.remove(this.map.group);
    this.map.dispose();
    this.map = new GameMap(id);
    this.scene.add(this.map.group);
    this.toSpot();
  }
  /** Starts on the board in view. For a daily challenge, name the day; it has no last wave. */
  startBattle(hero: HeroId, skin: SkinId, endless: boolean, challenge: number | null = null, level: Level = 1, bench: Bench = {}): void {
    this.wipe();
    this.challenge = challenge;
    this.twist = challenge === null ? PLAIN : daily(challenge).twist;
    this.level = challenge === null ? level : 1;
    this.bench = challenge === null ? bench : {};
    this.gold = this.twist.startGold + extraGold(this.bench);
    this.lives = this.twist.lives + extraLives(this.bench);
    this.hold = 0;
    this.paused = false;
    this.waves.reset(endless);
    if (this.hero.id !== hero) this.hero.setModel(hero);
    this.towers.setSkin(skin);
    this.toSpot();
    this.mode = 'battle';
    this.rig.toBattle(true);
  }
  save() {
    const { gold, lives, challenge, level } = this;
    return { board: this.map.id, challenge, level, gold, lives, waves: this.waves.save(), towers: this.towers.save(), enemies: this.enemies.save(), hero: this.hero.save() };
  }
  /** Goes on with a saved battle. Call it from the title screen, since the board may have to change. */
  resumeBattle(saved: Snapshot, hero: HeroId, skin: SkinId, bench: Bench = {}): void {
    this.setBoard(saved.board);
    this.startBattle(hero, skin, saved.waves.endless, saved.challenge ?? null, saved.level ?? 1, bench); // older saves do not have them
    this.gold = saved.gold;
    this.lives = saved.lives;
    this.waves.restore(saved.waves);
    this.towers.restore(saved.towers);
    this.enemies.restore(saved.enemies);
    this.hero.restore(saved.hero);
    this.hold = HOLD;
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
    this.particles.confetti(this.map.core.x, 1.6, this.map.core.z, 10, PALETTE.red);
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
    this.events.emit('built');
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
  padScreen(pad: number): { x: number; y: number } { return this.rig.project(this.map.pads[pad].x, 0.6, this.map.pads[pad].z); }

  /** Picks the pad or tower nearest a tap, with a generous thumb-sized radius. */
  tap(x: number, y: number): void {
    if (this.mode !== 'battle' || this.paused) return;
    let best = -1;
    let bd = Infinity;
    this.map.pads.forEach((p, i) => {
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
    this.tops.update(dt);
    this.debris.update(dt);
    this.map.weather(this.particles, dt);
    this.powerups.update(dt);
    this.particles.update(dt);
  }

  private frame(now: number): void {
    const real = Math.min(0.1, (now - this.last) / 1000);
    this.adapt((now - this.last) / 1000);
    this.last = now;
    if (!this.paused && this.hold > 0) this.hold -= real;
    else if (!this.paused) {
      let left = real * (this.mode === 'battle' ? this.speed : 1);
      this.time += real;
      while (left > 0) {
        const dt = Math.min(left, 1 / 30);
        this.step(dt);
        left -= dt;
      }
    }
    this.map.update(this.time, real);
    this.day.set(this.mode === 'menu' ? null : this.waves.wave, false, this.twist.night);
    this.day.update(real, this.time);
    this.rig.update(real, this.time);
    this.particles.beginDraw();
    this.hero.draw(this.time, this.paused ? 0 : real, this.rig.camera.matrixWorldInverse);
    this.contacts.begin();
    this.contacts.add(this.hero.x, 0.15, this.hero.z, 0.95, this.hero.height);
    this.enemies.draw(this.time);
    this.towers.draw(this.time, this.rig.camera.matrixWorldInverse);
    this.projectiles.draw();
    this.tops.draw(this.time);
    this.debris.draw();
    this.contacts.end();
    this.particles.endDraw();
    this.beat();
    if (this.lens) this.lens.render(this.scene, this.rig.camera, this.particles.group, this.rig.closeness, this.rig.subject);
    else this.renderer.render(this.scene, this.rig.camera);
    this.events.emit('frame');
  }

  private beat(): void {
    const boss = this.mode === 'battle' ? this.enemies.boss() : null;
    if (boss) this.audio.startBeat();
    else this.audio.stopBeat();
    this.audio.update(!this.paused, boss ? Math.max(boss.dist / this.map.path.length, 1 - boss.hp / boss.maxHp) : 0);
  }

  /** When a device cannot hold about 50 FPS for two seconds, gives up some sharpness, then the camera effects, then more sharpness. */
  private adapt(dt: number): void {
    if (this.ratio <= 1 && !this.lens) return;
    // Capped, so that coming back to a hidden tab does not count as one very slow frame.
    this.slowFor = dt > 0.0205 ? this.slowFor + Math.min(dt, 0.25) : Math.max(0, this.slowFor - dt * 2);
    if (this.slowFor < 2) return;
    this.slowFor = 0;
    if (this.lens && this.ratio <= 1.5) {
      this.lens.dispose();
      this.lens = null;
      return;
    }
    this.ratio = Math.max(1, this.ratio - 0.25);
    this.renderer.setPixelRatio(this.ratio); // the layout is unchanged, so no 'resize' event
  }
}
