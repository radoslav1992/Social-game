import { test as base, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { LOG, ROOT, STATE } from './state.js';

export { expect };
/** Sign-in and other limits count per address, so every player gets their own. */
export const newAddress = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join('.')}`;
export const newEmail = () => `t${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;

/**
 * Runs one statement on the test database and returns its rows. The server under test writes to the
 * same file, so now and then a statement is turned away before it changes anything, and goes again.
 */
export function sql(statement, tries = 4) {
  try {
    const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', STATE, '--json', '--command', statement], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(out.toString())[0].results;
  } catch (e) {
    if (tries > 1 && String(e.stdout).includes('SQLITE_BUSY')) return sql(statement, tries - 1);
    throw new Error(`"${statement}" failed: ${e.stdout}`);
  }
}
/** Makes a battle look as if it began earlier, so its waves are believed without the wait. */
export const age = (runId, seconds) => sql(`UPDATE runs SET started_at = started_at - ${seconds * 1000} WHERE id = '${runId}'`);
/** The text of every email the server has "sent" to an address. */
export const mailTo = (address) => [...readFileSync(LOG, 'utf8').matchAll(/To: (\S+)[\s\S]*?Text: (\S+\.txt)/g)].filter((m) => m[1] === address).map((m) => readFileSync(m[2], 'utf8'));

export const test = base.extend({
  /** Talks to the server without a browser. Each call to it is a new player on a new device. */
  player: async ({ playwright, baseURL }, use) => {
    const made = [];
    await use(async (address = newAddress()) => {
      const context = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'cf-connecting-ip': address } });
      made.push(context);
      const reply = async (r) => ({ status: r.status(), ...(await r.json()) });
      return {
        get: async (path) => reply(await context.get(`/api/${path}`)),
        post: async (path, data, headers = {}) => reply(await context.post(`/api/${path}`, { data, headers })),
      };
    });
    await Promise.all(made.map((c) => c.dispose()));
  },
  /** A page that draws at low resolution, and fails the test if the game throws. */
  page: async ({ page }, use) => {
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.stack));
    await page.setExtraHTTPHeaders({ 'cf-connecting-ip': newAddress() });
    await page.addInitScript(() => Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.2 }));
    await use(page);
    expect(problems).toEqual([]);
  },
  /** Opens the title screen. New players would meet the guide, which only its own test wants. */
  open: async ({ page }, use) => {
    await use(async ({ guide = false } = {}) => {
      if (!guide) await page.addInitScript(() => { if (location.protocol !== 'about:') localStorage.setItem('toybox.guided', '1'); });
      await page.goto('/');
      await ready(page);
    });
  },
});

export const ready = (page) => page.waitForFunction(() => window.game?.renderer && !document.querySelector('#loader'), null, { timeout: 60_000 });
/** Waits until the server knows about the battle on screen, and returns its id. */
export async function battleId(page) {
  await page.waitForFunction(() => session.battle.id);
  return page.evaluate(() => session.battle.id);
}
/** Plays on without drawing: enemies fall a second after they appear, until `waves` are cleared. */
export const clearWaves = (page, waves, lives = 20) => page.evaluate(([waves, lives]) => {
  const { game } = window;
  game.renderer.setAnimationLoop(null);
  for (let i = 0; i < 60_000 && game.mode === 'battle' && game.waves.cleared < waves; i++) {
    game.waves.callNext();
    game.lives = lives;
    for (const e of [...game.enemies.list]) if (e.age > 1) game.enemies.damage(e, 1e7, { pierce: true, dig: true });
    game.step(1 / 30);
  }
}, [waves, lives]);
