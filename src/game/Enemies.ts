import * as THREE from 'three';
import { ears, ENEMY_GEO, rabbit } from '../assets/enemies';
import { vinyl } from '../assets/Toy';
import { CELL } from '../assets/textures';
import { ENEMIES, hpScale, isBoss, SOAK, type Aim, type EnemyKind } from './config';
import { PHONE } from './device';
import type { Engine } from './Engine';
import { GOLDEN, SOAPY, toughness } from './levels';
import { backOut, clamp, dist2, rand, turn, type XZ } from './util';

/** What sets some enemies apart on the harder levels. */
export type Trait = 'golden' | 'bubbled';

export class Enemy implements XZ {
  uid = 0;
  alive = false;
  kind: EnemyKind = 'grunt';
  wave = 1;
  x = 0; z = 0; yaw = 0; dist = 0; lane = 0;
  hp = 1; maxHp = 1; armor = 0; speed = 1;
  age = 0; hop = 0;
  slow = 0; slowT = 0; stunT = 0; frozenT = 0;
  /** Seconds it will keep running back the way it came. */
  fearT = 0;
  /** Seconds it will stay wet, and how far a jet of water still has to carry it back. */
  soakT = 0;
  shove = 0;
  /** What is left of the bubble around a duck, or around others on the hardest level. It takes every hit until it bursts. */
  shield = 0;
  golden = false;
  /** Seconds it will stay a rabbit: slow, and without its armor. Bosses only slow down a little and lose their armor. They do grow ears. */
  rabbitT = 0;
  hitT = 0; showBar = 0;
  shownDmg = 0; shownT = 0;
  /** Seconds until a boss next does its trick: a slam, a dive under the boards, a jump ahead or a bubble. */
  trickT = 0;
  /** Below the boards, where only `dig` hits reach. `sink` is how far down it is drawn. */
  under = false;
  sink = 0;
  /** Snowballs a snowman has lost. Each one leaves it smaller and faster. */
  lost = 0;
  /** How big it was made, for days when everyone is larger or smaller. */
  scale = 1;
  get size(): number { return this.scale * (1 - this.lost * 0.14); }
  get radius(): number { return ENEMIES[this.kind].radius * this.size; }
  get height(): number { return ENEMIES[this.kind].height * this.size; }
  get boss(): boolean { return isBoss(this.kind); }
}

export interface HitOpts { slow?: number; slowTime?: number; stun?: number; freeze?: number; fear?: number; knock?: number; pierce?: boolean; color?: number;
  /** The part of a second this hit stands for. Beams tick, and armor must not count in full each time. */
  tick?: number;
  /** Spoils a boss's trick: brings up one that is under the boards, stops one that is about to jump, and bursts a bubble. */
  dig?: boolean;
  /** Drives it back along the route, and leaves it wet. */
  shove?: number;
  /** Electricity, which hurts more when wet. */
  shock?: boolean;
  /** Turns it into a rabbit for this long. */
  rabbit?: number;
  /** Pays extra if this is what knocks it out. */
  loot?: boolean }

const CAP: Record<EnemyKind, number> = { grunt: 70, runner: 70, tank: 50, swarm: 120, snowling: 120, alien: 70, frog: 70, duckling: 120, boss: 6, crab: 6, snowman: 6, saucer: 6, duck: 6 };
const TINT: Record<EnemyKind, number> = { grunt: 0x8257d8, runner: 0xf08a2e, tank: 0x8d9cb4, swarm: 0xdc3a7c, snowling: 0xd8ecf8, alien: 0x7cc84a, frog: 0x3f9e4d, duckling: 0xffd23c, boss: 0xb92f5f, crab: 0xe0532f, snowman: 0xd8ecf8, saucer: 0x5fd0c0, duck: 0xffcb2e };
const SAND = 0xecd3a0;
const KINDS = Object.keys(CAP) as EnemyKind[];

