import type { AuthService } from './AuthService';
import type { SaveService } from './SaveService';
import { newProfile, type Profile, type User } from './types';

/** The signed-in (or guest) player plus their profile. Every change is saved and announced. */
export class Session {
  user: User = { id: 'guest', name: 'Guest', email: null, isGuest: true };
  profile: Profile = newProfile();
  private listeners = new Set<() => void>();
  private auth: AuthService;
  private saves: SaveService;

  constructor(auth: AuthService, saves: SaveService) {
    this.auth = auth;
    this.saves = saves;
  }

  onChange(fn: () => void): void { this.listeners.add(fn); }
  private notify(): void { this.listeners.forEach((fn) => fn()); }

  async start(): Promise<void> { await this.adopt(await this.auth.current()); }

  /** Registering as a guest moves the guest's progress into the new account. */
  async register(name: string, email: string, password: string): Promise<void> {
    const carried = this.user.isGuest ? this.profile : newProfile();
    const wasGuest = this.user.isGuest;
    const user = await this.auth.register(name, email, password);
    await this.saves.save(user.id, carried);
    if (wasGuest) await this.saves.clear('guest');
    await this.adopt(user);
  }
  async signIn(email: string, password: string): Promise<void> { await this.adopt(await this.auth.signIn(email, password)); }
  async signOut(): Promise<void> { await this.adopt(await this.auth.signOut()); }

  update(change: (p: Profile) => void): void {
    change(this.profile);
    void this.saves.save(this.user.id, this.profile);
    this.notify();
  }

  private async adopt(user: User): Promise<void> {
    this.profile = await this.saves.load(user.id);
    this.user = user;
    this.notify();
  }
}
