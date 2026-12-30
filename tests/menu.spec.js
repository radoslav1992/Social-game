import { expect, ready, sql, test } from './helpers.js';

test('a locked hero can be looked at and put back', async ({ page, open }) => {
  await open();
  const shown = () => page.evaluate(() => [document.querySelector('[data-go=hero][aria-pressed=true]').dataset.id, game.hero.id, session.profile.hero]);
  for (const id of ['snowbot', 'sparky', 'rex', 'pip', 'cosmo', 'presto']) {
    await page.click(`[data-id=${id}]`);
    expect(await shown()).toEqual([id, id, 'captain']);
    await expect(page.locator('[data-go=play]')).toHaveCount(0);
    await page.click('[data-id=captain]');
    expect(await shown()).toEqual(['captain', 'captain', 'captain']);
    await expect(page.locator('[data-go=play]')).toBeVisible();
  }
  await page.click('[data-id=snowbot]');
  await page.click('[data-id=sparky]');
  await page.click('[data-id=captain]');
  await page.click('[data-go=play]');
  expect(await page.evaluate(() => [game.mode, game.hero.id])).toEqual(['battle', 'captain']);
});

test('a locked board can be looked at but not played', async ({ page, open }) => {
  await open();
  await expect(page.locator('[data-go=endless]')).toHaveCount(0);
  for (const [id, wave, name] of [['sandpit', 5, 'Sandpit'], ['snow', 10, 'Snow Day'], ['pool', 12, 'Paddling Pool'], ['moon', 15, 'Moon Base']]) {
    await page.click(`[data-board=${id}]`);
    expect(await page.evaluate(() => game.map.id)).toBe(id);
    await expect(page.locator('.menu-go')).toHaveText(`Clear wave ${wave} to open ${name}`);
    await expect(page.locator('[data-go=play]')).toHaveCount(0);
  }
  await page.click('[data-board=garden]');
  await page.click('[data-go=play]');
  expect(await page.evaluate(() => [game.mode, game.map.id])).toEqual(['battle', 'garden']);
});

test('the daily challenge can be found, played, left and continued', async ({ page, open }) => {
  await open();
  // Day 4 is Hero Time in the Paddling Pool, which this player has yet to open.
  await page.evaluate(() => Object.defineProperty(session, 'today', { get: () => 4 }));
  await page.click('[data-go=daily]');
  await expect(page.locator('.menu-blurb')).toContainText('Hero Time');
  expect(await page.evaluate(() => game.map.id)).toBe('pool');
  await page.click('[data-id=snowbot]');
  await expect(page.locator('.menu-blurb'), 'heroes can still be read about').toContainText('Snowbot');
  await page.click('[data-id=captain]');
  await page.click('[data-go=play]');
  const now = () => page.evaluate(() => [game.map.id, game.twist.name, game.waves.endless, game.challenge]);
  const battle = ['pool', 'Hero Time', true, 4];
  expect(await now()).toEqual(battle);
  await expect(page.locator('[data-act=meteor]'), 'the same battle for everyone').toBeHidden();
  // The message only stays for a moment, so it is read in the same breath.
  const said = await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1', key: '1', bubbles: true })); return document.querySelector('#ui').textContent; });
  expect(said).toContain('without powerups');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open] [data-rules]')).toContainText('Hero Time');
  await page.click('dialog[open] [data-a=resume]');
  await page.evaluate(() => {
    game.waves.callNext();
    for (let i = 0; i < 90; i++) game.step(1 / 30);
    dispatchEvent(new Event('pagehide'));
  });
  await page.reload();
  await ready(page);
  await expect(page.locator('[data-go=resume]')).toContainText('Daily challenge, wave 1');
  await page.click('[data-go=resume]');
  expect(await now()).toEqual(battle);
  await page.evaluate(() => game.leak(99, false));
  await expect(page.locator('dialog[open]')).toContainText('today’s challenge');
  await page.evaluate(() => {
    game.waves.cleared = 12;
    session.profile.streak = { days: 3, last: 4 };
    session.notify();
    navigator.share = (sent) => { window.sent = sent; return Promise.resolve(); };
  });
  await expect(page.locator('[data-streak]')).toHaveText(' That is 3 days in a row. Day 7 pays 100 diamonds.');
  await page.click('dialog[open] [data-a=share]');
  expect(await page.evaluate(() => [sent.text, sent.url.replace(location.origin, '')])).toEqual(
    ['Toybox Bastion daily, 5 January\nHero Time, Paddling Pool: 12 waves\n🟦🟦🟦🟦🟥🟦🟦🟦🟦🟥\n🟦🟦\n3 days in a row\n', '/share?daily&wave=12']);
  await page.click('dialog[open] [data-a=menu]');
  expect(await page.evaluate(() => [game.map.id, game.twist.name]), 'the board picked before').toEqual(['garden', '']);
});

