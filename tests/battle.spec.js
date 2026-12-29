import { age, battleId, clearWaves, expect, ready, sql, test } from './helpers.js';

const pad = (page, i) => page.evaluate((i) => game.padScreen(i), i);
const play = async (page) => {
  await page.click('[data-go=play]');
  await page.waitForFunction(() => game.rig.blend === 1);
};
/** Makes the player on screen someone who has already come far. */
async function veteran(page, stars = {}) {
  await page.evaluate(() => session.usePowerup('meteor')); // the server only knows players who did something
  await page.waitForFunction(() => session.user.id !== 'guest' && !session.waiting);
  await sql(`UPDATE profiles SET highest_wave = 15, endless_unlocked = 1, stars = '${JSON.stringify(stars)}' WHERE user_id = '${await page.evaluate(() => session.user.id)}'`);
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
  await age(await battleId(page), 400);
  await clearWaves(page, 10, 12);
  const result = page.locator('dialog[open]');
  await expect(result.getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
  await expect(result).toContainText('with 12 lives left. Keep 18 for all three stars.');
  await expect(result.locator('[data-earned]')).toHaveText('160');
  await page.waitForFunction(() => session.profile.stars.garden === 2);
  await result.locator('[data-a=endless]').click();
  expect(await page.evaluate(() => [game.mode, game.waves.endless])).toEqual(['battle', true]);
  await page.evaluate(() => { game.waves.callNext(); game.leak(99, false); });
  await expect(result).toContainText('The crystal broke');
  await expect(result.getByRole('img', { name: /of 3 stars/ }), 'stars belong to the win, not to Endless').toHaveCount(0);
  await expect(result).not.toContainText('three stars');
  await expect(result.locator('[data-a=workshop]'), 'the ones from the win can be used').toHaveText('Use your 2 stars in the workshop');
  await result.locator('[data-a=ranking]').click();
  await expect(page.getByRole('dialog', { name: 'Leaderboard' })).toContainText('You cleared 10 waves');
  await page.keyboard.press('Escape');
  await result.locator('[data-a=menu]').click();
  await expect(page.locator('[data-board=garden]').getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
  await expect(page.locator('[data-go=endless]')).toBeEnabled();
  await expect(page.locator('[data-board=sandpit]')).toBeVisible();
});

test('a harder level can be picked, left, continued, won and followed by the next', async ({ page, open }) => {
  await open();
  await expect(page.locator('[data-go=level]'), 'nothing to choose before the first win').toHaveCount(0);
  await veteran(page, { garden: 2 });
  await expect(page.locator('[data-level="3"]')).toBeDisabled();
  await page.click('[data-level="2"]');
  await expect(page.locator('.menu-best')).toContainText('Pays 3 diamonds a wave and 30 a boss.');
  await page.click('[data-go=play]');
  await battleId(page);
  const seen = await page.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    game.waves.callNext();
    const met = new Map();
    for (let i = 0; i < 1200; i++) {
      game.lives = 20;
      for (const e of [...game.enemies.list]) { if (!met.has(e.uid)) met.set(e.uid, [e.kind, e.golden, e.maxHp]); if (e.age > 1) game.enemies.damage(e, 1e7, { pierce: true }); }
      game.step(1 / 30);
    }
    dispatchEvent(new Event('pagehide'));
    return [...met.values()];
  });
  const [gold, plain] = [seen.filter((e) => e[1]), seen.filter((e) => !e[1])];
  expect(gold.length, 'a few golden ones').toBeGreaterThan(0);
  expect(gold.length).toBeLessThan(plain.length / 2);
  const like = plain.find((e) => e[0] === gold[0][0]);
  expect(gold[0][2] / like[2]).toBeCloseTo(2.4, 0);

  await page.reload();
  await ready(page);
  await expect(page.locator('[data-go=resume]')).toContainText('Garden, Hard, wave');
  await page.click('[data-go=resume]');
  expect(await page.evaluate(() => [game.level, session.battle.level])).toEqual([2, 2]);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open] [data-rules]')).toContainText('Hard');
  await page.click('dialog[open] [data-a=resume]');
  await age(await battleId(page), 400);
  await clearWaves(page, 10, 20);
  const result = page.locator('dialog[open]');
  await expect(result).toContainText('You cleared all ten waves on Hard with 20 lives left. Expert is now open on this board.');
  await expect(result.locator('[data-news]')).toContainText('Paper sticker: Tough Toys');
  await expect(result.locator('[data-a=workshop]')).toHaveText('Use your 5 stars in the workshop');
  await result.locator('[data-a=harder]').click();
  await battleId(page);
  expect(await page.evaluate(() => [game.mode, game.level, session.battle.level])).toEqual(['battle', 3, 3]);
  await page.evaluate(() => game.leak(99, false));
  await result.locator('[data-a=retry]').click();
  expect(await page.evaluate(() => [game.mode, game.level]), 'another go stays on the level').toEqual(['battle', 3]);
});

