import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { cheapLight } from './cheap.js';
import { ROOT, SITE, STATE, WEBHOOK_SECRET } from './state.js';

// The real Worker and settings, plus a throwaway database, a stand-in for Stripe and simulated email.
export default defineConfig({
  cacheDir: `${STATE}/vite`,
  plugins: [cheapLight, tailwindcss(), cloudflare({
    persistState: { path: STATE },
    config: (worker) => {
      worker.main = `${ROOT}tests/worker.js`;
      Object.assign(worker.vars, { STRIPE_API: `${SITE}/api/test/stripe`, STRIPE_SECRET_KEY: 'sk_test_none', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, MAIL_FROM: 'noreply@example.com', BG_SITE: '' }); // or /bg/ would lead to the live game
      worker.send_email = [{ name: 'EMAIL' }];
    },
  })],
});
