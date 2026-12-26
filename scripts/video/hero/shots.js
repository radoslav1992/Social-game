// What happens in each shot of the "hero" video. Runs inside the page: `stage` is in ../stage.js, `g` is the game.
// Times are seconds into the shot. A camera is { from, to, fov, blur }, and may differ in the tall picture.
const { put, towers, hero, at, warm, hour, lerp, ease, out } = stage

/** A hero close up, doing the big thing they do. */
const pose = (board, id, wave, turn) => ({
  board, hero: id,
  setup(g) { hour(wave); const { x, z } = g.hero; warm(0.3); hero(x, z, x + 0.4, z + 3); g.hero.cool = 9 },
  on: [[0, (g) => {
    g.hero.abilityE()
    if (id === 'snowbot') g.hero.spinT = 0 // no time for a twirl
    if (id === 'cosmo') Object.assign(g.hero.well, { x: g.hero.x - 2.7, z: g.hero.z - 2.4 }) // beside the hero, so as not to hide the face
  }]],
  cam: (t, tall, g) => { const { a } = turn(t), d = (tall ? 6 : 4.9) - t * 1.2; return { from: [g.hero.x + Math.sin(a) * d, 1, g.hero.z + Math.cos(a) * d], to: [g.hero.x, 1.55, g.hero.z], fov: tall ? 42 : 32, blur: 1 } },
})

