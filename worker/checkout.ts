import { BOXES, LISTS, missing, type BoxId } from '../src/services/catalog';
import type { PlayerState } from '../src/services/types';
import { currentUser, state } from './auth';
import { ApiError, oneOf, text, type Ctx } from './http';
import { createCheckout, getCheckout, onSale, readEvent, type Checkout } from './stripe';

/** Tells this game's payments from those of others that share the Stripe account. */
const GAME = 'toybox-bastion';
/** Stripe's code for "electronically supplied services", which Managed Payments accepts. */
const TAX_CODE = 'txcd_10000000';

/** Opens Stripe's payment page for a box. Only for accounts: a guest who loses the cookie would lose what they paid for. */
export async function startCheckout(ctx: Ctx): Promise<{ url: string }> {
  const id = oneOf((await ctx.body()).box, BOXES);
  const user = await currentUser(ctx);
  if (!onSale(ctx.env, user?.email ?? null)) throw new ApiError(503, 'Boxes are not on sale yet.');
  if (!user || user.isGuest) throw new ApiError(401, 'Make a free account first, so that your box is never lost.');
  const box = BOXES[id];
  if (!missing(box, (await state(ctx, user)).profile)) throw new ApiError(409, 'You already have everything in that box.');
  const { home, lang, say } = ctx;
  const name = say('Toybox Bastion: {0}', say(box.name));
  const metadata = { game: GAME, box: id, user: user.id };
  const { url } = await createCheckout(ctx.env, {
    mode: 'payment',
    'managed_payments[enabled]': 'true',
    ...(lang === 'bg' && { locale: 'bg' }), // otherwise the language of their browser
    success_url: `${home}?box={CHECKOUT_SESSION_ID}`,
    cancel_url: `${home}#boxes`,
    customer_email: user.email ?? '',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(box.price),
    // The price in the store is what they pay: tax is inside it.
    'line_items[0][price_data][tax_behavior]': 'inclusive',
    'line_items[0][price_data][product_data][tax_code]': TAX_CODE,
    'line_items[0][price_data][product_data][name]': name,
    'line_items[0][price_data][product_data][description]': say(box.blurb),
    'payment_intent_data[description]': `Toybox Bastion: ${box.name}`,
    // On the payment as well, because that is what a refund names.
    ...Object.fromEntries(Object.entries(metadata).flatMap(([k, v]) => [[`metadata[${k}]`, v], [`payment_intent_data[metadata][${k}]`, v]])),
  });
  if (!url) throw new ApiError(502, 'The payment page could not be opened. Nothing was charged. Try again in a moment.');
  return { url };
}

/** The player is back from Stripe. Its message may arrive before or after them, so whoever is first opens the box. */
export async function confirmCheckout(ctx: Ctx): Promise<PlayerState & { box: BoxId; paid: boolean }> {
  const id = text((await ctx.body()).session);
  const user = await currentUser(ctx);
  if (!/^cs_\w{10,250}$/.test(id) || !user || !ctx.env.STRIPE_SECRET_KEY) throw new ApiError(404, 'There is no such payment.');
  const checkout = await getCheckout(ctx.env, id);
  if (checkout.metadata?.game !== GAME || checkout.metadata.user !== user.id) throw new ApiError(404, 'There is no such payment. Sign in to the account you bought it with.');
  const paid = checkout.payment_status === 'paid';
  if (paid) await open(ctx, checkout);
  return { ...(await state(ctx, user)), box: oneOf(checkout.metadata.box, BOXES), paid };
}

/** Stripe reports payments and refunds here. Any answer that is not a success makes it try again later. */
export async function stripeEvent(ctx: Ctx): Promise<{ received: true }> {
  const { type, data: { object } } = await readEvent(ctx.env, ctx.req);
  const ours = (object.metadata as Checkout['metadata'])?.game === GAME;
  if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
    if (ours && object.payment_status === 'paid') await open(ctx, object as unknown as Checkout);
  } else if (type === 'charge.refunded' && object.refunded === true) await takeBack(ctx, text(object.payment_intent), ours);
  return { received: true };
}

/** What is in the JSON list `from` and not in the list `than`. */
export const without = (from: string, than: string): string => `(SELECT json_group_array(value) FROM json_each(${from}) WHERE value NOT IN (SELECT value FROM json_each(${than})))`;

