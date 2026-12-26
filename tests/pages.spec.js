import { readFileSync } from 'node:fs';
import { BOARD_ORDER, BOARDS } from '../src/game/boards';
import { HERO_ORDER, HEROES, START_GOLD, TOWER_ORDER, TOWERS } from '../src/game/config';
import { HERO_PRICES, TOWER_PRICES } from '../src/services/catalog';
import { expect, ready, test } from './helpers';

const HOME = 'https://toyboxbastion.com';
const listed = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const PAGES = listed.filter((path) => path !== '/');

test('every page in the sitemap is there, and says what it is', async ({ request }) => {
  expect(PAGES).toHaveLength(4);
  const titles = new Set();
  for (const path of listed) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const text = await response.text();
    const one = (pattern) => { const found = [...text.matchAll(pattern)]; expect(found, `${pattern} on ${path}`).toHaveLength(1); return found[0][1]; };
    titles.add(one(/<title>(.+?)<\/title>/g));
    expect(one(/<meta name="description" content="(.+?)"/g).length).toBeGreaterThan(80);
    expect(one(/<link rel="canonical" href="(.+?)"/g)).toBe(HOME + path);
    if (path === '/') continue;
    one(/<h1>(.+?)<\/h1>/g);
    // Everything a page shows or links to has to exist.
    for (const [, address] of text.matchAll(/(?:src|href|poster)="(\/[^"#]*)"/g)) expect((await request.get(address)).status(), `${address} on ${path}`).toBe(200);
  }
  expect(titles.size).toBe(listed.length);
  expect(await (await request.get('/robots.txt')).text()).toContain(`${HOME}/sitemap.xml`);
});

test('an address that does not exist says so', async ({ request }) => {
  for (const path of ['/no-such-page', '/games-like-chess/', '/pages/none']) {
    const response = await request.get(path, { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
    expect(response.status(), path).toBe(404);
    expect(await response.text()).toContain('There is no page here');
  }
});

test('the prices on the how to play page are the ones in the game', async ({ page }) => {
  await page.goto('/how-to-play');
  const toy = (name) => page.locator('.toys li', { has: page.getByRole('heading', { name, exact: true }) }).locator('small');
  for (const id of HERO_ORDER) await expect(toy(HEROES[id].name)).toHaveText(HERO_PRICES[id] ? `${HERO_PRICES[id]} diamonds` : 'Free');
  for (const kind of TOWER_ORDER) await expect(toy(TOWERS[kind].name)).toHaveText(`${TOWERS[kind].tiers[0].cost} gold${TOWER_PRICES[kind] ? `, unlocked for ${TOWER_PRICES[kind]} diamonds` : ''}`);
  for (const id of BOARD_ORDER) await expect(page.getByRole('row', { name: BOARDS[id].name })).toContainText(BOARDS[id].unlock ? `Clear wave ${BOARDS[id].unlock}` : 'Open from the start');
  await expect(page.locator('main')).toContainText(`${START_GOLD} gold`);
});

test('the title screen and the pages lead to each other', async ({ page, open }) => {
  await open();
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.click('.menu-best a');
  await expect(page.locator('h1')).toHaveText('How to play Toybox Bastion');
  await page.click('main a[href="/#daily"]');
  await ready(page);
  await expect(page.locator('[data-go=daily]')).toHaveAttribute('aria-pressed', 'true');
});
