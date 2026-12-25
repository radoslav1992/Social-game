import { expect, mailTo, newEmail, ready, test } from './helpers.js';

test('buying packs, heroes and skins', async ({ page, open }) => {
  await open();
  await page.click('[data-id=snowbot]');
  await page.click('[data-go=unlock]'); // too few diamonds, so this opens the packs
  await page.click('[data-id=pack_mega]');
  await page.click('[data-do=pay]');
  await page.waitForFunction(() => session.profile.diamonds === 1560);
  await page.click('[data-tab=heroes]');
  await page.click('[data-do=hero][data-id=sparky]');
  await page.waitForFunction(() => session.profile.diamonds === 1160 && game.hero.id === 'sparky');
  await page.click('[data-tab=skins]');
  await page.click('[data-do=skin][data-id=candy]');
  await page.waitForFunction(() => session.profile.skin === 'candy');
  await page.click('[data-do=use-skin][data-id=classic]');
  await page.waitForFunction(() => session.profile.skin === 'classic' && !session.waiting);
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => [session.profile.diamonds, session.profile.hero, session.profile.skins])).toEqual([1010, 'sparky', ['classic', 'candy']]);
});

test('with packs off, the store explains how to earn diamonds', async ({ page, open }) => {
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.site.packs = false;
    await route.fulfill({ response, json });
  });
  await open();
  await page.click('[data-go=diamonds]');
  await expect(page.locator('dialog[open]')).toContainText('Each boss you beat');
  await expect(page.locator('[data-do=pack]')).toHaveCount(0);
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