test('bubbles on Expert take towers a while and heroes one blow', async ({ page, open }) => {
  await open();
  await stage(page, 'garden');
  const seen = await page.evaluate(() => {
    game.enemies.spawn('grunt', 1, 12, 'bubbled');
    const e = game.enemies.list.at(-1);
    const [hp, shield] = [e.hp, e.shield];
    game.enemies.damage(e, shield / 2, {});
    const held = [e.hp === hp, e.shield < shield, e.shield > 0];
    Object.assign(game.hero, { x: e.x, z: e.z });
    run(1);
    return { held, burst: !e.alive || e.shield <= 0 };
  });
  expect(seen).toEqual({ held: [true, true, true], burst: true });
});

test('the workshop helps in every battle but the daily one', async ({ page, open }) => {
  await open();
  const start = (bench, day = null) => page.evaluate(([bench, day]) => {
    game.renderer.setAnimationLoop(null);
    game.startBattle('captain', 'classic', day !== null, day, 1, bench);
    const seen = { gold: game.gold, lives: game.lives };
    game.gold = 1000;
    game.build(2, 'cannon');
    const tower = game.towers.at(2);
    const tier = game.towers.tuned('cannon', 0);
    const paid = 1000 - game.gold;
    game.sell(tower);
    return { ...seen, splash: tier.splash, back: (game.gold - 1000 + paid) / paid };
  }, [bench, day]);
  const bare = await start({});
  const full = await start({ purse: 3, crystal: 3, cannon: 3, scrap: 3 });
  expect(full.gold - bare.gold).toBe(75);
  expect(full.lives - bare.lives).toBe(3);
  expect(full.splash / bare.splash).toBeCloseTo(1.3);
  expect(full.back - bare.back).toBeCloseTo(0.3, 1);
  expect(await start({ purse: 3, crystal: 3, cannon: 3, scrap: 3 }, 1)).toEqual(await start({}, 1));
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

/** Starts a battle for someone who owns everything, and stops the clock so the test can wind it on. */
const stage = async (page, board, hero = 'captain') => {
  await page.evaluate(([board, hero]) => {
    game.renderer.setAnimationLoop(null);
    game.setBoard(board);
    game.startBattle(hero, 'classic', false);
    game.waves.held = true;
    game.gold = 1e5;
    window.run = (seconds) => { for (let i = 0; i < seconds * 30; i++) game.step(1 / 30); };
    window.put = (kind, dist) => { game.enemies.spawn(kind, 1, dist); return game.enemies.list.at(-1); };
  }, [board, hero]);
};

test('a spinning top hits everyone in line once, and a music box speeds towers up', async ({ page, open }) => {
  await open();
  await stage(page, 'garden');
  const seen = await page.evaluate(() => {
    const line = [0, 1, 2, 3].map((i) => put('tank', 16 - i));
    const full = line.map((e) => e.hp);
    game.tops.launch({ x: 0, z: 0 }, 1, line[0], 6, 30);
    run(0.2);
    const early = line.map((e, i) => e.hp - full[i]);
    run(2);
    const lost = line.map((e, i) => full[i] - e.hp);

    game.build(5, 'crossbow');
    game.build(6, 'music');
    run(0.1);
    const near = game.towers.at(5).tempo;
    const itself = game.towers.at(6).tempo;
    game.sell(game.towers.at(6));
    run(0.1);
    return { early, lost, near, itself, gone: game.towers.at(5).tempo };
  });
  expect(seen).toEqual({ early: [0, 0, 0, 0], lost: [25, 25, 25, 25], near: 0.2, itself: 0, gone: 0 });
});

test('towers are as strong on a slow screen as on a fast one', async ({ page, open }) => {
  await open();
  await stage(page, 'garden');
  const ratios = await page.evaluate(() => {
    const { enemies, map, towers } = game;
    const dealt = (kind, fps) => {
      towers.clear();
      enemies.clear();
      game.build(5, kind);
      const spot = { x: 0, z: 0 };
      let dist = 0;
      while (map.path.at(dist, spot) && Math.hypot(spot.x - map.pads[5].x, spot.z - map.pads[5].z) > 3) dist += 0.25;
      const e = Object.assign(put('tank', dist), { hp: 1e7, maxHp: 1e7, stunT: 1e9 });
      for (let i = 0; i < fps * 12; i++) game.step(1 / fps);
      return 1e7 - e.hp;
    };
    return ['crossbow', 'cannon', 'tesla'].map((kind) => dealt(kind, 144) / dealt(kind, 30));
  });
  for (const ratio of ratios) expect(Math.abs(ratio - 1)).toBeLessThan(0.1);
});

test('a firework goes for the strongest enemy in reach, armor or not', async ({ page, open }) => {
  await open();
  await stage(page, 'garden');
  const seen = await page.evaluate(() => {
    game.hero.stunT = 1e9; // or a sword may land first
    game.build(5, 'rocket');
    const t = game.towers.at(5);
    const near = (e) => Math.hypot(e.x - t.x, e.z - t.z);
    const line = [];
    for (let d = 1; d < game.map.path.length; d += 1.5) line.push(put('grunt', d));
    run(0.1);
    // A heavy one right at the edge, behind everyone who is nearer.
    const { dist } = line.filter((e) => near(e) < t.stats.range - 0.5).sort((a, b) => near(b) - near(a))[0];
    const tank = put('tank', dist);
    for (const e of game.enemies.list) e.stunT = 9;
    const { hp } = tank;
    for (let i = 0; i < 400 && tank.hp === hp; i++) game.step(1 / 60);
    return { aim: t.aim, lost: hp - tank.hp, damage: t.stats.damage };
  });
  expect(seen).toEqual({ aim: 'tough', lost: seen.damage, damage: seen.damage });
});

test('the twist of the day changes that battle and none after it', async ({ page, open }) => {
  await open();
  const [plain, crowd, dark, glass, after] = await page.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    const look = (day) => {
      game.toMenu();
      game.setBoard('garden');
      game.startBattle('captain', 'classic', day !== null, day);
      const { lives } = game;
      game.gold = 1e4;
      game.build(5, 'cannon');
      const { damage, range } = game.towers.at(5).stats;
      game.towers.clear();
      game.hero.stunT = 1e9;
      game.waves.callNext();
      const seen = new Set();
      for (let i = 0; i < 900; i++) {
        game.lives = 99;
        game.step(1 / 30);
        for (const e of game.enemies.list) if (e.wave === 1) seen.add(e.uid);
      }
      game.enemies.spawn('tank', 1);
      return { lives, damage, range, seen: seen.size, hp: game.enemies.list.at(-1).hp };
    };
    // The Garden's days of Double Trouble, Lights Out and Cracked Crystal.
    return [null, 5, 10, 30, null].map(look);
  });
  expect(crowd).toMatchObject({ seen: plain.seen * 2, hp: Math.round(plain.hp / 2), lives: 20 });
  expect(dark.damage).toBeGreaterThan(plain.damage);
  expect(dark.range).toBeLessThan(plain.range);
  expect(glass.lives).toBe(5);
  expect(after).toEqual(plain);
});