window.SHOTS = {
  // "Most tower defense games? You build..."
  build: {
    board: 'garden', hero: 'captain',
    setup(g) { hour(1); hero(30, 30, 0, 0) },
    on: [
      [0.35, (g) => g.build(2, 'cannon')], [0.8, (g) => g.build(5, 'crossbow')], [1.25, (g) => g.build(3, 'tesla')],
      [1.7, (g) => g.build(6, 'freeze')], [2.1, (g) => g.build(8, 'rocket')],
    ],
    cam: (t, tall) => { const a = 0.35 - t * 0.05; const d = tall ? 21 : 17; return { from: [-0.5 + Math.sin(a) * d, d * 0.72, 0.5 + Math.cos(a) * d], to: [0, 0, 0], fov: tall ? 46 : 32, blur: 0.4 } },
  },
  // "...and you wait."
  wait: {
    board: 'garden', hero: 'captain',
    setup(g) { hour(1); hero(30, 30, 0, 0); towers([[2, 'cannon', 2], [3, 'tesla', 2], [5, 'crossbow', 2], [6, 'freeze', 2]]); warm(1) },
    cam: (t, tall) => ({ from: [6.4 - t * 0.25, 2.2, 6.4], to: [2, 1.3, 2.1], fov: tall ? 44 : 30, blur: 1 }),
  },
  // "Not this one! Here, YOU are the hero."
  hero: {
    board: 'garden', hero: 'captain',
    setup(g) { hour(5); hero(7.8, 6.6, 7.8, 9); towers([[8, 'cannon', 3], [9, 'crossbow', 3], [6, 'tesla', 3]]); warm(0.5); hero(7.8, 6.4, 8.6, 9) },
    on: [[0.02, (g) => g.hero.abilityE()]],
    cam: (t, tall, g) => { const a = 0.75 - 0.35 * ease(t / 3.4), d = (tall ? 7.6 : 6.6) - 1.4 * out(t / 0.5); return { from: [g.hero.x + Math.sin(a) * d, 0.85 + t * 0.12, g.hero.z + Math.cos(a) * d], to: [g.hero.x, 1.45, g.hero.z], fov: tall ? 42 : 32, blur: 1 } },
  },
  // One hero after another, a beat each.
  rex: pose('garden', 'rex', 4, (t) => ({ a: -0.55 + t * 0.35 })),
  snowbot: pose('snow', 'snowbot', 3, (t) => ({ a: 0.55 - t * 0.35 })),
  cosmo: pose('moon', 'cosmo', 12, (t) => ({ a: -0.45 + t * 0.35 })),
  // "Dash through the crowd."
  dash: {
    board: 'snow', hero: 'captain',
    setup(g) {
      hour(3)
      towers([[2, 'tesla', 3], [3, 'cannon', 3], [1, 'crossbow', 3]])
      for (let k = 0; k < 17; k++) put(['grunt', 'snowling', 'grunt', 'runner', 'grunt'][k % 5], 14.6 - k * 0.55, 46)
      g.towers.update = () => {}
      hero(4.6, -1.6, -5, -1.6); g.hero.cool = 9
    },
    on: [[0.2, (g) => g.hero.abilityQ({ x: -1, z: 0 })], [0.95, (g) => g.hero.abilityE()]],
    speed: (t) => (t > 0.22 && t < 0.8 ? 0.55 : 1),
    cam: (t, tall) => { const x = lerp(2.6, -1.8, ease((t - 0.1) / 0.9)); return { from: [x - 1.2, 2.5, tall ? 7.4 : 5.6], to: [x, 1.2, -1.6], fov: tall ? 48 : 37, blur: 0.8 } },
  },
  // "Burst the boss's bubble."
  duck: {
    board: 'pool', hero: 'pip',
    setup(g) {
      hour(2)
      const e = window.boss = put('duck', 31.5, 4000)
      towers([[3, 'pump', 3], [2, 'crossbow', 3], [1, 'cannon', 3]])
      warm(0.8); g.enemies.blow(e); warm(0.6); e.shield = 1e9
      hero(e.x - 4.6, e.z + 0.2, e.x, e.z); g.hero.cool = 9
    },
    move: (t) => (t > 0.5 && t < 1.06 ? { x: 0.55, z: 0 } : { x: 0, z: 0 }),
    on: [[1.06, (g) => g.hero.abilityQ({ x: 1, z: 0 })]],
    cam: (t, tall) => ({ from: [boss.x - 2.6 + t * 0.5, 2.5, boss.z + (tall ? 10.4 : 7.4) - t * 0.5], to: [boss.x - (tall ? 1.7 - t * 0.8 : 1), 1.6, boss.z], fov: tall ? 52 : 36, blur: 0.8 }),
  },
  // "Dig up the crab."
  crab: {
    board: 'sandpit', hero: 'sparky',
    setup(g) {
      hour(4)
      const e = window.boss = put('crab', 39.5, 4000)
      towers([[5, 'cannon', 3], [6, 'rocket', 3], [7, 'crossbow', 3]])
      warm(0.4); g.enemies.dive(e); e.trickT = 99; warm(0.5)
      hero(e.x - 7.2, e.z + 0.3, e.x, e.z); g.hero.cool = 9
    },
    on: [[0.04, (g) => g.hero.abilityQ({ x: 1, z: 0 })]],
    cam: (t, tall) => ({ from: [boss.x - 3.2, 2.2, boss.z + (tall ? 10 : 8.2) - t * 0.6], to: [boss.x - (tall ? 1.3 : 1.8), 1.9, boss.z], fov: tall ? 48 : 37, blur: 0.8 }),
  },
  // "And stop the saucer, before it jumps!"
  saucer: {
    board: 'moon', hero: 'cosmo',
    setup(g) {
      hour(12); hero(30, 30, 0, 0)
      const e = window.boss = put('saucer', 5.4, 4000)
      towers([[0, 'cannon', 3], [1, 'tesla', 3], [6, 'crossbow', 3]])
      warm(0.8); e.trickT = 1.72
      hero(e.x + 8.6, e.z + 0.6, e.x, e.z); g.hero.cool = 9
    },
    move: (t, g) => { const x = boss.x - g.hero.x, z = boss.z + 0.5 - g.hero.z, l = Math.hypot(x, z); return t < 1.66 && l > 1.5 ? { x: x / l, z: z / l } : { x: 0, z: 0 } },
    on: [[1.66, (g) => g.hero.abilityQ({ x: 1, z: 0.2 })]],
    cam: (t, tall) => { const k = ease(t / 1.6); return { from: [boss.x + lerp(4.4, 2.4, k), lerp(2.6, 1.8, k), boss.z + (tall ? 10.4 : 8.6) - k * 1.4], to: [boss.x + lerp(1.9, 0.9, k), 1.9, boss.z], fov: tall ? 48 : 37, blur: 0.8 } },
  },
  // "Then let your toys finish the job."
  finish: {
    board: 'garden', hero: 'rex',
    setup(g) {
      hour(11); hero(30, 30, 0, 0)
      towers([[3, 'rocket', 3], [2, 'cannon', 3], [1, 'rocket', 3], [6, 'tesla', 3], [5, 'rocket', 3], [0, 'crossbow', 3], [7, 'cannon', 3], [8, 'crossbow', 2]])
      const e = window.boss = put('boss', 17.2, 1e5)
      for (let k = 0; k < 6; k++) put(['grunt', 'tank', 'runner'][k % 3], 12.4 + k * 0.7, 900)
      warm(1.2)
      e.hp = 900
      hero(e.x + 3.2, e.z + 0.9, e.x, e.z); g.hero.cool = 9
    },
    on: [[0.1, (g) => g.hero.abilityE()], [0.3, (g) => { for (let k = 0; k < 10; k++) { const t = g.towers.at(k); if (t && t.kind !== 'tesla') t.cool = k * 0.05 } }], [1.94, (g) => { boss.hp = 1; g.enemies.damage(boss, 1e6, { pierce: true }) }]],
    cam: (t, tall) => ({ from: [boss.x - 1.2 + t * 0.7, 3, boss.z + (tall ? 10.8 : 8.6) - t * 0.3], to: [boss.x + (tall ? 1.1 : 0.9), 2.2, boss.z - 1], fov: tall ? 50 : 40, blur: 0.4 }),
  },
  // "Toybox Bastion. Free, in your browser." The sign is laid over it by cards.html.
  end: {
    board: 'garden', hero: 'captain',
    async setup(g) {
      hour(9)
      towers([[8, 'rocket', 3], [9, 'crossbow', 3], [6, 'tesla', 3], [5, 'cannon', 3], [3, 'rocket', 3]])
      warm(0.4)
      const { x, z } = g.hero
      hero(x, z, x, z + 9)
      const [{ heroModel }, { Toy, toyMesh, WOOD, PAINT }] = await Promise.all([import('/src/assets/heroes.ts'), import('/src/assets/Toy.ts')])
      // Three in front and three behind on a step, as in a team photo.
      const step = toyMesh(new Toy().box(6.6, 1, 1.5, 0xa9784a, { p: [x, 0.6, z - 2], f: WOOD }).box(6.7, 0.16, 1.6, 0xd9483f, { p: [x, 1.12, z - 2], f: PAINT }).geometry())
      step.castShadow = step.receiveShadow = true
      g.scene.add(step)
      window.team = [['snowbot', -1.8, 0], ['sparky', 1.8, 0], ['pip', -2, 1.2], ['cosmo', 2, 1.2], ['rex', 0, 1.2]].map(([id, dx, up]) => { const m = heroModel(id); m.group.position.set(x + dx, up || 0.1, z - (up ? 2 : 0.2)); m.floor = up || 0.1; m.group.rotation.y = -dx * 0.08; g.scene.add(m.group); return m })
    },
    each: (t) => team.forEach((m, k) => { const sy = 1 + Math.sin(t * 3 + k * 1.7) * 0.02; m.body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy)); if (m.spinner) m.spinner.rotation.y = t * 5; m.group.position.y = m.floor + Math.max(0, Math.sin((t - 0.4 - k * 0.09) * 7)) * (t > 0.4 + k * 0.09 && t < 0.4 + k * 0.09 + Math.PI / 7 ? 0.55 : 0) }),
    cam: (t, tall, g) => { const d = (tall ? 12.4 : 9.6) - 0.7 * ease(t / 5); return { from: [g.hero.x + 0.5 - t * 0.1, 2.4, g.hero.z + d], to: [g.hero.x, tall ? 3 : 3.3, g.hero.z], fov: tall ? 44 : 38, blur: 0.8 } },
  },
}
