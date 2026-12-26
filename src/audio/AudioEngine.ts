export type Sfx = 'crossbow' | 'cannon' | 'boom' | 'slush' | 'shatter' | 'zap' | 'sword' | 'snowball' | 'spark' | 'coin' | 'pop'
  | 'dash' | 'slam' | 'nova' | 'blizzard' | 'overclock' | 'meteorFall' | 'meteor' | 'freezeAll' | 'click' | 'deny' | 'build' | 'upgrade'
  | 'sell' | 'leak' | 'wave' | 'win' | 'lose' | 'buy' | 'whirl' | 'tune' | 'bite' | 'roar' | 'ray' | 'jet' | 'well' | 'card' | 'vanish' | 'abracadabra' | 'charge' | 'warp'
  | 'squirt' | 'bubble' | 'burst' | 'blast' | 'broadside' | 'rocket' | 'firework';

interface Tone { type?: OscillatorType; f0: number; f1?: number; dur: number; gain?: number; at?: number }
interface Noise { type?: BiquadFilterType; f0: number; f1?: number; q?: number; dur: number; gain?: number; at?: number }

/** Shortest gap between two plays of one sound, so ten towers do not turn into static. */
const MIN_GAP: Partial<Record<Sfx, number>> = { crossbow: 0.06, zap: 0.16, coin: 0.06, pop: 0.04, slush: 0.08, boom: 0.07, cannon: 0.07, sword: 0.08, whirl: 0.1, squirt: 0.12, blast: 0.1, rocket: 0.12, firework: 0.09 };

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private last = new Map<Sfx, number>();
  private beatOn = false;
  private intensity = 0;
  private step = 0;
  private nextStep = 0;
  muted = false;

  /** Browsers only allow sound after a gesture, so this runs on the first press. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = (this.ctx = new AudioContext());
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(comp);
    this.music = ctx.createGain();
    this.music.gain.value = 0.55;
    this.music.connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.ctx.currentTime, 0.02);
  }

  private tone({ type = 'sine', f0, f1 = f0, dur, gain = 0.3, at = 0 }: Tone, out: AudioNode = this.master, abs = this.ctx!.currentTime): void {
    const ctx = this.ctx!;
    const t = abs + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private noise({ type = 'bandpass', f0, f1 = f0, q = 1, dur, gain = 0.3, at = 0 }: Noise, out: AudioNode = this.master, abs = this.ctx!.currentTime): void {
    const ctx = this.ctx!;
    const t = abs + at;
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = this.noiseBuf;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }
  private arp(notes: number[], gap: number, dur: number, type: OscillatorType = 'triangle', gain = 0.22, from = 0): void {
    notes.forEach((f0, i) => this.tone({ type, f0, dur, gain, at: from + i * gap }));
  }

  play(id: Sfx): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(id) ?? -9) < (MIN_GAP[id] ?? 0.03)) return;
    this.last.set(id, now);
    const v = 0.94 + Math.random() * 0.12;
    switch (id) {
      case 'crossbow': this.tone({ type: 'triangle', f0: 720 * v, f1: 210, dur: 0.09, gain: 0.16 }); this.noise({ f0: 3200, dur: 0.04, gain: 0.08 }); break;
      case 'cannon': this.tone({ f0: 170 * v, f1: 42, dur: 0.24, gain: 0.5 }); this.noise({ type: 'lowpass', f0: 1400, f1: 200, dur: 0.14, gain: 0.24 }); break;
      case 'boom': this.tone({ f0: 110 * v, f1: 34, dur: 0.3, gain: 0.38 }); this.noise({ type: 'lowpass', f0: 2400, f1: 160, dur: 0.32, gain: 0.26 }); break;
      case 'slush': this.tone({ f0: 380 * v, f1: 860, dur: 0.1, gain: 0.13 }); this.tone({ f0: 300, f1: 620, dur: 0.1, gain: 0.1, at: 0.05 }); break;
      case 'shatter': for (let i = 0; i < 5; i++) this.tone({ type: 'triangle', f0: 1900 + Math.random() * 2600, dur: 0.12, gain: 0.07, at: i * 0.022 }); this.noise({ type: 'highpass', f0: 5000, dur: 0.12, gain: 0.08 }); break;
      case 'zap': this.tone({ type: 'sawtooth', f0: 140 * v, f1: 320, dur: 0.13, gain: 0.07 }); this.noise({ f0: 4200, q: 3, dur: 0.12, gain: 0.09 }); break;
      case 'sword': this.noise({ f0: 2600 * v, f1: 700, q: 1.4, dur: 0.11, gain: 0.2 }); this.tone({ type: 'triangle', f0: 1250 * v, dur: 0.09, gain: 0.07, at: 0.02 }); break;
      case 'snowball': this.tone({ f0: 520 * v, f1: 260, dur: 0.1, gain: 0.16 }); break;
      case 'spark': this.tone({ type: 'square', f0: 980 * v, f1: 240, dur: 0.1, gain: 0.08 }); break;
      case 'coin': this.tone({ type: 'triangle', f0: 1318 * v, dur: 0.06, gain: 0.1 }); this.tone({ type: 'triangle', f0: 1976 * v, dur: 0.16, gain: 0.1, at: 0.05 }); break;
      case 'pop': this.tone({ f0: 420 * v, f1: 900, dur: 0.07, gain: 0.18 }); break;
      case 'dash': this.noise({ f0: 500, f1: 3400, q: 1.2, dur: 0.24, gain: 0.32 }); this.tone({ f0: 200, f1: 520, dur: 0.2, gain: 0.14 }); break;
      case 'slam': this.tone({ f0: 130, f1: 30, dur: 0.42, gain: 0.6 }); this.noise({ type: 'lowpass', f0: 900, f1: 90, dur: 0.36, gain: 0.4 }); break;
      case 'nova': this.arp([392, 523, 784, 1046], 0.045, 0.2, 'triangle', 0.16); this.noise({ f0: 900, f1: 4600, dur: 0.32, gain: 0.2 }); break;
      case 'blizzard': this.arp([1568, 1318, 1046, 784, 1568], 0.05, 0.26, 'sine', 0.12); this.noise({ type: 'highpass', f0: 2600, f1: 7000, dur: 0.5, gain: 0.16 }); break;
      case 'overclock': this.tone({ type: 'sawtooth', f0: 90, f1: 720, dur: 0.42, gain: 0.12 }); this.arp([659, 988, 1318], 0.08, 0.14, 'square', 0.06); break;
      case 'meteorFall': this.tone({ f0: 1500, f1: 190, dur: 0.85, gain: 0.16 }); this.noise({ f0: 2800, f1: 380, dur: 0.85, gain: 0.16 }); break;
      case 'meteor': this.tone({ f0: 95, f1: 24, dur: 0.85, gain: 0.75 }); this.noise({ type: 'lowpass', f0: 3200, f1: 70, dur: 0.95, gain: 0.55 }); break;
      case 'freezeAll': this.arp([2093, 1568, 1318, 1046, 784, 523], 0.055, 0.4, 'sine', 0.13); this.noise({ type: 'highpass', f0: 3000, dur: 0.6, gain: 0.12 }); break;
      case 'click': this.tone({ type: 'triangle', f0: 640, f1: 420, dur: 0.05, gain: 0.16 }); break;
      case 'deny': this.tone({ type: 'square', f0: 190, f1: 130, dur: 0.14, gain: 0.08 }); break;
      case 'build': this.tone({ f0: 210, f1: 120, dur: 0.1, gain: 0.32 }); this.arp([523, 784], 0.06, 0.14, 'triangle', 0.15); break;
      case 'upgrade': this.arp([523, 659, 784, 1046], 0.06, 0.18, 'triangle', 0.16); break;
      case 'sell': this.arp([784, 587, 1318], 0.06, 0.12, 'triangle', 0.13); break;
      case 'leak': this.tone({ type: 'sawtooth', f0: 330, f1: 90, dur: 0.38, gain: 0.16 }); this.tone({ f0: 120, f1: 50, dur: 0.3, gain: 0.35 }); break;
      case 'wave': this.arp([392, 392, 587], 0.11, 0.2, 'square', 0.07); break;
      case 'win': this.arp([523, 659, 784, 1046, 784, 1046, 1318], 0.12, 0.3, 'triangle', 0.2); break;
      case 'lose': this.arp([440, 392, 349, 262], 0.19, 0.42, 'triangle', 0.18); break;
      case 'whirl': this.noise({ f0: 900 * v, f1: 2600, q: 5, dur: 0.34, gain: 0.14 }); this.tone({ type: 'triangle', f0: 300 * v, f1: 620, dur: 0.2, gain: 0.1 }); break;
      // Twinkle, twinkle, picked out on steel.
      case 'tune': this.arp([1047, 1047, 1568, 1568, 1760, 1760, 1568], 0.26, 0.7, 'sine', 0.09); this.arp([2093, 2093, 3136, 3136, 3520, 3520, 3136], 0.26, 0.24, 'sine', 0.03); break;
      case 'bite': this.noise({ type: 'lowpass', f0: 2200 * v, f1: 300, dur: 0.08, gain: 0.34 }); this.tone({ type: 'square', f0: 190 * v, f1: 90, dur: 0.09, gain: 0.12 }); break;
      case 'roar': this.tone({ type: 'sawtooth', f0: 210, f1: 62, dur: 0.95, gain: 0.26 }); this.tone({ type: 'sawtooth', f0: 153, f1: 47, dur: 1, gain: 0.2 }); this.noise({ type: 'lowpass', f0: 1500, f1: 240, dur: 0.9, gain: 0.34 }); break;
      case 'ray': this.tone({ type: 'square', f0: 1700 * v, f1: 320, dur: 0.16, gain: 0.07 }); this.tone({ f0: 2400 * v, f1: 700, dur: 0.12, gain: 0.08 }); break;
      case 'jet': this.noise({ type: 'lowpass', f0: 700, f1: 2600, dur: 0.6, gain: 0.42 }); this.tone({ f0: 90, f1: 240, dur: 0.5, gain: 0.3 }); break;
      case 'well': this.tone({ f0: 320, f1: 48, dur: 1.1, gain: 0.34 }); this.tone({ type: 'triangle', f0: 640, f1: 70, dur: 1.2, gain: 0.12 }); this.noise({ f0: 2400, f1: 200, q: 2, dur: 0.9, gain: 0.14 }); break;
      case 'card': this.noise({ f0: 3600 * v, f1: 1500, q: 2.4, dur: 0.07, gain: 0.16 }); this.tone({ type: 'triangle', f0: 1480 * v, f1: 1980, dur: 0.05, gain: 0.06 }); break;
      case 'vanish': this.noise({ type: 'lowpass', f0: 2600, f1: 240, dur: 0.34, gain: 0.34 }); this.arp([1760, 1318, 988], 0.035, 0.14, 'sine', 0.12); this.arp([988, 1318, 1760, 2349], 0.04, 0.2, 'sine', 0.13, 0.26); break;
      case 'abracadabra': this.arp([523, 659, 784, 1046, 1318, 1568, 2093], 0.05, 0.34, 'triangle', 0.14); this.arp([2637, 3136, 2637, 3520], 0.07, 0.2, 'sine', 0.06, 0.34); this.noise({ type: 'highpass', f0: 3800, f1: 8000, dur: 0.6, gain: 0.09 }); break;
      case 'charge': this.tone({ type: 'triangle', f0: 180, f1: 1500, dur: 1.6, gain: 0.12 }); this.tone({ f0: 186, f1: 1560, dur: 1.6, gain: 0.12 }); break;
      case 'warp': this.arp([1568, 1175, 1760, 2349], 0.04, 0.22, 'sine', 0.14); this.noise({ f0: 5200, f1: 500, q: 2, dur: 0.36, gain: 0.18 }); break;
      case 'squirt': this.noise({ f0: 1500 * v, f1: 3600, q: 1.6, dur: 0.24, gain: 0.2 }); this.tone({ f0: 260 * v, f1: 620, dur: 0.12, gain: 0.08 }); this.noise({ type: 'lowpass', f0: 1800, f1: 500, dur: 0.2, gain: 0.12, at: 0.16 }); break;
      case 'bubble': this.tone({ f0: 160, f1: 560, dur: 0.5, gain: 0.22 }); for (let i = 0; i < 6; i++) this.tone({ f0: 420 + i * 120, f1: 820 + i * 160, dur: 0.07, gain: 0.08, at: 0.1 + i * 0.07 }); break;
      case 'burst': this.tone({ f0: 900, f1: 180, dur: 0.09, gain: 0.3 }); this.noise({ type: 'highpass', f0: 2400, dur: 0.1, gain: 0.26 }); this.noise({ type: 'lowpass', f0: 1600, f1: 300, dur: 0.4, gain: 0.22, at: 0.05 }); break;
      case 'blast': this.tone({ f0: 190 * v, f1: 52, dur: 0.18, gain: 0.34 }); this.noise({ type: 'lowpass', f0: 3400, f1: 260, dur: 0.2, gain: 0.3 }); break;
      case 'rocket': this.tone({ f0: 700 * v, f1: 2300, dur: 0.46, gain: 0.05 }); this.noise({ f0: 1200 * v, f1: 4200, q: 0.8, dur: 0.4, gain: 0.16 }); break;
      case 'firework': this.tone({ f0: 150 * v, f1: 40, dur: 0.26, gain: 0.34 }); this.noise({ type: 'lowpass', f0: 2600, f1: 220, dur: 0.24, gain: 0.22 }); for (let i = 0; i < 7; i++) this.noise({ type: 'highpass', f0: 4200 + Math.random() * 3000, dur: 0.03, gain: 0.1, at: 0.12 + i * 0.045 + Math.random() * 0.03 }); break;
      case 'broadside': for (let i = 0; i < 4; i++) { this.tone({ f0: 150 - i * 8, f1: 38, dur: 0.24, gain: 0.32, at: 0.08 + i * 0.09 }); this.noise({ type: 'lowpass', f0: 1500, f1: 180, dur: 0.16, gain: 0.18, at: 0.08 + i * 0.09 }); } break;
      case 'buy': this.arp([988, 1318, 1568, 2093], 0.07, 0.22, 'sine', 0.17); break;
    }
  }

  startBeat(): void {
    if (this.beatOn) return;
    this.beatOn = true;
    this.step = 0;
    this.nextStep = 0;
  }
  stopBeat(): void { this.beatOn = false; }

  /**
   * Call every frame. `intensity` runs 0 to 1 as the boss closes in or weakens: it raises
   * the tempo, then brings in hats, a busier bass and finally the lead.
   */
  update(playing: boolean, intensity: number): void {
    if (!this.ctx || !this.beatOn || !playing || this.ctx.state !== 'running') return;
    this.intensity += (intensity - this.intensity) * 0.02;
    const now = this.ctx.currentTime;
    if (this.nextStep < now - 0.2) this.nextStep = now + 0.05;
    while (this.nextStep < now + 0.12) {
      this.beat(this.step, this.nextStep, this.intensity);
      this.step = (this.step + 1) % 64;
      this.nextStep += 60 / (116 + this.intensity * 32) / 4;
    }
  }
  private beat(step: number, t: number, power: number): void {
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const root = [55, 55, 65.4, 49][bar];
    if (s % 4 === 0) this.tone({ f0: 150, f1: 42, dur: 0.17, gain: 0.55 }, this.music, t);
    if (s === 4 || s === 12) this.noise({ f0: 1900, q: 0.7, dur: 0.12, gain: 0.26 }, this.music, t);
    const busy = power > 0.45;
    if (busy ? s % 2 === 0 : s === 0 || s === 3 || s === 6 || s === 10) {
      this.tone({ type: 'sawtooth', f0: root * (s % 8 === 6 ? 2 : 1), dur: 0.15, gain: 0.17 }, this.music, t);
    }
    if (power > 0.2 && s % 2 === 1) this.noise({ type: 'highpass', f0: 7500, dur: 0.04, gain: 0.1 }, this.music, t);
    if (power > 0.6) {
      const f0 = root * [8, 9.5, 12, 9.5, 8, 14.25, 12, 9.5][s % 8];
      this.tone({ type: 'square', f0, dur: 0.09, gain: 0.045 }, this.music, t);
    }
  }
}