test('the snowman breaks up as it is hurt', async ({ page, open }) => {
  await open();
  await stage(page, 'snow');
  const seen = await page.evaluate(() => {
    const boss = put('snowman', 20);
    const counts = [];
    for (let i = 0; i < 3; i++) {
      game.enemies.damage(boss, boss.maxHp * 0.34, { pierce: true });
      run(0.7); // it is dazed for a moment after each time
      counts.push([boss.lost, game.enemies.list.filter((e) => e.kind === 'snowling').length]);
    }
    return { counts, down: !boss.alive };
  });
  expect(seen).toEqual({ counts: [[1, 6], [2, 12], [2, 12]], down: true });
});

test('the saucer jumps ahead unless a hero stops it', async ({ page, open }) => {
  await open();
  await stage(page, 'moon');
  const seen = await page.evaluate(() => {
    const boss = put('saucer', 10);
    const jump = (spoil) => {
      boss.trickT = 1;
      run(0.5);
      const from = boss.dist;
      if (spoil) game.enemies.damage(boss, 1, { dig: true });
      run(0.6);
      return Math.round(boss.dist - from);
    };
    return { free: jump(false), towersOnly: (game.enemies.damage(boss, 1), jump(false)), stopped: jump(true), dazed: boss.stunT > 0 };
  });
  expect(seen).toEqual({ free: 6, towersOnly: 6, stopped: 0, dazed: true });
});

