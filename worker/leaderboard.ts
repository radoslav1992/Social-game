import { BOARDS, type BoardId } from '../src/game/boards';
import { dayEnds, dayOf } from '../src/game/daily';
import { isNickname } from '../src/services/nicknames';
import type { Leaderboard, PlayerState } from '../src/services/types';
import { currentUser, ensureUser, state } from './auth';
import { ApiError, oneOf, text, type Ctx } from './http';

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** Day 0 of the clock was a Thursday, so weeks that start on Monday are three days ahead of it. */
const OFFSET = 3 * 24 * 60 * 60 * 1000;
/** Weeks run from Monday to Sunday, UTC. */
export const weekOf = (time: number): number => Math.floor((time + OFFSET) / WEEK);
const SHOWN = 20;

/** The daily challenge has a list of its own, kept next to the boards' and counted in days. */
export type List = BoardId | 'daily';
const periodOf = (list: List, time: number): number => (list === 'daily' ? dayOf(time) : weekOf(time));

/**
 * Keeps a player's best battle of the week, or of the day for the daily challenge. It counts for
 * the week the battle began in, so one saved battle cannot be carried from week to week.
 */
export const saveScore = (db: D1Database, list: List, userId: string, startedAt: number, wave: number): D1PreparedStatement =>
  db.prepare(`INSERT INTO scores (board, week, user_id, wave, reached_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (board, week, user_id) DO UPDATE SET wave = excluded.wave, reached_at = excluded.reached_at WHERE excluded.wave > scores.wave`)
    .bind(list, periodOf(list, startedAt), userId, wave, Date.now());

export async function leaderboard(ctx: Ctx, id: string): Promise<Leaderboard> {
  const list: List = id === 'daily' ? id : oneOf(id, BOARDS);
  const user = await currentUser(ctx);
  const period = periodOf(list, Date.now());
  const { DB } = ctx.env;
  const named = 'FROM scores s JOIN profiles p ON p.user_id = s.user_id WHERE s.board = ?1 AND s.week = ?2 AND p.nickname IS NOT NULL';
  const [top, mine] = await Promise.all([
    DB.prepare(`SELECT p.nickname AS name, s.wave, s.user_id = ?3 AS you ${named} ORDER BY s.wave DESC, s.reached_at LIMIT ${SHOWN}`).bind(list, period, user?.id ?? '').all<{ name: string; wave: number; you: number }>(),
    user && DB.prepare('SELECT wave, reached_at FROM scores WHERE board = ? AND week = ? AND user_id = ?').bind(list, period, user.id).first<{ wave: number; reached_at: number }>(),
  ]);
  // On a tie, whoever got there first is ahead.
  const ahead = mine && await DB.prepare(`SELECT COUNT(*) AS n ${named} AND s.user_id <> ?3 AND (s.wave > ?4 OR (s.wave = ?4 AND s.reached_at < ?5))`)
    .bind(list, period, user!.id, mine.wave, mine.reached_at).first<number>('n');
  return {
    top: top.results.map((r) => ({ ...r, you: r.you === 1 })),
    you: mine && { rank: (ahead ?? 0) + 1, wave: mine.wave },
    ends: list === 'daily' ? dayEnds(period) : (period + 1) * WEEK - OFFSET,
  };
}

/** Joins the leaderboard under a new name, or leaves it when `name` is null. */
export async function setNickname(ctx: Ctx): Promise<PlayerState> {
  const body = await ctx.body();
  const name = body.name === null ? null : text(body.name);
  if (name !== null && !isNickname(name)) throw new ApiError(400, 'Pick one of the names on offer.');
  const user = await ensureUser(ctx);
  try {
    await ctx.env.DB.prepare('UPDATE profiles SET nickname = ? WHERE user_id = ?').bind(name, user.id).run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw new ApiError(409, 'Another player has that name. Try a different one.');
    throw e;
  }
  return state(ctx, user);
}
