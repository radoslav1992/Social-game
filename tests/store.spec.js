import { expect, mailTo, newEmail, ready, sql, test } from './helpers.js';

test('buying heroes, skins and towers', async ({ page, open }) => {
  await open();
  await page.click('[data-id=snowbot]');
  await page.click('[data-go=unlock]'); // too few diamonds, so this says how to earn them
  await expect(page.locator('dialog[open]')).toContainText('Each boss you beat');
  await page.click('[data-tab=powerups]');
  await page.click('[data-do=power][data-id=meteor]'); // a guest exists on the server from the first purchase on
  await page.waitForFunction(() => session.profile.diamonds === 35 && !session.waiting);
  await sql(`UPDATE profiles SET diamonds = 1560 WHERE user_id = '${await page.evaluate(() => session.user.id)}'`);
  await page.evaluate(() => session.start());
  await page.click('[data-tab=heroes]');
  await page.click('[data-do=hero][data-id=sparky]');
  await page.waitForFunction(() => session.profile.diamonds === 1160 && game.hero.id === 'sparky');
  await page.click('[data-tab=skins]');
  await page.click('[data-do=skin][data-id=candy]');
  await page.waitForFunction(() => session.profile.skin === 'candy');
  await page.click('[data-do=use-skin][data-id=classic]');
  await page.waitForFunction(() => session.profile.skin === 'classic' && !session.waiting);
  await page.click('[data-tab=towers]');
  await page.click('[data-do=tower][data-id=top]');
  await expect(page.locator('dialog[open]')).toContainText('Yours to build in any battle');
  await page.waitForFunction(() => session.profile.diamonds === 830 && !session.waiting);
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => [session.profile.diamonds, session.profile.hero, session.profile.skins])).toEqual([830, 'sparky', ['classic', 'candy']]);

  // Only the towers they own are on offer, and one bought in the middle of a battle joins them at once.
  await page.click('[data-go=play]');
  await page.waitForFunction(() => game.rig.blend === 1);
  await page.evaluate(() => { game.waves.held = true; game.gold = 500; });
  const tap = async (i) => { const { x, y } = await page.evaluate((i) => game.padScreen(i), i); await page.mouse.click(x, y); };
  await tap(6);
  await expect(page.locator('.radial-item')).toHaveCount(5);
  await page.click('[aria-label^="Build Top Spinner"]');
  expect(await page.evaluate(() => game.towers.at(6).kind)).toBe('top');
  await page.click('[data-act=pause]');
  await page.click('[data-a=shop]');
  await page.click('[data-tab=towers]');
  await page.click('[data-do=tower][data-id=music]');
  await page.waitForFunction(() => session.profile.towers.includes('music'));
  await page.keyboard.press('Escape');
  await page.click('[data-a=resume]');
  // The battle goes on with the next frame, which takes a while to draw without a graphics card.
  await page.waitForFunction(() => !game.paused);
  await tap(5);
  await page.click('[aria-label^="Build Music Box"]');
  await page.waitForFunction(() => game.towers.at(6).tempo > 0);
});

test('buying a box', async ({ page, open }) => {
  await open();
  await page.click('[data-go=shop]');
  const [store, account] = ['Store', 'Account'].map((name) => page.locator(`dialog[open][aria-label=${name}]`));
  await page.click('[data-tab=boxes]');
  const box = page.locator('.box', { hasText: 'Pirate Box' });
  for (const inside of ['Pirate Pip', 'Water Pump', 'Treasure Ship skin', '€4.99']) await expect(box).toContainText(inside);
  await box.locator('button').click();
  await expect(account, 'a guest could lose it').toContainText('Make a free account first');
  for (const [name, value] of Object.entries({ name: 'Robin', email: newEmail(), password: 'long-enough' })) await account.locator(`[name=${name}]`).fill(value);
  await account.locator('[type=submit]').click();
  await expect(account.locator('[data-out]')).toBeVisible();
  await page.keyboard.press('Escape');
  await box.locator('button').click(); // to the payment page, which here pays at once and sends them back
  await page.waitForURL('**/');
  await ready(page);
  await expect(store).toContainText('Pirate Box is yours');
  await expect(page.locator('.box', { hasText: 'Pirate Box' })).toContainText('All yours');
  await expect(page.locator('.box', { hasText: 'Hero Pack' })).toContainText('You already have 1 of these 6');
  await page.click('[data-tab=heroes]');
  await page.click('[data-do=use-hero][data-id=pip]');
  await page.waitForFunction(() => game.hero.id === 'pip');
});

