import type { BoardId } from '../game/boards';
import type { Streak } from '../game/daily';
import type { HeroId, PowerupId, SkinId, TowerKind } from '../game/config';

/** The shapes the Worker returns and the client displays. */
export interface User { id: string; name: string; email: string | null; isGuest: boolean }

export interface Profile {
  diamonds: number;
  highestWave: number;
  endlessUnlocked: boolean;
  heroes: HeroId[];
  hero: HeroId;
  skins: SkinId[];
  skin: SkinId;
  /** What they can build. */
  towers: TowerKind[];
  powerups: Record<PowerupId, number>;
  /** The most stars won on each board. */
  stars: Partial<Record<BoardId, number>>;
  /** The name shown on the leaderboard, or null for players who have not joined it. */
  nickname: string | null;
  /** Their latest run of days in the daily challenge, which may be over. */
  streak: Streak;
}
/** What this deployment has switched on: selling diamond packs, and resetting passwords by email. */
export interface Site { packs: boolean; resets: boolean;
  /** The server's clock, in milliseconds. It decides which daily challenge is on. */
  now: number }
export interface PlayerState { user: User; profile: Profile; site: Site }

export interface Leaderboard {
  top: { name: string; wave: number; you: boolean }[];
  /** Where this player stands, or would stand if they joined. */
  you: { rank: number; wave: number } | null;
  /** When the week ends, or the day for the daily challenge, in milliseconds. */
  ends: number;
}

export const GUEST: User = { id: 'guest', name: 'Guest', email: null, isGuest: true };
export const newProfile = (): Profile => ({
  diamonds: 60,
  highestWave: 0,
  endlessUnlocked: false,
  heroes: ['captain'],
  hero: 'captain',
  skins: ['classic'],
  skin: 'classic',
  towers: ['crossbow', 'cannon', 'freeze', 'tesla'],
  powerups: { meteor: 1, freeze: 1 },
  stars: {},
  nickname: null,
  streak: { days: 0, last: 0 },
});
