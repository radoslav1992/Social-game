import type { HeroId, PowerupId, SkinId } from '../game/config';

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

/** localStorage can throw (private mode, blocked storage), so the game falls back to memory. */
const memory = new Map<string, string>();
export const storage = {
  get(key: string): string | null {
    try { return localStorage.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; }
  },
  set(key: string, value: string): void {
    memory.set(key, value);
    try { localStorage.setItem(key, value); } catch { /* kept in memory for this visit */ }
  },
  remove(key: string): void {
    memory.delete(key);
    try { localStorage.removeItem(key); } catch { /* nothing stored */ }
  },
};
