import type { BoardId } from '../game/boards';
import type { HeroId, PowerupId, SkinId } from '../game/config';
import type { Level } from '../game/levels';
import type { Bench } from '../game/workshop';
import { api } from './api';
import type { Items } from './catalog';
import type { Leaderboard, PlayerState } from './types';

export type Equip = { kind: 'hero'; id: HeroId } | { kind: 'skin'; id: SkinId };

/** Profile and battle progress. The server owns the numbers; this only reports what happened. */
export class SaveService {
  load(): Promise<PlayerState> { return api('me'); }
  equip(item: Equip): Promise<PlayerState> { return api('equip', item); }
  usePowerup(id: PowerupId): Promise<PlayerState> { return api('powerups/use', { id }); }
  /** Names the day for the daily challenge, which then decides the board. */
  startRun(board: BoardId, level: Level, day: number | undefined, used: Items): Promise<PlayerState & { runId: string }> { return api('runs', { board, level, day, used }); }
  reportRun(runId: string, cleared: number, bosses: number, lives: number | undefined, used: Items): Promise<PlayerState & { earned: number }> {
    return api(`runs/${runId}`, { cleared, bosses, lives, used });
  }
  workshop(bench: Bench): Promise<PlayerState> { return api('workshop', { bench }); }
  leaderboard(list: BoardId | 'daily'): Promise<Leaderboard> { return api(`leaderboard/${list}`); }
  nickname(name: string | null): Promise<PlayerState> { return api('nickname', { name }); }
}
