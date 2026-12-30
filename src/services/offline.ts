import { BOARDS, type BoardId } from '../game/boards';
import { CAMPAIGN_WAVES, DIAMONDS_FIRST_WIN, START_LIVES, starsFor, type PowerupId } from '../game/config';
import { DAILY_PRIZE, STREAK_PRIZE, daily, dayOf, weekOf } from '../game/daily';
import { MISSIONS, MISSION_PRIZE, STICKER_ORDER, STICKER_PRIZES, done, foil, missionsOf, thisWeek } from '../game/goals';
import { LEVELS, isLevel, isOpen, payAt, stage, starCount, type Level } from '../game/levels';
import { readBench, spent } from '../game/workshop';
import { DIAMONDS, POWERUPS } from './catalog';
import { RequestError } from './RequestError';
import { newProfile, type PlayerState, type Profile, type User } from './types';

// Stands in for the server where there is none. It follows the same rules as `worker/player.ts` and
// `worker/goals.ts`, minus their guards against cheating, and tests/offline.spec.js holds the two together.

interface Run { id: string; board: BoardId | 'daily'; level: Level; startedAt: number; cleared: number; bosses: number; earned: number }
interface Save { profile: Profile; run: Run | null;
  /** Their best battle of the latest day they played the daily challenge. */
  best: { day: number; wave: number } }

const KEY = 'toybox.player';
const PLAYER: User = { id: 'local', name: 'Player', email: null, isGuest: true };
const count = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
const refuse = (status: number, message: string): never => { throw new RequestError(status, message); };

export interface Store { get(key: string): string | null; set(key: string, value: string): void }

/** Answers the game's requests from progress kept in `store`. */
export class Offline {
  private save: Save;
  private store: Store;
  private clock: () => number;

  constructor(store: Store, clock: () => number = Date.now) {
    this.store = store;
    this.clock = clock;
    this.save = { profile: newProfile(), run: null, best: { day: 0, wave: 0 } };
    try {
      const kept = JSON.parse(store.get(KEY) ?? 'null') as Save | null;
      // A save from an older version of the game may lack whatever has been added since.
      if (kept?.profile) this.save = { ...this.save, ...kept, profile: { ...this.save.profile, ...kept.profile } };
    } catch { /* unreadable, so they start over */ }
  }

  request(path: string, body: Record<string, unknown> = {}): unknown {
    const [what, id] = path.split('/');
    let more = {};
    if (what === 'buy') this.buy(body);
    else if (what === 'equip') this.equip(body);
    else if (what === 'powerups') this.usePowerup(body.id as PowerupId);
    else if (what === 'workshop') this.setWorkshop(body.bench);
    else if (path === 'runs') more = { runId: this.startRun(body) };
    else if (what === 'runs') more = { earned: this.report(id, body) };
    else if (what !== 'me') refuse(404, 'That is not available here.');
    if (what !== 'me') this.store.set(KEY, JSON.stringify(this.save));
    return { ...this.state(), ...more };
  }
  private state(): PlayerState {
    const { profile: p } = this.save;
    p.week = thisWeek(p.week, { ...p.tally }, weekOf(this.clock()));
    return { user: PLAYER, profile: structuredClone(p), site: { boxes: false, resets: false, now: this.clock() } };
  }

  // ---- store ----
  private buy({ kind, id }: Record<string, unknown>): void {
    const { profile: p } = this.save;
    const pay = (price: number | undefined): void => {
      if (price === undefined) refuse(400, 'Unknown item.');
      else if (p.diamonds < price) refuse(402, 'You need more diamonds for that.');
      else p.diamonds -= price;
    };
    if (kind === 'powerup') {
      pay(POWERUPS[id as PowerupId]?.price);
      p.powerups[id as PowerupId]++;
      return;
    }
    const [list, prices] = kind === 'hero' ? [p.heroes, DIAMONDS.heroes] : kind === 'skin' ? [p.skins, DIAMONDS.skins] : [p.towers, DIAMONDS.towers];
    if ((list as unknown[]).includes(id)) return;
    pay((prices as Record<string, number>)[id as string]);
    (list as unknown[]).push(id);
    if (kind === 'hero' || kind === 'skin') this.equip({ kind, id });
  }
  private equip({ kind, id }: Record<string, unknown>): void {
    const { profile: p } = this.save;
    if (!((kind === 'hero' ? p.heroes : p.skins) as unknown[]).includes(id)) refuse(403, 'Unlock that first.');
    if (kind === 'hero') p.hero = id as Profile['hero'];
    else p.skin = id as Profile['skin'];
  }
  private usePowerup(id: PowerupId): void {
    const { powerups } = this.save.profile;
    if (powerups[id] > 0) powerups[id]--;
  }
  private setWorkshop(wanted: unknown): void {
    const { profile: p } = this.save;
    const bench = readBench(wanted);
    if (!bench) refuse(400, 'That request could not be read.');
    else if (spent(bench) > starCount(p.stars)) refuse(403, 'You need more stars for that.');
    else p.workshop = bench;
  }

