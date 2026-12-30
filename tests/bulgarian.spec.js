import { readFileSync } from 'node:fs';
import { BOARD_ORDER, BOARDS } from '../src/game/boards';
import { HERO_ORDER, HEROES, START_GOLD, TOWER_ORDER, TOWERS } from '../src/game/config';
import bg from '../src/i18n/bg';
import { speaker } from '../src/i18n/words';
import { BOXES, HERO_PRICES, SKINS, TOWER_PRICES, euros } from '../src/services/catalog';
import { owed, WITHDRAW_LABEL } from '../src/services/withdrawal';
import { page as served } from '../worker/site';
import { expect, mailTo, newEmail, ready, test } from './helpers';
import { SITE } from './state';
import { NICKNAMES, TEXTS } from './words';

const say = speaker(bg);
const KEY = 'a'.repeat(64);
const holes = (text) => (text.match(/\{\d\}|<br>/g) ?? []).sort().join();

test('every text in the game has a Bulgarian version, and nothing is left over', () => {
  expect(TEXTS.length).toBeGreaterThan(480); // or the search for them no longer finds them
  expect(TEXTS.filter((text) => !(text in bg))).toEqual([]);
  expect(TEXTS.filter((text) => holes(text) !== holes(bg[text])), 'different values').toEqual([]);
  expect(TEXTS.filter((text) => !/[а-я]/i.test(bg[text].replace(/\{\d\}|<br>/g, '')) && /[a-z]/i.test(text.replace(/\{\d\}/g, '')))).toEqual([]);
  expect(Object.keys(bg).filter((text) => !TEXTS.includes(text) && !NICKNAMES.flat().includes(text)), 'no longer in the game').toEqual([]);
  const [first, second] = NICKNAMES;
  expect([first.length, second.length]).toEqual([32, 32]);
  for (const word of first) expect(bg[word], word).toMatch(/^[А-Я][а-я]+ [А-Я][а-я]+ [А-Я][а-я]+$/);
  for (const word of second) expect(bg[word], word).toMatch(/^[мжс] [а-я]+$/);
});

test('the game speaks Bulgarian everywhere at /bg/', async ({ page, open }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await open({ at: '/bg/' });
  await expect(page).toHaveTitle(say('Toybox Bastion: free 3D tower defense in your browser'));
  /** Latin words on screen or read aloud, apart from names, keys and links that have to be. */
  const english = () => page.evaluate(() => {
    const said = [...document.querySelectorAll('#ui [aria-label], #ui [title]')].flatMap((e) => [e.getAttribute('aria-label'), e.title]);
    const shown = [...document.querySelectorAll('#ui *')].flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === 3 && e.getAttribute('lang') !== 'en').map((n) => n.textContent));
    return [...new Set([...said, ...shown].filter(Boolean).join(' ').replace(/support@\S+|Stripe|WASD/g, '').match(/[a-z]{2,}/gi) ?? [])];
  });
  const tabs = async (opens) => {
    await page.click(opens);
    for (const tab of await page.locator('dialog[open] [data-tab]:visible').all()) { await tab.click(); expect(await english(), opens).toEqual([]); }
    // Nothing may stick out of its button.
    const wide = await page.evaluate(() => [...document.querySelectorAll('dialog[open] .btn')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
    expect(wide, opens).toEqual([]);
    await page.keyboard.press('Escape');
  };
  expect(await english()).toEqual([]);
  await expect(page.locator('.title')).toHaveText(/Войната\s*на играчките/);
  const { width } = await page.locator('.title').boundingBox();
  expect(width).toBeLessThanOrEqual(390);
  await tabs('[data-go=shop]');
  await tabs('[data-go=goals]');
  await tabs('[data-go=account]');
  await page.click('[data-go=account]');
  await expect(page.locator('dialog[open] a[href="/bg/terms"]')).toBeVisible();
  await expect(page.locator('dialog[open] a[hreflang=en]')).toHaveAttribute('href', '/');
  await page.locator('dialog[open] [name=email]').fill('nobody');
  await page.locator('dialog[open] [name=password]').fill('long-enough');
  await page.locator('dialog[open] [type=submit]').click();
  await expect(page.locator('dialog[open] [data-error]')).toHaveText(/[а-я]/);
  expect(await english()).toEqual([]);
  await page.keyboard.press('Escape');

  await page.click('[data-go=play]');
  await page.waitForFunction(() => game.mode === 'battle' && game.rig.blend === 1);
  await page.evaluate(() => { game.waves.held = true; game.gold = 900; game.events.emit('padTap', 2, null); });
  await expect(page.locator('.radial-item').first()).toContainText(say('Crossbow Nest'));
  expect(await english()).toEqual([]);
  await page.locator('.radial-item').first().click();
  await page.evaluate(() => game.events.emit('padTap', 2, game.towers.list[0]));
  await expect(page.getByText(say('Aims at'))).toBeVisible();
  expect(await english()).toEqual([]);
  await page.evaluate(() => { game.waves.wave = 9; });
  const next = page.locator('[data-act=next]');
  await expect(next).toContainText('Вълна 10');
  const box = await next.boundingBox();
  expect(box.x + box.width, 'fits on a phone').toBeLessThanOrEqual(390);
  await page.evaluate(() => { game.waves.wave = 10; game.lives = 12; game.mode = 'won'; game.events.emit('won'); });
  await expect(page.locator('dialog[open]')).toContainText('с 12 останали живота');
  expect(await english()).toEqual([]);
});

