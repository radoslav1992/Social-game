import { age, battleId, clearWaves, expect, ready, sql, test } from './helpers.js';

const pad = (page, i) => page.evaluate((i) => game.padScreen(i), i);
const play = async (page) => {
  await page.click('[data-go=play]');
  await page.waitForFunction(() => game.rig.blend === 1);
};
/** Makes the player on screen someone who has already come far. */
async function veteran(page) {
  await page.evaluate(() => session.usePowerup('meteor')); // the server only knows players who did something
  await page.waitForFunction(() => session.user.id !== 'guest' && !session.waiting);
  sql(`UPDATE profiles SET highest_wave = 12, endless_unlocked = 1 WHERE user_id = '${await page.evaluate(() => session.user.id)}'`);
  await page.reload();
  await ready(page);
}

test('towers, moves and powerups', async ({ page, open }) => {
  await open();
  await play(page);
  const x = await page.evaluate(() => game.hero.x);
  await page.keyboard.down('KeyA');
  await page.waitForFunction((x) => game.hero.x < x - 0.5, x);
  await page.keyboard.up('KeyA');
  await page.keyboard.press('KeyQ');
  await page.keyboard.press('KeyE');
  expect(await page.evaluate(() => game.hero.cdQ > 0 && game.hero.cdE > 0)).toBe(true);

  const { x: px, y: py } = await pad(page, 5);
  await page.mouse.click(px, py);
  await page.click('[aria-label^="Build Crossbow"]');
  expect(await page.evaluate(() => [game.towers.at(5).tier, game.gold])).toEqual([0, 130]);
  await page.mouse.click(px, py);
  await page.click('[data-up]');
  expect(await page.evaluate(() => [game.towers.at(5).tier, game.gold])).toEqual([1, 55]);
  await page.click('[data-sell]');
  expect(await page.evaluate(() => [!!game.towers.at(5), game.gold])).toEqual([false, 149]);

  await page.click('[data-act=next]');
  await page.waitForFunction(() => game.enemies.list.length > 0);
  await page.keyboard.press('Digit2');
  expect(await page.evaluate(() => [session.profile.powerups.freeze, game.enemies.list[0].frozenT > 0])).toEqual([0, true]);
  await page.keyboard.press('Digit2');
  await expect(page.locator('dialog[open] [data-do=power][data-id=freeze]'), 'an empty powerup opens the store').toBeVisible();
  expect(await page.evaluate(() => game.paused)).toBe(true);
  await page.click('[data-do=power][data-id=freeze]');
  await page.waitForFunction(() => session.profile.powerups.freeze === 1);
  await page.click('dialog[open] [data-close]');
  await page.waitForFunction(() => !game.paused);
});

test('touch controls', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('toybox.guided', '1');
    Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.2 });
    Element.prototype.setPointerCapture = () => {};
  });
  await page.goto('/');
  await ready(page);
  await page.tap('[data-go=play]');
  await page.waitForFunction(() => game.rig.blend === 1);
  const x = await page.evaluate(() => game.hero.x);
  const stick = (type, y) => page.evaluate(([type, y]) => document.querySelector('.joy-zone').dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', clientX: 90, clientY: y, bubbles: true, cancelable: true })), [type, y]);
  await stick('pointerdown', 690);
  await stick('pointermove', 630);
  await page.waitForFunction((x) => game.hero.x < x - 0.5, x);
  await stick('pointerup', 630);
  expect(await page.evaluate(() => Math.abs(game.input.y))).toBe(0);
  const at = await pad(page, 4);
  await page.touchscreen.tap(at.x, at.y);
  await page.tap('[aria-label^="Build Crossbow"]');
  await page.waitForFunction(() => game.towers.at(4));
  await page.tap('[data-act=q]');
  await page.waitForFunction(() => game.hero.cdQ > 0);
  await context.close();
});

test('the guide walks through a first battle', async ({ page, open }) => {
  await open({ guide: true });
  await page.setViewportSize({ width: 900, height: 560 });
  await play(page);
  const card = page.locator('.guide-card');
  await expect(card).toContainText('Click this pad');
  await expect(page.locator('[data-act=next]'), 'no hurry yet').toHaveText('Start wave 1');
  const { x, y } = await pad(page, 2);
  await page.mouse.click(x, y);
  await expect(card).toContainText('Pick a tower');
  await page.click('[aria-label^="Build Crossbow"]');
  await expect(card).toContainText('W, A, S and D');
  await page.evaluate(() => { game.hero.x -= 2; });
  await expect(card).toContainText('start the wave');
  await page.click('[data-act=next]');
  await expect(card).toContainText('Get close');
  await page.keyboard.press('KeyE');
  await page.evaluate(() => { game.gold += 200; });
  await expect(card).toContainText('upgrade');
  await page.mouse.click(x, y);
  await page.click('[data-up]');
  // The card also hides while a tower's menu is open, so wait for the guide itself to finish.
  await page.waitForFunction(() => localStorage.getItem('toybox.guided') === '1');
  await expect(card).toBeHidden();
});