/** How long a boss stands still before its trick. The saucer takes its time, so that a hero can get there. */
const WIND_UP: Partial<Record<EnemyKind, number>> = { boss: 0.55, crab: 0.55, saucer: 1.7, duck: 1 };
/** How far the saucer jumps. */
const JUMP = 5.5;
/** How much of its full health a duck's bubble can take, and how quickly water carries things. */
const BUBBLE = 0.16;
const CURRENT = 9;
/** The most bubbles that are drawn at once. */
const BUBBLES = 48;
/** A frog sits for part of each leap's time, then covers the whole length at once. */
const LEAP = { length: 2.5, sit: 0.42 };
/** Rabbits: how fast they get along, and where the ears go on each boss: how high, how far forward, how large. */
const RABBIT = { speed: 0.3, cap: 60, tint: 0xffb3d6 };
const EARS: Partial<Record<EnemyKind, [number, number, number]>> = { boss: [3.65, 0, 2.3], crab: [2.35, 0.1, 2.4], snowman: [4.05, 0, 2.2], saucer: [2.45, 0, 2.1], duck: [3.35, 0.15, 2.3] };
const airborne = (hop: number): number => clamp((hop - Math.floor(hop) - LEAP.sit) / (1 - LEAP.sit), 0, 1);
const leapt = (hop: number): number => { const u = airborne(hop); return (Math.floor(hop) + u * u * (3 - 2 * u)) * LEAP.length; };
const winding = (e: Enemy): boolean => !e.under && e.trickT < (WIND_UP[e.kind] ?? 0);

export class Enemies {
  readonly group = new THREE.Group();
  readonly list: Enemy[] = [];
  private free: Enemy[] = [];
  private uid = 1;
  private body = {} as Record<EnemyKind, THREE.InstancedMesh>;
  private key = {} as Record<EnemyKind, THREE.InstancedMesh | null>;
  private keyAt = {} as Record<EnemyKind, [number, number, number]>;
  private flat = {} as Record<EnemyKind, boolean>;
  private bubbles: THREE.InstancedMesh;
  private rabbits: THREE.InstancedMesh;
  private ears: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private keyDummy = new THREE.Object3D();
  private color = new THREE.Color();
  private probe: XZ = { x: 0, z: 0 };
  private game: Engine;

