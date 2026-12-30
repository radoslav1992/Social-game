import type { BoardId } from '../game/boards';
import { t } from '../i18n';
import { dayOf } from '../game/daily';
import type { PowerupId } from '../game/config';
import type { Level } from '../game/levels';
import type { Bench } from '../game/workshop';
import { RequestError } from './api';
import type { AuthService } from './AuthService';
import { DIAMONDS, LISTS, type Items } from './catalog';
import type { Equip, SaveService } from './SaveService';
import { GUEST, newProfile, type Leaderboard, type PlayerState, type Profile, type Site, type User } from './types';

const RETRIES = 5;
/** Tries to register a battle, five seconds apart. */
const START_TRIES = 40;

/** Problems that may pass by themselves, as opposed to a request the server refused. */
const passing = (e: unknown): boolean => e instanceof RequestError && (e.status === 0 || e.status === 429 || e.status >= 500);

/** What the server is told about a battle. `id` stays empty until it has registered it. */
export interface Battle { board: BoardId;
  /** Missing in battles saved before there were levels. */
  level?: Level;
  id: string | null; cleared: number; bosses: number;
  /** Lives left at the win, which decide the stars. */
  lives?: number;
  /** Set for the daily challenge. */
  day?: number;
  /** Whatever they have fought it with that has a price. It decides what they can still get their money back for. */
  used?: Items }
const nothing = (): Items => ({ heroes: [], towers: [], skins: [] });

/**
 * The current player as last confirmed by the server. Requests run one at a time, and only the
 * reply to the last one waiting is shown, so quick changes never flicker back to older values.
 */
export class Session {
  user: User = GUEST;
  profile: Profile = newProfile();
  site: Site = { boxes: false, resets: false, now: Date.now() };
  /** How far this device's clock is behind the server's. */
  private behind = 0;
  /** Diamonds the server has paid for the current battle. */
  earned = 0;
  onProblem: (message: string) => void = () => {};

  private listeners = new Set<() => void>();
  private tail: Promise<unknown> = Promise.resolve();
  private waiting = 0;
  private sent = 0;
  battle: Battle = { board: 'garden', id: null, cleared: 0, bosses: 0 };
  private auth: AuthService;
  private saves: SaveService;

  constructor(auth: AuthService, saves: SaveService) {
    this.auth = auth;
    this.saves = saves;
  }

  onChange(fn: () => void): void { this.listeners.add(fn); }
  private notify(): void { this.listeners.forEach((fn) => fn()); }

  /** False when the server is unreachable. The game still plays, with nothing saved. */
  async start(): Promise<boolean> {
    try {
      await this.run(() => this.saves.load());
      return true;
    } catch { return false; }
  }
  async register(name: string, email: string, password: string): Promise<void> { await this.run(() => this.auth.register(name, email, password)); }
  async signIn(email: string, password: string): Promise<void> { await this.run(() => this.auth.signIn(email, password)); }
  async forgot(email: string): Promise<void> { await this.auth.forgot(email); }
  async resetPassword(token: string, email: string, password: string): Promise<void> { await this.run(() => this.auth.reset(token, email, password)); }
  async signOut(): Promise<void> { await this.run(() => this.auth.signOut()); }

  /** Queues a request and adopts the player state it returns. */
  async run<T extends PlayerState>(request: () => Promise<T>): Promise<T> {
    this.waiting++;
    this.sent++;
    const job = this.tail.then(request);
    this.tail = job.catch(() => undefined);
    try {
      const result = await job;
      this.waiting--;
      if (this.waiting === 0) this.adopt(result);
      return result;
    } catch (e) {
      this.waiting--;
      // The request may have worked even if its reply was lost, so ask for the real state. When
      // the server is out of reach that could take a while, and the caller should hear now.
      const refreshed = this.refresh();
      if (!(e instanceof RequestError && e.status === 0)) await refreshed;
      throw e;
    }
  }
  /** Reloads the player, unless a newer request is about to answer or has since been sent. */
  private async refresh(): Promise<void> {
    const { sent } = this;
    if (this.waiting > 0) return;
    const now = await this.saves.load().catch(() => null);
    if (now && sent === this.sent) this.adopt(now);
  }
  private adopt({ user, profile, site }: PlayerState): void {
    this.user = user;
    this.profile = profile;
    if (site !== this.site) this.behind = site.now - Date.now(); // the same one again is an old reply
    this.site = site;
    this.notify();
  }
  /** The day the server says it is. */
  get today(): number { return dayOf(Date.now() + this.behind); }
  private report = (e: Error): void => this.onProblem(e.message);

