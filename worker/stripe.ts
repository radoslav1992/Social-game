import { ApiError, type Env } from './http';
import { canMail } from './mail';

/**
 * The little of Stripe this game needs. Payments are Managed Payments: Stripe is the seller of record, so it
 * works out and pays the tax of the buyer's country, sends the receipt, and handles disputes. Cards are typed
 * on Stripe's own page and never reach this server.
 */

/** Asked for with every request, so replies keep their shape when the account's own version moves on. */
const VERSION = '2026-11-18.endive';
/** Signed messages older than this are refused, in seconds. */
const STALE = 300;

export interface Checkout {
  id: string;
  url: string | null;
  payment_status: string;
  metadata: Record<string, string> | null;
  payment_intent: string | { id: string } | null;
  amount_total: number | null;
  currency: string | null;
}

/**
 * Whether this player can buy with money. A test key never sells to the public, who could pay with test cards.
 * Nothing is sold without email either, because the law wants a withdrawal confirmed by it.
 */
export function onSale(env: Env, email: string | null): boolean {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET || !canMail(env)) return false;
  if (env.STRIPE_API) return true;
  const testers = (env.SHOP_TESTERS ?? '').toLowerCase().split(/[\s,]+/).filter(Boolean);
  return testers.length ? email !== null && testers.includes(email.toLowerCase()) : /^[rs]k_live_/.test(env.STRIPE_SECRET_KEY);
}

/** Two requests with the same `once` count as one. */
async function call<T>(env: Env, path: string, form?: Record<string, string>, once?: string): Promise<T> {
  const res = await fetch(`${env.STRIPE_API ?? 'https://api.stripe.com'}/v1/${path}`, {
    method: form ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'stripe-version': VERSION, ...(form && { 'content-type': 'application/x-www-form-urlencoded' }), ...(once && { 'idempotency-key': once }) },
    body: form && new URLSearchParams(form).toString(),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (res?.status === 404) throw new ApiError(404, 'There is no such payment.');
  if (!res?.ok || !data) {
    console.error('Stripe refused', path, res?.status, data?.error?.message);
    throw new ApiError(502, 'The payment page could not be reached. Nothing was charged. Try again in a moment.');
  }
  return data;
}

export const createCheckout = (env: Env, form: Record<string, string>): Promise<Checkout> => call(env, 'checkout/sessions', form);
export const getCheckout = (env: Env, id: string): Promise<Checkout> => call(env, `checkout/sessions/${id}`);

interface Refund { amount: number; status: string; created: number }
/** Sends back up to `cents` of a payment, and returns how much went. Repeating it for the same withdrawal sends nothing twice. */
export async function sendBack(env: Env, payment: string, paid: number, cents: number, withdrawal: { id: string; at: number }): Promise<number> {
  const { data } = await call<{ data: Refund[] }>(env, `refunds?payment_intent=${payment}&limit=100`);
  const earlier = data.filter((r) => r.status !== 'failed' && r.status !== 'canceled');
  // A refund made since the withdrawal is this one: the reply got lost, or someone made it by hand in Stripe.
  const done = earlier.find((r) => r.created * 1000 > withdrawal.at - 60_000);
  if (done) return done.amount;
  const amount = Math.min(cents, paid - earlier.reduce((n, r) => n + r.amount, 0));
  if (amount <= 0) return 0;
  return (await call<Refund>(env, 'refunds', { payment_intent: payment, amount: String(amount), reason: 'requested_by_customer', 'metadata[withdrawal]': withdrawal.id }, `withdraw_${withdrawal.id}`)).amount;
}

/** Reads a message to the webhook, once its signature shows that it came from Stripe. */
export async function readEvent(env: Env, req: Request): Promise<{ type: string; data: { object: Record<string, unknown> } }> {
  if (!env.STRIPE_WEBHOOK_SECRET) throw new ApiError(503, 'Nothing is for sale here.');
  const body = await req.text();
  const parts = (req.headers.get('stripe-signature') ?? '').split(',').map((p) => p.trim().split('='));
  const time = parts.find(([k]) => k === 't')?.[1] ?? '';
  const encode = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encode.encode(env.STRIPE_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const checks = parts.filter(([k, v]) => k === 'v1' && /^[0-9a-f]{64}$/.test(v ?? '')).map(([, v]) =>
    crypto.subtle.verify('HMAC', key, Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16)), encode.encode(`${time}.${body}`)));
  if (!(await Promise.all(checks)).includes(true) || Math.abs(Date.now() / 1000 - Number(time)) > STALE) throw new ApiError(400, 'The signature does not match.');
  return JSON.parse(body) as { type: string; data: { object: Record<string, unknown> } };
}
