import type { HeroId, PowerupId, SkinId } from '../game/config';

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
  powerups: Record<PowerupId, number>;
}
/** What this deployment has switched on: selling diamond packs, and resetting passwords by email. */
export interface Site { packs: boolean; resets: boolean }
export interface PlayerState { user: User; profile: Profile; site: Site }

export const GUEST: User = { id: 'guest', name: 'Guest', email: null, isGuest: true };
export const newProfile = (): Profile => ({
  diamonds: 60,
  highestWave: 0,
  endlessUnlocked: false,
  heroes: ['captain'],
  hero: 'captain',
  skins: ['classic'],
  skin: 'classic',
  powerups: { meteor: 1, freeze: 1 },
});
