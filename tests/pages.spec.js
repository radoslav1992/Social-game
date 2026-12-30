import { readFileSync } from 'node:fs';
import { BOARD_ORDER, BOARDS } from '../src/game/boards';
import { HERO_ORDER, HEROES, START_GOLD, TOWER_ORDER, TOWERS } from '../src/game/config';
import { BOXES, HERO_PRICES, SKINS, TOWER_PRICES, euros } from '../src/services/catalog';
import { owed, WITHDRAW_DAYS, WITHDRAW_LABEL } from '../src/services/withdrawal';
import { expect, ready, test } from './helpers';

const HOME = 'https://toyboxbastion.com';
const listed = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const PAGES = listed.filter((path) => !path.endsWith('/'));
const bulgarian = (path) => path.startsWith('/bg/');

test('every page in the sitemap is there, and says what it is', async ({ request }) => {
  expect(PAGES).toHaveLength(11);
  const titles = new Set();
  for (const path of listed) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const text = await response.text();
    const one = (pattern) => { const found = [...text.matchAll(pattern)]; expect(found, `${pattern} on ${path}`).toHaveLength(1); return found[0][1]; };
    titles.add(one(/<title>(.+?)<\/title>/g));
    expect(one(/<meta name="description" content="(.+?)"/g).length).toBeGreaterThan(80);
    expect(one(/<link rel="canonical" href="(.+?)"/g)).toBe(HOME + path);
    if (path.endsWith('/')) continue;
    one(/<h1>(.+?)<\/h1>/g);
    // Everything a page shows or links to has to exist.
    for (const [, address] of text.matchAll(/(?:src|href|poster)="(?!https?:|mailto:)([^"#]+)["#]/g)) expect((await request.get(new URL(address, HOME + path).pathname)).status(), `${address} on ${path}`).toBe(200);
  }
  expect(titles.size).toBe(listed.length);
  expect(await (await request.get('/robots.txt')).text()).toContain(`${HOME}/sitemap.xml`);
});

test('an address that does not exist says so', async ({ request }) => {
  for (const path of ['/no-such-page', '/games-like-chess/', '/pages/none', '/bg/none']) {
    const response = await request.get(path, { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
    expect(response.status(), path).toBe(404);
    expect(await response.text()).toContain(bulgarian(path) ? 'Тук няма страница' : 'There is no page here');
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

test('the page about refunds describes what the game does', async ({ page }) => {
  await page.goto('/refunds');
  const main = page.locator('main');
  await expect(main).toContainText(`Within ${WITHDRAW_DAYS} days`);
  await expect(page.locator('.play')).toHaveText(WITHDRAW_LABEL);
  const box = BOXES.pirate;
  await expect(main).toContainText(`the Pirate Box for ${euros(box.price)}`);
  await expect(main).toContainText(`Pirate Pip costs ${HERO_PRICES.pip} diamonds, the Treasure Ship skin ${SKINS.pirate.price} and the Water Pump ${TOWER_PRICES.pump}`);
  await expect(main.locator('[data-example]')).toHaveText(euros(owed(box.price, box, { heroes: [], towers: ['pump'], skins: [] })));
});

test('who sells the boxes is the same on every page', async ({ request }) => {
  for (const path of ['/terms', '/privacy']) expect(await (await request.get(path)).text(), path).toContain('&quot;Digital Craft&quot; EOOD, bul. Gotse Delchev 43, Bulgaria');
  for (const path of ['/bg/terms', '/bg/privacy']) expect(await (await request.get(path)).text(), path).toContain('&quot;Digital Craft&quot; ЕООД, бул. „Гоце Делчев“ 43, България');
  for (const path of PAGES) for (const page of ['terms', 'privacy', 'refunds']) if (!path.endsWith(page)) expect(await (await request.get(path)).text(), `${page} on ${path}`).toContain(`href="${bulgarian(path) ? '' : '/'}${page}"`);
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