test('changing their mind about a box', async ({ page, open }) => {
  const [email, password] = [newEmail(), 'long-enough'];
  await open();
  await page.evaluate(([email, password]) => session.register('Robin', email, password), [email, password]);
  const buy = (box) => page.evaluate(async (box) => {
    const post = async (path, body) => (await fetch(`/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
    const { url } = await post('checkout', { box });
    await fetch(url, { redirect: 'manual' });
    await post('checkout/confirm', { session: url.split('/').at(-1) });
    await session.start();
  }, box);
  await buy('space');
  await buy('pirate');

  // Pip fights and builds the Water Pump, so both are his to keep. The skin was never used.
  await page.evaluate(() => session.equip({ kind: 'hero', id: 'pip' }));
  await page.click('[data-go=play]');
  await page.waitForFunction(() => game.rig.blend === 1);
  await page.evaluate(() => { game.waves.held = true; game.gold = 500; game.build(6, 'pump'); });
  await page.click('[data-act=pause]');
  await page.click('[data-a=shop]');
  await page.click('[data-tab=boxes]');
  await page.click('[data-do=withdraw]');
  const dialog = page.locator('dialog[open][aria-label="Withdraw from a purchase"]');
  await expect(dialog).toContainText('Pirate Pip and Water Pump, because you have played with them');
  const share = `€${(Math.ceil((499 * 240) / (575 + 220 + 240)) / 100).toFixed(2)}`;
  await expect(dialog).toContainText(`${share} of €4.99`);
  await dialog.getByLabel('Space Box').check();
  await expect(dialog).toContainText('€4.99, to the card');
  await expect(dialog).not.toContainText('You keep');
  await dialog.getByLabel('Pirate Box').check();
  await expect(dialog.getByLabel('Your name')).toHaveValue('Robin');
  await dialog.getByLabel('Your name').fill('');
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Enter your name');
  await dialog.getByLabel('Your name').fill('Robin Hood');
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expect(dialog).toContainText('Your withdrawal is confirmed');
  await expect(dialog).toContainText(`${share} is on its way back`);
  await expect(dialog).toContainText(email);
  expect(await page.evaluate(() => [game.hero.id, session.profile.towers.includes('pump'), session.profile.skins])).toEqual(['pip', true, ['classic', 'space']]);
  await dialog.locator('[data-w=close]').click();
  await page.keyboard.press('Escape');
  await page.click('[data-a=resume]');
  await page.waitForFunction(() => !game.paused);

  // From the page about refunds, where someone who is signed out is asked to sign in first.
  await page.goto('/refunds');
  await page.click('.play');
  await ready(page);
  await expect(dialog).toContainText('went back');
  await dialog.locator('[data-w=close]').click();
  await page.evaluate(() => session.signOut());
  await page.goto('/refunds');
  await page.click('.play');
  await ready(page);
  await dialog.locator('[data-w=sign-in]').click();
  const account = page.locator('dialog[open][aria-label=Account]');
  await account.locator('[name=email]').fill(email);
  await account.locator('[name=password]').fill(password);
  await account.locator('[type=submit]').click();
  await account.locator('[data-withdraw]').click();
  await expect(dialog).toContainText('Space Box');
});

test('while nothing is for sale, the store only explains how to earn diamonds', async ({ page, open }) => {
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.site.boxes = false;
    await route.fulfill({ response, json });
  });
  await open();
  await page.click('[data-go=diamonds]');
  await expect(page.locator('dialog[open]')).toContainText('Each boss you beat');
  await expect(page.locator('[data-tab=boxes]')).toBeHidden();
  await page.click('[data-tab=heroes]');
  await page.click('[data-do=hero][data-id=snowbot]');
  await expect(page.locator('dialog[open]')).toContainText('Here is how to earn them');
});

test('making an account, signing in and resetting the password', async ({ page, open }) => {
  await open();
  const email = newEmail();
  const dialog = page.locator('dialog[open]');
  const fill = async (fields) => {
    for (const [name, value] of Object.entries(fields)) await dialog.locator(`[name=${name}]`).fill(value);
    await dialog.locator('[type=submit]').click();
  };
  await page.click('[data-go=account]');
  await expect(dialog.locator('a[href^="mailto:support@"]')).toBeVisible();
  await fill({ name: '<b>Rex</b>', email, password: 'short' });
  await expect(dialog.locator('[data-error]')).toContainText('8 characters');
  await fill({ password: 'first-password' });
  await expect(dialog.locator('[data-out]')).toBeVisible();
  await expect(dialog).toContainText('<b>Rex</b>');
  await dialog.locator('[data-out]').click();

  await dialog.locator('[data-view=signin]').click();
  await fill({ email, password: 'wrong-password' });
  await expect(dialog.locator('[data-error]')).toContainText('do not match');
  await dialog.locator('[data-view=forgot]').click();
  await fill({ email });
  await expect(dialog).toContainText('on its way');
  await expect(dialog, 'for when no email comes').toContainText('support@');
  await expect.poll(() => mailTo(email).length).toBe(1);
  const link = /http\S+/.exec(mailTo(email)[0])[0];
  await page.goto('about:blank');
  await page.goto(link);
  await ready(page);
  expect(new URL(page.url()).hash, 'the link’s secret leaves the address bar').toBe('');
  await fill({ email, password: 'second-password' });
  await expect(dialog.locator('[data-out]')).toBeVisible();
  await dialog.locator('[data-out]').click();
  await dialog.locator('[data-view=signin]').click();
  await fill({ email, password: 'second-password' });
  await expect(dialog.locator('[data-out]')).toBeVisible();
});
