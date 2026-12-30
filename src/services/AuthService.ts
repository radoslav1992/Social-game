import { t } from '../i18n';
import { api } from './api';
import type { PlayerState } from './types';

const ROUNDS = 600_000;
const SHORT = t('Use a password with at least 8 characters.');

/** Turns the password into the key the server checks. The password itself never leaves the page. */
async function stretch(email: string, password: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error(t('Accounts need a secure (https) page.'));
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = text.encode(`toybox-bastion:${email.trim().toLowerCase()}`);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Accounts. The session itself is an HttpOnly cookie, so scripts never see it. */
export class AuthService {
  async register(name: string, email: string, password: string): Promise<PlayerState> {
    if (password.length < 8) throw new Error(SHORT);
    return api('register', { name, email, key: await stretch(email, password) });
  }
  async signIn(email: string, password: string): Promise<PlayerState> {
    return api('sign-in', { email, key: await stretch(email, password) });
  }
  signOut(): Promise<PlayerState> { return api('sign-out', {}); }
  forgot(email: string): Promise<unknown> { return api('forgot', { email }); }
  async reset(token: string, email: string, password: string): Promise<PlayerState> {
    if (password.length < 8) throw new Error(SHORT);
    return api('reset', { token, email, key: await stretch(email, password) });
  }
}
