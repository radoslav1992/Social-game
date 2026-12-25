import type { Snapshot } from '../game/Engine';
import type { Battle } from './Session';
import { storage } from './storage';
import { GUEST } from './types';

const KEY = 'toybox.battle';
/** Raise this when a change to boards, waves or towers would make older saves wrong. They are then ignored. */
const VERSION = 1;

/** A battle that was left part way through. `run` is what lets it go on earning diamonds. */
export interface SavedBattle { version: number; user: string; run: Battle; game: Snapshot }

/** Kept on the device, one at a time. The server still decides what a battle can earn. */
export const savedBattle = {
  /** Only for the player who was fighting it. One fought with the server out of reach belongs to no one yet. */
  for(user: string): SavedBattle | null {
    try {
      const saved = JSON.parse(storage.get(KEY) ?? 'null') as SavedBattle | null;
      return saved?.version === VERSION && (saved.user === user || saved.user === GUEST.id) ? saved : null;
    } catch { return null; }
  },
  keep(user: string, run: Battle, game: Snapshot): void { storage.set(KEY, JSON.stringify({ version: VERSION, user, run, game } satisfies SavedBattle)); },
  clear(): void { storage.remove(KEY); },
};
