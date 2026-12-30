import { currentUser, forgot, register, resetPassword, signIn, signOut, state } from './auth';
import { ApiError, Ctx, type Env } from './http';
import { leaderboard, setNickname } from './leaderboard';
import { sharePage } from './share';
import { page, placeOf } from './site';
import { confirmCheckout, startCheckout, stripeEvent } from './checkout';
import { setWorkshop } from './goals';
import { buy, equip, reportRun, startRun, usePowerup } from './player';
import { finishWithdrawals, purchases, withdraw } from './withdraw';

const ROUTES: [method: string, path: RegExp, handler: (ctx: Ctx, id: string) => Promise<unknown>][] = [
  ['GET', /^\/api\/me$/, async (ctx) => state(ctx, await currentUser(ctx))],
  ['POST', /^\/api\/register$/, register],
  ['POST', /^\/api\/sign-in$/, signIn],
  ['POST', /^\/api\/sign-out$/, signOut],
  ['POST', /^\/api\/forgot$/, forgot],
  ['POST', /^\/api\/reset$/, resetPassword],
  ['POST', /^\/api\/buy$/, buy],
  ['POST', /^\/api\/equip$/, equip],
  ['POST', /^\/api\/powerups\/use$/, usePowerup],
  ['POST', /^\/api\/workshop$/, setWorkshop],
  ['POST', /^\/api\/runs$/, startRun],
  ['POST', /^\/api\/runs\/([\w-]{36})$/, reportRun],
  ['GET', /^\/api\/leaderboard\/(\w+)$/, leaderboard],
  ['POST', /^\/api\/nickname$/, setNickname],
  ['POST', /^\/api\/checkout$/, startCheckout],
  ['POST', /^\/api\/checkout\/confirm$/, confirmCheckout],
  ['POST', /^\/api\/stripe\/webhook$/, stripeEvent],
  ['GET', /^\/api\/purchases$/, purchases],
  ['POST', /^\/api\/withdraw$/, withdraw],
];

export default {
  async fetch(req, env, exec): Promise<Response> {
    const ctx = new Ctx(req, env, exec);
    if (!ctx.url.pathname.startsWith('/api/')) return placeOf(ctx.url, env).path === '/share' ? sharePage(ctx.url, env) : page(req, ctx.url, env);
    try {
      const matches = ROUTES.filter(([, path]) => path.test(ctx.url.pathname));
      const route = matches.find(([method]) => method === req.method);
      if (!route) throw new ApiError(matches.length ? 405 : 404, 'There is nothing at that address.');
      if (req.method !== 'GET') {
        // Cookies are SameSite=Lax; checking Origin as well shuts out forged cross-site posts.
        const origin = req.headers.get('origin');
        if (origin && new URL(origin).host !== ctx.url.host) throw new ApiError(403, 'That request came from another site.');
        await ctx.limit(env.WRITE_LIMIT, ctx.ip);
      }
      const data = await route[2](ctx, route[1].exec(ctx.url.pathname)?.[1] ?? '');
      return new Response(JSON.stringify(data), { headers: ctx.headers });
    } catch (e) {
      const known = e instanceof ApiError;
      if (!known) console.error(e);
      return new Response(JSON.stringify({ error: known ? e.message : 'The server had a problem. Try again in a moment.' }), { status: known ? e.status : 500, headers: ctx.headers });
    }
  },
  /** Every hour, as set in wrangler.jsonc. */
  scheduled: (_, env) => finishWithdrawals(env),
} satisfies ExportedHandler<Env>;
