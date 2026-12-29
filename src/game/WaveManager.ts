import { isBossWave, waveGroups } from './boards';
import { CAMPAIGN_WAVES, isBoss, waveClearGold, type EnemyKind } from './config';
import type { Trait } from './Enemies';
import type { Engine } from './Engine';
import { LEVELS } from './levels';

interface Spawn { t: number; kind: EnemyKind; wave: number; trait?: Trait }

const FIRST_WAIT = 25;
const NEXT_WAIT = 22;
const CLEAR_WAIT = 7;

/**
 * Wave n+1 becomes callable once wave n has finished spawning. Calling early pays gold for
 * the seconds skipped. Waves may overlap, so each is tracked until its last enemy is gone.
 */
export class WaveManager {
  wave = 0;
  endless = false;
  countdown = FIRST_WAIT;
  /** Waves whose every enemy is gone, with none before them left. This trails `wave` when waves overlap. */
  cleared = 0;
  /** Holds the timer before the first wave, while the guide is explaining things. */
  held = false;
  private clock = 0;
  private queue: Spawn[] = [];
  private game: Engine;

  constructor(game: Engine) { this.game = game; }

  reset(endless: boolean): void {
    this.wave = this.cleared = this.clock = 0;
    this.queue = [];
    this.endless = endless;
    this.countdown = FIRST_WAIT;
    this.held = false;
  }
  save() {
    const { wave, cleared, endless, clock, countdown, queue } = this;
    return { wave, cleared, endless, clock, countdown, queue: queue.map((s) => ({ ...s })) };
  }
  restore(saved: ReturnType<WaveManager['save']>): void { Object.assign(this, saved); }
  get spawning(): boolean { return this.queue.length > 0; }
  get canCall(): boolean { return !this.spawning && (this.endless || this.wave < CAMPAIGN_WAVES); }
  get earlyBonus(): number { return this.wave === 0 ? 0 : Math.ceil(Math.max(0, this.countdown) * 1.5); }

  callNext(): boolean {
    if (!this.canCall) return false;
    const bonus = this.earlyBonus;
    if (bonus > 0) this.game.addGold(bonus);
    this.begin();
    return true;
  }

  private begin(): void {
    this.wave++;
    this.clock = 0;
    this.countdown = NEXT_WAIT;
    for (const g of waveGroups(this.game.map.id, this.wave, this.game.twist.count)) {
      for (let i = 0; i < g.count; i++) this.queue.push({ t: g.delay + i * g.gap, kind: g.kind, wave: this.wave });
    }
    // Harder levels send some of them golden or in a soap bubble, spread evenly so that no two play differently.
    const { golden, bubbled } = LEVELS[this.game.level];
    this.queue.filter((s) => !isBoss(s.kind)).forEach((s, i) => {
      if (golden && i % golden === golden - 1) s.trait = 'golden';
      else if (bubbled && i % bubbled === Math.floor(bubbled / 2) - 1) s.trait = 'bubbled';
    });
    this.queue.sort((a, b) => b.t - a.t);
    this.game.events.emit('waveStart', this.wave, isBossWave(this.wave));
  }

  update(dt: number): void {
    this.clock += dt;
    while (this.queue.length && this.queue[this.queue.length - 1].t <= this.clock) {
      const s = this.queue.pop()!;
      this.game.enemies.spawn(s.kind, s.wave, 0, s.trait);
    }
    const before = this.cleared;
    const oldest = [...this.game.enemies.list, ...this.queue].reduce((w, e) => Math.min(w, e.wave), this.wave + 1);
    while (this.cleared < oldest - 1) {
      this.cleared++;
      this.game.addGold(waveClearGold(this.cleared));
      this.game.events.emit('waveCleared', this.cleared);
    }
    if (this.spawning) return;
    if (this.cleared > before && this.cleared === this.wave) {
      if (!this.endless && this.wave >= CAMPAIGN_WAVES) { this.game.win(); return; }
      this.countdown = Math.min(this.countdown, CLEAR_WAIT);
    }
    if (!this.canCall) return;
    if (this.held && this.wave === 0) return;
    this.countdown -= dt;
    if (this.countdown <= 0) this.begin();
  }
}