test('a battle left halfway can be continued', async ({ page, open }) => {
  await open();
  await expect(page.locator('[data-go=resume]')).toHaveCount(0);
  await play(page);
  const id = await battleId(page);
  const picture = () => page.evaluate(() => {
    const saved = game.save();
    return JSON.stringify({ ...saved, enemies: saved.enemies.map(({ uid, ...enemy }) => enemy) });
  });
  await page.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    game.gold = 900;
    game.build(2, 'crossbow');
    game.build(5, 'cannon');
    game.upgrade(game.towers.at(2));
    game.lives = 17;
    game.waves.callNext();
    for (let i = 0; i < 150; i++) game.step(1 / 30);
    dispatchEvent(new Event('pagehide'));
  });
  const before = await picture();
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-go=resume]')).toContainText('Garden, wave 1');
  // Stops the clock the moment the battle is back, to compare it with the one that was left.
  await page.evaluate(() => { const { step } = game; game.step = (dt) => { if (game.mode !== 'battle' || window.go) step.call(game, dt); }; });
  await page.click('[data-go=resume]');
  expect(await picture()).toBe(before);
  expect(await page.evaluate(() => session.battle.id)).toBe(id);
  await page.evaluate(() => { window.go = true; });
  await clearWaves(page, 1);
  await page.waitForFunction(() => session.profile.highestWave === 1);
  await page.evaluate(() => game.leak(99, false));
  await page.click('dialog[open] [data-a=menu]');
  await expect(page.locator('[data-go=play]')).toBeVisible();
  await expect(page.locator('[data-go=resume]'), 'a lost battle is over').toHaveCount(0);
});

test('a win pays, gives stars and leads to Endless', async ({ page, open }) => {
  await open();
  await play(page);
  age(await battleId(page), 400);
  await clearWaves(page, 10, 12);
  const result = page.locator('dialog[open]');
  await expect(result.getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
  await expect(result).toContainText('with 12 lives left. Keep 18 for all three stars.');
  await expect(result.locator('[data-earned]')).toHaveText('160');
  await page.waitForFunction(() => session.profile.stars.garden === 2);
  await result.locator('[data-a=endless]').click();
  expect(await page.evaluate(() => [game.mode, game.waves.endless])).toEqual(['battle', true]);
  await page.evaluate(() => { game.waves.callNext(); game.leak(99, false); });
  await expect(result, 'stars belong to the win, not to Endless').not.toContainText('stars');
  await result.locator('[data-a=ranking]').click();
  await expect(page.getByRole('dialog', { name: 'Best this week' })).toContainText('You cleared 10 waves');
  await page.keyboard.press('Escape');
  await result.locator('[data-a=menu]').click();
  await expect(page.locator('[data-board=garden]').getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
  await expect(page.locator('[data-go=endless]')).toBeEnabled();
  await expect(page.locator('[data-board=sandpit]')).toBeVisible();
});

test('a wave counts once everything up to it is gone', async ({ page, open }) => {
  await open();
  await play(page);
  const counted = await page.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    const { waves, enemies } = game;
    const run = (until, spare) => {
      for (let i = 0; i < 6000 && !until(); i++) {
        game.lives = 20;
        for (const e of [...enemies.list]) { if (e.wave === spare) { e.dist = Math.min(e.dist, 5); e.hp = e.maxHp; } else if (e.age > 1) enemies.damage(e, 1e7, { pierce: true }); }
        game.step(1 / 30);
      }
      game.step(1 / 30); // waves are counted at the start of the next step
      return waves.cleared;
    };
    const quiet = () => !waves.spawning && !enemies.list.some((e) => e.wave !== 1);
    waves.callNext();
    run(() => !waves.spawning, 1);
    waves.callNext();
    const held = run(quiet, 1); // wave 2 is beaten, but wave 1 still has enemies left
    waves.callNext();
    game.step(1 / 30);
    const caughtUp = run(() => !enemies.list.some((e) => e.wave < 3), null);
    return { held, caughtUp };
  });
  expect(counted.held).toBe(0);
  expect(counted.caughtUp).toBeGreaterThanOrEqual(2);
});

test('the Sandpit has its own boss, which digs in', async ({ page, open }) => {
  await open();
  await veteran(page);
  await page.click('[data-board=sandpit]');
  await page.click('[data-go=endless]');
  await battleId(page);
  const boss = await page.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    game.waves.wave = game.waves.cleared = 4;
    game.waves.callNext();
    for (let i = 0; i < 3000 && !game.enemies.boss(); i++) game.step(1 / 30);
    const crab = game.enemies.boss();
    game.enemies.dive(crab);
    for (let i = 0; i < 20; i++) game.step(1 / 30);
    return { kind: crab.kind, under: crab.under, board: session.battle.board };
  });
  expect(boss).toEqual({ kind: 'crab', under: true, board: 'sandpit' });
});