  // ---- battles ----
  private startRun({ board: wanted, level: at, day }: Record<string, unknown>): string {
    const { profile: p } = this.save;
    if (day !== undefined && day !== dayOf(this.clock())) refuse(409, 'A new daily challenge has begun. Go back to the menu to play it.');
    const board = day === undefined ? (wanted as BoardId) : 'daily';
    const level = board !== 'daily' && isLevel(at) ? at : 1;
    if (board !== 'daily' && p.highestWave < BOARDS[board].unlock) refuse(403, 'Unlock that board first.');
    if (board !== 'daily' && !isOpen(p.stars, board, level)) refuse(403, `Win on ${LEVELS[(level - 1) as Level].name} first.`);
    const id = String(this.clock()) + Math.random().toString(36).slice(2, 8);
    this.save.run = { id, board, level, startedAt: this.clock(), cleared: 0, bosses: 0, earned: 0 };
    return id;
  }
  /** Progress arrives as running totals, so only what is new since the last report is paid. */
  private report(id: string, body: Record<string, unknown>): number {
    const { profile: p, run, best } = this.save;
    if (run?.id !== id) return refuse(409, 'Another battle was started, so this one no longer earns diamonds.');
    // A battle for the daily challenge stays with the day it began on.
    const day = run.board === 'daily' ? dayOf(run.startedAt) : null;
    const board = day === null ? (run.board as BoardId) : daily(day).board;
    const at = stage(board, run.level);
    const cleared = Math.max(run.cleared, count(body.cleared));
    const bosses = Math.max(run.bosses, count(body.bosses));
    const [waves, downs] = [cleared - run.cleared, bosses - run.bosses];
    const won = cleared >= CAMPAIGN_WAVES;

    if (waves || downs) {
      const rate = payAt(BOARDS[board].pay, run.level);
      let pay = waves * rate.wave + downs * rate.boss;
      const newWin = won && run.cleared < CAMPAIGN_WAVES;
      if (won && !p.endlessUnlocked) pay += DIAMONDS_FIRST_WIN;
      if (won && day === null && !p.stars[at]) {
        pay += LEVELS[run.level].first;
        p.stars[at] = 1;
      }
      p.week = thisWeek(p.week, { ...p.tally }, weekOf(this.clock())); // a new week starts from the totals as they stood
      const add = (key: string, n: number): void => { if (n) p.tally[key] = (p.tally[key] ?? 0) + n; };
      add('waves', waves);
      add(`h_${p.hero}`, waves);
      add(`b_${board}`, downs);
      if (newWin) add(`w_${board}`, 1);
      if (newWin && run.level > 1) add('hard', 1);
      if (day !== null && cleared) {
        const had = best.day === day ? best.wave : 0;
        pay += DAILY_PRIZE.wave * Math.max(0, Math.min(DAILY_PRIZE.waves, cleared) - Math.min(DAILY_PRIZE.waves, had));
        if (!had) {
          add('daily', 1);
          p.streak = { days: p.streak.last === day - 1 ? p.streak.days + 1 : 1, last: day };
          if (p.streak.days % STREAK_PRIZE.every === 0) pay += STREAK_PRIZE.diamonds;
        }
        this.save.best = { day, wave: Math.max(had, cleared) };
      }
      p.highestWave = Math.max(p.highestWave, cleared);
      p.endlessUnlocked ||= won;
      p.diamonds += pay;
      Object.assign(run, { cleared, bosses, earned: run.earned + pay });
    }
    if (day === null && won) p.stars[at] = Math.max(p.stars[at] ?? 1, starsFor(Math.min(START_LIVES, count(body.lives))));
    this.award();
    return run.earned;
  }
  /** Pays for every mission and sticker they have earned and not had yet. */
  private award(): void {
    const { profile: p } = this.save;
    // Twice, because a finished mission can earn the sticker for missions.
    for (let turn = 0; turn < 2; turn++) {
      const due = missionsOf(p.week.n).filter((id) => !p.week.paid.includes(id) && done(id, p.tally, p.week) >= MISSIONS[id].target);
      const foils = STICKER_ORDER.map((id) => [id, p.stickers[id] ?? 0, foil(id, p)] as const).filter(([, has, now]) => now > has);
      for (const id of due) {
        p.diamonds += MISSION_PRIZE;
        p.week.paid.push(id);
        p.tally.jobs = (p.tally.jobs ?? 0) + 1;
      }
      for (const [id, has, now] of foils) {
        p.diamonds += STICKER_PRIZES.slice(has, now).reduce((n, d) => n + d, 0);
        p.stickers[id] = now;
      }
    }
  }
}