test('a shared daily result opens the daily challenge', async ({ page }) => {
  await page.goto('/share?daily&wave=12');
  await ready(page);
  await expect(page.locator('[data-go=daily]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-go=play]')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe('');
});

test('a board opens on the title screen as soon as it is earned', async ({ page, open }) => {
  await open();
  await page.click('[data-board=snow]');
  await page.evaluate(() => { session.profile.highestWave = 10; session.notify(); });
  await expect(page.locator('[data-go=play]')).toBeVisible();
  await page.click('[data-go=play]');
  expect(await page.evaluate(() => game.map.id)).toBe('snow');
});

const SIZES = [[320, 568], [360, 640], [375, 667], [390, 664], [412, 802], [430, 932], [768, 1024], [667, 331], [700, 360], [740, 340], [800, 380], [844, 390], [932, 430], [1024, 768], [1280, 720], [1920, 1080]];
for (const [home, language] of [['/', ''], ['/bg/', ' in Bulgarian']]) for (const [name, sizes] of [['upright', SIZES.filter(([w, h]) => h > w)], ['sideways', SIZES.filter(([w, h]) => w > h)]]) {
  test(`the title screen fits every ${name} screen${language}`, async ({ page, open }) => {
    await open({ at: home });
    // The streak hangs over the corner of its button on purpose, which measures the same as words that do not fit.
    await page.addStyleTag({ content: '.daily-streak { display: none }' });
    // The fullest it gets: a long name, plenty of diamonds, a locked board or hero on show, or a battle to continue.
    await page.evaluate(() => {
      game.renderer.render = () => {}; // only the layout matters here, and drawing makes every click wait
      Object.defineProperty(session, 'today', { get: () => 5 }); // the twist that takes the most words
      Object.assign(session.profile, { highestWave: 8, diamonds: 12480, stars: { garden: 3, sandpit: 1 }, streak: { days: 12, last: 5 } });
      session.user = { ...session.user, name: 'Maximilian Longname' };
      window.saved = JSON.stringify({ version: 1, user: session.user.id, run: { board: 'sandpit', id: null, cleared: 0, bosses: 0 }, game: { board: 'sandpit', waves: { wave: 15, endless: true } } });
      session.notify();
    });
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { localStorage.setItem('toybox.battle', saved); session.notify(); });
      for (const pick of ['[data-id=presto]', '[data-id=captain]', '[data-board=pool]', '[data-board=moon]', '[data-go=daily]', '[data-board=garden]']) {
        await page.click(pick);
        await expect.poll(() => page.evaluate(misfits), { message: `${width} by ${height} with ${pick}` }).toEqual([]);
      }
      // With no battle waiting, a board that has been won offers its levels.
      await page.evaluate(() => { localStorage.removeItem('toybox.battle'); session.notify(); });
      await page.click('[data-level="2"]');
      await expect.poll(() => page.evaluate(misfits), { message: `${width} by ${height} with levels` }).toEqual([]);
    }
  });
}
/** Runs in the page: everything that leaves the screen or covers something else. */
function misfits() {
  const box = (e) => e.getBoundingClientRect();
  const one = (s) => box(document.querySelector(s));
  const [title, card, top] = ['.title', '.menu-card', '.menu-top'].map(one);
  const letters = Math.max(...[...document.querySelectorAll('.title i')].map((e) => box(e).right));
  const row = [...document.querySelectorAll('.menu-top .btn')].map(box);
  const buttons = [...document.querySelectorAll('.menu-heroes .btn, .menu-boards .btn, .menu-levels .btn, .menu-go .btn')];
  const { spot } = game.map;
  const foot = game.rig.project(spot.x, 0, spot.z).y;
  const head = game.rig.project(spot.x, 2.3, spot.z).y;
  const problems = {
    'card leaves the screen': card.bottom > innerHeight,
    'title leaves the screen': title.top < 0,
    'title covers the card': title.bottom > card.top + 2,
    'top row leaves the screen': row[0].left < 0 || row.at(-1).right > innerWidth,
    // A padlock hangs over the corner of its button on purpose.
    'a button does not hold its words': buttons.some((e) => !e.querySelector('.absolute') && e.scrollWidth > e.clientWidth + 1),
    'a button leaves the card': buttons.some((e) => box(e).left < card.left || box(e).right > card.right + 1),
    // On the narrowest phones, seven faces in a row leave 39 pixels for each.
    'a button is too small for a thumb': buttons.some((e) => box(e).width < (innerWidth < 340 ? 39 : 44) || box(e).height < 39),
  };
  if (innerHeight > innerWidth) {
    Object.assign(problems, { 'card covers the hero': foot > card.top + 4, 'title covers the hero': head < title.bottom - 22, 'top row covers the title': title.top < top.bottom - 14 });
  } else problems['top row covers the title'] = title.top < row[0].bottom - 4 && letters > row[0].left + 2;
  return Object.keys(problems).filter((p) => problems[p]);
}

