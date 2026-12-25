import { expect, ready, test } from './helpers.js';

test('a locked hero can be looked at and put back', async ({ page, open }) => {
  await open();
  const shown = () => page.evaluate(() => [document.querySelector('[data-go=hero][aria-pressed=true]').dataset.id, game.hero.id, session.profile.hero]);
  for (const id of ['snowbot', 'sparky']) {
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

test('the Sandpit and Endless are locked for a new player', async ({ page, open }) => {
  await open();
  await expect(page.locator('[data-board=sandpit]')).toHaveCount(0);
  await expect(page.locator('.menu-boards')).toContainText('Clear wave 5');
  await expect(page.locator('[data-go=endless]')).toHaveCount(0);
});

const SIZES = [[320, 568], [360, 640], [375, 667], [390, 664], [412, 802], [430, 932], [768, 1024], [667, 331], [700, 360], [740, 340], [800, 380], [844, 390], [932, 430], [1024, 768], [1280, 720], [1920, 1080]];
for (const [name, sizes] of [['upright', SIZES.filter(([w, h]) => h > w)], ['sideways', SIZES.filter(([w, h]) => w > h)]]) {
  test(`the title screen fits every ${name} screen`, async ({ page, open }) => {
    await open();
    // The fullest it gets: a long name, plenty of diamonds, both boards open and a battle to continue.
    await page.evaluate(() => {
      Object.assign(session.profile, { highestWave: 8, diamonds: 12480, stars: { garden: 3, sandpit: 1 } });
      session.user = { ...session.user, name: 'Maximilian Longname' };
      localStorage.setItem('toybox.battle', JSON.stringify({ version: 1, user: session.user.id, run: { board: 'sandpit', id: null, cleared: 0, bosses: 0 }, game: { board: 'sandpit', waves: { wave: 15, endless: true } } }));
      session.notify();
    });
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      for (const id of ['sparky', 'captain']) {
        await page.click(`[data-id=${id}]`);
        await expect.poll(() => page.evaluate(misfits), { message: `${width} by ${height} with ${id}` }).toEqual([]);
      }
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
  const buttons = [...document.querySelectorAll('.menu-boards .btn, .menu-go .btn')];
  const { spot } = game.map;
  const foot = game.rig.project(spot.x, 0, spot.z).y;
  const head = game.rig.project(spot.x, 2.3, spot.z).y;
  const problems = {
    'card leaves the screen': card.bottom > innerHeight,
    'title leaves the screen': title.top < 0,
    'title covers the card': title.bottom > card.top + 2,
    'top row leaves the screen': row[0].left < 0 || row.at(-1).right > innerWidth,
    'a button is too narrow': buttons.some((e) => box(e).left < card.left || box(e).right > card.right + 1 || e.scrollWidth > e.clientWidth + 1),
  };
  if (innerHeight > innerWidth) {
    Object.assign(problems, { 'card covers the hero': foot > card.top + 4, 'title covers the hero': head < title.bottom - 22, 'top row covers the title': title.top < top.bottom - 14 });
  } else problems['top row covers the title'] = title.top < row[0].bottom - 4 && letters > row[0].left + 2;
  return Object.keys(problems).filter((p) => problems[p]);
}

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
  const board = page.getByRole('dialog', { name: 'Best this week' });
  await expect(board).toContainText('A new week starts in');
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
