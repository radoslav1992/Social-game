// Runs inside the page, next to the real game: puts a shot on the board, then moves it on one frame at a time.
// See README.md in this folder.
(() => {
  const FPS = 30
  const lerp = (a, b, k) => a + (b - a) * k
  const clamp = (x) => Math.max(0, Math.min(1, x))
  // Always the same dice, so a shot comes out the same every time.
  let seed = 1
  const dice = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

  let g, shot, now, i, view, tall, sounds
  window.stage = {
    lerp, clamp,
    /** For a script that sets up a battle without filming it. */
    bind(game) { g = game },
    ease: (x) => { x = clamp(x); return x * x * (3 - 2 * x) },
    out: (x) => 1 - Math.pow(1 - clamp(x), 3),
    /** Puts an enemy on the route, `dist` along it, strong enough to last the shot unless told otherwise. */
    put(kind, dist, hp) { g.enemies.spawn(kind, 1, dist); const e = g.enemies.list.at(-1); e.age = 9; e.trickT = 99; if (hp) e.hp = e.maxHp = hp; return e },
    /** Builds towers: [pad, kind, tier]. */
    towers(list) { for (const [pad, kind, tier = 1] of list) { g.build(pad, kind); for (let t = 1; t < tier; t++) g.upgrade(g.towers.at(pad)) } },
    /** Stands the hero somewhere, facing a point. */
    hero(x, z, tx, tz) { Object.assign(g.hero, { x, z, yaw: Math.atan2(tx - x, tz - z), vx: 0, vz: 0, stunT: 0, dashT: 0, cdQ: 0, cdE: 0 }) },
    at: (dist) => g.map.path.at(dist, { x: 0, z: 0 }),
    /** Runs the game before the camera rolls. */
    warm(seconds) { for (let k = 0; k < seconds * FPS; k++) g.step(1 / FPS) },
    /** Which wave the light belongs to: 0 is morning, 8 is dusk, 12 is night. */
    hour(wave) { g.waves.wave = wave; g.day.set(wave, true) },
  }

  window.openShot = async (name, isTall) => {
    g = window.game
    shot = SHOTS[name]
    tall = isTall
    seed = shot.seed ?? 7
    Math.random = dice
    g.renderer.setAnimationLoop(null)
    g.adapt = () => {}
    // On a busy computer the game may already have put its camera effects away to run faster.
    g.lens ??= new (await import('/src/game/Lens.ts')).Lens(g.renderer)
    session.profile.hero = shot.hero
    g.setBoard(shot.board)
    g.startBattle(shot.hero, shot.skin ?? 'classic', false)
    g.gold = 1e6
    g.lives = 1e6
    // Nobody turns up unless the shot asks for them.
    g.waves.update = () => {}
    // Numbers and health bars are for players. In a close picture they only hide the toys.
    g.particles.text = g.particles.bar = () => {}
    // The camera belongs to the shot. A shake still shows, as it does in the game.
    let trauma = 0
    g.rig.shake = (a) => { trauma = Math.min(1.1, Math.max(trauma, a)) }
    const cam = g.rig.camera
    g.rig.update = (dt, time) => {
      const v = view = shot.cam(now, tall, g)
      trauma = Math.max(0, trauma - dt * 1.7)
      const s = trauma * trauma * 0.16 * (v.shake ?? 1)
      cam.clearViewOffset()
      cam.fov = v.fov ?? 30
      cam.position.set(...v.from)
      cam.up.set(v.roll ?? 0, 1, 0)
      cam.lookAt(...v.to)
      cam.position.x += Math.sin(time * 71) * s
      cam.position.y += Math.cos(time * 83) * s
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
    }
    // What is far behind the subject goes soft, as on the title screen.
    const draw = g.lens.render.bind(g.lens)
    g.lens.render = (scene, camera, sprites) => draw(scene, camera, sprites, view.blur ?? 0, Math.hypot(...view.from.map((x, k) => x - view.to[k])))
    sounds = []
    const move = shot.move
    g.move = () => (move ? move(now, g) : { x: 0, z: 0 })
    now = 0
    await shot.setup(g)
    // Only from here on: what happened while the shot was being set up is not in the film.
    g.audio.play = (id) => sounds.push([now, id])
    i = 0
    g.last = performance.now()
  }
  /** Draws the next frame. */
  window.nextFrame = () => {
    for (const [t, run] of shot.on ?? []) if (t >= now - 1e-6 && t < now + 1 / FPS - 1e-6) run(g)
    shot.each?.(now, g)
    g.frame(g.last + (1000 / FPS) * (shot.speed ? shot.speed(now) : 1))
    i++
    now = i / FPS
  }
  window.shotSounds = () => sounds
})()
