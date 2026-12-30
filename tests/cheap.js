/** Reflections and shadows are most of the work when there is no graphics card, so tests do without. */
const CHEAPER = [
  ['scene.environment = pmrem.fromScene(room, 0.02).texture;', ''],
  ['PHONE ? 1536 : 2048', '128'],
];
export const cheapLight = {
  name: 'cheap-light',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/game/Engine.ts')) return;
    return CHEAPER.reduce((text, [from, to]) => {
      if (!text.includes(from)) throw new Error(`"${from}" is gone from Engine.ts: update tests/cheap.js`);
      return text.replace(from, to);
    }, code);
  },
};
