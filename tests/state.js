import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** Everything the tests write. It is emptied at the start of each run. */
export const STATE = `${ROOT}.wrangler/test`;
export const LOG = `${STATE}/server.log`;
export const PORT = 5196;
export const SITE = `http://localhost:${PORT}`;
/** The build for CrazyGames, which has no server of its own. */
export const PORTAL_PORT = 5197;
export const PORTAL_SITE = `http://localhost:${PORTAL_PORT}/`;
/** Signs the messages the tests send in Stripe's name. */
export const WEBHOOK_SECRET = 'whsec_only_for_tests';
