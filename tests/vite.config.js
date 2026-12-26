import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { ROOT, SITE, STATE, WEBHOOK_SECRET } from './state.js';

/** Reflections and shadows are most of the work when there is no graphics card, so tests do without. */
const CHEAPER = [
  ['scene.environment = pmrem.fromScene(room, 0.02).texture;', ''],
  ['PHONE ? 1536 : 2048', '128'],
];
const cheapLight = {
  name: 'cheap-light',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/game/Engine.ts')) return;
    return CHEAPER.reduce((text, [from, to]) => {
      if (!text.includes(from)) throw new Error(`"${from}" is gone from Engine.ts: update tests/vite.config.js`);
      return text.replace(from, to);
    }, code);
  },
};

// The real Worker and settings, plus a throwaway database, a stand-in for Stripe and simulated email.
export default defineConfig({
  cacheDir: `${STATE}/vite`,
  plugins: [cheapLight, tailwindcss(), cloudflare({
    persistState: { path: STATE },
    config: (worker) => {
      worker.main = `${ROOT}tests/worker.js`;
      Object.assign(worker.vars, { STRIPE_API: `${SITE}/api/test/stripe`, STRIPE_SECRET_KEY: 'sk_test_none', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, MAIL_FROM: 'noreply@example.com' });
      worker.send_email = [{ name: 'EMAIL' }];
    },
  })],
});
