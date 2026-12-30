import { GUEST, newProfile, type PlayerState, type Profile, type Site, type User } from '../src/services/types';
import { weekOf } from '../src/game/daily';
import { thisWeek } from '../src/game/goals';
import { ApiError, text, type Ctx, type Env } from './http';
import { canMail, sendReset } from './mail';
import { onSale } from './stripe';

const MONTH = 60 * 60 * 24 * 30;
/** Guest progress lives under its own cookie, so it is still there after signing out. */
const COOKIE = { account: 'tb_session', guest: 'tb_guest' } as const;
const GUEST_AGE = MONTH * 12;
/** How long an emailed link works, and how long before another can be sent, in milliseconds. */
const RESET_AGE = 60 * 60 * 1000;
const RESET_GAP = 2 * 60 * 1000;

const hex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const randomHex = (bytes: number): string => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (s: string): Promise<string> => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

function sameHex(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}

interface Row {
  id: string; name: string; email: string | null;
  diamonds: number; highest_wave: number; endless_unlocked: number;
  heroes: string; hero: Profile['hero']; skins: string; skin: Profile['skin']; towers: string; meteor: number; freeze: number;
  stars: string; tally: string; week: string; stickers: string; workshop: string; nickname: string | null; streak: string | null;
}
const site = (env: Env, email: string | null): Site => ({ boxes: onSale(env, email), resets: canMail(env), now: Date.now() });
const toState = (r: Row): Omit<PlayerState, 'site'> => ({
  user: { id: r.id, name: r.name, email: r.email, isGuest: r.email === null },
  profile: {
    diamonds: r.diamonds, highestWave: r.highest_wave, endlessUnlocked: r.endless_unlocked === 1,
    heroes: JSON.parse(r.heroes) as Profile['heroes'], hero: r.hero,
    skins: JSON.parse(r.skins) as Profile['skins'], skin: r.skin,
    towers: JSON.parse(r.towers) as Profile['towers'],
    powerups: { meteor: r.meteor, freeze: r.freeze },
    stars: JSON.parse(r.stars) as Profile['stars'], nickname: r.nickname,
    workshop: JSON.parse(r.workshop) as Profile['workshop'], stickers: JSON.parse(r.stickers) as Profile['stickers'],
    tally: JSON.parse(r.tally) as Profile['tally'],
    week: thisWeek(JSON.parse(r.week) as Profile['week'] | null, JSON.parse(r.tally) as Profile['tally'], weekOf(Date.now())),
    streak: JSON.parse(r.streak ?? '{"days":0,"last":0}') as Profile['streak'],
  },
});

async function byToken(ctx: Ctx, token: string | null): Promise<User | null> {
  if (!token) return null;
  const row = await ctx.env.DB.prepare(
    'SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
  ).bind(await sha256(token), Date.now()).first<{ id: string; name: string; email: string | null }>();
  return row && { ...row, isGuest: row.email === null };
}

/** The signed-in player, else this device's guest, else nobody yet. */
export const currentUser = async (ctx: Ctx): Promise<User | null> =>
  (await byToken(ctx, ctx.cookie(COOKIE.account))) ?? (await byToken(ctx, ctx.cookie(COOKIE.guest)));

/**
 * A player's latest run of days in the daily challenge, read from their scores. Counting days down
 * from the last one, a day plus its place in that count stays the same until a day is missing.
 */
const STREAK = `SELECT json_object('days', COUNT(*), 'last', MAX(day)) FROM (
  SELECT week AS day, week + ROW_NUMBER() OVER (ORDER BY week DESC) AS run, MAX(week) OVER () + 1 AS latest FROM scores WHERE user_id = ?1 AND board = 'daily'
) WHERE run = latest HAVING COUNT(*) > 0`;

export async function state(ctx: Ctx, user: User | null): Promise<PlayerState> {
  const row = user && await ctx.env.DB.prepare(`SELECT u.id, u.name, u.email, p.*, (${STREAK}) AS streak FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = ?1`).bind(user.id).first<Row>();
  return { ...(row ? toState(row) : { user: GUEST, profile: newProfile() }), site: site(ctx.env, row?.email ?? null) };
}

