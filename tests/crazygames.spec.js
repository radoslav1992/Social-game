import { clearWaves, expect, ready, test } from './helpers.js';
import { PORTAL_SITE } from './state.js';

test.use({ baseURL: PORTAL_SITE });

/** A stand-in for CrazyGames' SDK that writes down what it is told. `ads` decides what becomes of a break. */
const standIn = ({ ads, mute, kept }) => {
  const heard = (window.heard = []);
  const say = (what) => () => heard.push(what);
  const settings = { muteAudio: mute };
  const listeners = [];
  window.setMute = (on) => { settings.muteAudio = on; listeners.forEach((fn) => fn(settings)); };
  const data = {
    getItem: (k) => sessionStorage.getItem(`cloud.${k}`),
    setItem: (k, v) => sessionStorage.setItem(`cloud.${k}`, v),
    removeItem: (k) => sessionStorage.removeItem(`cloud.${k}`),
  };
  for (const [k, v] of Object.entries(kept ?? {})) if (data.getItem(k) === null) data.setItem(k, v);
  let on = false;
  const SDK = {
    get environment() { return on ? 'crazygames' : 'uninitialized'; },
    init: async () => { await new Promise((r) => setTimeout(r, 50)); on = true; },
    ad: { requestAd: (kind, { adStarted, adError, adFinished }) => {
      heard.push(kind);
      if (!ads) setTimeout(() => adError({ code: 'adsDisabled' }), 20);
      else { adStarted(); window.finishAd = adFinished; }
    } },
    game: { settings, addSettingsChangeListener: (fn) => listeners.push(fn), happytime: say('happytime'), gameplayStart: say('start'), gameplayStop: say('stop'), loadingStart: say('loading'), loadingStop: say('loaded') },
    data,
  };
  window.CrazyGames = { SDK };
};

const portal = test.extend({
  visit: async ({ page }, use) => {
    const asked = [];
    page.on('request', (r) => { if (!r.url().startsWith(PORTAL_SITE) && !/^(data|blob):/.test(r.url())) asked.push(r.url()); });
    page.on('request', (r) => { if (r.url().includes('/api/')) asked.push(r.url()); });
    await use(async ({ ads = false, mute = false, sdk = true, kept = { 'toybox.guided': '1' } } = {}) => {
      await page.route('https://sdk.crazygames.com/**', (route) => (sdk ? route.fulfill({ contentType: 'text/javascript', body: `(${standIn})(${JSON.stringify({ ads, mute, kept })})` }) : route.abort()));
      await page.goto('/');
      await ready(page);
    });
    expect(asked.filter((url) => !url.startsWith('https://sdk.crazygames.com/')), 'nothing else is asked for').toEqual([]);
  },
});
const heard = (page) => page.evaluate(() => window.heard);

portal('the CrazyGames version has no accounts, leaderboard, boxes or links', async ({ page, visit }) => {
  await visit();
  for (const go of ['account', 'ranking']) await expect(page.locator(`[data-go=${go}]`)).toHaveCount(0);
  await page.click('[data-go=daily]');
  await expect(page.locator('[data-go=ranking]')).toHaveCount(0);
  await page.click('[data-go=shop]');
  await expect(page.locator('dialog[open] [data-tab=boxes]')).toBeHidden();
  await expect(page.locator('dialog[open] [data-tab=powerups]')).toBeVisible();
  await expect(page.locator('a')).toHaveCount(0);
  expect(await page.locator('body').innerHTML()).not.toMatch(/stripe|€|sign in|toyboxbastion\.com/i);
});

portal('CrazyGames hears when play starts and stops, and progress is kept with it', async ({ page, visit }) => {
  await visit();
  expect(await heard(page)).toEqual(['loading', 'loaded']);
  await page.click('[data-go=play]');
  await expect.poll(() => heard(page)).toEqual(['loading', 'loaded', 'start']);
  await page.keyboard.press('KeyP');
  await expect(page.locator('dialog[open] [data-a=resume]')).toBeVisible();
  await expect.poll(() => heard(page)).toEqual(['loading', 'loaded', 'start', 'stop']);
  await page.click('dialog[open] [data-a=resume]');
  await expect.poll(() => heard(page)).toEqual(['loading', 'loaded', 'start', 'stop', 'start']);
  await clearWaves(page, 3);
  await expect.poll(() => page.evaluate(() => session.profile.highestWave)).toBe(3);
  const { diamonds } = await page.evaluate(() => session.profile);
  expect(diamonds).toBeGreaterThan(60);
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-go=diamonds]')).toHaveText(String(diamonds));
  await expect(page.locator('[data-go=resume]')).toContainText('wave');
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

portal('a win is celebrated, and a break between battles is silent and holds the next one back', async ({ page, visit }) => {
  await visit({ ads: true });
  await page.click('[data-go=play]');
  await page.evaluate(() => { game.lives = 0; game.events.emit('lost'); game.mode = 'lost'; });
  await page.click('dialog[open] [data-a=retry]');
  await expect.poll(() => heard(page)).toContain('midgame');
  await expect(page.locator('dialog[open] [data-a=retry]')).toBeDisabled();
  expect(await page.evaluate(() => [game.audio.muted, game.mode])).toEqual([true, 'lost']);
  await page.evaluate(() => finishAd());
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await page.evaluate(() => [game.audio.muted, game.mode])).toEqual([false, 'battle']);
  await clearWaves(page, 10);
  await expect(page.locator('dialog[open] [data-a=harder]')).toBeVisible();
  await expect(page.locator('dialog[open] [data-a=share], dialog[open] [data-a=ranking]')).toHaveCount(0);
  await expect(page.locator('dialog[open] [data-earned]')).not.toHaveText('0');
  expect(await heard(page)).toContain('happytime');
});

portal('where adverts are off, the next battle starts at once', async ({ page, visit }) => {
  await visit();
  await page.click('[data-go=play]');
  await page.evaluate(() => { game.lives = 0; game.events.emit('lost'); game.mode = 'lost'; });
  await page.click('dialog[open] [data-a=retry]');
  await expect.poll(() => page.evaluate(() => game.mode)).toBe('battle');
});

portal("CrazyGames' sound setting goes over the game's own", async ({ page, visit }) => {
  await visit({ mute: true });
  await page.click('[data-go=play]');
  const quiet = () => page.evaluate(() => game.audio.muted);
  expect(await quiet()).toBe(true);
  await page.evaluate(() => setMute(false));
  expect(await quiet()).toBe(false);
  await page.click('[data-act=mute]');
  expect(await quiet()).toBe(true);
  await page.evaluate(() => { setMute(true); setMute(false); });
  expect(await quiet(), 'they had turned it off themselves').toBe(true);
});

portal('without the SDK the game plays, and keeps progress on the device', async ({ page, visit }) => {
  await visit({ sdk: false });
  await page.click('[data-go=play]');
  await clearWaves(page, 2);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('toybox.player')).profile.highestWave)).toBe(2);
});
