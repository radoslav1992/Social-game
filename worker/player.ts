import { BOARDS, waveGroups, type BoardId } from '../src/game/boards';
import { daily, dayOf, DAILY_PRIZE, STREAK_PRIZE, weekOf } from '../src/game/daily';
import { LEVELS, isLevel, isOpen, payAt, stage, type Level } from '../src/game/levels';
import { CAMPAIGN_WAVES, DIAMONDS_FIRST_WIN, START_LIVES, isBoss, starsFor } from '../src/game/config';
import { DIAMONDS, POWERUPS } from '../src/services/catalog';
import type { PlayerState } from '../src/services/types';
import { ensureUser, state } from './auth';
import { award } from './goals';
import { ApiError, oneOf, type Ctx } from './http';
import { saveScore, type List } from './leaderboard';
import { played } from './withdraw';

const changed = (r: D1Result): boolean => r.meta.changes > 0;

/** What is bought once and kept: its prices, the column listing what a player owns, and the one for what they use. */
interface Kept { prices: Record<string, number>; list: 'heroes' | 'skins' | 'towers'; active: 'hero' | 'skin' | null }
const KEPT: Record<'hero' | 'skin' | 'tower', Kept> = {
  hero: { prices: DIAMONDS.heroes, list: 'heroes', active: 'hero' },
  skin: { prices: DIAMONDS.skins, list: 'skins', active: 'skin' },
  tower: { prices: DIAMONDS.towers, list: 'towers', active: null }, // every tower they own can be built
};

// Every purchase is one conditional UPDATE, so two at once can never overspend.
export async function buy(ctx: Ctx): Promise<PlayerState> {
  const body = await ctx.body();
  const user = await ensureUser(ctx);
  const { DB } = ctx.env;
  let done: D1Result;
  if (body.kind === 'powerup') {
    const id = oneOf(body.id, POWERUPS);
    const { price } = POWERUPS[id];
    // `have` is how many the player saw when they pressed Buy. If the reply to a purchase is lost
    // and they press again, the count has already moved on, so they are not charged twice.
    const have = body.have;
    if (!Number.isSafeInteger(have)) throw new ApiError(400, 'That request could not be read.');
    done = await DB.prepare(`UPDATE profiles SET diamonds = diamonds - ?1, ${id} = ${id} + 1 WHERE user_id = ?2 AND diamonds >= ?1 AND ${id} = ?3`).bind(price, user.id, have).run();
    if (!changed(done)) {
      const now = await state(ctx, user);
      if (now.profile.powerups[id] > (have as number)) return now;
      if (now.profile.powerups[id] < (have as number)) throw new ApiError(409, 'Your powerups changed on another device. Try again.');
    }
  } else if (body.kind === 'hero' || body.kind === 'skin' || body.kind === 'tower') {
    const { list, active, prices } = KEPT[body.kind];
    const id = oneOf(body.id, prices);
    const price = prices[id];
    done = await DB.prepare(`UPDATE profiles SET diamonds = diamonds - ?1, ${list} = json_insert(${list}, '$[#]', ?2)${active ? `, ${active} = ?2` : ''}
      WHERE user_id = ?3 AND diamonds >= ?1 AND NOT EXISTS (SELECT 1 FROM json_each(${list}) WHERE value = ?2)`).bind(price, id, user.id).run();
    if (!changed(done)) {
      const now = await state(ctx, user);
      if ((now.profile[list] as string[]).includes(id)) return now;
    }
  } else throw new ApiError(400, 'Unknown item.');
  if (!changed(done)) throw new ApiError(402, 'You need more diamonds for that.');
  return state(ctx, user);
}

export async function equip(ctx: Ctx): Promise<PlayerState> {
  const body = await ctx.body();
  const user = await ensureUser(ctx);
  const { list, active, prices } = KEPT[body.kind === 'hero' ? 'hero' : 'skin'];
  const id = oneOf(body.id, prices);
  const done = await ctx.env.DB.prepare(`UPDATE profiles SET ${active} = ?1 WHERE user_id = ?2 AND EXISTS (SELECT 1 FROM json_each(${list}) WHERE value = ?1)`).bind(id, user.id).run();
  if (!changed(done)) throw new ApiError(403, 'Unlock that first.');
  return state(ctx, user);
}

export async function usePowerup(ctx: Ctx): Promise<PlayerState> {
  const id = oneOf((await ctx.body()).id, POWERUPS);
  const user = await ensureUser(ctx);
  await ctx.env.DB.prepare(`UPDATE profiles SET ${id} = ${id} - 1 WHERE user_id = ? AND ${id} > 0`).bind(user.id).run();
  return state(ctx, user);
}

