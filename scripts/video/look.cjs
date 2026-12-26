// A quick look at some shots: node scripts/video/look.cjs hero wide dash duck ... → .work/look-<format>/<shot>.jpg, six frames of each.
const { film } = require('./film.cjs')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const [, , video, format, ...names] = process.argv
const { SHOTS } = require(`./${video}/video.cjs`)
const work = path.join(__dirname, '.work', `look-${format}`)
;(async () => {
  const list = SHOTS.filter((s) => !names.length || names.includes(s.name))
  const one = async (s) => {
    fs.rmSync(path.join(work, s.name), { recursive: true, force: true })
    const frames = Math.round((s.to - s.from) * 30)
    const pick = [0, 1, 2, 3, 4, 5].map((k) => Math.round((k / 5) * (frames - 1)))
    const sounds = await film({ dir: path.join(work, s.name), video, shot: s.name, format, frames, pick, scale: 1 / 3 })
    console.log(s.name, frames, 'frames', sounds.map(([t, id]) => `${t.toFixed(2)} ${id}`).join(', ').slice(0, 300))
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-pattern_type', 'glob', '-i', path.join(work, s.name, '*.jpg'), '-vf', format === 'tall' ? 'tile=6x1' : 'tile=3x2', '-frames:v', '1', path.join(work, s.name + '.jpg')])
  }
  while (list.length) await Promise.all(list.splice(0, 3).map(one))
})()
