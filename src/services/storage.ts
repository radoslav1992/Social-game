/** Device preferences only. localStorage can throw when storage is blocked. */
export const storage = {
  get(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* the setting lasts for this visit */ }
  },
};
