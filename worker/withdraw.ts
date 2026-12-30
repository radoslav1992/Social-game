import { LOCALE, type Lang } from '../src/i18n/words';
import { BOXES, DIAMONDS, LISTS, euros, type BoxId, type Items } from '../src/services/catalog';
import { SUPPORT_EMAIL } from '../src/services/contact';
import type { PlayerState } from '../src/services/types';
import { itemNames, owed, WITHDRAW_DAYS, type Purchase } from '../src/services/withdrawal';
import { currentUser, state } from './auth';
import { lists, settle, without } from './checkout';
import { ApiError, text, type Ctx, type Env } from './http';
import { sendNotice } from './mail';
import { sayer } from './site';
import { sendBack } from './stripe';

/**
 * Withdrawing from a purchase. The player states it in the game, whatever they have not played with leaves their
 * account, its share of the price goes back, and an email confirms it all.
 */

const DAY = 86_400_000;
/** The law counts whole days and moves a last day that falls on a weekend or holiday, so the button works a little longer. */
const PERIOD = (WITHDRAW_DAYS + 6) * DAY;
export const MAX_NAME = 80;
/** Leaves alone what a request may still be working on. */
const RETRY_AFTER = 5 * 60_000;
/** After this long an address is not going to work any more. */
const MAIL_TRIES = 7 * DAY;

interface Row {
  id: string; box: BoxId; items: string; used: string; amount: number; payment_intent: string | null; paid_at: number; refunded_at: number | null;
  withdrawn_at: number | null; name: string; email: string; due: number; sent: number | null; mailed_at: number | null;
}
const SELECT = `SELECT p.id, p.box, p.items, p.used, p.amount, p.payment_intent, p.paid_at, p.refunded_at,
  w.created_at AS withdrawn_at, w.name, w.email, w.due, w.sent, w.mailed_at FROM purchases p LEFT JOIN withdrawals w ON w.purchase_id = p.id`;

const usedOf = (r: Row): Items => JSON.parse(r.used) as Items;
const toPurchase = (r: Row): Purchase => ({
  id: r.id, box: r.box, at: r.paid_at, amount: r.amount, used: usedOf(r), due: owed(r.amount, JSON.parse(r.items) as Items, usedOf(r)),
  withdrawn: r.withdrawn_at === null ? null : { at: r.withdrawn_at, due: r.due, sent: r.sent },
  refunded: r.refunded_at !== null,
});

/**
 * Notes what a player fights with. It counts for one paid box at most, the one that gave it to them, and not at
 * all for something they had already earned: that box gave them nothing they could use up.
 */