test('leaderboard names agree with themselves', async ({ page, open }) => {
  await open({ at: '/bg/' });
  const names = await page.evaluate(async () => { const { nickname } = await import('/src/i18n/index.ts'); return ['Brave Otter 42', 'Lucky Button 10', 'Quiet Bear 77', 'Somebody Else'].map(nickname); });
  expect(names).toEqual(['Храбра видра 42', 'Печелившо копче 10', 'Тих мечок 77', 'Somebody Else']);
});

test('emails and the payment page are in the language of the player', async ({ player }) => {
  const a = await player();
  const email = newEmail();
  const bulgarian = { 'x-lang': 'bg' };
  expect((await a.post('register', { name: 'Рая', email, key: KEY }, bulgarian)).status).toBe(200);
  await a.post('forgot', { email }, bulgarian);
  await expect.poll(() => mailTo(email).length).toBe(1);
  expect(mailTo(email)[0]).toContain(`${say('Choose a new password')}: ${SITE}/bg/#reset=`);

  const { url } = await a.post('checkout', { box: 'pirate' }, bulgarian);
  const id = url.split('/').at(-1);
  const { form } = await (await fetch(`${SITE}/api/test/stripe/v1/checkout/sessions/${id}`)).json();
  expect(form).toMatchObject({
    locale: 'bg', success_url: `${SITE}/bg/?box={CHECKOUT_SESSION_ID}`, cancel_url: `${SITE}/bg/#boxes`,
    'line_items[0][price_data][product_data][name]': 'Войната на играчките: Пиратска кутия',
  });
  await fetch(url, { redirect: 'manual' });
  await a.post('checkout/confirm', { session: id });
  expect(await a.post('withdraw', { purchase: id, due: 499, name: 'Рая' }, bulgarian)).toMatchObject({ status: 200 });
  await expect.poll(() => mailTo(email).length).toBe(2);
  const mail = mailTo(email)[1];
  for (const line of ['Име: Рая', 'Покупка: Пиратска кутия, купена на', 'за 4,99 €', `Поръчка: ${id}`, 'Връщаме: 4,99 €', 'ч. (UTC)']) expect(mail).toContain(line);
  expect(mail).not.toMatch(/Refund|bought|Received/);
});

test('the Bulgarian pages say what the game does', async ({ page }) => {
  await page.goto('/bg/how-to-play');
  const toy = (name) => page.locator('.toys li', { has: page.getByRole('heading', { name: say(name), exact: true }) }).locator('small');
  for (const id of HERO_ORDER) await expect(toy(HEROES[id].name)).toHaveText(HERO_PRICES[id] ? `${HERO_PRICES[id]} диаманта` : 'Безплатно');
  for (const kind of TOWER_ORDER) await expect(toy(TOWERS[kind].name)).toHaveText(`${TOWERS[kind].tiers[0].cost} злато${TOWER_PRICES[kind] ? `, отключва се за ${TOWER_PRICES[kind]} диаманта` : ''}`);
  for (const id of BOARD_ORDER) await expect(page.getByRole('row', { name: say(BOARDS[id].name) })).toContainText(BOARDS[id].unlock ? `Отблъсни вълна ${BOARDS[id].unlock}` : 'Отключено от самото начало');
  await expect(page.locator('main')).toContainText(`${START_GOLD} злато`);
  const quoted = [...(await page.locator('main').innerText()).matchAll(/„(.+?)“/g)].map((m) => m[1]);
  expect(quoted.length).toBeGreaterThan(20);
  expect(quoted.filter((name) => !Object.values(bg).includes(name)), 'called something else in the game').toEqual([]);

  await page.goto('/bg/refunds');
  const main = page.locator('main');
  await expect(main).toContainText('До 14 дни');
  await expect(page.locator('.play')).toHaveText(say(WITHDRAW_LABEL));
  const box = BOXES.pirate;
  await expect(main).toContainText(`„${say(box.name)}“ за ${euros(box.price, 'bg')}`);
  await expect(main).toContainText(`струва ${HERO_PRICES.pip} диаманта, обликът „${say(SKINS.pirate.name)}“ ${SKINS.pirate.price}, а водната помпа ${TOWER_PRICES.pump}`);
  await expect(main.locator('[data-example]')).toHaveText(euros(owed(box.price, box, { heroes: [], towers: ['pump'], skins: [] }), 'bg'));
  await expect(main).toContainText(`„${say('Confirm withdrawal')}“`);
  await page.click('.play');
  await ready(page);
  expect(new URL(page.url()).pathname).toBe('/bg/');
  await expect(page.locator('dialog[open]')).toContainText(say('You are playing as a guest, and only accounts can buy boxes. Sign in to the account you bought the box with.'));
});

