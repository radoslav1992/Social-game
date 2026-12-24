import { newProfile, storage, type Profile } from './types';

/** Profile persistence. A Supabase version is one `profiles` row per user id. */
export interface SaveService {
  load(userId: string): Promise<Profile>;
  save(userId: string, profile: Profile): Promise<void>;
  clear(userId: string): Promise<void>;
}

const key = (userId: string): string => `toybox.profile.${userId}`;

export class LocalSaveService implements SaveService {
  async load(userId: string): Promise<Profile> {
    const base = newProfile();
    try {
      const raw = JSON.parse(storage.get(key(userId)) ?? 'null') as Partial<Profile> | null;
      return raw ? { ...base, ...raw, powerups: { ...base.powerups, ...raw.powerups } } : base;
    } catch {
      return base;
    }
  }
  async save(userId: string, profile: Profile): Promise<void> {
    storage.set(key(userId), JSON.stringify(profile));
  }
  async clear(userId: string): Promise<void> {
    storage.remove(key(userId));
  }
}
