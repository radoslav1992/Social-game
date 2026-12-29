import { expect, test } from './helpers.js';

// Scripted players fight whole campaigns, so a change to any number that breaks the difficulty shows up.
const fight = (page, board, active, level = 1, bench = {}) => page.evaluate(([board, active, level, bench]) => {
  const g = game;
  g.renderer.setAnimationLoop(null);
  g.setBoard(board);
  g.startBattle('captain', 'classic', false, null, level, bench);
  const pads = { garden: [2, 0, 3, 5, 6, 8, 1, 9, 4, 7], sandpit: [2, 5, 3, 6, 0, 1, 7, 4, 8, 9], snow: [5, 4, 2, 3, 0, 6, 1, 7, 8, 9], pool: [5, 6, 1, 2, 4, 0, 3, 7, 8, 9], moon: [3, 2, 1, 5, 4, 6, 0, 8, 7, 9] }[board];
  const kinds = ['crossbow', 'cannon', 'freeze', 'crossbow', 'cannon', 'tesla', 'tesla', 'crossbow', 'cannon', 'cannon'];
  for (let t = 0; g.mode === 'battle' && t < 1500; t += 1 / 30) {
    if (Math.random() < 0.05) {
      const free = pads.findIndex((p) => !g.towers.at(p));
      const upgrade = g.towers.list.filter((x) => x.next).sort((a, b) => a.next.cost - b.next.cost)[0];
      if (upgrade && (g.towers.list.length >= 4 + g.waves.wave * 0.4 || free < 0)) g.upgrade(upgrade);
      else if (free >= 0) g.build(pads[free], kinds[free]);
    }
    g.input.x = g.input.y = 0;
    const target = active && (g.enemies.boss() || g.enemies.leader({ x: 0, z: 0 }, 50));
    if (target) {
      const [dx, dz] = [target.x - g.hero.x, target.z - g.hero.z];
      const d = Math.hypot(dx, dz);
      if (d > g.hero.def.range * 0.8) [g.input.x, g.input.y] = g.rig.portrait ? [-dz / d, -dx / d] : [dx / d, -dz / d];
      if (d < 3 && Math.random() < 0.03) g.abilityE();
      if (d < 3.5 && Math.random() < 0.03) g.abilityQ();
    }
    g.step(1 / 30);
  }
  return g.mode;
}, [board, active, level, bench]);
/** 42 stars, a few less than there are to win. */
const BENCH = { hero: 3, purse: 3, crystal: 3, crossbow: 3, cannon: 3, tesla: 3, freeze: 3 };

for (const board of ['garden', 'sandpit', 'snow', 'pool', 'moon']) {
  test(`the ${board} is won by a hero who fights`, async ({ page, open }) => {
    await open();
    expect(await fight(page, board, true)).toBe('won');
  });
  test(`the ${board} on Hard is won with some help from the workshop`, async ({ page, open }) => {
    await open();
    expect(await fight(page, board, true, 2, { hero: 2, crossbow: 2, cannon: 3, tesla: 2 })).toBe('won');
  });
  test(`the ${board} on Expert needs the workshop`, async ({ page, open }) => {
    await open();
    expect(await fight(page, board, true, 3)).toBe('lost');
    expect(await fight(page, board, true, 3, BENCH)).toBe('won');
  });
  test(`the ${board} is lost by towers alone`, async ({ page, open }) => {
    await open();
    expect(await fight(page, board, false)).toBe('lost');
  });
}