test('Rex turns enemies back and Cosmo gathers them', async ({ page, open }) => {
  await open();
  await stage(page, 'garden', 'rex');
  const rex = await page.evaluate(() => {
    const foe = put('tank', 14);
    run(0.05);
    Object.assign(game.hero, { x: foe.x, z: foe.z + 1.5 });
    const from = foe.dist;
    game.abilityE();
    run(1);
    return foe.dist < from - 0.5;
  });
  expect(rex).toBe(true);
  await page.evaluate(() => game.toMenu());
  await stage(page, 'garden', 'cosmo');
  const cosmo = await page.evaluate(() => {
    const line = [0, 1, 2, 3, 4].map((i) => put('tank', 16 - i));
    run(0.05);
    Object.assign(game.hero, { x: line[2].x, z: line[2].z + 2 });
    const spread = () => Math.max(...line.map((e) => e.dist)) - Math.min(...line.map((e) => e.dist));
    const from = spread();
    game.abilityE();
    run(1.5);
    const held = spread();
    game.abilityQ();
    run(0.1);
    return { gathered: held < from - 1.5, flying: game.hero.dashT > 0 };
  });
  expect(cosmo).toEqual({ gathered: true, flying: true });
});

test('Presto deals cards, vanishes and turns enemies into rabbits', async ({ page, open }) => {
  await open();
  await stage(page, 'garden', 'presto');
  const seen = await page.evaluate(() => {
    const { hero, enemies } = game;
    const hurt = (list) => list.filter((e) => e.hp < e.maxHp).length;
    const tough = (kind, dist) => Object.assign(put(kind, dist), { hp: 1e5, maxHp: 1e5, trickT: 99 });
    // One throw, then nothing but watching the card.
    const deal = (list) => { run(0.03); Object.assign(hero, { x: list[0].x, z: list[0].z + 2.5, cool: 0 }); run(0.04); hero.cool = 9; run(1.4); };
    const four = [0, 1, 2, 3].map((i) => tough('grunt', 16 - i * 1.3));
    deal(four);
    const cards = hurt(four);
    enemies.clear();
    const lone = tough('grunt', 16);
    const hits = [];
    const { damage } = enemies;
    enemies.damage = function (e, n, o) { hits.push(Math.round(n)); return damage.call(this, e, n, o); };
    deal([lone]);
    enemies.damage = damage;
    enemies.clear();
    // Straight through a tower, unseen, and out on the other side.
    game.build(2, 'crossbow');
    const tower = game.towers.at(2);
    Object.assign(hero, { x: tower.x - 2.6, z: tower.z, yaw: Math.PI / 2, cdQ: 0 });
    game.abilityQ();
    run(0.15);
    hero.draw(0, 0, game.rig.camera.matrixWorldInverse);
    const hidden = !hero.group.children[0].visible;
    run(0.4);
    hero.draw(0, 0, game.rig.camera.matrixWorldInverse);
    const beyond = hero.x > tower.x + 1 && hero.group.children[0].visible;
    game.towers.list.length = 0;
    const [tank, boss, far] = [tough('tank', 16), tough('boss', 15), tough('tank', 3)];
    run(0.05);
    Object.assign(hero, { x: tank.x, z: tank.z + 1.5, cdE: 0, cool: 9 });
    game.abilityE();
    const from = [tank.dist, boss.dist, far.dist];
    run(1);
    const rabbits = [tank, boss, far].map((e) => e.rabbitT > 0);
    const went = [tank, boss, far].map((e, i) => (e.dist - from[i]) / e.speed);
    const before = tank.hp;
    enemies.damage(tank, 6);
    const plain = Math.round(before - tank.hp);
    run(3);
    return { cards, twice: hits.length === 2 && hits[1] < hits[0], hidden, beyond, rabbits, over: tank.rabbitT === 0 && boss.rabbitT === 0, plain, tankSlow: went[0] < 0.4, bossSlow: went[1] > 0.4 && went[1] < 0.8, farSlow: went[2] < 0.9 };
  });
  expect(seen).toEqual({ cards: 3, twice: true, hidden: true, beyond: true, rabbits: [true, true, false], over: true, plain: 6, tankSlow: true, bossSlow: true, farSlow: false });
});

