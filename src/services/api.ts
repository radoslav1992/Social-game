import { lang, t } from '../i18n';
import { Offline } from './offline';
import { PORTAL } from './portal';
import { RequestError } from './RequestError';
import { storage } from './storage';

export { RequestError };

let offline: Offline | null = null;

export async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  if (PORTAL) return (offline ??= new Offline(storage)).request(path, body) as T;
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: body ? 'POST' : 'GET',
      // The server's emails and Stripe's page are in this language. Its messages are always in English.
      headers: { 'x-lang': lang, ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new RequestError(0, t('The server could not be reached. Check your connection and try again.'));
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new RequestError(res.status || 500, t(data?.error ?? 'The server had a problem. Try again in a moment.'));
  return data;
}