export async function played({ env: { DB } }: Ctx, user: string, used: unknown): Promise<void> {
  const items = LISTS.flatMap((list) => {
    const ids: unknown = (used as Partial<Items> | undefined)?.[list];
    return Array.isArray(ids) ? [...new Set(ids)].filter((id): id is string => typeof id === 'string' && Object.hasOwn(DIAMONDS[list], id) && DIAMONDS[list][id] > 0).map((id) => ({ list, id })) : [];
  });
  if (!items.length || !(await DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND refunded_at IS NULL').bind(user).first())) return;
  const has = (column: string, list: string): string => `EXISTS (SELECT 1 FROM purchases b, json_each(b.${column}, '$.${list}') j WHERE b.user_id = ?1 AND j.value = ?2)`;
  await DB.batch(items.map(({ list, id }) => DB.prepare(`UPDATE purchases SET used = json_insert(used, '$.${list}[#]', ?2) WHERE id = (
      SELECT id FROM purchases WHERE user_id = ?1 AND refunded_at IS NULL AND ?2 IN (SELECT value FROM json_each(items, '$.${list}'))
      ORDER BY ?2 IN (SELECT value FROM json_each(granted, '$.${list}')) DESC, paid_at LIMIT 1)
    AND ${has('granted', list)} AND NOT ${has('used', list)}`).bind(user, id)));
}

/** What the player bought lately, the ones they can still withdraw from first. */
export async function purchases(ctx: Ctx): Promise<PlayerState & { purchases: Purchase[] }> {
  const user = await currentUser(ctx);
  const { results } = await ctx.env.DB.prepare(`${SELECT} WHERE p.user_id = ? AND p.paid_at > ? ORDER BY p.refunded_at IS NOT NULL, p.paid_at DESC LIMIT 50`)
    .bind(user?.id ?? '', Date.now() - PERIOD).all<Row>();
  return { ...(await state(ctx, user)), purchases: results.map(toPurchase) };
}

/** Sending the same statement again, because the first reply was lost, only shows what became of it. */
export async function withdraw(ctx: Ctx): Promise<PlayerState & { purchase: Purchase }> {
  const body = await ctx.body();
  const user = await currentUser(ctx);
  const find = (): Promise<Row | null> => ctx.env.DB.prepare(`${SELECT} WHERE p.id = ? AND p.user_id = ?`).bind(text(body.purchase), user?.id ?? '').first<Row>();
  let row = await find();
  if (!user?.email || !row) throw new ApiError(404, 'There is no such purchase in this account. Sign in to the one you bought it with.');
  if (row.withdrawn_at === null) {
    const first = await record(ctx, user.id, user.email, row, body);
    row = (await find())!;
    if (first) {
      await finish(ctx.env, row, ctx.lang);
      if (row.sent === null) await alertOwner(ctx.env, row);
    }
  }
  return { ...(await state(ctx, user)), purchase: toPurchase(row) };
}

/** Writes down the statement and takes back what was not used, both or neither. False if another request just did. */
async function record({ env: { DB } }: Ctx, user: string, email: string, row: Row, body: Record<string, unknown>): Promise<boolean> {
  const name = text(body.name).replace(/\s+/g, ' ').trim();
  if (!name || name.length > MAX_NAME) throw new ApiError(400, `Enter your name, with at most ${MAX_NAME} letters.`);
  const now = Date.now();
  if (row.paid_at <= now - PERIOD) throw new ApiError(403, `The ${WITHDRAW_DAYS} days for this purchase are over. Write to ${SUPPORT_EMAIL} if something is wrong with it.`);
  const { due, refunded } = toPurchase(row);
  if (refunded) throw new ApiError(409, 'This purchase has already been refunded.');
  if (!due) throw new ApiError(409, 'You have played with everything in this box, so there is nothing to refund.');
  const changed = new ApiError(409, 'You have played with something from this box in the meantime. Check the amount and confirm again.');
  if (due !== body.due) throw changed;
  const [made] = await DB.batch([
    // `used` makes sure that nothing has been played with since the amount was worked out.
    DB.prepare(`INSERT INTO withdrawals (purchase_id, name, email, due, created_at) SELECT id, ?2, ?3, ?4, ?5 FROM purchases
      WHERE id = ?1 AND refunded_at IS NULL AND used = ?6 ON CONFLICT DO NOTHING`).bind(row.id, name, email, due, now, row.used),
    // What was used stays theirs, so it is no longer something this box could take back.
    DB.prepare(`UPDATE purchases SET refunded_at = ?2, granted = ${lists((l) => without(`granted, '$.${l}'`, `used, '$.${l}'`))}
      WHERE id = ?1 AND refunded_at IS NULL AND EXISTS (SELECT 1 FROM withdrawals WHERE purchase_id = ?1)`).bind(row.id, now),
    ...settle(DB, user),
  ]);
  if (made.meta.changes) return true;
  if (!(await DB.prepare('SELECT 1 FROM withdrawals WHERE purchase_id = ?').bind(row.id).first())) throw changed;
  return false;
}

/** Refunds and confirms whatever is still open. Runs again every hour until both worked, so neither may happen twice. */
async function finish(env: Env, row: Row, lang: Lang): Promise<void> {
  if (row.sent === null) {
    try {
      const sent = row.payment_intent ? await sendBack(env, row.payment_intent, row.amount, row.due, { id: row.id, at: row.withdrawn_at! }) : 0;
      await env.DB.prepare('UPDATE withdrawals SET sent = ? WHERE purchase_id = ?').bind(sent, row.id).run();
      row.sent = sent;
    } catch (e) { console.error('Refund failed', row.id, e); }
  }
  if (row.mailed_at === null) {
    try {
      await sendNotice(env, row.email, sayer(lang)('Your withdrawal is confirmed'), statement(row, lang), lang);
      row.mailed_at = Date.now();
      await env.DB.prepare('UPDATE withdrawals SET mailed_at = ? WHERE purchase_id = ?').bind(row.mailed_at, row.id).run();
    } catch (e) { console.error('Confirmation of a withdrawal failed', row.id, e); }
  }
}

export async function finishWithdrawals(env: Env): Promise<void> {
  const now = Date.now();
  const { results } = await env.DB.prepare(`${SELECT} WHERE w.created_at < ?1 AND (w.sent IS NULL OR (w.mailed_at IS NULL AND w.created_at > ?2)) ORDER BY w.created_at LIMIT 100`)
    .bind(now - RETRY_AFTER, now - MAIL_TRIES).all<Row>();
  // Which language they play in is not written down. A name in Cyrillic says it well enough for the rare late email.
  for (const row of results) await finish(env, row, /[а-я]/i.test(row.name) ? 'bg' : 'en');
}


/** The law asks for the content of the statement, with the date and time it was made. */
function statement(r: Row, lang: Lang): string {
  const say = sayer(lang);
  const on = (t: number): string => new Date(t).toLocaleDateString(LOCALE[lang], { dateStyle: 'long', timeZone: 'UTC' });
  const time = (t: number): string => new Date(t).toLocaleTimeString(LOCALE.en, { timeStyle: 'short', timeZone: 'UTC' });
  const kept = itemNames(usedOf(r), say);
  return [
    say('You have withdrawn from a purchase in Toybox Bastion. This is what we received:'), '',
    say('Name: {0}', r.name),
    say('Purchase: {0}, bought on {1} for {2}', say(BOXES[r.box].name), on(r.paid_at), euros(r.amount, lang)),
    say('Order: {0}', r.id),
    say('Received: {0} at {1} UTC', on(r.withdrawn_at!), time(r.withdrawn_at!)),
    say(r.sent === null ? 'Refund: {0}, to the card or account you paid with, within 14 days' : 'Refund: {0}, to the card or account you paid with. Banks usually need 5 to 10 business days', euros(r.sent ?? r.due, lang)),
    ...(kept ? [say('You keep: {0}, because you have played with it', kept)] : []), '',
    say('What you had not played with has left your account. If anything here is wrong, write to {0}.', SUPPORT_EMAIL),
  ].join('\n');
}

/** The player is owed money that did not go out, so whoever runs the game has to know. */
async function alertOwner(env: Env, r: Row): Promise<void> {
  try {
    await sendNotice(env, SUPPORT_EMAIL, 'A refund did not go through', `A player withdrew from a purchase in Toybox Bastion, but Stripe did not accept the refund.

Stripe checkout: ${r.id}
Payment: ${r.payment_intent}
Owed: ${euros(r.due)}

The game tries again every hour. If the refund is not in Stripe by tomorrow, check that the game’s Stripe key may write refunds, or make the refund by hand in Stripe. The game notices that and stops trying.`);
  } catch (e) { console.error('Alert about a refund failed', r.id, e); }
}