test('once Bulgarian has an address of its own, everything moves there', async () => {
  const OWN = 'https://igrachki.example';
  /** Hands out the files as Cloudflare does. */
  const env = { BG_SITE: OWN, ASSETS: { fetch: async (req) => {
    const { pathname } = new URL(req.url);
    if (pathname.endsWith('.html')) return new Response(null, { status: 307, headers: { location: pathname.slice(0, -5) } });
    const file = pathname === '/' ? 'index.html' : `public${/\.\w+$/.test(pathname) ? pathname : `${pathname}.html`}`;
    try { return new Response(readFileSync(file, 'utf8'), { headers: { etag: 'x' } }); } catch { return new Response(readFileSync(`public${pathname.startsWith('/bg/') ? '/bg' : ''}/404.html`, 'utf8'), { status: 404 }); }
  } } };
  const get = async (address, settings = env) => { const url = new URL(address); const r = await served(new Request(url), url, settings); return { status: r.status, to: r.headers.get('location'), link: r.headers.get('link'), etag: r.headers.get('etag'), text: await r.text() }; };
  const en = 'https://toyboxbastion.com';

  const front = await get(`${OWN}/`);
  expect(front.text).toContain('<html lang="bg">');
  expect(front.text).toContain(`<link rel="canonical" href="${OWN}/" />`);
  expect(front.text).toContain(`property="og:url" content="${OWN}/"`);
  expect(front.text).not.toMatch(/toyboxbastion\.com\/bg|Toybox Bastion(?!\))/);
  expect(front.link).toContain(`<${en}/>; rel="alternate"; hreflang="en", <${OWN}/>; rel="alternate"; hreflang="bg"`);
  expect(front.etag, 'it stands for the English page').toBe(null);
  expect((await get(`${OWN}/terms`)).text).toContain(`href="${OWN}/terms"`);
  expect(await get(`${OWN}/terms.html`)).toMatchObject({ status: 307, to: '/terms' });
  expect(await get(`${OWN}/bg/terms`)).toMatchObject({ status: 301, to: '/terms' });
  expect(await get(`${en}/bg/terms?a=1`)).toMatchObject({ status: 301, to: `${OWN}/terms?a=1` });
  expect(await get(`${en}/bg`)).toMatchObject({ status: 301, to: `${OWN}/` });
  expect((await get(`${en}/terms`)).link).toContain(`<${OWN}/terms>; rel="alternate"; hreflang="bg"`);
  expect(await get(`${OWN}/nothing`)).toMatchObject({ status: 404, link: null });

  const places = async (address) => [...(await get(address)).text.matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1]);
  expect(await places(`${OWN}/sitemap.xml`)).toEqual(['', 'how-to-play', 'terms', 'privacy', 'refunds'].map((p) => `${OWN}/${p}`));
  expect(await places(`${en}/sitemap.xml`)).toHaveLength(8);
  expect((await get(`${OWN}/robots.txt`)).text).toContain(`Sitemap: ${OWN}/sitemap.xml`);
  expect((await get(`${en}/robots.txt`)).text).toContain(`Sitemap: ${en}/sitemap.xml`);

  const without = { ...env, BG_SITE: '' };
  expect(await get(`${en}/bg`, without)).toMatchObject({ status: 301, to: '/bg/' });
  expect((await get(`${en}/bg/`, without)).text).toContain(`<link rel="canonical" href="${en}/bg/" />`);
  expect(await get(`${en}/bg/terms.html`, without)).toMatchObject({ status: 307, to: '/bg/terms' });
});
