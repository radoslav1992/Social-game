// The pictures of the game on the pages for search engines. Same rules as scripts/video/hero/shots.js.
const { put, towers, hero, warm, hour } = stage

/** A boss in the middle of a fight. The camera is so far back, and looks that far to one side of it. */
const fight = ({ board, id, wave, boss: [kind, dist], build, crowd = [], back = 8.6, side = 0.6, up = 2.9, fov = 40, ready, act }) => ({
  board, hero: id,
  setup(g) {
    hour(wave); hero(30, 30, 0, 0); towers(build)
    const e = window.boss = put(kind, dist, 6000)
    crowd.forEach((k, i) => put(k, dist - 2.6 - i * 0.8, 900))
    warm(1); ready?.(g, e)
    g.hero.cool = 9
  },
  on: [[0.1, (g) => act(g, boss)]],
  cam: () => ({ from: [boss.x + side - 1.4, up, boss.z + back], to: [boss.x + side, 1.9, boss.z], fov, blur: 0.5 }),
})

window.SHOTS = {
  garden: fight({
    board: 'garden', id: 'captain', wave: 2, boss: ['boss', 17.2], crowd: ['grunt', 'tank', 'runner', 'grunt'],
    build: [[3, 'cannon', 3], [2, 'crossbow', 3], [1, 'freeze', 3], [6, 'tesla', 3], [5, 'cannon', 2]],
    ready: (g, e) => hero(e.x + 2.3, e.z + 1.9, e.x, e.z), act: (g) => g.hero.abilityE(),
  }),
  sandpit: fight({
    board: 'sandpit', id: 'sparky', wave: 4, boss: ['crab', 39.5], build: [[5, 'cannon', 3], [6, 'rocket', 3], [7, 'crossbow', 3]], side: -1.4,
    ready: (g, e) => hero(e.x - 3.1, e.z + 0.9, e.x, e.z), act: (g) => g.hero.abilityE(),
  }),
  snow: fight({
    board: 'snow', id: 'rex', wave: 3, boss: ['snowman', 13], crowd: ['snowling', 'snowling', 'grunt', 'snowling'], build: [[2, 'tesla', 3], [3, 'cannon', 3], [1, 'crossbow', 3]],
    ready: (g, e) => hero(e.x + 2.9, e.z + 0.6, e.x, e.z), act: (g) => g.hero.abilityE(),
  }),
  pool: fight({
    board: 'pool', id: 'pip', wave: 2, boss: ['duck', 31.5], build: [[3, 'pump', 3], [2, 'crossbow', 3], [1, 'cannon', 3]], back: 8.2, side: -1.2,
    ready: (g, e) => { g.enemies.blow(e); e.shield = 1e9; hero(e.x - 3.6, e.z + 0.4, e.x, e.z) }, act: () => {},
  }),
  moon: fight({
    board: 'moon', id: 'cosmo', wave: 12, boss: ['saucer', 5.6], crowd: ['alien', 'alien'], build: [[0, 'cannon', 3], [1, 'tesla', 3], [6, 'crossbow', 3]], side: 1.2, back: 8.8,
    ready: (g, e) => { e.trickT = 1.4; hero(e.x + 3.4, e.z + 1, e.x, e.z); g.hero.cool = 0 }, act: () => {},
  }),
}
