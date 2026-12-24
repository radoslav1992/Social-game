import type { PowerupId } from '../game/config';
import { RequestError } from './api';
import type { AuthService } from './AuthService';
import type { Equip, SaveService } from './SaveService';
import { GUEST, newProfile, type PlayerState, type Profile, type User } from './types';

const RETRIES = 5;

/**
 * The current player as last confirmed by the server. Requests run one at a time, and only the
 * reply to the last one waiting is shown, so quick changes never flicker back to older values.
 */
export class Session {
  user: User = GUEST;
  profile: Profile = newProfile();
  /** Diamonds the server has paid for the current battle. */
  earned = 0;
  onProblem: (message: string) => void = () => {};

  private listeners = new Set<() => void>();
  private tail: Promise<unknown> = Promise.resolve();
  private waiting = 0;
  private battle: { id: string | null; cleared: number; bosses: number } = { id: null, cleared: 0, bosses: 0 };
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
  async signOut(): Promise<void> { await this.run(() => this.auth.signOut()); }

  /** Queues a request and adopts the player state it returns. */
  async run<T extends PlayerState>(request: () => Promise<T>): Promise<T> {
    this.waiting++;
    const job = this.tail.then(request);
    this.tail = job.catch(() => undefined);
    try {
      const result = await job;
      this.waiting--;
      if (this.waiting === 0) this.adopt(result);
      return result;
    } catch (e) {
      this.waiting--;
      // Undo anything shown early, unless the server is gone or a later reply will do it.
      if (this.waiting === 0 && !(e instanceof RequestError && e.status === 0)) {
        await this.saves.load().then((s) => { if (this.waiting === 0) this.adopt(s); }, () => undefined);
      }
      throw e;
    }
  }
  private adopt({ user, profile }: PlayerState): void {
    this.user = user;
    this.profile = profile;
    this.notify();
  }
  private report = (e: Error): void => this.onProblem(e.message);

  // These two show their effect at once and let the server catch up.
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

  // ---- battle progress ----
  startBattle(): void {
    const battle = (this.battle = { id: null as string | null, cleared: 0, bosses: 0 });
    this.earned = 0;
    this.run(async () => {
      const r = await this.saves.startRun();
      battle.id = r.runId;
      return r;
    }).catch(() => this.onProblem('This battle is offline, so it will not earn diamonds.'));
  }
  waveCleared(wave: number): void { this.battle.cleared = wave; this.sendProgress(); }
  bossDown(): void { this.battle.bosses++; this.sendProgress(); }

  private sendProgress(tries = RETRIES): void {
    const { battle } = this;
    this.run(async () => {
      if (!battle.id) return { user: this.user, profile: this.profile, earned: 0 };
      const r = await this.saves.reportRun(battle.id, battle.cleared, battle.bosses);
      if (battle === this.battle) this.earned = r.earned;
      return r;
    }).catch((e: Error) => {
      const passing = e instanceof RequestError && (e.status === 0 || e.status === 429 || e.status >= 500);
      if (!passing) this.report(e);
      else if (tries > 0 && battle === this.battle) setTimeout(() => { if (battle === this.battle) this.sendProgress(tries - 1); }, 4000);
    });
  }
}
