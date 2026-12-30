import { portal } from './portal';

/** Device preferences and the battle in progress. localStorage can throw when storage is blocked. */
export const storage = {
  get(key: string): string | null {
    try { return portal.storage.getItem(key); } catch { return null; }
  },
  set(key: string, value: string): void {
    try { portal.storage.setItem(key, value); } catch { /* the setting lasts for this visit */ }
  },
  remove(key: string): void {
    try { portal.storage.removeItem(key); } catch { /* nothing was kept */ }
  },
};
