import * as THREE from 'three';
import { GLOSS, GLOW, MATTE, Toy } from '../assets/Toy';
import { CELL } from '../assets/textures';
import type { Engine } from './Engine';
import { rand, type XZ } from './util';

const FALL = 0.85;
const RADIUS = 4.2;
const FREEZE = 5;

export class Powerups {
  readonly group = new THREE.Group();
  private rock: THREE.Mesh;
  private t = -1;
  private frozen = 0;
  private spot: XZ = { x: 0, z: 0 };
  private game: Engine;

  constructor(game: Engine) {
    this.game = game;
    const toy = new Toy().ball(1, 0xff7a3d, { f: MATTE }, 14).ball(0.8, 0xffd93d, { p: [0, -0.35, 0], f: GLOW }, 12);
    for (let i = 0; i < 6; i++) toy.ball(0.3, 0xc94a4a, { p: [Math.cos(i) * 0.8, Math.sin(i * 2.1) * 0.5 + 0.2, Math.sin(i) * 0.8], f: GLOSS }, 8);
    this.rock = toy.mesh();
    this.rock.visible = false;
    this.group.add(this.rock);
  }
  /** False when there is nothing to hit, so the charge is not wasted. */
  meteor(): boolean {
    const spot = this.game.enemies.densest(RADIUS);
    if (!spot || this.t >= 0) return false;
    this.spot = spot;
    this.t = 0;
    this.rock.visible = true;
    this.game.particles.ring(spot.x, spot.z, RADIUS, 0xff6b6b, FALL);
    this.game.audio.play('meteorFall');
    return true;
  }
  freeze(): boolean {
    const { enemies, particles, audio, rig } = this.game;
    if (!enemies.list.length || this.frozen > 0) return false;
    this.frozen = FREEZE;
    enemies.freezeAll(FREEZE);
    particles.ring(0, 0, 16, 0xbdeeff, 0.8);
    rig.shake(0.25);
    audio.play('freezeAll');
    return true;
  }
  clear(): void { this.t = -1; this.frozen = 0; this.rock.visible = false; }

  update(dt: number): void {
    this.frozen = Math.max(0, this.frozen - dt);
    if (this.t < 0) return;
    const { enemies, particles, rig, audio, waves } = this.game;
    this.t += dt;
    const k = Math.min(1, this.t / FALL);
    const y = 17 * (1 - k * k);
    this.rock.position.set(this.spot.x - (1 - k) * 6, y + 0.4, this.spot.z - (1 - k) * 4);
    this.rock.rotation.x += dt * 7;
    particles.emit(this.rock.position.x, y + 1, this.rock.position.z, rand(-1, 1), rand(1, 3), rand(-1, 1), 0.45, 1.1, CELL.puff, Math.random() > 0.5 ? 0xffb25e : 0xffd93d, 0, -1.2);
    if (k < 1) return;
    this.t = -1;
    this.rock.visible = false;
    const base = 220 * Math.pow(1.16, waves.wave - 1);
    for (const e of enemies.within(this.spot, RADIUS)) enemies.damage(e, base + e.maxHp * (e.boss ? 0.12 : 0.4), { stun: 1, pierce: true, dig: true });
    particles.explosion(this.spot.x, this.spot.z, RADIUS);
    particles.ring(this.spot.x, this.spot.z, RADIUS * 1.4, 0xff6b6b, 0.6);
    particles.confetti(this.spot.x, 0.6, this.spot.z, 40, 0xff9a3d, 9);
    rig.shake(1.1);
    audio.play('meteor');
  }
}
