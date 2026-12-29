import { MISSIONS, MISSION_PRIZE, STICKER_ORDER, STICKER_PRIZES, done, foil, missionsOf } from '../src/game/goals';
import { starCount } from '../src/game/levels';
import { readBench, spent } from '../src/game/workshop';
import type { PlayerState } from '../src/services/types';
import { ensureUser, state } from './auth';
import { ApiError, type Ctx } from './http';

/**
 * Gives a player every mission and sticker they have earned and not had yet, so nothing waits to be
 * collected and nothing is lost when a week ends. Each statement pays only if it is the first to get there.
 */
export async function award(ctx: Ctx, now: PlayerState): Promise<PlayerState> {
  const { DB } = ctx.env;
  // Twice at most: a finished mission can earn the sticker for missions.
  for (let turn = 0; turn < 2; turn++) {
    const { profile: p, user } = now;
    const due: D1PreparedStatement[] = [];
    for (const id of missionsOf(p.week.n)) {
      if (p.week.paid.includes(id) || done(id, p.tally, p.week) < MISSIONS[id].target) continue;
      due.push(DB.prepare(`UPDATE profiles SET diamonds = diamonds + ?1, week = json_insert(week, '$.paid[#]', ?2), tally = json_set(tally, '$.jobs', COALESCE(json_extract(tally, '$.jobs'), 0) + 1)
        WHERE user_id = ?3 AND json_extract(week, '$.n') = ?4 AND NOT EXISTS (SELECT 1 FROM json_each(week, '$.paid') WHERE value = ?2)`).bind(MISSION_PRIZE, id, user.id, p.week.n));
    }
    for (const id of STICKER_ORDER) {
      const has = p.stickers[id] ?? 0;
      const now = foil(id, p);
      if (now <= has) continue;
      const prize = STICKER_PRIZES.slice(has, now).reduce((n, d) => n + d, 0);
      due.push(DB.prepare(`UPDATE profiles SET diamonds = diamonds + ?1, stickers = json_set(stickers, '$.' || ?2, ?3)
        WHERE user_id = ?4 AND COALESCE(json_extract(stickers, '$.' || ?2), 0) = ?5`).bind(prize, id, now, user.id, has));
    }
    if (!due.length) return now;
    await DB.batch(due);
    now = await state(ctx, user);
  }
  return now;
}

/** Saves where a player has put their stars. They can move them as often as they like. */
export async function setWorkshop(ctx: Ctx): Promise<PlayerState> {
  const bench = readBench((await ctx.body()).bench);
  if (!bench) throw new ApiError(400, 'That request could not be read.');
  const user = await ensureUser(ctx);
  const { profile } = await state(ctx, user);
  if (spent(bench) > starCount(profile.stars)) throw new ApiError(403, 'You need more stars for that.');
  await ctx.env.DB.prepare('UPDATE profiles SET workshop = ? WHERE user_id = ?').bind(JSON.stringify(bench), user.id).run();
  return state(ctx, user);
}