async function newSession(ctx: Ctx, kind: keyof typeof COOKIE): Promise<{ insert: (userId: string) => D1PreparedStatement; send: () => void }> {
  const token = randomHex(32);
  const hash = await sha256(token);
  const age = kind === 'guest' ? GUEST_AGE : MONTH;
  return {
    insert: (userId) => ctx.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(hash, userId, Date.now() + age * 1000),
    send: () => ctx.setCookie(COOKIE[kind], token, age),
  };
}

function insertUser(ctx: Ctx, id: string, name: string, email: string | null, salt: string | null, hash: string | null): D1PreparedStatement[] {
  const p = newProfile();
  return [
    ctx.env.DB.prepare('INSERT INTO users (id, name, email, pass_salt, pass_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, name, email, salt, hash, Date.now()),
    ctx.env.DB.prepare(`INSERT INTO profiles (user_id, diamonds, highest_wave, endless_unlocked, heroes, hero, skins, skin, towers, meteor, freeze)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, p.diamonds, p.highestWave, 0, JSON.stringify(p.heroes), p.hero, JSON.stringify(p.skins), p.skin, JSON.stringify(p.towers), p.powerups.meteor, p.powerups.freeze),
  ];
}

/** Guests get a database row the first time they do something worth saving, not on page load. */
export async function ensureUser(ctx: Ctx): Promise<User> {
  const user = await currentUser(ctx);
  if (user) return user;
  await ctx.limit(ctx.env.AUTH_LIMIT, `guest:${ctx.ip}`);
  const id = crypto.randomUUID();
  const session = await newSession(ctx, 'guest');
  await ctx.env.DB.batch([...insertUser(ctx, id, GUEST.name, null, null, null), session.insert(id)]);
  session.send();
  return { ...GUEST, id };
}

function address(body: Record<string, unknown>): string {
  const email = text(body.email).trim().toLowerCase();
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) throw new ApiError(400, 'Enter an email like name@example.com.');
  return email;
}

/**
 * The client sends PBKDF2(password, 600k rounds), never the password. The slow part has to run
 * in the browser because one round of it here would exceed the free plan's 10 ms of CPU. What
 * arrives is a 256-bit key, so a single salted hash is enough to keep a leaked table useless.
 */
function credentials(body: Record<string, unknown>): { email: string; key: string } {
  const email = address(body);
  const key = text(body.key);
  if (!/^[0-9a-f]{64}$/.test(key)) throw new ApiError(400, 'That password could not be read. Try again.');
  return { email, key };
}

export async function register(ctx: Ctx): Promise<PlayerState> {
  const body = await ctx.body();
  const { email, key } = credentials(body);
  const name = text(body.name).trim();
  if (name.length < 2 || name.length > 20) throw new ApiError(400, 'Pick a name with 2 to 20 characters.');
  await ctx.limit(ctx.env.AUTH_LIMIT, `auth:${ctx.ip}`);
  const { DB } = ctx.env;
  if (await DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) throw new ApiError(409, 'That email already has an account. Sign in instead.');

  const salt = randomHex(16);
  const hash = await sha256(salt + key);
  const current = await currentUser(ctx);
  const guest = current?.isGuest ? current : null;
  const id = guest?.id ?? crypto.randomUUID();
  const session = await newSession(ctx, 'account');
  try {
    // A guest's own row becomes the account, which is what carries their progress over.
    await DB.batch([
      ...(guest
        ? [DB.prepare('UPDATE users SET name = ?, email = ?, pass_salt = ?, pass_hash = ? WHERE id = ? AND email IS NULL').bind(name, email, salt, hash, id),
          DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id)]
        : insertUser(ctx, id, name, email, salt, hash)),
      session.insert(id),
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw new ApiError(409, 'That email already has an account. Sign in instead.');
    throw e;
  }
  session.send();
  if (guest) ctx.setCookie(COOKIE.guest, '', 0);
  return state(ctx, { id, name, email, isGuest: false });
}

export async function signIn(ctx: Ctx): Promise<PlayerState> {
  const { email, key } = credentials(await ctx.body());
  // Per address only. A limit per email would let anyone lock a player out by failing on purpose.
  await ctx.limit(ctx.env.AUTH_LIMIT, `auth:${ctx.ip}`);
  const { DB } = ctx.env;
  const row = await DB.prepare('SELECT id, name, pass_salt, pass_hash FROM users WHERE email = ?').bind(email).first<{ id: string; name: string; pass_salt: string; pass_hash: string }>();
  const ok = sameHex(await sha256((row?.pass_salt ?? '') + key), row?.pass_hash ?? '');
  if (!row || !ok) throw new ApiError(401, 'That email and password do not match an account.');
  const session = await newSession(ctx, 'account');
  await DB.batch([DB.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(row.id, Date.now()), session.insert(row.id)]);
  session.send();
  return state(ctx, { id: row.id, name: row.name, email, isGuest: false });
}

export async function signOut(ctx: Ctx): Promise<PlayerState> {
  const token = ctx.cookie(COOKIE.account);
  if (token) await ctx.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  ctx.setCookie(COOKIE.account, '', 0);
  return state(ctx, await byToken(ctx, ctx.cookie(COOKIE.guest)));
}

/** Emails a reset link. The reply is the same whether or not the email has an account. */
export async function forgot(ctx: Ctx): Promise<{ sent: true }> {
  const email = address(await ctx.body());
  if (!canMail(ctx.env)) throw new ApiError(503, 'Password resets are not available yet.');
  await ctx.limit(ctx.env.AUTH_LIMIT, `auth:${ctx.ip}`);
  const token = randomHex(32);
  const now = Date.now();
  // Asking again replaces the last link, but not within two minutes, so nobody's inbox can be flooded.
  const made = await ctx.env.DB.prepare(`INSERT INTO resets (user_id, token_hash, created_at) SELECT id, ?2, ?3 FROM users WHERE email = ?1
    ON CONFLICT (user_id) DO UPDATE SET token_hash = ?2, created_at = ?3 WHERE created_at < ?4`).bind(email, await sha256(token), now, now - RESET_GAP).run();
  // The token rides in the fragment, which browsers never send to a server, so it stays out of logs.
  if (made.meta.changes) ctx.later(sendReset(ctx.env, email, `${ctx.home}#reset=${token}`, ctx.lang).catch((e) => console.error('reset email', e)));
  return { sent: true };
}

/** Sets a new password from an emailed link, signs every device out, and signs this one in. */
export async function resetPassword(ctx: Ctx): Promise<PlayerState> {
  const body = await ctx.body();
  // The email is part of how the browser stretches the password, so a mistyped one has to be refused.
  const { email, key } = credentials(body);
  await ctx.limit(ctx.env.AUTH_LIMIT, `auth:${ctx.ip}`);
  const { DB } = ctx.env;
  const hash = await sha256(text(body.token));
  const row = await DB.prepare('SELECT u.id, u.name, u.email FROM resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.created_at > ?')
    .bind(hash, Date.now() - RESET_AGE).first<{ id: string; name: string; email: string }>();
  if (!row) throw new ApiError(410, 'That link has expired or was already used. Ask for a new one.');
  if (row.email !== email) throw new ApiError(400, 'That is not the email this link was sent to.');
  const salt = randomHex(16);
  const session = await newSession(ctx, 'account');
  // The first statement works only while the link is unused, and the last one uses it up.
  const [done] = await DB.batch([
    DB.prepare('UPDATE users SET pass_salt = ?, pass_hash = ? WHERE id = ? AND EXISTS (SELECT 1 FROM resets WHERE token_hash = ?)').bind(salt, await sha256(salt + key), row.id, hash),
    DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND EXISTS (SELECT 1 FROM resets WHERE token_hash = ?2)').bind(row.id, hash),
    DB.prepare('DELETE FROM resets WHERE token_hash = ?').bind(hash),
  ]);
  if (!done.meta.changes) throw new ApiError(410, 'That link has expired or was already used. Ask for a new one.');
  await session.insert(row.id).run();
  session.send();
  return state(ctx, { ...row, isGuest: false });
}
