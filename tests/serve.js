// Starts the game for the tests. Playwright runs this and stops it again.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, rmSync } from 'node:fs';
import { LOG, ROOT, STATE } from './state.js';

rmSync(STATE, { recursive: true, force: true });
mkdirSync(STATE, { recursive: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', STATE], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, CI: '1' } });

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'tests/vite.config.js', '--port', process.argv[2], '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
const log = createWriteStream(LOG);
for (const out of [vite.stdout, vite.stderr]) out.on('data', (text) => { log.write(text); process.stderr.write(text); });
vite.on('exit', (code) => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => vite.kill(signal));
