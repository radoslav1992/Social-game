import { Offline } from '../src/services/offline.ts';
import { age, expect, sql, test } from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;
/** Keeps what is written, the way a browser would. */
const shelf = () => {
  const kept = new Map();
  return { get: (key) => kept.get(key) ?? null, set: (key, value) => kept.set(key, value) };
};

/** One player on the real server and one without it. Both get the same requests and must end up the same. */
async function twins(player) {
  const online = await player();
  const store = shelf();
  const offline = new Offline(store);
  const runs = {};
  const ask = (path, body) => {
    try { return { status: 200, ...offline.request(path, body) }; } catch (e) { return { status: e.status, error: e.message }; }
  };
  const both = async (path, body) => {
    const [there, here] = [body ? await online.post(path, body) : await online.get(path), ask(path, body)];
    expect(here.status, `${path} ${JSON.stringify(body)}: ${there.error} / ${here.error}`).toBe(there.status);
    if (there.status !== 200) expect(here.error).toBe(there.error);
    else expect(here.profile, `${path} ${JSON.stringify(body)}`).toEqual(there.profile);
    return { there, here };
  };
  return {
    store,
    both,
    /** Starts a battle long enough ago that the server believes any wave. */
    async battle(body) {
      const { there, here } = await both('runs', body);
      Object.assign(runs, { there: there.runId, here: here.runId });
      await age(runs.there, 3000);
    },
    async report(body) {
      const there = await online.post(`runs/${runs.there}`, body);
      const here = ask(`runs/${runs.here}`, body);
      expect(there.status).toBe(200);
      expect(here.profile, JSON.stringify(body)).toEqual(there.profile);
      expect(here.earned, JSON.stringify(body)).toBe(there.earned);
    },
    async give(diamonds) {
      const { user } = await online.get('me');
      await sql(`UPDATE profiles SET diamonds = diamonds + ${diamonds} WHERE user_id = '${user.id}'`);
      const save = JSON.parse(store.get('toybox.player'));
      save.profile.diamonds += diamonds;
      store.set('toybox.player', JSON.stringify(save));
      Object.assign(offline, new Offline(store));
    },
  };
}

test('without a server, progress follows the same rules as with one', async ({ player }) => {
  const { both, battle, report, give } = await twins(player);
  await both('me');
  await both('buy', { kind: 'hero', id: 'snowbot' }); // too dear
  await both('equip', { kind: 'hero', id: 'snowbot' });
  await both('equip', { kind: 'skin', id: 'classic' });
  await both('runs', { board: 'snow', level: 1 });
  await both('runs', { board: 'garden', level: 2 });

  await battle({ board: 'garden', level: 1 });
  await report({ cleared: 3, bosses: 0 });
  await report({ cleared: 3, bosses: 0 }); // the same report again pays nothing
  await report({ cleared: 5, bosses: 1 });
  await report({ cleared: 10, bosses: 2, lives: 19 });
  await report({ cleared: 12, bosses: 2, lives: 3 }); // on into Endless Mode

  await give(3000);
  await both('buy', { kind: 'hero', id: 'snowbot' });
  await both('buy', { kind: 'hero', id: 'snowbot' }); // already theirs
  await both('equip', { kind: 'hero', id: 'captain' });
  await both('equip', { kind: 'hero', id: 'snowbot' });
  await both('buy', { kind: 'tower', id: 'top' });
  await both('buy', { kind: 'skin', id: 'gold' });
  await both('buy', { kind: 'powerup', id: 'meteor', have: 1 });
  await both('powerups/use', { id: 'meteor' });
  await both('powerups/use', { id: 'freeze' });
  await both('powerups/use', { id: 'freeze' }); // none left
  await both('workshop', { bench: { hero: 2 } });
  await both('workshop', { bench: { hero: 3 } }); // more stars than they have

  await battle({ board: 'garden', level: 2 });
  await report({ cleared: 10, bosses: 2, lives: 1 });
  await battle({ board: 'garden', level: 2 });
  await report({ cleared: 10, bosses: 2, lives: 12 }); // the first win pays once, the stars go up

  const day = Math.floor(Date.now() / DAY);
  await both('runs', { board: 'garden', day: day - 1 });
  await battle({ board: 'garden', day });
  await report({ cleared: 4, bosses: 0 });
  await report({ cleared: 11, bosses: 2 });
  await battle({ board: 'garden', day });
  await report({ cleared: 13, bosses: 2 }); // better, but the prize for ten waves is spent

  for (const board of ['sandpit', 'snow', 'pool', 'sandpit']) { // enough for the week's missions, and for stickers
    await battle({ board, level: 1 });
    await report({ cleared: 10, bosses: 2, lives: 20 });
  }
});

test('without a server, days in a row and new weeks are counted', () => {
  let now = Date.UTC(2027, 0, 4, 12); // a Monday
  const store = shelf();
  const play = (cleared) => {
    const offline = new Offline(store, () => now); // as if the page had been opened again
    const { runId } = offline.request('runs', { board: 'garden', day: Math.floor(now / DAY) });
    return offline.request(`runs/${runId}`, { cleared, bosses: 0 });
  };
  const days = [1, 2, 3, 4, 5, 6].map(() => { const { profile } = play(1); now += DAY; return profile.streak.days; });
  expect(days).toEqual([1, 2, 3, 4, 5, 6]);
  const before = new Offline(store, () => now).request('me').profile;
  const seventh = play(1);
  expect(seventh.profile.streak.days).toBe(7);
  expect(seventh.earned).toBeGreaterThanOrEqual(110); // the seventh day pays 100 on top
  expect(seventh.profile.week.n).toBe(before.week.n);
  now += DAY;
  const monday = play(1).profile;
  expect(monday.week.n).toBe(before.week.n + 1);
  expect(monday.week.base.daily, 'the new week starts from the old totals').toBe(7);
  now += 2 * DAY;
  expect(play(1).profile.streak.days, 'a missed day ends it').toBe(1);
  expect(() => new Offline({ get: () => '{broken', set: () => {} }).request('me')).not.toThrow();
});
