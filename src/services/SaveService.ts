import type { BoardId } from '../game/boards';
import type { HeroId, PowerupId, SkinId } from '../game/config';
import { api } from './api';
import type { PlayerState } from './types';

export type Equip = { kind: 'hero'; id: HeroId } | { kind: 'skin'; id: SkinId };

/** Profile and battle progress. The server owns the numbers; this only reports what happened. */
export class SaveService {
  load(): Promise<PlayerState> { return api('me'); }
  equip(item: Equip): Promise<PlayerState> { return api('equip', item); }
  usePowerup(id: PowerupId): Promise<PlayerState> { return api('powerups/use', { id }); }
  startRun(board: BoardId): Promise<PlayerState & { runId: string }> { return api('runs', { board }); }
  reportRun(runId: string, cleared: number, bosses: number): Promise<PlayerState & { earned: number }> {
    return api(`runs/${runId}`, { cleared, bosses });
  }
}
