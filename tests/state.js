import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** Everything the tests write. It is emptied at the start of each run. */
export const STATE = `${ROOT}.wrangler/test`;
export const LOG = `${STATE}/server.log`;
export const PORT = 5196;
export const SITE = `http://localhost:${PORT}`;
