// Makes a video: node scripts/video/make.cjs <video> <wide|tall> [film|overlay|sound|build|loop ...]
// See README.md in this folder.
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { film, open, SIZE } = require('./film.cjs')

const FPS = 30, SR = 48000
const [, , name, format, ...asked] = process.argv
if (!name || !SIZE[format]) { console.error('usage: node scripts/video/make.cjs <video> <wide|tall> [film|overlay|sound|build|loop ...] [shot=<name>,<name>]'); process.exit(1) }
const only = asked.find((s) => s.startsWith('shot='))?.slice(5).split(',')
const steps = asked.filter((s) => !s.startsWith('shot='))
const video = require(`./${name}/video.cjs`)
const { width, height } = SIZE[format]
const audio = path.join(__dirname, name, 'audio')
const work = path.join(__dirname, '.work', name, format)
const out = path.join(__dirname, 'out')
const ffmpeg = (args) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { maxBuffer: 1 << 30 })
const file = (dir, i, ext) => path.join(dir, String(i).padStart(4, '0') + '.' + ext)
const frame = (t) => Math.round(t * FPS)
const total = frame(video.LENGTH)

const run = {
  /** Every shot, three at a time. A shot that is already there is kept, unless it is asked for by name. */
  async film() {
    const list = video.SHOTS.filter((s) => (only ? only.includes(s.name) : !fs.existsSync(path.join(work, s.name, 'sounds.json'))))
    const one = async () => {
      for (let s; (s = list.shift());) {
        const dir = path.join(work, s.name), began = Date.now()
        fs.rmSync(dir, { recursive: true, force: true })
        const frames = frame(s.to) - frame(s.from)
        const sounds = await film({ dir, video: name, shot: s.name, format, frames })
        fs.writeFileSync(path.join(dir, 'sounds.json'), JSON.stringify(sounds))
        console.log(`film: ${s.name}, ${frames} frames in ${Math.round((Date.now() - began) / 1000)} s`)
      }
    }
    await Promise.all([one(), one(), one()])
  },

  /** The words and the sign, as see-through pictures. */
  async overlay() {
    const dir = path.join(work, 'overlay')
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
    const spoken = JSON.parse(fs.readFileSync(path.join(audio, 'words.json'), 'utf8')).map((w) => ({ text: w.text, start: w.start + video.VOICE, end: w.end + video.VOICE }))
    let n = 0
    const phrases = video.WORDS.map((line) => {
      const words = line.split(' ').map((text) => { const w = spoken[n++]; if (w?.text !== text) throw new Error(`"${text}" is written where "${w?.text}" is spoken`); return w })
      return { words, start: words[0].start - 0.06, end: words.at(-1).end + 0.35 }
    })
    phrases.forEach((p, i) => { p.end = Math.min(p.end, phrases[i + 1]?.start ?? p.end) })
    const browser = await chromium.launch()
    const part = async (from, to) => {
      const page = await browser.newPage({ viewport: { width, height } })
      await page.goto('file://' + path.join(__dirname, 'overlay.html'))
      await page.evaluate(async (v) => { await Promise.all([...document.fonts].map((f) => f.load())); setup(v) }, { tall: format === 'tall', phrases, flash: video.FLASH, sign: video.SIGN })
      for (let i = from; i < to; i++) { await page.evaluate((t) => render(t), i / FPS); await page.screenshot({ path: file(dir, i, 'png'), omitBackground: true }) }
    }
    const step = Math.ceil(total / 3)
    await Promise.all([0, 1, 2].map((k) => part(k * step, Math.min(total, (k + 1) * step))))
    await browser.close()
    console.log(`overlay: ${total} frames`)
  },

  /** What the game played in each shot, played again by the game's own sound engine and written down. */
  async sound() {
    const at = video.SHOTS.flatMap((s) => JSON.parse(fs.readFileSync(path.join(work, s.name, 'sounds.json'), 'utf8')).map(([t, id]) => [frame(s.from) / FPS + t, id])).sort((a, b) => a[0] - b[0])
    const { browser, page } = await open()
    const wav = await page.evaluate(async ([at, seconds, rate]) => {
      const { AudioEngine } = await import('/src/audio/AudioEngine.ts')
      const ctx = new OfflineAudioContext(1, seconds * rate, rate)
      Object.defineProperty(ctx, 'state', { value: 'running' })
      const Real = window.AudioContext
      window.AudioContext = function () { return ctx }
      const engine = new AudioEngine()
      engine.unlock()
      window.AudioContext = Real
      const moments = new Map()
      for (const [t, id] of at) { const q = Math.round((t * rate) / 128) * 128 / rate; moments.set(q, [...(moments.get(q) ?? []), id]) }
      for (const [t, ids] of moments) {
        const go = () => ids.forEach((id) => engine.play(id))
        if (t === 0) go()
        else void ctx.suspend(t).then(() => { go(); ctx.resume() })
      }
      const samples = (await ctx.startRendering()).getChannelData(0)
      const bytes = new Uint8Array(new Int16Array(samples.map((x) => Math.max(-1, Math.min(1, x)) * 32767)).buffer)
      let s = ''
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
      return btoa(s)
    }, [at, video.LENGTH, SR])
    await browser.close()
    fs.writeFileSync(path.join(work, 'game.pcm'), Buffer.from(wav, 'base64'))
    console.log(`sound: ${at.length} sounds from the game`)

    // The narration on top, the music held under it, and the extra effects where the video asks for them.
    const D = video.LENGTH
    const extra = video.EFFECTS.map(([id, t, gain]) => ({ id, from: t - video.PEAKS[id], gain }))
    const inputs = ['-i', path.join(audio, 'narration.mp3'), '-i', path.join(audio, 'music.mp3'), '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', path.join(work, 'game.pcm')]
    for (const e of extra) inputs.push('-i', path.join(audio, e.id + '.mp3'))
    const stereo = `aresample=${SR},aformat=channel_layouts=stereo`
    ffmpeg([...inputs, '-filter_complex', [
      `[0:a]${stereo},adelay=${Math.round(video.VOICE * 1000)}:all=1,volume=${video.GAIN.voice},apad=whole_dur=${D},asplit[v][duck]`,
      `[1:a]${stereo},atrim=0:${D},volume=${video.GAIN.music},afade=t=out:st=${D - 0.8}:d=0.8,apad=whole_dur=${D}[m0]`,
      `[m0][duck]sidechaincompress=threshold=0.03:ratio=3:attack=15:release=260:makeup=1[m]`,
      `[2:a]${stereo},volume=${video.GAIN.game}[g]`,
      ...extra.map((e, i) => `[${i + 3}:a]${stereo},atrim=start=${Math.max(0, -e.from)},asetpts=PTS-STARTPTS,adelay=${Math.round(Math.max(0, e.from) * 1000)}:all=1,volume=${e.gain}[e${i}]`),
      `[v][m][g]${extra.map((_, i) => `[e${i}]`).join('')}amix=inputs=${extra.length + 3}:normalize=0:duration=longest,atrim=0:${D},loudnorm=I=-15:TP=-1.5:LRA=11,aresample=${SR}[a]`,
    ].join(';'), '-map', '[a]', '-c:a', 'pcm_s16le', path.join(work, 'mix.wav')])
  },

  /** The film, the overlay and the sound together. */
  async build() {
    const all = row(video.SHOTS)
    fs.mkdirSync(out, { recursive: true })
    const target = path.join(out, `${name}-${format}.mp4`)
    ffmpeg(['-framerate', String(FPS), '-i', path.join(all, '%04d.jpg'), '-framerate', String(FPS), '-i', path.join(work, 'overlay', '%04d.png'), '-i', path.join(work, 'mix.wav'), '-filter_complex',
      `[0:v]${video.LOOK ? video.LOOK + ',' : ''}format=yuv444p[f];[f][1:v]overlay=format=auto,format=yuv420p[v]`,
      '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', target])
    console.log('build: ' + target)
  },

  /** A short silent piece of the film with nothing written on it, for the website. */
  async loop() {
    const all = row(video.SHOTS.filter((s) => video.LOOP.includes(s.name)))
    fs.mkdirSync(out, { recursive: true })
    const target = path.join(out, `${name}-${format}-loop.mp4`), size = format === 'wide' ? '1280:720' : '720:1280'
    ffmpeg(['-framerate', String(FPS), '-i', path.join(all, '%04d.jpg'), '-vf', `scale=${size}:flags=lanczos,format=yuv420p`, '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '27', '-movflags', '+faststart', target])
    console.log('loop: ' + target)
  },
}
/** The frames of these shots, one after another, as links in one folder. */
function row(shots) {
  const dir = path.join(work, 'row')
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
  let i = 0
  for (const s of shots) {
    const n = frame(s.to) - frame(s.from)
    for (let k = 0; k < n; k++) {
      const from = file(path.join(work, s.name), k, 'jpg')
      if (!fs.existsSync(from)) throw new Error(`"${s.name}" is not all there. Film it again: make.cjs ${name} ${format} film shot=${s.name}`)
      fs.symlinkSync(from, file(dir, i++, 'jpg'))
    }
  }
  return dir
}

;(async () => {
  fs.mkdirSync(work, { recursive: true })
  for (const s of steps.length ? steps : ['film', 'overlay', 'sound', 'build']) {
    if (!run[s]) throw new Error('no such step: ' + s)
    await run[s]()
  }
})().catch((e) => { console.error(e); process.exit(1) })