/** Gives a player what they paid for. Safe to repeat: only the first report of a payment counts. */
async function open({ env: { DB } }: Ctx, checkout: Checkout): Promise<void> {
  const { box: id, user } = checkout.metadata!;
  const box = BOXES[oneOf(id, BOXES)];
  const items = JSON.stringify(Object.fromEntries(LISTS.map((list) => [list, box[list]])));
  const payment = typeof checkout.payment_intent === 'string' ? checkout.payment_intent : checkout.payment_intent?.id ?? null;
  await DB.batch([
    DB.prepare(`INSERT INTO purchases (id, user_id, box, items, granted, amount, currency, payment_intent, paid_at)
      SELECT ?1, user_id, ?3, ?4, ${lists((l) => without(`?4, '$.${l}'`, l))}, ?5, ?6, ?7, ?8
      FROM profiles WHERE user_id = ?2 ON CONFLICT (id) DO NOTHING`)
      .bind(checkout.id, user, id, items, checkout.amount_total ?? box.price, checkout.currency ?? 'eur', payment, Date.now()),
    DB.prepare(`UPDATE profiles SET ${LISTS.map((l) => `${l} = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(${l}) UNION ALL
      SELECT value FROM json_each(?2, '$.${l}') WHERE value NOT IN (SELECT value FROM json_each(${l}))))`).join(', ')} WHERE user_id = ?1 AND changes() > 0`).bind(user, items),
  ]);
  if (!(await DB.prepare('SELECT 1 FROM purchases WHERE id = ?').bind(checkout.id).first())) console.error(`Payment ${checkout.id} names no player who exists.`);
}

/** Every list of a purchase, each made by `sql`, as one JSON object. */
export const lists = (sql: (list: string) => string): string => `json_object(${LISTS.map((l) => `'${l}', json(${sql(l)})`).join(', ')})`;

/**
 * Takes what refunded boxes added out of a player's hands, except for what another paid box also holds. What
 * stays is still listed as granted, so that it goes when that other box is refunded too.
 */
export function settle(DB: D1Database, user: string | null): D1PreparedStatement[] {
  const each = (column: string, list: string, refunded: string): string => `SELECT j.value FROM purchases b, json_each(b.${column}, '$.${list}') j WHERE b.user_id = ?1 AND b.refunded_at ${refunded}`;
  return [
    DB.prepare(`UPDATE profiles SET ${LISTS.map((l) => `${l} = (SELECT json_group_array(value) FROM json_each(${l}) WHERE value NOT IN (${each('granted', l, 'IS NOT NULL')}) OR value IN (${each('items', l, 'IS NULL')}))`).join(', ')}
      WHERE user_id = ?1`).bind(user),
    DB.prepare(`UPDATE purchases SET granted = ${lists((l) => `(SELECT json_group_array(value) FROM json_each(granted, '$.${l}') WHERE value IN (SELECT o.value FROM profiles p, json_each(p.${l}) o WHERE p.user_id = ?1))`)}
      WHERE user_id = ?1 AND refunded_at IS NOT NULL`).bind(user),
    DB.prepare(`UPDATE profiles SET hero = CASE WHEN hero IN (SELECT value FROM json_each(heroes)) THEN hero ELSE 'captain' END,
      skin = CASE WHEN skin IN (SELECT value FROM json_each(skins)) THEN skin ELSE 'classic' END WHERE user_id = ?1`).bind(user),
  ];
}

/** All the money went back, so all of the box goes, with what was kept after withdrawing from it. */
async function takeBack({ env: { DB } }: Ctx, payment: string, ours: boolean): Promise<void> {
  const row = await DB.prepare('SELECT user_id FROM purchases WHERE payment_intent = ?').bind(payment).first<{ user_id: string | null }>();
  if (!row) {
    if (ours) throw new ApiError(409, 'That payment is not known yet.'); // the refund overtook it, and Stripe will send it again
    return;
  }
  await DB.batch([
    DB.prepare(`UPDATE purchases SET refunded_at = COALESCE(refunded_at, ?1), used = ${lists(() => "'[]'")},
      granted = ${lists((l) => `(SELECT json_group_array(value) FROM (SELECT value FROM json_each(granted, '$.${l}') UNION SELECT value FROM json_each(used, '$.${l}')))`)} WHERE payment_intent = ?2`).bind(Date.now(), payment),
    ...settle(DB, row.user_id),
  ]);
}
