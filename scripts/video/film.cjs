// Opens the running game in a browser, and films one shot of it as a row of pictures, one per frame.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')

const URL = process.env.VIDEO_URL ?? 'http://localhost:5199'
const SIZE = { wide: { width: 1920, height: 1080 }, tall: { width: 1080, height: 1920 } }

/** The game in a browser, loaded and ready. */
async function open(viewport = { width: 640, height: 360 }, device = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] })
  const page = await browser.newPage({ viewport, ...device })
  page.on('pageerror', (e) => { console.error(e.stack); process.exitCode = 1 })
  await page.addInitScript(() => { if (location.protocol !== 'about:') localStorage.setItem('toybox.guided', '1') }) // not the lesson for new players
  await page.goto(URL)
  await page.waitForFunction(() => window.game?.renderer && window.session?.user !== undefined && !document.querySelector('#loader'), null, { timeout: 90000 })
  return { browser, page }
}

/** `pick` films only these frames, for a quick look; `scale` films a smaller picture. */
async function film({ dir, video, shot, format, frames, pick = null, scale = 1 }) {
  const { width, height } = SIZE[format]
  const { browser, page } = await open({ width: Math.round(width * scale), height: Math.round(height * scale) })
  try {
    await page.addStyleTag({ content: 'body > * { visibility: hidden !important } canvas { visibility: visible !important }' })
    for (const f of [path.join(__dirname, 'stage.js'), path.join(__dirname, video, 'shots.js')]) await page.addScriptTag({ path: f })
    await page.evaluate(([s, t]) => openShot(s, t), [shot, format === 'tall'])
    fs.mkdirSync(dir, { recursive: true })
    for (let i = 0; i < frames; i++) {
      const wanted = !pick || pick.includes(i)
      // Frames nobody will look at still have to happen, but need no drawing.
      await page.evaluate((draw) => { if (draw) return nextFrame(); const { lens } = game, r = lens.render; lens.render = () => {}; nextFrame(); lens.render = r }, wanted)
      if (wanted) await page.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 96 })
    }
    return await page.evaluate(() => shotSounds())
  } finally {
    await browser.close()
  }
}
module.exports = { film, open, SIZE }