// ---- battles ----

export async function startRun(ctx: Ctx): Promise<PlayerState & { runId: string }> {
  const body = await ctx.body();
  // The daily challenge is open to everyone, whatever board it is on.
  if (body.day !== undefined && body.day !== dayOf(Date.now())) throw new ApiError(409, 'A new daily challenge has begun. Go back to the menu to play it.');
  // Pages opened when there was only one board do not name one.
  const board: List = body.day === undefined ? oneOf(body.board ?? 'garden', BOARDS) : 'daily';
  const user = await ensureUser(ctx);
  const now = await state(ctx, user);
  if (board !== 'daily' && now.profile.highestWave < BOARDS[board].unlock) throw new ApiError(403, 'Unlock that board first.');
  // Pages opened before there were levels do not name one, and the daily challenge has none.
  const level = board === 'daily' ? 1 : body.level ?? 1;
  if (!isLevel(level)) throw new ApiError(400, 'That request could not be read.');
  if (board !== 'daily' && !isOpen(now.profile.stars, board, level)) throw new ApiError(403, `Win on ${LEVELS[(level - 1) as Level].name} first.`);
  const id = crypto.randomUUID();
  await ctx.env.DB.prepare(`INSERT INTO runs (user_id, id, started_at, board, level) VALUES (?1, ?2, ?3, ?4, ?5)
    ON CONFLICT (user_id) DO UPDATE SET id = ?2, started_at = ?3, board = ?4, level = ?5, cleared = 0, bosses = 0, earned = 0`).bind(user.id, id, Date.now(), board, level).run();
  await played(ctx, user.id, body.used);
  return { ...now, runId: id };
}

/**
 * No honest battle gets past this. Enemies gain health faster than towers and heroes gain damage:
 * scripted players clear about 18 with every tower fully upgraded, and only got past 45 by using
 * hundreds of free powerups.
 */
const TOP_WAVE = 45;
/** Slack for a run that was registered late, plus rounding. */
const GRACE_SECONDS = 5;

/**
 * The furthest a run can honestly be after this long. A wave cannot be called until the one
 * before has finished spawning, and the game runs at most at double speed.
 */
export function reachable(board: BoardId, seconds: number, count = 1): { waves: number; bosses: number } {
  let left = seconds + GRACE_SECONDS;
  let bosses = 0;
  for (let wave = 1; ; wave++) {
    const groups = waveGroups(board, wave, count);
    // The wave in progress counts: its boss can fall before the wave is cleared.
    bosses += groups.reduce((n, g) => n + (isBoss(g.kind) ? g.count : 0), 0);
    left -= Math.max(...groups.map((g) => g.delay + g.gap * (g.count - 1))) / 2;
    if (left < 0 || wave > TOP_WAVE) return { waves: wave - 1, bosses };
  }
}

/**
 * Progress arrives as running totals, so a repeated or lost report is harmless: the next one
 * pays the difference. Claims beyond what the clock allows are cut down to it.
 */