test('goals show missions and stickers, and stars can be put to use', async ({ page, open }) => {
  await open();
  await page.evaluate(() => session.usePowerup('meteor')); // the server only knows players who did something
  await page.waitForFunction(() => session.user.id !== 'guest' && !session.waiting);
  await sql(`UPDATE profiles SET stars = '{"garden":3}', stickers = '{"b_garden":2}', tally = '{"b_garden":17}' WHERE user_id = '${await page.evaluate(() => session.user.id)}'`);
  await page.reload();
  await ready(page);
  const goals = page.getByRole('dialog', { name: 'Goals' });
  await page.getByRole('button', { name: 'Goals, 3 stars to use' }).click();
  await expect(goals.getByRole('tab', { name: 'Workshop' }), 'stars to use come first').toHaveAttribute('aria-selected', 'true');
  await goals.getByRole('button', { name: /^Brass Cannon: next step for 1 star/ }).click();
  await goals.getByRole('button', { name: /^Brass Cannon: next step for 2 stars/ }).click();
  await expect(goals.getByRole('status')).toHaveText('0');
  await expect(goals.getByRole('button', { name: /^Hero training: next step/ })).toBeDisabled();
  await expect(goals.locator('[data-id=top]'), 'not theirs yet').toHaveCount(0);
  await page.waitForFunction(() => !session.waiting);
  await goals.getByRole('tab', { name: 'Missions' }).click();
  await expect(goals.getByRole('listitem')).toHaveCount(3);
  await expect(goals).toContainText('New ones come in');
  await goals.getByRole('tab', { name: 'Stickers' }).click();
  await expect(goals.getByRole('listitem')).toHaveCount(20);
  await expect(goals.getByRole('listitem').first()).toContainText('Beat this boss 60 times17/60');
  await expect(goals.getByRole('img', { name: 'Silver sticker' })).toHaveCount(1);
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => session.profile.workshop)).toEqual({ cannon: 2 });
  await page.getByRole('button', { name: 'Goals', exact: true }).click();
  await goals.getByRole('tab', { name: 'Workshop' }).click();
  await goals.getByRole('button', { name: 'Take all stars back' }).click();
  await expect(goals.getByRole('status')).toHaveText('3');
});

test('without a server the game still plays', async ({ page, open }) => {
  await page.route('**/api/**', (r) => r.abort());
  await open();
  await expect(page.locator('body')).toContainText('could not be reached');
  await page.click('[data-go=play]');
  expect(await page.evaluate(() => game.mode)).toBe('battle');
});

test('a browser without WebGL is told so', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind.startsWith('webgl') ? null : real.call(this, kind, ...rest); };
  });
  await page.goto('/');
  await expect(page.locator('body')).toContainText('needs WebGL 2');
  await expect(page.locator('#loader')).toHaveCount(0);
});

test('the leaderboard can be joined, renamed and left', async ({ page, open }) => {
  await open();
  await page.click('[data-go=ranking]');
  const board = page.getByRole('dialog', { name: 'Leaderboard' });
  await expect(board).toContainText('A new week starts in');
  await board.getByRole('tab', { name: 'Daily' }).click();
  await expect(board).toContainText('A new challenge starts in');
  await board.getByRole('tab', { name: 'Sandpit' }).click();
  await expect(board.getByRole('tab', { name: 'Sandpit' })).toHaveAttribute('aria-selected', 'true');
  await board.getByRole('button', { name: 'Pick a name' }).click();
  const offer = board.locator('[aria-live]');
  const first = await offer.textContent();
  await expect(async () => {
    await board.getByRole('button', { name: 'Another name' }).click();
    expect(await offer.textContent()).not.toBe(first);
  }).toPass();
  const name = await offer.textContent();
  await board.getByRole('button', { name: 'Use this name' }).click();
  await expect(board).toContainText(`You are ${name}. Clear a wave`);
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => session.profile.nickname), 'after a reload').toBe(name);
  await page.click('[data-go=ranking]');
  await board.getByRole('button', { name: 'Leave the list' }).click();
  await expect(board.getByRole('button', { name: 'Pick a name' })).toBeVisible();

  await page.route('**/api/leaderboard/*', (r) => r.abort());
  await board.getByRole('tab', { name: 'Sandpit' }).click();
  await expect(board.getByRole('alert')).toBeVisible();
  await page.unroute('**/api/leaderboard/*');
  await board.getByRole('button', { name: 'Try again' }).click();
  await expect(board).toContainText('A new week starts in');
});