  // These show their effect at once and let the server catch up.
  equip(item: Equip): void {
    if (item.kind === 'hero') this.profile.hero = item.id;
    else this.profile.skin = item.id;
    this.notify();
    this.run(() => this.saves.equip(item)).catch(this.report);
  }
  usePowerup(id: PowerupId): void {
    this.profile.powerups[id]--;
    this.notify();
    this.run(() => this.saves.usePowerup(id)).catch(this.report);
  }

  setWorkshop(bench: Bench): void {
    this.profile.workshop = bench;
    this.notify();
    this.run(() => this.saves.workshop(bench)).catch(this.report);
  }

  // ---- leaderboard ----
  /** Waits for progress still on its way, so a battle that just ended is counted. */
  leaderboard(list: BoardId | 'daily'): Promise<Leaderboard> { return this.tail.then(() => this.saves.leaderboard(list)); }
  async setNickname(name: string | null): Promise<void> { await this.run(() => this.saves.nickname(name)); }

  // ---- battle progress ----
  startBattle(board: BoardId, day?: number, level: Level = 1): void { this.resumeBattle({ board, level, id: null, cleared: 0, bosses: 0, day }); }
  /** Takes up a battle again. Reporting it once more pays nothing twice, and brings back what it has earned. */
  resumeBattle(battle: Battle): void {
    this.battle = battle;
    this.earned = 0;
    if (battle.id) this.sendProgress();
    else this.registerBattle(battle, START_TRIES);
  }
  private registerBattle(battle: Battle, tries: number): void {
    let later = false; // something was used while the request was on its way
    this.run(async () => {
      const used = structuredClone(battle.used ?? nothing());
      const r = await this.saves.startRun(battle.board, battle.level ?? 1, battle.day, used);
      battle.id = r.runId;
      later = JSON.stringify(used) !== JSON.stringify(battle.used ?? nothing());
      return r;
    }).then(() => {
      if (battle === this.battle && (battle.cleared || battle.bosses || later)) this.sendProgress();
    }, (e: Error) => {
      if (battle !== this.battle) return;
      if (tries === START_TRIES) this.onProblem(passing(e) ? t('The server could not be reached. Diamonds will count once it is back.') : e.message);
      if (passing(e) && tries > 1) setTimeout(() => { if (battle === this.battle) this.registerBattle(battle, tries - 1); }, 5000);
    });
  }
  waveCleared(wave: number): void { this.battle.cleared = wave; this.sendProgress(); }
  bossDown(): void { this.battle.bosses++; this.sendProgress(); }
  /** Notes what is on the board. Only what is new and has a price is passed on. */
  playedWith(items: Items): void {
    const { battle } = this;
    const used = (battle.used ??= nothing());
    let news = false;
    for (const list of LISTS) for (const id of items[list] as string[]) {
      if (!DIAMONDS[list][id] || (used[list] as string[]).includes(id)) continue;
      (used[list] as string[]).push(id);
      news = true;
    }
    if (news && battle.id) this.sendProgress();
  }
  won(lives: number): void { this.battle.lives = lives; this.sendProgress(); }

  private sendProgress(tries = RETRIES): void {
    const { battle } = this;
    this.run(async () => {
      if (!battle.id) return { user: this.user, profile: this.profile, site: this.site, earned: 0 };
      const r = await this.saves.reportRun(battle.id, battle.cleared, battle.bosses, battle.lives, battle.used ?? nothing());
      if (battle === this.battle) this.earned = r.earned;
      return r;
    }).catch((e: Error) => {
      if (!passing(e)) this.report(e);
      else if (tries > 0 && battle === this.battle) setTimeout(() => { if (battle === this.battle) this.sendProgress(tries - 1); }, 4000);
    });
  }
}