  constructor(game: Engine) {
    this.game = game;
    this.dummy.add(this.keyDummy);
    this.dummy.rotation.order = 'YXZ';
    const make = (g: THREE.BufferGeometry, cap: number): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(g, vinyl, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, this.color.set(1, 1, 1));
      m.count = 0;
      m.receiveShadow = true;
      m.castShadow = !PHONE; // phones make do with the soft patch underneath
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.rabbits = make(rabbit(), RABBIT.cap);
    this.ears = make(ears(), 6);
    for (const kind of KINDS) {
      const geo = ENEMY_GEO[kind]();
      this.body[kind] = make(geo.body, CAP[kind]);
      this.key[kind] = geo.key ? make(geo.key, CAP[kind]) : null;
      this.keyAt[kind] = geo.keyAt;
      this.flat[kind] = !!geo.flat;
    }
    // Soap film: almost nothing in the middle, all colours toward the rim.
    const film = new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, roughness: 0.03, transparent: true, depthWrite: false, iridescence: 1, iridescenceIOR: 1.7, envMapIntensity: 2 });
    film.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
        diffuseColor.a = .07 + .78 * pow(edge, 2.5) + min(.6, dot(totalSpecular, vec3(.22)));
        #include <opaque_fragment>`);
    };
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 40, 26), film, BUBBLES);
    this.bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bubbles.count = 0;
    this.bubbles.frustumCulled = false;
    this.bubbles.renderOrder = 3;
    this.group.add(this.bubbles);
  }

  spawn(kind: EnemyKind, wave: number, dist = 0, trait?: Trait): void {
    if (this.list.filter((e) => e.kind === kind).length >= CAP[kind]) return;
    const def = ENEMIES[kind];
    const { twist } = this.game;
    const e = this.free.pop() ?? new Enemy();
    Object.assign(e, {
      uid: this.uid++, alive: true, kind, wave, dist, age: 0, hop: rand(0, 3), slow: 0, slowT: 0, stunT: 0, frozenT: 0, fearT: 0, soakT: 0, shove: 0, shield: 0, rabbitT: 0, lost: 0, golden: trait === 'golden', scale: twist.size * (trait === 'golden' ? GOLDEN.size : 1), hitT: 0, showBar: 0, shownDmg: 0, shownT: 0,
      trickT: 6, under: false, sink: 0, lane: isBoss(kind) ? 0 : kind === 'swarm' || kind === 'snowling' || kind === 'duckling' ? rand(-0.62, 0.62) : rand(-0.3, 0.3),
      armor: def.armor * (1 + (wave - 1) * 0.12), speed: def.speed * twist.speed * rand(0.95, 1.05) * (1 + Math.max(0, wave - 10) * 0.015),
    });
    e.maxHp = e.hp = Math.round(def.hp * hpScale(wave) * toughness(this.game.map.id, this.game.level) * twist.hp * (e.golden ? GOLDEN.hp : 1));
    if (trait === 'bubbled') e.shield = e.maxHp * SOAPY;
    this.place(e);
    this.list.push(e);
    this.game.particles.confetti(e.x, 0.6, e.z, e.boss ? 24 : 4, TINT[kind]);
    if (e.boss) this.game.rig.shake(0.5);
  }

  private place(e: Enemy): void {
    const path = this.game.map.path;
    path.at(Math.min(e.dist + 0.35, path.length), this.probe);
    path.at(Math.max(0, e.dist - 0.35), e);
    const [dx, dz] = [this.probe.x - e.x, this.probe.z - e.z];
    const l = Math.hypot(dx, dz) || 1;
    const yaw = Math.atan2(dx, dz) + (e.fearT > 0 ? Math.PI : 0);
    e.yaw = e.age === 0 ? yaw : turn(e.yaw, yaw, 0.25);
    path.at(e.dist, e);
    e.x += (dz / l) * e.lane;
    e.z -= (dx / l) * e.lane;
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (!e.alive) { this.recycle(i); continue; }
      e.age += dt;
      e.hitT = Math.max(0, e.hitT - dt * 6);
      e.showBar = Math.max(0, e.showBar - dt);
      this.flushDamage(e, dt);
      e.sink = clamp(e.sink + (e.under ? dt : -dt) * 3.5, 0, 1);
      e.soakT = Math.max(0, e.soakT - dt);
      if (e.rabbitT > 0 && (e.rabbitT -= dt) <= 0) { e.rabbitT = 0; this.poof(e); }
      if (e.shove > 0) {
        const back = Math.min(e.shove, CURRENT * dt);
        e.shove -= back;
        e.dist = Math.max(0, e.dist - back);
        this.place(e);
        continue;
      }
      if (e.frozenT > 0) { e.frozenT -= dt; continue; }
      if (e.stunT > 0) { e.stunT -= dt; continue; }
      if (e.slowT > 0) e.slowT -= dt;
      else e.slow = 0;
      if (e.fearT > 0) {
        e.fearT -= dt;
        const step = e.speed * 1.25 * dt;
        e.dist = Math.max(0, e.dist - step);
        e.hop += e.kind === 'frog' ? step / LEAP.length : step * 4;
        this.place(e);
        continue;
      }
      if (e.kind === 'snowman') {
        if (e.lost < 2 && e.hp < e.maxHp * (1 - (e.lost + 1) / 3)) this.shed(e);
      } else if (e.kind === 'saucer') {
        const before = winding(e);
        e.trickT -= dt;
        if (!before && winding(e)) { this.game.audio.play('charge'); this.game.events.emit('trick', e.kind); }
        if (e.trickT <= 0) this.jump(e);
      } else if (e.kind === 'duck') {
        e.trickT -= dt;
        if (e.trickT <= 0) this.blow(e);
      } else if (e.kind === 'boss') {
        e.trickT -= dt;
        if (e.trickT <= 0) this.slam(e);
      } else if (e.kind === 'crab') {
        e.trickT -= dt;
        if (e.trickT <= 0) { if (e.under) this.surface(e, 7); else this.dive(e); }
        if (e.under && Math.random() < dt * 22) this.game.particles.emit(e.x + rand(-0.5, 0.5), 0.3, e.z + rand(-0.5, 0.5), rand(-1, 1), rand(1, 2.4), rand(-1, 1), 0.5, 0.5, CELL.puff, SAND, 5, 0.4);
      }
      if (winding(e)) continue;
      const tame = e.rabbitT > 0 && !e.boss;
      const step = e.speed * (tame ? Math.min(RABBIT.speed, 1 - e.slow) : 1 - e.slow) * (e.under ? 1.8 : 1) * (1 + e.lost * 0.18) * dt;
      if (tame) e.dist += step;
      else if (e.kind === 'frog') {
        const from = leapt(e.hop);
        e.hop += step / LEAP.length;
        e.dist += leapt(e.hop) - from;
      } else {
        e.dist += step;
        e.hop += step * (e.boss ? 1.7 : e.kind === 'tank' ? 2.6 : e.kind === 'alien' ? 1.7 : 3.4);
      }
      if (e.dist >= this.game.map.path.length - 1.1) {
        this.game.leak(ENEMIES[e.kind].leak, e.boss);
        e.alive = false;
        this.recycle(i);
        continue;
      }
      this.place(e);
    }
  }
  private recycle(i: number): void {
    this.free.push(this.list[i]);
    this.list[i] = this.list[this.list.length - 1];
    this.list.pop();
  }

  private slam(e: Enemy): void {
    e.trickT = 7;
    const { particles, rig, audio, towers, hero } = this.game;
    rig.shake(0.7);
    audio.play('slam');
    particles.ring(e.x, e.z, 4.4, 0xff6b6b, 0.5);
    particles.confetti(e.x, 0.3, e.z, 14, 0xffffff, 5);
    towers.stun(e, 4.4, 2);
    hero.knockBack(e, 3.6);
  }
  /** Towers lose sight of it, and it hurries along until it comes up for air or the hero digs it out. */
  private dive(e: Enemy): void {
    e.under = true;
    e.trickT = 3.4;
    this.game.audio.play('dash');
    this.game.particles.confetti(e.x, 0.3, e.z, 22, SAND, 5);
    this.game.events.emit('trick', e.kind);
  }
  private surface(e: Enemy, next: number): void {
    e.under = false;
    e.trickT = next;
    this.game.audio.play('boom');
    this.game.rig.shake(0.35);
    this.game.particles.confetti(e.x, 0.4, e.z, 26, SAND, 6);
    this.game.particles.ring(e.x, e.z, 2.4, SAND, 0.4);
  }

  /** The bottom ball breaks up into snowlings, and what is left hurries on. */
  private shed(e: Enemy): void {
    e.lost++;
    e.stunT = 0.5;
    for (let i = 0; i < 6; i++) this.spawn('snowling', e.wave, clamp(e.dist + rand(-1.7, 1.3), 0, this.game.map.path.length - 3));
    this.game.particles.frost(e.x, e.z, 2.6, 22);
    this.game.particles.confetti(e.x, 0.8, e.z, 26, 0xffffff, 6);
    this.game.rig.shake(0.4);
    this.game.audio.play('shatter');
    this.game.audio.play('boom');
  }
  /** Vanishes here and appears further along, though never right on top of the crystal. */
  private jump(e: Enemy): void {
    e.trickT = 7.5;
    const { particles, rig, audio, map } = this.game;
    for (let i = 0; i < 2; i++) {
      particles.ring(e.x, e.z, 2.6, 0x7fffe4, 0.45);
      particles.confetti(e.x, 1.4, e.z, 16, 0x7fffe4, 5);
      if (i) break;
      e.dist = Math.max(e.dist, Math.min(e.dist + JUMP, map.path.length - 5));
      this.place(e);
    }
    e.age = 0.12; // pops in again
    rig.shake(0.35);
    audio.play('warp');
  }
  /** Blows a bubble around itself. Towers can wear it out in time, but one good poke will do. */
  private blow(e: Enemy): void {
    e.shield = e.maxHp * BUBBLE;
    e.trickT = 9;
    const { particles, audio, events } = this.game;
    audio.play('bubble');
    particles.ring(e.x, e.z, 2.6, 0xbfeaff, 0.5);
    for (let i = 0; i < 14; i++) particles.emit(e.x, 1.4, e.z, rand(-3, 3), rand(0.5, 3), rand(-3, 3), rand(0.7, 1.4), rand(0.2, 0.5), CELL.bubble, 0xe4f7ff, -0.4);
    events.emit('trick', e.kind);
  }
  /** A puff of smoke and a few stars, for turning into a rabbit and back. */
  private poof(e: Enemy): void {
    const { particles } = this.game;
    for (let i = 0; i < 5; i++) particles.emit(e.x + rand(-0.4, 0.4), e.height * rand(0.2, 0.8), e.z + rand(-0.4, 0.4), rand(-1.4, 1.4), rand(0.4, 1.8), rand(-1.4, 1.4), rand(0.35, 0.6), rand(0.6, 1) * e.radius * 1.8, CELL.puff, i % 2 ? 0xffffff : RABBIT.tint, 0, 0.6);
    for (let i = 0; i < 3; i++) particles.emit(e.x, e.height * 0.7, e.z, rand(-2.4, 2.4), rand(2, 4), rand(-2.4, 2.4), rand(0.5, 0.8), rand(0.2, 0.34), CELL.star, 0xffd93d, 7);
  }
  private burst(e: Enemy, poked: boolean): void {
    e.shield = 0;
    if (poked) { e.stunT = e.boss ? 1.6 : 0.6; e.trickT = 9; }
    const { particles, audio, rig, map } = this.game;
    audio.play('burst');
    if (e.boss) rig.shake(0.3);
    particles.ring(e.x, e.z, e.boss ? 3 : 1.4, 0xbfeaff, 0.35);
    map.splash(particles, e, 3);
    for (let i = 0; i < 18; i++) particles.emit(e.x + rand(-1, 1), 1.5 + rand(-1, 1), e.z + rand(-1, 1), rand(-5, 5), rand(0, 5), rand(-5, 5), rand(0.3, 0.6), rand(0.16, 0.34), i % 3 ? CELL.drop : CELL.bubble, 0xd9f4ff, 11);
  }
  /** Draws a crowd together for a moment. Only that stretch of the route is caught, not one that passes close by. */
  gather(at: XZ, dist: number, r: number, dt: number): Enemy[] {
    const caught = this.within(at, r).filter((e) => !e.under && Math.abs(e.dist - dist) < r + 2.5);
    for (const e of caught) {
      if (e.boss) continue;
      const to = dist + ((e.uid % 5) - 2) * 0.28 - e.dist;
      e.dist += clamp(to, -4.5 * dt, 4.5 * dt);
      this.place(e);
    }
    return caught;
  }

  damage(e: Enemy, amount: number, o: HitOpts = {}): void {
    if (!e.alive) return;
    if (o.dig && e.kind === 'saucer' && winding(e) && e.trickT > 0) {
      e.trickT = 7.5;
      e.stunT = 1.6;
      this.game.audio.play('shatter');
      this.game.particles.ring(e.x, e.z, 2.4, 0xffd34d, 0.4);
      this.game.particles.confetti(e.x, 1.6, e.z, 20, 0x7fffe4, 5);
    }
    if (e.under) {
      if (!o.dig) return;
      this.surface(e, 8);
      e.stunT = 1.2;
    }
    if (o.shock && e.soakT > 0) amount *= SOAK.shock;
    const dealt = o.pierce || e.rabbitT > 0 ? amount : Math.max(amount * 0.3, amount - e.armor * (o.tick ?? 1));
    if (e.shield > 0) {
      e.shield -= dealt;
      if (o.dig || e.shield <= 0) this.burst(e, !!o.dig);
      else if (Math.random() < 0.3) this.game.particles.emit(e.x + rand(-1, 1), rand(1, 3), e.z + rand(-1, 1), 0, 0.4, 0, 0.4, 0.4, CELL.bubble, 0xffffff, 0);
      if (!o.dig) return;
    }
    e.hp -= dealt;
    e.hitT = 1;
    e.showBar = 2.5;
    e.shownDmg += dealt;
    const tough = e.boss ? 0.35 : 1;
    if (o.slow && o.slow * (e.boss ? 0.6 : 1) >= e.slow) {
      e.slow = o.slow * (e.boss ? 0.6 : 1);
      e.slowT = o.slowTime ?? 1.6;
    }
    if (o.rabbit) {
      if (e.rabbitT <= 0) this.poof(e);
      e.rabbitT = Math.max(e.rabbitT, o.rabbit);
    }
    if (o.stun) e.stunT = Math.max(e.stunT, o.stun * tough);
    if (o.fear) e.fearT = Math.max(e.fearT, o.fear * tough);
    if (o.freeze) e.frozenT = Math.max(e.frozenT, o.freeze * tough);
    if (o.knock) { e.dist = Math.max(0, e.dist - o.knock * (e.boss ? 0.15 : e.kind === 'tank' ? 0.5 : 1)); this.place(e); }
    if (o.shove) {
      // A second jet does less to something that is still wet, or a few pumps would hold a wave forever.
      e.shove = Math.max(e.shove, o.shove * (e.boss ? 0.15 : e.kind === 'tank' ? 0.5 : 1) * (e.soakT > 0 ? 0.6 : 1));
      e.soakT = SOAK.time;
    }
    if (e.hp <= 0) this.kill(e, o.loot);
    else this.game.particles.hit(e.x, e.height * 0.6, e.z, o.color ?? TINT[e.kind]);
  }
  /** Hits within a quarter second are summed into one number, which keeps beams readable. */
  private flushDamage(e: Enemy, dt: number, force = false): void {
    e.shownT -= dt;
    if (e.shownDmg <= 0 || (e.shownT > 0 && !force)) return;
    const big = e.shownDmg > 60;
    this.game.particles.text(e.x, e.height + 0.2, e.z, e.shownDmg, big ? 0xffd93d : 0xffffff, big ? 0.78 : 0.56);
    e.shownDmg = 0;
    e.shownT = 0.24;
  }
  private kill(e: Enemy, loot = false): void {
    e.alive = false;
    this.flushDamage(e, 0, true);
    const { particles, debris, audio, rig } = this.game;
    const { boss } = e;
    const gold = Math.max(1, Math.round(ENEMIES[e.kind].gold * this.game.twist.gold * (e.golden ? GOLDEN.gold : 1)));
    if (e.kind !== 'snowling' && e.kind !== 'snowman') debris.burst(e.x, e.height * 0.45, e.z, TINT[e.kind], boss ? 26 : e.kind === 'swarm' || e.kind === 'duckling' ? 1 : 3, boss ? 2 : 1);
    particles.confetti(e.x, e.height * 0.5, e.z, boss ? 70 : e.kind === 'swarm' ? 5 : 10, TINT[e.kind], boss ? 8 : 4);
    if (boss) { rig.shake(1); particles.ring(e.x, e.z, 5, 0xffd93d, 0.7); audio.play('meteor'); }
    else audio.play('pop');
    this.game.reward(gold + (loot ? Math.max(1, Math.round(gold / 2)) : 0), e.x, e.height, e.z, boss);
  }

  /** The enemy to go for within range, normally the one closest to the core. Towers aim with this, so it misses any that are under the boards. */
  leader(p: XZ, range: number, skip?: Set<Enemy>, aim: Aim = 'first'): Enemy | null {
    let best: Enemy | null = null;
    let most = -Infinity;
    for (const e of this.list) {
      if (!e.alive || e.under || skip?.has(e) || dist2(p, e) >= (range + e.radius) ** 2) continue;
      // The toughest is judged by its full health, so that towers do not swing between two of a kind.
      const score = aim === 'first' ? e.dist : aim === 'last' ? -e.dist : aim === 'near' ? -dist2(p, e) : e.maxHp * 1000 + e.dist;
      if (score > most) { most = score; best = e; }
    }
    return best;
  }
  nearest(p: XZ, range: number, skip?: Enemy): Enemy | null {
    let best: Enemy | null = null;
    let bd = Infinity;
    for (const e of this.list) {
      const d = dist2(p, e);
      if (e.alive && e !== skip && d < bd && d < (range + e.radius) ** 2) { best = e; bd = d; }
    }
    return best;
  }
  /** Everything touched by a straight line from `p`. */
  along(p: XZ, yaw: number, length: number, half: number): Enemy[] {
    const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)];
    return this.list.filter((e) => {
      const [dx, dz] = [e.x - p.x, e.z - p.z];
      const on = dx * sx + dz * sz;
      return e.alive && on > -e.radius && on < length + e.radius && Math.abs(dx * sz - dz * sx) < half + e.radius;
    });
  }
  within(p: XZ, r: number): Enemy[] {
    return this.list.filter((e) => e.alive && dist2(p, e) < (r + e.radius) ** 2);
  }
  /** The spot with the most health packed around it, for the meteor. */
  densest(radius: number): XZ | null {
    let best: XZ | null = null;
    let score = 0;
    for (const e of this.list) {
      const s = this.within(e, radius).reduce((sum, o) => sum + o.hp, 0);
      if (e.alive && s > score) { score = s; best = { x: e.x, z: e.z }; }
    }
    return best;
  }
  freezeAll(seconds: number): void {
    for (const e of this.list) { if (e.under) this.surface(e, 7); e.frozenT = Math.max(e.frozenT, seconds); this.game.particles.frost(e.x, e.z, 0.8, 2); }
  }
  boss(): Enemy | null { return this.list.find((e) => e.boss && e.alive) ?? null; }
  save() { return this.list.filter((e) => e.alive).map((e) => ({ ...e })); }
  restore(saved: ReturnType<Enemies['save']>): void {
    // Always a new one: an older save may lack a field, and a used one would bring its own value.
    for (const s of saved) this.list.push(Object.assign(new Enemy(), s, { uid: this.uid++ }));
  }
  clear(): void {
    this.free.push(...this.list);
    this.list.length = 0;
  }

  draw(time: number): void {
    const counts = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<EnemyKind, number>;
    const { dummy: d, keyDummy: k, color, game: { particles } } = this;
    let shields = 0;
    let tame = 0;
    let eared = 0;
    for (const e of this.list) {
      if (!e.alive) continue;
      const rabbit = e.rabbitT > 0 && !e.boss && tame < RABBIT.cap;
      const i = rabbit ? tame++ : counts[e.kind]++;
      const held = e.frozenT > 0 || e.stunT > 0;
      const heavy = e.kind === 'tank' || e.boss;
      // Frogs crouch between leaps and stretch out in the air.
      const leap = e.kind === 'frog' && !rabbit ? airborne(e.hop) : 0;
      const bounce = rabbit ? (held ? 0 : Math.abs(Math.sin(time * 6 + e.uid))) : e.kind === 'frog' ? Math.sin(leap * Math.PI) : Math.abs(Math.sin(e.hop));
      const grow = backOut(Math.min(1, e.age / 0.45)) * (rabbit ? clamp(e.radius / 0.5, 0.65, 1.35) : e.size);
      let squash = 1 + (bounce - 0.5) * (heavy ? 0.06 : 0.16) - e.hitT * 0.14;
      const wind = winding(e) && !held ? 1 - e.trickT / WIND_UP[e.kind]! : 0;
      if (wind && e.kind !== 'saucer') squash -= Math.sin(wind * Math.PI) * 0.3;
      // The saucer hovers, and shakes while it charges. Aliens take long, high steps.
      const lift = e.kind === 'saucer' ? (e.stunT > 0 ? 0.15 : 0.75 + Math.sin(time * 2.4 + e.uid) * 0.14 + wind * 0.5) : bounce * (rabbit ? 0.5 : heavy ? 0.1 : e.kind === 'alien' ? 0.75 : e.kind === 'frog' ? 1.05 : 0.24);
      const shake = wind && e.kind === 'saucer' ? Math.sin(time * 55) * 0.09 * wind : 0;
      const wide = 1 / Math.sqrt(squash);
      const down = e.sink * e.sink * (3 - 2 * e.sink) * (e.height - 0.75); // the flag stays in view
      d.position.set(e.x + shake, 0.12 + lift - down, e.z);
      d.rotation.set(rabbit ? 0.16 - bounce * 0.3 : e.kind === 'runner' ? 0.1 : leap ? (leap - 0.55) * 0.9 : 0, e.yaw, e.kind === 'saucer' ? (e.stunT > 0 ? 0.22 : Math.sin(time * 1.7) * 0.06) : e.kind === 'frog' ? 0 : Math.sin(e.hop) * (heavy ? 0.045 : 0.13));
      d.scale.set(grow * wide, grow * squash, grow * wide);
      d.updateMatrix();
      if (e.frozenT > 0) color.setRGB(0.55, 1.05, 1.9);
      else if (e.slowT > 0) color.setRGB(0.75, 1, 1.35);
      else if (e.soakT > 0) color.setRGB(0.72, 0.84, 1.05);
      else color.setRGB(1, 1, 1);
      color.addScalar(e.hitT * 1.1);
      if (e.golden && !rabbit) color.multiplyScalar(-1); // drawn in gold, see `surfaced`
      this.game.contacts.add(e.x, 0.15, e.z, e.radius * 1.75 * grow, Math.max(0, d.position.y - 0.12));
      const mesh = rabbit ? this.rabbits : this.body[e.kind];
      mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, color);
      const ear = e.rabbitT > 0 && !rabbit && eared < 6 ? EARS[e.kind] : null;
      if (ear) {
        k.position.set(0, ear[0], ear[1]);
        k.rotation.set(Math.sin(time * 7) * 0.1, 0, 0);
        k.scale.setScalar(ear[2]);
        k.updateMatrix();
        k.scale.setScalar(1);
        this.ears.setMatrixAt(eared, k.matrixWorld.multiplyMatrices(d.matrix, k.matrix));
        this.ears.setColorAt(eared++, color.set(1, 1, 1));
      }
      const key = rabbit ? null : this.key[e.kind];
      if (key) {
        k.position.set(...this.keyAt[e.kind]);
        k.rotation.set(this.flat[e.kind] ? -Math.PI / 2 : 0, 0, held ? 0 : time * (5 + wind * 20));
        k.updateMatrix();
        k.matrixWorld.multiplyMatrices(d.matrix, k.matrix);
        key.setMatrixAt(i, k.matrixWorld);
        key.setColorAt(i, color);
      }
      if (wind && e.kind === 'saucer') for (let s = 0; s < 6; s++) {
        const a = time * 9 + s * 1.05;
        const r = 2.3 * (1 - wind) + 0.5;
        particles.mark(e.x + Math.cos(a) * r, 1 + wind * 0.8, e.z + Math.sin(a) * r, 0.5, a, CELL.spark, 0x7fffe4);
      }
      if (e.golden && !rabbit && Math.random() < 0.09) particles.emit(e.x + rand(-1, 1) * e.radius, e.height * rand(0.3, 1), e.z + rand(-1, 1) * e.radius, 0, rand(0.3, 0.8), 0, rand(0.35, 0.6), rand(0.2, 0.36), CELL.star, 0xffe9a0, 0);
      if (e.soakT > 0 && Math.random() < 0.06) particles.emit(e.x + rand(-0.4, 0.4), e.height * rand(0.3, 0.9), e.z + rand(-0.4, 0.4), 0, 0, 0, 0.35, 0.17, CELL.drop, 0xbfe9ff, 9);
      if ((e.shield > 0 || (wind && e.kind === 'duck')) && shields < BUBBLES) {
        // Swells while it is being blown, then wobbles.
        const full = e.shield > 0 ? 1 : wind * 0.85;
        const wob = Math.sin(time * 5) * 0.035;
        const [mid, r] = e.boss ? [1.55, 2] : [ENEMIES[e.kind].height * 0.5, Math.max(ENEMIES[e.kind].height * 0.62, ENEMIES[e.kind].radius * 1.35)];
        k.position.set(0, mid, e.boss ? 0.1 : 0);
        k.rotation.set(0, 0, 0);
        k.scale.set(r * full * (1 + wob), r * full * (1 - wob), r * full * (1 + wob));
        k.updateMatrix();
        k.scale.setScalar(1);
        this.bubbles.setMatrixAt(shields++, k.matrixWorld.multiplyMatrices(d.matrix, k.matrix));
      }
      const top = e.height + 0.45 - down + (e.kind === 'saucer' ? lift : 0) + (ear ? ear[0] + 0.62 * ear[2] - ENEMIES[e.kind].height : 0);
      if (e.boss) particles.bar(e.x, top + 0.45, e.z, 3, 0.32, Math.max(0, e.hp / e.maxHp), 0xff6b6b);
      else if (e.showBar > 0) particles.bar(e.x, top, e.z, 0.5 + e.radius, 0.12, Math.max(0, e.hp / e.maxHp), 0x3fbf7f);
      if (e.stunT > 0 && e.frozenT <= 0) for (let s = 0; s < 3; s++) {
        const a = time * 6 + s * 2.1;
        particles.mark(e.x + Math.cos(a) * 0.5, top, e.z + Math.sin(a) * 0.5, 0.26, 0, CELL.star, 0xffd93d);
      }
    }
    this.bubbles.count = shields;
    this.bubbles.visible = shields > 0;
    this.bubbles.instanceMatrix.needsUpdate = true;
    const drawn: [THREE.InstancedMesh | null, number][] = [[this.rabbits, tame], [this.ears, eared]];
    for (const kind of KINDS) drawn.push([this.body[kind], counts[kind]], [this.key[kind], counts[kind]]);
    for (const [mesh, count] of drawn) if (mesh) {
      mesh.count = count;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
