import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { BOARDS } from '../src/game/boards';
import { daily, weekOf } from '../src/game/daily';
import { missionsOf } from '../src/game/goals';
import { age, expect, mailTo, newAddress, newEmail, sql, test } from './helpers.js';
import { BOXES, BOX_ORDER, HERO_PRICES, SKINS, TOWER_PRICES } from '../src/services/catalog';
import { owed } from '../src/services/withdrawal';
import { onSale } from '../worker/stripe';
import { ROOT, SITE, WEBHOOK_SECRET } from './state.js';

const [KEY, KEY2, KEY3] = ['a', 'b', 'c'].map((c) => c.repeat(64));
const all = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const statuses = (replies) => replies.map((r) => r.status).sort();

test('nothing is for sale before Stripe is set up, and test cards buy nothing on the live site', () => {
  expect(readFileSync(`${ROOT}wrangler.jsonc`, 'utf8')).not.toMatch(/STRIPE|SHOP_TESTERS/);
  const keys = (key, more) => ({ STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: 'whsec_x', EMAIL: {}, MAIL_FROM: 'noreply@example.com', ...more });
  expect(onSale({}, 'a@example.com')).toBe(false);
  expect(onSale({ STRIPE_SECRET_KEY: 'sk_live_x' }, 'a@example.com'), 'no way to hear of payments').toBe(false);
  expect(onSale(keys('sk_test_x'), 'a@example.com')).toBe(false);
  const testing = keys('sk_test_x', { SHOP_TESTERS: 'Me@example.com, you@example.com' });
  expect([null, 'a@example.com', 'me@example.com', 'you@example.com'].map((email) => onSale(testing, email))).toEqual([false, false, true, true]);
  expect(onSale(keys('rk_live_x'), null)).toBe(true);
  expect(onSale(keys('rk_live_x', { EMAIL: undefined }), null), 'no way to confirm a withdrawal').toBe(false);
});

test('everything in a box can also be earned, and costs less together', () => {
  const diamonds = { heroes: HERO_PRICES, towers: TOWER_PRICES, skins: Object.fromEntries(Object.entries(SKINS).map(([id, s]) => [id, s.price])) };
  for (const id of BOX_ORDER) for (const list of ['heroes', 'towers', 'skins']) for (const item of BOXES[id][list]) expect(diamonds[list][item], `${item} in ${id}`).toBeGreaterThan(0);
  expect(BOXES.all.price).toBeLessThan(BOXES.heroes.price + BOXES.towers.price + BOXES.skins.price);
});

