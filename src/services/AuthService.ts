import { storage, type User } from './types';

/**
 * Everything the game needs from an auth backend. A Supabase version maps to
 * auth.getSession / signUp / signInWithPassword / signOut.
 */
export interface AuthService {
  current(): Promise<User>;
  register(name: string, email: string, password: string): Promise<User>;
  signIn(email: string, password: string): Promise<User>;
  signOut(): Promise<User>;
}

interface StoredAccount { id: string; name: string; email: string; salt: string; hash: string }
const ACCOUNTS = 'toybox.accounts';
const SESSION = 'toybox.session';
const GUEST: User = { id: 'guest', name: 'Guest', email: null, isGuest: true };

const toHex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (s: string): Uint8Array<ArrayBuffer> => new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Accounts need a secure (https) page. Your guest progress is still saved here.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150_000 }, key, 256);
  return toHex(new Uint8Array(bits));
}

/** Device-only accounts. Good enough to exercise the UI, not a security boundary. */
export class LocalAuthService implements AuthService {
  private accounts(): StoredAccount[] {
    try { return JSON.parse(storage.get(ACCOUNTS) ?? '[]') as StoredAccount[]; } catch { return []; }
  }
  private toUser = (a: StoredAccount): User => ({ id: a.id, name: a.name, email: a.email, isGuest: false });

  async current(): Promise<User> {
    const id = storage.get(SESSION);
    const account = this.accounts().find((a) => a.id === id);
    return account ? this.toUser(account) : GUEST;
  }

  async register(name: string, email: string, password: string): Promise<User> {
    email = email.trim().toLowerCase();
    name = name.trim();
    if (name.length < 2) throw new Error('Pick a name with at least 2 characters.');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter an email like name@example.com.');
    if (password.length < 8) throw new Error('Use a password with at least 8 characters.');
    if (this.accounts().some((a) => a.email === email)) throw new Error('That email already has an account. Sign in instead.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(password, salt);
    const account: StoredAccount = { id: `u_${toHex(crypto.getRandomValues(new Uint8Array(8)))}`, name, email, salt: toHex(salt), hash };
    storage.set(ACCOUNTS, JSON.stringify([...this.accounts(), account]));
    storage.set(SESSION, account.id);
    return this.toUser(account);
  }

  async signIn(email: string, password: string): Promise<User> {
    const account = this.accounts().find((a) => a.email === email.trim().toLowerCase());
    const ok = account && (await derive(password, fromHex(account.salt))) === account.hash;
    if (!account || !ok) throw new Error('Email and password do not match an account on this device.');
    storage.set(SESSION, account.id);
    return this.toUser(account);
  }

  async signOut(): Promise<User> {
    storage.remove(SESSION);
    return GUEST;
  }
}