export async function reportRun(ctx: Ctx, runId: string): Promise<PlayerState & { earned: number }> {
  const body = await ctx.body();
  const count = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
  const user = await ensureUser(ctx);
  const { DB } = ctx.env;
  await played(ctx, user.id, body.used);
  const run = await DB.prepare('SELECT board, level, started_at, cleared, bosses, earned FROM runs WHERE user_id = ? AND id = ?').bind(user.id, runId)
    .first<{ board: List; level: Level; started_at: number; cleared: number; bosses: number; earned: number }>();
  if (!run) throw new ApiError(409, 'Another battle was started, so this one no longer earns diamonds.');

  // A battle for the daily challenge stays with the day it began on.
  const day = run.board === 'daily' ? dayOf(run.started_at) : null;
  const { board, twist } = day === null ? { board: run.board as BoardId, twist: null } : daily(day);
  const max = reachable(board, Math.min(86_400, (Date.now() - run.started_at) / 1000), twist?.count);
  const cleared = Math.max(run.cleared, Math.min(count(body.cleared), max.waves));
  const bosses = Math.max(run.bosses, Math.min(count(body.bosses), max.bosses));
  if (cleared > run.cleared || bosses > run.bosses) {
    const rate = payAt(BOARDS[board].pay, run.level);
    const pay = (cleared - run.cleared) * rate.wave + (bosses - run.bosses) * rate.boss;
    const won = cleared >= CAMPAIGN_WAVES ? 1 : 0;
    /** Wins on a board of their choice open the next level and count for stars. The last life may go in Endless Mode, but not before the win. */
    const key = `'$.${stage(board, run.level)}'`;
    const stars = day === null && won ? `json_set(stars, ${key}, MAX(1, COALESCE(json_extract(stars, ${key}), 0)))` : 'stars';
    const firstAtLevel = day === null && won && LEVELS[run.level].first ? `(CASE WHEN (SELECT json_extract(stars, ${key}) FROM profiles WHERE user_id = ?1) IS NULL THEN ${LEVELS[run.level].first} ELSE 0 END)` : '0';
    const firstWin = `(CASE WHEN ${won} AND (SELECT endless_unlocked FROM profiles WHERE user_id = ?1) = 0 THEN ${DIAMONDS_FIRST_WIN} ELSE 0 END)`;
    // The day's prize pays only for waves past the best battle of that day so far.
    const { wave, waves } = DAILY_PRIZE;
    const prize = day === null ? '0' : `(${wave} * MAX(0, MIN(${waves}, ${cleared}) - MIN(${waves}, COALESCE((SELECT wave FROM scores WHERE board = 'daily' AND week = ${day} AND user_id = ?1), 0))))`;
    // Every seventh day in a row pays too, with the first wave cleared that day.
    const streak = day === null || cleared === 0 ? null : (await state(ctx, user)).profile.streak;
    const row = streak?.last === (day ?? 0) - 1 && (streak.days + 1) % STREAK_PRIZE.every === 0
      ? `(CASE WHEN EXISTS (SELECT 1 FROM scores WHERE board = 'daily' AND week = ${day} AND user_id = ?1) THEN 0 ELSE ${STREAK_PRIZE.diamonds} END)` : '0';
    const extra = `${firstWin} + ${firstAtLevel} + ${prize} + ${row}`;
    const newDay = day === null || cleared === 0 ? '0' : `(NOT EXISTS (SELECT 1 FROM scores WHERE board = 'daily' AND week = ${day} AND user_id = ?1))`;
    const win = won && run.cleared < CAMPAIGN_WAVES ? 1 : 0;
    const more = cleared - run.cleared;
    const totals: [key: string, add: number | string][] = [["'$.waves'", more], ["'$.h_' || hero", more], [`'$.b_${board}'`, bosses - run.bosses], [`'$.w_${board}'`, win], ["'$.hard'", run.level > 1 ? win : 0], ["'$.daily'", newDay]];
    const tally = `json_set(tally, ${totals.filter(([, add]) => add !== 0 && add !== '0').map(([k, add]) => `${k}, COALESCE(json_extract(tally, ${k}), 0) + ${add}`).join(', ')})`;
    // The first progress of a new week starts it, from the totals as they stood.
    const week = weekOf(Date.now());
    const weekly = `CASE WHEN json_extract(week, '$.n') = ${week} THEN week ELSE json_object('n', ${week}, 'base', json(tally), 'paid', json('[]')) END`;
    // The first statement matches only if no other request got here first; the second pays only if it did.
    await DB.batch([
      DB.prepare(`UPDATE runs SET cleared = ?3, bosses = ?4, earned = earned + ?5 + ${extra} WHERE user_id = ?1 AND id = ?2 AND cleared = ?6 AND bosses = ?7`)
        .bind(user.id, runId, cleared, bosses, pay, run.cleared, run.bosses),
      DB.prepare(`UPDATE profiles SET diamonds = diamonds + ?2 + ${extra}, highest_wave = MAX(highest_wave, ?3), endless_unlocked = MAX(endless_unlocked, ${won}),
        stars = ${stars}, tally = ${tally}, week = ${weekly}
        WHERE user_id = ?1 AND changes() > 0`).bind(user.id, pay, cleared),
      ...(cleared > run.cleared ? [saveScore(DB, run.board, user.id, run.started_at, cleared)] : []),
    ]);
  }
  // The server cannot see how many lives were left, so stars are never worth any diamonds.
  const stars = day === null && cleared >= CAMPAIGN_WAVES ? starsFor(Math.min(START_LIVES, count(body.lives))) : 0;
  const at = stage(board, run.level);
  if (stars) {
    await DB.prepare("UPDATE profiles SET stars = json_set(stars, '$.' || ?2, MAX(?3, COALESCE(json_extract(stars, '$.' || ?2), 0))) WHERE user_id = ?1").bind(user.id, at, stars).run();
  }
  const earned = await DB.prepare('SELECT earned FROM runs WHERE user_id = ? AND id = ?').bind(user.id, runId).first<number>('earned');
  return { ...(await award(ctx, await state(ctx, user))), earned: earned ?? run.earned };
}
