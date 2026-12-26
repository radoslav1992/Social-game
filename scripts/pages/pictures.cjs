// Takes the pictures in public/pages from the running game: node scripts/pages/pictures.cjs [garden sandpit …|faces|phone]
// Start the game first with `npm run dev -- --port 5199`, or point VIDEO_URL at it.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { film, open } = require('../video/film.cjs')

const OUT = path.join(__dirname, '../../public/pages')
const WORK = path.join(__dirname, '../video/.work/pages')
const BOARDS = ['garden', 'sandpit', 'snow', 'pool', 'moon']
const webp = (from, name, quality, ...filter) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', from, ...filter, '-c:v', 'libwebp', '-quality', String(quality), path.join(OUT, `${name}.webp`)])

const jobs = {
  ...Object.fromEntries(BOARDS.map((id) => [id, async () => {
    const dir = path.join(WORK, id)
    await film({ dir, video: '../pages', shot: id, format: 'wide', frames: 12, pick: [11], scale: 0.625 })
    webp(path.join(dir, '0011.jpg'), id, 80)
  }])),
  /** The heroes' faces and the towers, as the game draws them for its own menus. */
  async faces() {
    const { browser, page } = await open({ width: 1100, height: 700 })
    const faces = await page.evaluate(async () => {
      const { towerModel } = await import('/src/assets/towers.ts')
      const { TOWER_ORDER } = await import('/src/game/config.ts')
      const towers = [...game.portraits(TOWER_ORDER.map((k) => ({ group: towerModel(k, 2, 'classic').group, bg: '#CFDDB4' })))]
      const heroes = [...document.querySelectorAll('.menu-heroes [data-id]')].map((b) => [b.dataset.id, b.querySelector('img').src])
      return [...heroes, ...towers.map((url, i) => [TOWER_ORDER[i], url])]
    })
    for (const [id, url] of faces) {
      const file = path.join(WORK, `${id}.png`)
      fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'))
      webp(file, id, 82)
    }
    await browser.close()
  },
  /** A battle on a phone, buttons and all. */
  async phone() {
    const { browser, page } = await open({ width: 390, height: 760 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 1.6 })
    await page.evaluate(() => document.querySelector('[data-go=play]').click())
    await page.addScriptTag({ path: path.join(__dirname, '../video/stage.js') })
    await page.evaluate(() => {
      game.waves.update = () => {}
      game.gold = 1e5
      stage.bind(game)
      stage.towers([[3, 'tesla', 3], [2, 'cannon', 3], [1, 'crossbow', 3], [6, 'freeze', 3], [5, 'crossbow', 2]])
      stage.hour(5)
      for (let k = 0; k < 9; k++) stage.put(['grunt', 'runner', 'tank', 'grunt'][k % 4], 20.4 - k * 1.7, 900)
      stage.put('boss', 24, 2400)
      stage.warm(0.3)
      const boss = game.enemies.list.at(-1), at = stage.at(27)
      stage.hero(at.x + 0.2, at.z + 0.3, boss.x, boss.z)
      game.gold = 215
      stage.warm(0.25)
      document.querySelectorAll('.toast, .banner').forEach((e) => e.remove())
    })
    await page.waitForTimeout(300)
    const file = path.join(WORK, 'phone.png')
    await page.screenshot({ path: file })
    webp(file, 'phone', 80)
    await browser.close()
  },
}
const wanted = process.argv.slice(2)
fs.mkdirSync(WORK, { recursive: true })
void (async () => { for (const [name, run] of Object.entries(jobs)) if (!wanted.length || wanted.includes(name)) { await run(); console.log(name) } })()