const account = async (player) => {
  const a = await player();
  expect(await a.post('register', { name: 'Robin', email: newEmail(), key: KEY })).toMatchObject({ status: 200 });
  return a;
};
/** Opens a payment page, pays on it when asked to, and returns Stripe's id for it. */
async function checkout(a, box, pay = true) {
  const { url, error } = await a.post('checkout', { box });
  expect(error).toBeUndefined();
  if (pay) await fetch(url, { redirect: 'manual' });
  return url.split('/').at(-1);
}
const session = async (id) => (await fetch(`${SITE}/api/test/stripe/v1/checkout/sessions/${id}`)).json();
/** A message in Stripe's name. */
async function stripe(type, object, { secret = WEBHOOK_SECRET, late = 0 } = {}) {
  const body = JSON.stringify({ type, data: { object } });
  const t = Math.floor(Date.now() / 1000) - late;
  const signature = `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
  return (await fetch(`${SITE}/api/stripe/webhook`, { method: 'POST', body, headers: { 'stripe-signature': signature } })).status;
}
const refund = (id, options) => stripe('charge.refunded', { refunded: true, payment_intent: `pi_${id}`, metadata: { game: 'toybox-bastion' } }, options);

test('a box is paid for with Stripe and opened once', async ({ player }) => {
  const guest = await player();
  expect((await guest.get('me')).site.boxes).toBe(true);
  expect((await guest.post('checkout', { box: 'circus' })).status, 'guests could lose it').toBe(401);
  const [a, b] = [await account(player), await account(player)];
  expect((await a.post('checkout', { box: '__proto__' })).status).toBe(400);

  const id = await checkout(a, 'circus', false);
  const { form, metadata } = await session(id);
  expect(form).toMatchObject({ mode: 'payment', 'managed_payments[enabled]': 'true', 'line_items[0][price_data][unit_amount]': '499', 'line_items[0][price_data][currency]': 'eur', 'line_items[0][price_data][tax_behavior]': 'inclusive', success_url: `${SITE}/?box={CHECKOUT_SESSION_ID}` });
  expect(metadata).toMatchObject({ game: 'toybox-bastion', box: 'circus' });
  expect(await a.post('checkout/confirm', { session: id }), 'not paid yet').toMatchObject({ status: 200, paid: false, profile: { heroes: ['captain'] } });
  await fetch((await session(id)).url, { redirect: 'manual' });
  expect((await b.post('checkout/confirm', { session: id })).status, 'someone else’s').toBe(404);
  expect((await a.post('checkout/confirm', { session: 'cs_test_madeupmadeup' })).status).toBe(404);

  // The player and Stripe report it at the same moment, more than once.
  await Promise.all([a.post('checkout/confirm', { session: id }), stripe('checkout.session.completed', await session(id)), a.post('checkout/confirm', { session: id }), stripe('checkout.session.completed', await session(id))]);
  const { profile } = await a.get('me');
  expect(profile).toMatchObject({ diamonds: 60, heroes: ['captain', 'presto'], skins: ['classic', 'circus'], hero: 'captain' });
  expect(profile.towers.filter((t) => t === 'music')).toHaveLength(1);
  expect(await sql(`SELECT box, amount, currency, refunded_at FROM purchases WHERE id = '${id}'`)).toEqual([{ box: 'circus', amount: 499, currency: 'eur', refunded_at: null }]);
  expect((await a.post('equip', { kind: 'hero', id: 'presto' })).profile.hero).toBe('presto');
  expect((await a.post('checkout', { box: 'circus' })).status, 'nothing new in it').toBe(409);
});

test('only Stripe can say that something was paid for', async ({ player }) => {
  const a = await account(player);
  const id = await checkout(a, 'space');
  const paid = await session(id);
  expect(await stripe('checkout.session.completed', paid, { secret: 'whsec_wrong' })).toBe(400);
  expect(await stripe('checkout.session.completed', paid, { late: 900 }), 'an old message sent again').toBe(400);
  expect(await stripe('checkout.session.completed', { ...paid, payment_status: 'unpaid' })).toBe(200);
  expect(await stripe('checkout.session.completed', { ...paid, metadata: { ...paid.metadata, game: 'another-game' } }), 'other games share the account').toBe(200);
  expect(await stripe('charge.refunded', { refunded: true, payment_intent: 'pi_of_another_game', metadata: {} })).toBe(200);
  expect((await a.get('me')).profile.heroes).toEqual(['captain']);
  expect(await refund(id), 'heard of before the payment, so it has to come again').toBe(409);
  expect(await stripe('checkout.session.async_payment_succeeded', paid)).toBe(200);
  expect((await a.get('me')).profile.heroes).toEqual(['captain', 'cosmo']);
});

test('a refund takes back what the box added, and nothing else', async ({ player }) => {
  const a = await account(player);
  const { user } = await a.get('me');
  await sql(`UPDATE profiles SET diamonds = 5000 WHERE user_id = '${user.id}'`);
  const has = async () => { const { profile: p } = await a.get('me'); return [p.heroes, p.towers.slice(4), p.skins].map((l) => l.toSorted().join(' ')); };
  await a.post('buy', { kind: 'hero', id: 'rex' }); // earned, so it stays whatever happens
  const buy = async (box) => { const id = await checkout(a, box); await a.post('checkout/confirm', { session: id }); return id; };
  const [jungle, heroes] = [await buy('jungle'), await buy('heroes')];
  expect(await has()).toEqual(['captain cosmo pip presto rex snowbot sparky', 'top', 'classic jungle']);
  await a.post('equip', { kind: 'hero', id: 'pip' });
  await a.post('equip', { kind: 'skin', id: 'jungle' });
  expect(await stripe('charge.refunded', { refunded: false, payment_intent: `pi_${heroes}`, metadata: {} }), 'only part of it').toBe(200);
  expect((await has())[0]).toContain('cosmo');
  await refund(heroes);
  expect(await has()).toEqual(['captain rex', 'top', 'classic jungle']);
  expect((await a.get('me')).profile).toMatchObject({ hero: 'captain', skin: 'jungle' });

  // The Pirate Box was in the Whole Toybox as well, so it takes both refunds to lose what was in it.
  const [pirate, all] = [await buy('pirate'), await buy('all')];
  await refund(pirate);
  expect((await has())[0]).toBe('captain cosmo pip presto rex snowbot sparky');
  await refund(all);
  expect(await has()).toEqual(['captain rex', 'top', 'classic jungle']);
  await refund(jungle);
  expect(await has()).toEqual(['captain rex', '', 'classic']);
  expect((await a.get('me')).profile.skin).toBe('classic');

  // What they earn afterwards is theirs, even if Stripe repeats itself.
  await a.post('buy', { kind: 'tower', id: 'top' });
  await Promise.all([refund(jungle), refund(all)]);
  expect((await has())[1]).toBe('top');
});

const buyBox = async (a, box) => { const id = await checkout(a, box); await a.post('checkout/confirm', { session: id }); return id; };
const sentBack = async (id) => (await (await fetch(`${SITE}/api/test/stripe/v1/refunds?payment_intent=pi_${id}`)).json()).data.map((r) => r.amount);
const owns = async (a) => { const { profile: p } = await a.get('me'); return [p.heroes.slice(1), p.towers.slice(4), p.skins.slice(1)].map((l) => l.toSorted().join(' ')); };

test('whoever withdraws from a box gets their money back, and an email that says so', async ({ player }) => {
  const [a, b] = [await account(player), await account(player)];
  const { user } = await a.get('me');
  const id = await buyBox(a, 'pirate');
  await a.post('equip', { kind: 'hero', id: 'pip' });
  const { purchases: [purchase] } = await a.get('purchases');
  expect(purchase).toMatchObject({ id, box: 'pirate', amount: 499, due: 499, withdrawn: null, refunded: false });
  const statement = { purchase: id, due: 499, name: ' Robin  <b>Hood</b> ' };
  expect((await b.post('withdraw', statement)).status, 'someone else’s').toBe(404);
  expect((await (await player()).post('withdraw', statement)).status, 'signed out').toBe(404);
  expect((await a.post('withdraw', { ...statement, name: ' ' })).status).toBe(400);
  expect((await a.post('withdraw', { ...statement, due: 9000 })).status, 'not what is owed').toBe(409);
  expect(await sentBack(id)).toEqual([]);

  const replies = await all(4, () => a.post('withdraw', statement)); // pressed more than once
  for (const r of replies) expect(r).toMatchObject({ status: 200, purchase: { withdrawn: { due: 499 }, refunded: true } });
  expect(await sentBack(id), 'refunded once').toEqual([499]);
  expect(await owns(a)).toEqual(['', '', '']);
  expect((await a.get('me')).profile.hero).toBe('captain');
  await refund(id); // what Stripe says about it changes nothing more
  await expect.poll(() => mailTo(user.email).length).toBe(1);
  const [mail] = mailTo(user.email);
  for (const line of ['Name: Robin <b>Hood</b>', 'Purchase: Pirate Box', `Order: ${id}`, 'Refund: €4.99', 'UTC']) expect(mail).toContain(line);
  expect(mail).not.toContain('You keep');
  expect((await a.get('purchases')).purchases[0].withdrawn.sent).toBe(499);
});

test('what they have played with stays theirs, and only the rest is refunded', async ({ player }) => {
  const a = await account(player);
  const { user } = await a.get('me');
  await sql(`UPDATE profiles SET diamonds = 5000 WHERE user_id = '${user.id}'`);
  await a.post('buy', { kind: 'hero', id: 'rex' });
  const [pirate, jungle] = [await buyBox(a, 'pirate'), await buyBox(a, 'jungle')];
  const due = async (id) => (await a.get('purchases')).purchases.find((p) => p.id === id).due;
  const { runId } = await a.post('runs', { board: 'garden', used: { heroes: ['captain', 'rex'], skins: ['classic'], towers: [] } });
  expect([await due(pirate), await due(jungle)], 'Rex was earned before, so the box did not give him').toEqual([499, 499]);
  const used = { heroes: ['rex'], towers: ['pump', 'cannon', 'nonsense', 7, '__proto__'], skins: ['pirate'] };
  await all(3, () => a.post(`runs/${runId}`, { cleared: 0, bosses: 0, used }));
  await a.post(`runs/${runId}`, { cleared: 0, bosses: 0, used: 'all of it' });
  const left = Math.ceil((499 * 575) / (575 + 220 + 240));
  expect([await due(pirate), await due(jungle)]).toEqual([left, 499]);
  expect((await a.post('withdraw', { purchase: pirate, due: 499, name: 'Robin' })).status, 'the amount they saw is out of date').toBe(409);
  expect((await a.post('withdraw', { purchase: pirate, due: left, name: 'Robin' })).purchase).toMatchObject({ withdrawn: { due: left, sent: left }, used: { heroes: [], towers: ['pump'], skins: ['pirate'] } });
  expect(await owns(a)).toEqual(['rex', 'pump top', 'jungle pirate']);
  await expect.poll(() => mailTo(user.email).join()).toContain('You keep: Water Pump and Treasure Ship skin');
  expect(await stripe('charge.refunded', { refunded: false, payment_intent: `pi_${pirate}`, metadata: {} })).toBe(200);
  expect((await owns(a))[1]).toBe('pump top');
  await refund(pirate); // the rest as well, by hand in Stripe
  expect(await owns(a)).toEqual(['rex', 'top', 'jungle']);

  // Once everything has been used there is nothing left to refund.
  const again = await buyBox(a, 'pirate');
  await a.post(`runs/${runId}`, { cleared: 0, bosses: 0, used: { heroes: ['pip'], towers: ['pump'], skins: ['pirate'] } });
  expect(await due(again)).toBe(0);
  expect((await a.post('withdraw', { purchase: again, due: 0, name: 'Robin' })).status).toBe(409);
  await sql(`UPDATE purchases SET paid_at = paid_at - 21 * 86400000 WHERE id = '${jungle}'`);
  expect((await a.post('withdraw', { purchase: jungle, due: 499, name: 'Robin' })).status, 'too late').toBe(403);
});

test('nothing is refunded twice when two boxes hold the same toy', async ({ player }) => {
  const a = await account(player);
  const [pirate, whole] = [await buyBox(a, 'pirate'), await buyBox(a, 'all')];
  await a.post('runs', { board: 'garden', used: { heroes: ['pip'] } });
  const due = Object.fromEntries((await a.get('purchases')).purchases.map((p) => [p.id, p.due]));
  expect(due[whole], 'Pip came out of the Pirate Box').toBe(1499);
  await a.post('withdraw', { purchase: whole, due: 1499, name: 'Robin' });
  expect(await owns(a)).toEqual(['pip', 'pump', 'pirate']);
  await a.post('withdraw', { purchase: pirate, due: due[pirate], name: 'Robin' });
  expect(await owns(a)).toEqual(['pip', '', '']);
});

test('a refund that Stripe turns down is tried again every hour', async ({ player }) => {
  const a = await account(player);
  const { user } = await a.get('me');
  const id = await buyBox(a, 'circus');
  await fetch(`${SITE}/api/test/stripe/stuck/pi_${id}`, { method: 'POST' });
  expect((await a.post('withdraw', { purchase: id, due: 499, name: 'Robin' })).purchase.withdrawn).toMatchObject({ due: 499, sent: null });
  expect(await owns(a), 'the statement counts all the same').toEqual(['', '', '']);
  await expect.poll(() => mailTo(user.email).join()).toContain('within 14 days');
  await expect.poll(() => mailTo('support@toyboxbastion.com').join(), 'someone has to know').toContain(id);
  await fetch(`${SITE}/api/test/stripe/stuck/pi_${id}`, { method: 'DELETE' });
  const hourly = () => fetch(`${SITE}/api/test/hourly`);
  await hourly();
  expect(await sentBack(id), 'not while the first try may still be running').toEqual([]);
  await sql(`UPDATE withdrawals SET created_at = created_at - 600000 WHERE purchase_id = '${id}'`);
  await all(2, hourly);
  expect(await sentBack(id)).toEqual([499]);
  expect((await a.get('purchases')).purchases[0].withdrawn.sent).toBe(499);
  expect(mailTo(user.email), 'confirmed once').toHaveLength(1);
});

test('every share of every box is a sum that can be refunded', () => {
  for (const id of BOX_ORDER) {
    const box = BOXES[id];
    expect(owed(box.price, box, { heroes: [], towers: [], skins: [] })).toBe(box.price);
    expect(owed(box.price, box, box)).toBe(0);
    for (const list of ['heroes', 'towers', 'skins']) for (const item of box[list]) {
      const due = owed(box.price, box, { heroes: [], towers: [], skins: [], [list]: [item] });
      expect(due, `${id} without ${item}`).toBeGreaterThan(0);
      expect(due).toBeLessThan(box.price);
    }
  }
});

test('buying is charged once and never overspends', async ({ player }) => {
  const a = await player();
  expect((await a.get('me')).profile.diamonds).toBe(60);
  const meteor = { kind: 'powerup', id: 'meteor', have: 1 };
  expect((await a.post('buy', meteor)).profile).toMatchObject({ diamonds: 35, powerups: { meteor: 2 } });
  expect((await a.post('buy', meteor)).profile.diamonds, 'a repeated request').toBe(35);
  expect((await a.post('buy', { kind: 'hero', id: 'sparky' })).status, 'too expensive').toBe(402);
  expect((await a.post('buy', { kind: 'hero', id: '__proto__' })).status).toBe(400);
  expect((await a.post('equip', { kind: 'hero', id: 'sparky' })).status, 'not owned').toBe(403);
  expect((await a.post('buy', meteor, { origin: 'https://evil.example' })).status, 'from another site').toBe(403);

  await sql(`UPDATE profiles SET diamonds = 235 WHERE user_id = '${(await a.get('me')).user.id}'`);
  await all(4, () => a.post('buy', { kind: 'skin', id: 'candy' }));
  expect((await a.get('me')).profile, 'four presses at once').toMatchObject({ diamonds: 235 - 150, skins: ['classic', 'candy'] });
});

test('towers are bought once and kept', async ({ player }) => {
  const a = await player();
  const starters = ['crossbow', 'cannon', 'freeze', 'tesla'];
  expect((await a.get('me')).profile.towers).toEqual(starters);
  expect((await a.post('buy', { kind: 'tower', id: 'top' })).status, 'too expensive').toBe(402);
  expect((await a.post('buy', { kind: 'tower', id: 'castle' })).status).toBe(400);
  expect((await a.post('buy', { kind: 'tower', id: 'crossbow' })).profile.diamonds, 'already theirs').toBe(60);
  await sql(`UPDATE profiles SET diamonds = 660 WHERE user_id = '${(await a.get('me')).user.id}'`);
  await all(4, () => a.post('buy', { kind: 'tower', id: 'top' }));
  expect((await a.post('buy', { kind: 'tower', id: 'music' })).profile).toMatchObject({ diamonds: 660 - 180 - 260, towers: [...starters, 'top', 'music'] });
});

test('battles pay what the clock allows, once', async ({ player }) => {
  const a = await player();
  const first = await a.post('runs', { board: 'garden' });
  const early = await a.post(`runs/${first.runId}`, { cleared: 10, bosses: 9 });
  expect(early.earned, 'claimed straight away').toBeLessThanOrEqual(2);
  await age(first.runId, 400);
  await all(3, () => a.post(`runs/${first.runId}`, { cleared: 10, bosses: 2 }));
  const done = await a.post(`runs/${first.runId}`, { cleared: 10, bosses: 2 });
  expect(done).toMatchObject({ earned: 160, profile: { diamonds: 220, highestWave: 10, endlessUnlocked: true } });
  const second = await a.post('runs', { board: 'garden' });
  expect((await a.post(`runs/${first.runId}`, { cleared: 11, bosses: 2 })).status, 'replaced by a newer battle').toBe(409);
  await age(second.runId, 80_000);
  expect((await a.post(`runs/${second.runId}`, { cleared: 5000, bosses: 900 })).profile.highestWave, 'no real battle gets this far').toBe(45);
});

test('each board opens at its own wave and pays more than the last', async ({ player }) => {
  const a = await player();
  const locked = async (...boards) => { for (const board of boards) expect((await a.post('runs', { board })).status, `${board} is still locked`).toBe(403); };
  const win = async (board) => {
    const { runId } = await a.post('runs', { board });
    await age(runId, 400);
    return (await a.post(`runs/${runId}`, { cleared: 10, bosses: 2 })).earned;
  };
  expect((await a.post('runs', { board: 'castle' })).status).toBe(400);
  const { user } = await a.post('runs', {});
  const reached = (wave) => sql(`UPDATE profiles SET highest_wave = ${wave} WHERE user_id = '${user.id}'`);
  await reached(4);
  await locked('sandpit', 'snow', 'pool', 'moon');
  await reached(5);
  await locked('snow', 'pool', 'moon');
  expect(await win('sandpit'), 'with 100 for a first win').toBe(200);
  expect(await win('snow'), 'open now that wave 10 is cleared').toBe(140);
  await locked('pool', 'moon');
  await reached(12);
  expect(await win('pool')).toBe(160);
  await locked('moon');
  await reached(15);
  expect(await win('moon')).toBe(190);
});

test('stars need a win and only ever go up', async ({ player }) => {
  const a = await player();
  const battle = async (cleared, lives) => {
    const { runId } = await a.post('runs', { board: 'garden' });
    await age(runId, 400);
    return (await a.post(`runs/${runId}`, { cleared, bosses: 1, lives })).profile.stars;
  };
  expect(await battle(9, 20), 'not a win').toEqual({});
  expect(await battle(10, 12)).toEqual({ garden: 2 });
  expect(await battle(10, 3), 'a worse win').toEqual({ garden: 2 });
  expect(await battle(10, 999)).toEqual({ garden: 3 });
});

/** Wins a battle by the server's clock and returns its last answer. */
async function win(who, board, level, { cleared = 10, bosses = 2, lives } = {}) {
  const { runId } = await who.post('runs', { board, level });
  await age(runId, 400);
  return who.post(`runs/${runId}`, { cleared, bosses, lives });
}

test('harder levels open one after another, pay more, and reward the first win once', async ({ player }) => {
  const a = await player();
  expect((await a.post('runs', { board: 'garden', level: 2 })).status, 'nothing won yet').toBe(403);
  for (const level of [0, 4, '2', null, 1.5]) expect((await a.post('runs', { board: 'garden', level })).status, `level ${level}`).toBe(level === null ? 200 : 400);
  expect((await win(a, 'garden', 1)).profile.stars, 'a win is a star, whatever the page says about lives').toEqual({ garden: 1 });
  expect((await a.post('runs', { board: 'garden', level: 3 })).status, 'Hard comes first').toBe(403);
  expect((await a.post('runs', { board: 'sandpit', level: 2 })).status, 'each board on its own').toBe(403);
  const hard = await win(a, 'garden', 2, { lives: 20 });
  expect(hard.earned, 'ten waves at 3, two bosses at 30 and 50 for the first win').toBe(140);
  expect(hard.profile).toMatchObject({ stars: { garden: 1, garden2: 3 }, tally: { hard: 1, waves: 20, w_garden: 2, b_garden: 4, h_captain: 20 } });
  expect((await win(a, 'garden', 2)).earned, 'the second win').toBe(90);
  expect((await win(a, 'garden', 3, { cleared: 9, bosses: 1 })).profile.stars, 'not a win').toEqual({ garden: 1, garden2: 3 });
  const { runId } = await a.post('runs', { board: 'garden', level: 3 });
  await age(runId, 400);
  const reports = await all(4, () => a.post(`runs/${runId}`, { cleared: 10, bosses: 2, lives: 6 }));
  expect(Math.max(...reports.map((r) => r.earned))).toBe(220);
  expect((await a.get('me')).profile, 'four reports of one win').toMatchObject({ stars: { garden: 1, garden2: 3, garden3: 1 }, tally: { hard: 3, w_garden: 4 } });
});

test('missions and stickers are paid once, and a new week starts from where the player stands', async ({ player }) => {
  const a = await player();
  const { user } = await a.post('runs', {});
  const week = weekOf(Date.now());
  // One battle short of every mission but the daily one, whichever week this is.
  const tally = { waves: 59, w_garden: 4, w_snow: 1, w_sandpit: 1, b_garden: 11, b_sandpit: 4, h_captain: 19, hard: 2 };
  const set = (n, base) => sql(`UPDATE profiles SET diamonds = 0, tally = '${JSON.stringify(tally)}', week = '${JSON.stringify({ n, base, paid: [] })}' WHERE user_id = '${user.id}'`);
  await set(week, {});
  const { runId } = await a.post('runs', { board: 'garden' });
  await age(runId, 400);
  await all(4, () => a.post(`runs/${runId}`, { cleared: 10, bosses: 2 }));
  const { profile } = await a.get('me');
  expect(profile.week.paid.toSorted()).toEqual(missionsOf(week).filter((id) => id !== 'daily').toSorted());
  expect(profile.stickers, 'the jack, the crab and five wins').toEqual({ b_garden: 1, b_sandpit: 1, wins: 1 });
  expect(profile.tally).toMatchObject({ waves: 69, jobs: 2 });
  expect(profile.diamonds, 'the battle, two missions and three paper stickers').toBe(160 + 2 * 50 + 3 * 10);

  // The same totals, but reached last week.
  await sql(`UPDATE profiles SET endless_unlocked = 0, stickers = '{}' WHERE user_id = '${user.id}'`);
  await set(week - 1, {});
  expect((await a.get('me')).profile.week, 'last week is over').toEqual({ n: week, base: tally, paid: [] });
  const later = await win(a, 'garden', 1);
  expect(later.profile.week).toEqual({ n: week, base: tally, paid: [] });
  expect(later.profile.diamonds, 'no missions, but the stickers count from the start').toBe(160 + 3 * 10);

  // A sticker that skips a step pays for both.
  await sql(`UPDATE profiles SET diamonds = 0, stickers = '{}', tally = json_set(tally, '$.b_garden', 14) WHERE user_id = '${user.id}'`);
  const both = await win(a, 'garden', 1);
  expect(both.profile.stickers).toEqual({ b_garden: 2, b_sandpit: 1, wins: 1, h_captain: 1 });
  expect(both.profile.diamonds - both.earned).toBe((10 + 25) + 3 * 10);
});

test('the workshop takes only stars that were won', async ({ player }) => {
  const a = await player();
  const { user } = await a.post('runs', {});
  const save = (bench) => a.post('workshop', { bench });
  expect((await save({ cannon: 1 })).status, 'no stars yet').toBe(403);
  await sql(`UPDATE profiles SET stars = '{"garden":3,"garden2":1,"sandpit":1}' WHERE user_id = '${user.id}'`);
  expect((await save({ cannon: 2, hero: 1, purse: 1 })).profile.workshop, 'three, one and one').toEqual({ cannon: 2, hero: 1, purse: 1 });
  expect((await save({ cannon: 2, hero: 2 })).status, 'one too many').toBe(403);
  for (const bench of [undefined, null, 'all', 7, { cannon: 4 }, { cannon: -1 }, { cannon: 0.5 }, { cannon: '1' }]) expect((await save(bench)).status, JSON.stringify(bench)).toBe(400);
  expect((await save({ castle: 3, cannon: 1 })).profile.workshop, 'only what there is').toEqual({ cannon: 1 });
  expect((await save({})).profile.workshop, 'all of them back').toEqual({});
});

test('the leaderboard lists only players who picked a name', async ({ player }) => {
  const [a, b] = [await player(), await player()];
  const clear = async (who, cleared) => {
    const { runId } = await who.post('runs', { board: 'garden' });
    await age(runId, 9000);
    await who.post(`runs/${runId}`, { cleared, bosses: 0 });
  };
  await clear(a, 40);
  await clear(b, 41);
  const hidden = await a.get('leaderboard/garden');
  expect(hidden.top.some((r) => r.you)).toBe(false);
  expect(hidden.you.wave).toBe(40);
  expect((await a.post('nickname', { name: 'Someone Real' })).status, 'typed names are refused').toBe(400);

  const [mine, theirs] = ['Brave Otter', 'Witty Teapot'].map((n) => `${n} ${10 + Math.floor(Math.random() * 90)}`);
  expect((await a.post('nickname', { name: mine })).profile.nickname).toBe(mine);
  expect((await b.post('nickname', { name: mine })).status, 'already taken').toBe(409);
  await b.post('nickname', { name: theirs });
  await clear(a, 39); // a weaker battle changes nothing
  const { top, you, ends } = await a.get('leaderboard/garden');
  const rank = (name) => top.findIndex((r) => r.name === name);
  expect(rank(theirs)).toBe(rank(mine) - 1);
  expect(top[rank(mine)]).toEqual({ name: mine, wave: 40, you: true });
  expect(you).toEqual({ rank: rank(mine) + 1, wave: 40 });
  expect(new Date(ends).toISOString(), 'weeks end at midnight').toMatch(/T00:00:00.000Z$/);
  expect(new Date(ends).getUTCDay(), 'on a Monday').toBe(1);
  expect(JSON.stringify(top), 'nothing else about anyone').not.toMatch(/user_id|email|Guest/);

  await b.post('nickname', { name: null });
  expect((await a.get('leaderboard/garden')).top.some((r) => r.name === theirs)).toBe(false);
  expect((await a.get('leaderboard/castle')).status).toBe(400);
  expect((await a.get('leaderboard/moon')).top).toEqual(expect.any(Array));
});

test('the daily challenge is for today only and pays its prize once a day', async ({ player }) => {
  test.skip(Date.now() % 86_400_000 < 900_000, 'just after midnight UTC, no battle of today can have come far');
  const a = await player();
  const today = Math.floor(Date.now() / 86_400_000);
  const { board } = daily(today);
  const { pay } = BOARDS[board];
  expect((await a.post('runs', { board, day: today - 1 })).status, 'yesterday is over').toBe(409);
  expect((await a.post('runs', { board: 'daily' })).status, 'must name the day').toBe(400);
  const clear = async (cleared) => {
    const { runId } = await a.post('runs', { board, day: today, level: 3 }); // has only the one level
    await sql(`UPDATE runs SET started_at = MAX(started_at - 9000000, ${today * 86_400_000}) WHERE id = '${runId}'`);
    const report = () => a.post(`runs/${runId}`, { cleared, bosses: 0, lives: 20 });
    const done = await report();
    expect((await report()).profile.diamonds, 'reported twice').toBe(done.profile.diamonds);
    return done;
  };
  expect((await clear(4)).earned).toBe(4 * pay.wave + 40);
  expect((await clear(9)).earned, 'five more waves').toBe(9 * pay.wave + 50);
  const { earned, user, profile } = await clear(9);
  expect(profile.tally.daily, 'one day, however many tries').toBe(1);
  expect(earned, 'the prize is gone').toBe(9 * pay.wave);
  expect((await clear(12)).profile.stars).toEqual({});
  const list = await a.get('leaderboard/daily');
  expect(list.you.wave).toBe(12);
  expect(list.ends).toBe((today + 1) * 86_400_000);
  expect((await a.get(`leaderboard/${board}`)).you, 'kept apart from the board').toBe(null);
  await sql(`UPDATE scores SET week = week - 1 WHERE board = 'daily' AND user_id = '${user.id}'`);
  expect((await a.get('leaderboard/daily')).you, 'a new day').toBe(null);
});

test('days in a row are counted, and every seventh pays', async ({ player }) => {
  const a = await player();
  const today = Math.floor(Date.now() / 86_400_000);
  const { user } = await a.post('runs', { board: 'garden' });
  expect((await a.get('me')).profile.streak).toEqual({ days: 0, last: 0 });
  const played = async (...days) => {
    await sql(`DELETE FROM scores WHERE user_id = '${user.id}'`);
    for (const d of days) await sql(`INSERT INTO scores (board, week, user_id, wave, reached_at) VALUES ('daily', ${today - d}, '${user.id}', 3, 0)`);
    return (await a.get('me')).profile.streak;
  };
  expect(await played(1, 2, 4, 5, 6)).toEqual({ days: 2, last: today - 1 });
  expect(await played(3, 4, 5), 'over, but still known').toEqual({ days: 3, last: today - 3 });
  /** Diamonds paid for one more wave of today's challenge on top of what its board and the day's prize pay. */
  const extra = async () => {
    const { runId } = await a.post('runs', { board: 'daily', day: today });
    await sql(`UPDATE runs SET started_at = MAX(started_at - 9000, ${today * 86_400_000}) WHERE id = '${runId}'`);
    const { earned } = await a.post(`runs/${runId}`, { cleared: 1, bosses: 0 });
    return earned - BOARDS[daily(today).board].pay.wave;
  };
  await played(1, 2, 3, 4, 5);
  expect(await extra(), 'day six').toBe(10);
  await played(1, 2, 3, 4, 5, 6);
  expect(await extra(), 'day seven').toBe(110);
  expect((await a.get('me')).profile.streak).toEqual({ days: 7, last: today });
  expect(await extra(), 'day seven, played again').toBe(0);
  await played(2, 3, 4, 5, 6, 7);
  expect(await extra(), 'after a day off').toBe(10);
});

test('last week does not count this week', async ({ player }) => {
  const a = await player();
  const { runId } = await a.post('runs', { board: 'garden' });
  await age(runId, 8 * 24 * 60 * 60);
  await a.post(`runs/${runId}`, { cleared: 30, bosses: 0 });
  expect((await a.get('leaderboard/garden')).you).toBe(null);
});

test('accounts keep a guest’s progress and stay private', async ({ player }) => {
  const [a, other] = [await player(), await player()];
  const email = newEmail();
  await a.post('buy', { kind: 'powerup', id: 'meteor', have: 1 });
  expect(await a.post('register', { name: 'Rex', email: email.toUpperCase(), key: KEY })).toMatchObject({ user: { name: 'Rex', isGuest: false }, profile: { diamonds: 35 } });
  expect((await other.post('register', { name: 'Rex', email, key: KEY2 })).status, 'email in use').toBe(409);
  const wrong = await other.post('sign-in', { email, key: KEY2 });
  const unknown = await other.post('sign-in', { email: newEmail(), key: KEY2 });
  expect(wrong, 'no hint about which emails exist').toEqual(unknown);
  expect((await other.post('sign-in', { email, key: KEY })).profile.diamonds).toBe(35);
  expect((await other.post('sign-out', {})).user.isGuest).toBe(true);
  expect(JSON.stringify(await sql(`SELECT * FROM users WHERE email = '${email}'`))).not.toContain(KEY);
});

test('guessing passwords is limited without locking the player out', async ({ player }) => {
  const [owner, attacker] = [await player(), await player()];
  const email = newEmail();
  await owner.post('register', { name: 'Rex', email, key: KEY });
  const tries = [];
  for (let i = 0; i < 18; i++) tries.push((await attacker.post('sign-in', { email, key: KEY2 })).status);
  expect(tries).toContain(429);
  expect((await (await player()).post('sign-in', { email, key: KEY })).status).toBe(200);
});

test('a password reset link works once', async ({ player }) => {
  const [a, b] = [await player(), await player()];
  const email = newEmail();
  await a.post('register', { name: 'Rex', email, key: KEY });
  expect(await b.post('forgot', { email }), 'same answer either way').toEqual(await b.post('forgot', { email: newEmail() }));
  await expect.poll(() => mailTo(email).length).toBe(1);
  const token = /#reset=([0-9a-f]{64})/.exec(mailTo(email)[0])[1];
  expect(JSON.stringify(await sql('SELECT * FROM resets')), 'only a hash is kept').not.toContain(token);
  expect((await b.post('reset', { token, email: newEmail(), key: KEY2 })).status, 'someone else’s email').toBe(400);
  expect((await b.post('reset', { token: '0'.repeat(64), email, key: KEY2 })).status).toBe(410);
  expect(statuses(await all(3, async () => (await player()).post('reset', { token, email, key: KEY2 })))).toEqual([200, 410, 410]);
  expect((await a.get('me')).user.isGuest, 'other devices are signed out').toBe(true);
  expect((await b.post('sign-in', { email, key: KEY })).status, 'old password').toBe(401);
  expect((await b.post('sign-in', { email, key: KEY2 })).status, 'new password').toBe(200);

  await sql(`UPDATE resets SET created_at = 0`);
  await (await player(newAddress())).post('forgot', { email });
  await expect.poll(() => mailTo(email).length).toBe(2);
  await sql('UPDATE resets SET created_at = created_at - 3700000');
  const late = /#reset=([0-9a-f]{64})/.exec(mailTo(email)[1])[1];
  expect((await b.post('reset', { token: late, email, key: KEY3 })).status, 'more than an hour old').toBe(410);
});