test('a water pump pushes enemies back and leaves them wet for a Tesla', async ({ page, open }) => {
  await open();
  await stage(page, 'garden');
  const seen = await page.evaluate(() => {
    const { enemies } = game;
    const shoved = (kind) => {
      const e = put(kind, 14);
      const from = e.dist;
      enemies.damage(e, 1, { shove: 1.5 });
      run(0.3);
      const dry = put(kind, 14);
      const hit = (x) => { const { hp } = x; enemies.damage(x, 40, { pierce: true, shock: true }); return hp - x.hp; };
      return { back: from - e.dist > 0.5, more: Math.round((hit(e) / hit(dry)) * 10) / 10 };
    };
    const [walker, heavy] = [shoved('tank'), shoved('boss')];
    enemies.clear();
    game.build(5, 'pump');
    const t = game.towers.at(5);
    const e = put('tank', 0);
    for (let d = 1; d < game.map.path.length; d += 0.5) { e.dist = d; run(1 / 30); if (Math.hypot(e.x - t.x, e.z - t.z) < 3) break; }
    run(2.5);
    return { walker, heavy, hurt: e.hp < e.maxHp, wet: e.soakT > 0 };
  });
  expect(seen).toEqual({ walker: { back: true, more: 1.4 }, heavy: { back: false, more: 1.4 }, hurt: true, wet: true });
});

test('a tower goes for whom it is told to, and remembers', async ({ page, open }) => {
  await open();
  await play(page);
  await stage(page, 'garden');
  const picks = await page.evaluate(() => {
    const [ahead, tough, behind] = [put('grunt', 16), put('tank', 15), put('grunt', 14)];
    run(0.05);
    const name = new Map([[ahead, 'ahead'], [tough, 'tough'], [behind, 'behind']]);
    const picked = ['first', 'last', 'tough', 'near'].map((aim) => name.get(game.enemies.leader(behind, 9, undefined, aim)));
    game.enemies.clear();
    return picked;
  });
  expect(picks).toEqual(['ahead', 'behind', 'tough', 'behind']);
  await page.evaluate(() => { game.build(5, 'crossbow'); game.frame(performance.now()); });
  const { x, y } = await pad(page, 5);
  await page.mouse.click(x, y);
  const aim = page.locator('[data-aim]');
  await expect(aim).toContainText('First in line');
  await aim.click();
  await aim.click();
  await expect(aim).toContainText('Strongest');
  expect(await page.evaluate(() => [game.towers.at(5).aim, game.save().towers[0].aim])).toEqual(['tough', 'tough']);
});

test('the duck hides in a bubble that a hero can burst', async ({ page, open }) => {
  await open();
  await stage(page, 'pool');
  const seen = await page.evaluate(() => {
    const { enemies } = game;
    const duck = put('duck', 10);
    duck.trickT = 0.05;
    run(0.1);
    const blown = duck.shield > 0;
    enemies.damage(duck, 60, { pierce: true });
    const safe = duck.hp === duck.maxHp && duck.shield > 0;
    enemies.damage(duck, 30, { pierce: true, dig: true });
    const poked = { gone: duck.shield === 0, hurt: duck.hp < duck.maxHp, dazed: duck.stunT > 0 };
    duck.stunT = 0;
    duck.trickT = 0.05;
    run(0.1);
    for (let i = 0; i < 20 && duck.shield > 0; i++) enemies.damage(duck, 60, { pierce: true });
    return { blown, safe, poked, wornOut: duck.shield === 0 };
  });
  expect(seen).toEqual({ blown: true, safe: true, poked: { gone: true, hurt: true, dazed: true }, wornOut: true });
});

test('frogs sit, then leap', async ({ page, open }) => {
  await open();
  await stage(page, 'pool');
  const steps = await page.evaluate(() => {
    const frog = put('frog', 5);
    const moved = [];
    for (let i = 0; i < 90; i++) { const { dist } = frog; run(1 / 30); moved.push(frog.dist - dist); }
    return { still: moved.filter((d) => d < 1e-6).length, total: moved.reduce((a, b) => a + b) };
  });
  expect(steps.still).toBeGreaterThan(20);
  expect(steps.still).toBeLessThan(60);
  expect(steps.total).toBeGreaterThan(4);
});

test('Pip is paid extra and calls in the guns', async ({ page, open }) => {
  await open();
  await stage(page, 'garden', 'pip');
  const seen = await page.evaluate(() => {
    const { enemies, hero } = game;
    const pays = (loot) => { const { gold } = game; enemies.damage(put('tank', 14), 1e6, { pierce: true, loot }); return game.gold - gold; };
    const [plain, extra] = [pays(false), pays(true)];
    enemies.clear();
    const line = [0, 1, 2, 3].map((i) => put('tank', 16 - i));
    run(0.05);
    Object.assign(hero, { x: line[1].x, z: line[1].z + 2.5, cool: 9 });
    const full = line.map((e) => e.hp);
    game.abilityE();
    run(0.3);
    const early = line.some((e, i) => e.hp < full[i]);
    run(1.5);
    return { more: extra > plain, early, hit: line.filter((e, i) => e.hp < full[i]).length >= 3 };
  });
  expect(seen).toEqual({ more: true, early: false, hit: true });
});
