import type { FormId, WorldId } from '../core/forms';
import { FORMS } from '../core/forms';

export interface AudioFrame { form: FormId; world: WorldId; above: boolean; speed: number; stride: number; depth: number; hidden: boolean; /** 0..1 nearness of breaking surf. */ shore: number; /** 0..1 how hard wings are working. */ wings: number; /** Mid-trick rotation speed. */ whirl: number }
interface Bed { noise: [freq: number, q: number, gain: number]; drone: [f: number[], gain: number, cut: number, type: OscillatorType] }
const BEDS: Record<WorldId, Bed> = {
  star:   { noise: [95, 0.6, 0.85],  drone: [[32.7, 49, 65.4, 98.6], 0.20, 210, 'sawtooth'] },
  planet: { noise: [420, 0.4, 0.05], drone: [[55, 82.4, 110, 164.8], 0.17, 900, 'sine'] },
  ocean:  { noise: [340, 0.5, 0.26], drone: [[73.4, 110, 146.8, 220], 0.05, 520, 'triangle'] },
  micro:  { noise: [1500, 0.7, 0.03], drone: [[146.8, 220, 293.7, 440], 0.055, 1500, 'sine'] },
  atom:   { noise: [4200, 1.2, 0.018], drone: [[110, 220.6, 331, 554.4], 0.085, 2600, 'sine'] },
  savanna:    { noise: [620, 0.35, 0.10], drone: [[65.4, 98, 130.8, 196], 0.045, 620, 'triangle'] },
  cretaceous: { noise: [210, 0.45, 0.24], drone: [[43.7, 65.4, 87.3, 130.8], 0.075, 420, 'sawtooth'] },
};
export type EraVoice = 'roar' | 'sonar' | 'thud' | 'step' | 'bite' | 'pack' | 'growl' | 'dash' | 'splash' | 'spent' | 'eat' | 'swoop';
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], hz = (b: number, s: number) => b * Math.pow(2, s / 12), rand = (a: number, b: number) => a + Math.random() * (b - a);

/** All sound is synthesised, and silent until the first gesture. The sea is one low-pass filter: leave the water and it opens. */
export class AudioEngine {
  ctx: AudioContext | null = null; muted = false; private master!: GainNode; private sea!: BiquadFilterNode; private dry!: GainNode; private verb!: ConvolverNode; private buf!: AudioBuffer; private nf!: BiquadFilterNode; private ng!: GainNode; private wind!: GainNode; private osc: OscillatorNode[] = []; private df!: BiquadFilterNode; private dg!: GainNode; private world: WorldId | '' = ''; private next = 0; private song = 3; private stride = 0; private above = false; private gull = 2; private flutter = 0;
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const c = (this.ctx = new AudioContext()); void c.resume(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -15; comp.ratio.value = 5; comp.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0; this.master.gain.setTargetAtTime(this.muted ? 0 : 0.75, c.currentTime, 0.5); this.master.connect(comp); this.sea = c.createBiquadFilter(); this.sea.type = 'lowpass'; this.sea.frequency.value = 900; this.sea.Q.value = 0.4; this.sea.connect(this.master); this.dry = c.createGain(); this.dry.connect(this.master);
      this.verb = c.createConvolver(); const L = c.sampleRate * 4, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3); } this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.42; this.verb.connect(vg); vg.connect(this.master);
      this.buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); const d = this.buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.94 * b + 0.06 * w; d[i] = w * 0.4 + b * 2.2; }
      const loop = (rate: number) => { const s = c.createBufferSource(); s.buffer = this.buf; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
      this.nf = c.createBiquadFilter(); this.nf.type = 'bandpass'; this.ng = c.createGain(); this.ng.gain.value = 0; loop(0.8).connect(this.nf); this.nf.connect(this.ng); this.ng.connect(this.sea);
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900; wf.Q.value = 0.4; this.wind = c.createGain(); this.wind.gain.value = 0; loop(1.1).connect(wf); wf.connect(this.wind); this.wind.connect(this.dry);
      this.df = c.createBiquadFilter(); this.df.type = 'lowpass'; this.dg = c.createGain(); this.dg.gain.value = 0; this.df.connect(this.dg); this.dg.connect(this.master); this.dg.connect(this.verb); for (let i = 0; i < 4; i++) { const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); g.gain.value = 0.32; l.frequency.value = 0.05 + i * 0.037; lg.gain.value = 0.14; l.connect(lg); lg.connect(g.gain); o.detune.value = (i - 1.5) * 5; o.connect(g); g.connect(this.df); o.start(); l.start(); this.osc.push(o); }
    } catch { this.ctx = null; }
  }
  setMuted(m: boolean) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.75, this.ctx.currentTime, 0.06); }

  private tone(f0: number, f1: number, len: number, g: number, o: { type?: OscillatorType; at?: number; wet?: number; dry?: boolean; atk?: number; vib?: number; cut?: number } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), e = c.createGain(), a = o.atk ?? 0.008; s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(12, f1), t + len); if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.2; lg.gain.value = f0 * o.vib; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + len); }
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + len); let n: AudioNode = s; if (o.cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cut; f.Q.value = 3; s.connect(f); n = f; } n.connect(e); e.connect(o.dry ? this.dry : this.sea); if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; e.connect(w); w.connect(this.verb); } s.start(t); s.stop(t + len + 0.05);
  }
  private hiss(f0: number, f1: number, len: number, g: number, o: { at?: number; q?: number; type?: BiquadFilterType; dry?: boolean; atk?: number } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain(); s.buffer = this.buf; s.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + (o.atk ?? 0.008)); e.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(e); e.connect(o.dry ? this.dry : this.sea); s.start(t, Math.random() * 3); s.stop(t + len + 0.05);
  }
  private bell(f: number, g: number, at = 0) { this.tone(f, f, 1.9, g, { at, wet: 0.9, dry: true, atk: 0.003 }); this.tone(f * 2.76, f * 2.75, 0.6, g * 0.3, { at, wet: 0.6, dry: true, atk: 0.002 }); }
  private whale(g: number) { const b = rand(95, 150); [[b, b * 2.1, 1.7, 0], [b * 2.1, b * 1.35, 1.5, 1.5], [b * 3.2, b * 1.7, 2.0, 2.9], [b * 0.9, b * 0.6, 2.2, 4.6]].forEach(([a, z, l, at]) => { this.tone(a, z, l, g, { at, type: 'sawtooth', atk: 0.35, vib: 0.018, cut: 760, wet: 1.3 }); this.tone(a * 2, z * 2.02, l, g * 0.3, { at, atk: 0.4, vib: 0.02, wet: 1.2 }); }); }
  private clicks(n: number, g: number) { for (let i = 0; i < n; i++) this.hiss(3600, 3200, 0.012, g, { at: i * i * 0.0016 + i * 0.017, q: 4, dry: true }); }
  private whistle(g: number) { const f = rand(1500, 2600); this.tone(f, f * rand(1.4, 2), 0.24, g, { wet: 0.7, dry: true, atk: 0.04 }); this.tone(f * 1.7, f * rand(0.8, 1.2), 0.3, g, { at: 0.22, wet: 0.7, dry: true, atk: 0.04 }); }

  /** Pulsed calls that bend upward at the end: a pod talking. */
  private orca(g: number, at = 0) { for (let k = 0; k < 2; k++) { const b = rand(480, 760), t = at + k * rand(0.5, 0.75); this.tone(b, b * 1.25, 0.34, g, { at: t, type: 'sawtooth', cut: 3400, atk: 0.03, vib: 0.05, wet: 1.1 }); this.tone(b * 1.25, b * 2.5, 0.22, g * 0.9, { at: t + 0.31, type: 'sawtooth', cut: 4600, atk: 0.02, wet: 1.2 }); this.tone(b * 5.1, b * 6.6, 0.42, g * 0.22, { at: t + 0.05, atk: 0.05, wet: 1, dry: true }); } }
  private gulls(g: number) { const b = rand(900, 1250), n = 2 + ((Math.random() * 4) | 0); for (let i = 0; i < n; i++) this.tone(b * 1.5, b * 0.86, 0.24, g * (1 - i * 0.13), { at: i * 0.27, type: 'triangle', atk: 0.03, vib: 0.02, wet: 0.45, dry: true }); }

  /** Air tearing past a spinning body, then a bright note that climbs with every trick in the leap. */
  trick(n: number) { this.hiss(420, 2600, 0.26, 0.5, { atk: 0.10, q: 1.1, dry: true }); this.hiss(2600, 500, 0.34, 0.34, { at: 0.24, atk: 0.04, q: 1.1, dry: true }); const k = PENTA[Math.min(10, 2 + n * 2)]; [0, 4, 7].forEach((s, i) => this.bell(hz(523, k + s), 0.06, 0.05 + i * 0.055)); }
  /** A clean landing after tricks. */
  flourish(n: number) { for (let i = 0; i < 3 + Math.min(4, n); i++) this.bell(hz(392, PENTA[Math.min(10, i * 2)]), 0.07, 0.12 + i * 0.07); }

  frame(dt: number, f: AudioFrame) {
    const c = this.ctx; if (!c) return; if (f.hidden) { if (c.state === 'running') void c.suspend(); return; } if (c.state === 'suspended') void c.resume(); const t = c.currentTime;
    if (f.world !== this.world) { this.world = f.world; const b = BEDS[f.world]; this.nf.frequency.setTargetAtTime(b.noise[0], t, 0.4); this.nf.Q.setTargetAtTime(b.noise[1], t, 0.4); this.dg.gain.setTargetAtTime(b.drone[1], t, 0.7); this.df.frequency.setTargetAtTime(b.drone[2], t, 0.5); this.osc.forEach((o, i) => { o.type = b.drone[3]; o.frequency.setTargetAtTime(b.drone[0][i], t, 0.35); }); this.next = 1; }
    const wild = f.world === 'savanna' || f.world === 'cretaceous', sea = f.world === 'ocean' || f.world === 'cretaceous', b = BEDS[f.world]; this.ng.gain.setTargetAtTime(b.noise[2] * (sea ? 0.6 + f.speed * 1.5 : 1), t, 0.15);
    this.sea.frequency.setTargetAtTime(!sea || f.above ? 17000 : Math.max(420, 1150 - f.depth * 16), t, f.above && !this.above ? 0.012 : 0.05); this.wind.gain.setTargetAtTime(sea && f.above ? 0.16 + 0.22 * f.shore * (0.7 + 0.3 * Math.sin(t * 0.8)) + 0.24 * f.speed * (f.form === 'bird' ? 1 : 0.4) + 0.3 * f.whirl : 0, t, f.above ? 0.03 : 0.12); if (wild && f.above) this.wind.gain.setTargetAtTime(0.07 + 0.26 * f.speed * (f.wings > 0 ? 1 : 0.35), t, 0.1); this.above = f.above;
    if (f.form === 'crab') { this.stride += f.stride * dt; if (this.stride > 1) { this.stride -= 1; this.hiss(rand(2200, 4200), 1600, 0.022, 0.32, { q: 3, dry: true }); } }
    if (f.world === 'ocean' && f.above) { this.gull -= dt; if (this.gull < 0) { this.gull = rand(3.5, 9); this.gulls(f.form === 'bird' ? 0.05 : 0.022 + 0.02 * f.shore); } }
    if (f.wings > 0.05) { this.flutter -= dt * (f.form === 'bird' || f.form === 'pteranodon' ? 1.5 + f.wings * 2.4 : f.form === 'dragonfly' ? 26 : 9); if (this.flutter < 0) { this.flutter = 1; if (f.form === 'bird' || f.form === 'pteranodon') this.hiss(300, 900, 0.22, 0.22 * f.wings, { atk: 0.07, q: 0.7, dry: true }); else this.hiss(rand(1500, 2300), 1100, 0.045, 0.07, { atk: 0.012, q: 1.5, dry: true }); } }
    this.next -= dt; if (f.world === 'ocean') { this.song -= dt; if (this.song < 0) { this.song = rand(13, 24); this.whale(f.form === 'whale' ? 0.10 : 0.028); } }
    if (this.next > 0) return; this.next = 1;
    if (f.world === 'star') { this.next = rand(1.6, 4); this.hiss(160, 60, 1.8, 0.4, { type: 'lowpass', atk: 0.6 }); } else if (f.world === 'planet') { this.next = rand(2.5, 5); this.bell(hz(220, PENTA[(Math.random() * 7) | 0]), 0.035); }
    else if (f.world === 'micro') { this.next = rand(0.22, 0.8); this.bell(hz(587, PENTA[(Math.random() * 11) | 0]), rand(0.012, 0.045)); } else if (f.world === 'atom') { this.next = rand(0.5, 1.2); const k = PENTA[(Math.random() * 8) | 0]; [0, 7, 16].forEach((s, i) => this.tone(hz(440, k + s), hz(440, k + s) * 1.003, 2.4, 0.016, { at: i * 0.05, atk: 0.5, wet: 1, dry: true })); }
    else if (f.world === 'savanna') { this.next = rand(0.25, 1.1); const k = rand(3400, 4600); for (let i = 0; i < 4; i++) this.tone(k, k * 0.985, 0.03, 0.010, { at: i * 0.05, dry: true, wet: 0.3 }); if (Math.random() < 0.10) this.tone(rand(520, 700), rand(760, 980), 0.5, 0.018, { atk: 0.12, wet: 1.2, dry: true }); }
    else if (f.world === 'cretaceous') { this.next = rand(0.8, 3.2); if (Math.random() < 0.18) this.tone(rand(90, 150), rand(60, 90), 1.6, 0.05, { type: 'sawtooth', cut: 420, atk: 0.4, vib: 0.03, wet: 1.4 }); else { const k = rand(900, 2100); this.tone(k, k * rand(1.1, 1.5), 0.12, 0.014, { atk: 0.03, wet: 1, dry: true }); } if (Math.random() < 0.12) this.hiss(90, 45, 2.6, 0.35, { type: 'lowpass', atk: 0.9 }); }
    else if (f.form === 'orca') { this.next = rand(4, 9); if (Math.random() < 0.5) this.clicks(12, 0.09); else this.orca(0.03); } else if (f.form === 'dolphin') { this.next = rand(3, 8); if (Math.random() < 0.5) this.clicks(9, 0.07); else this.whistle(0.022); } else if (f.above) this.next = 1; else { this.next = rand(0.5, 2.4); const g = rand(320, 900); this.tone(g, g * 1.7, 0.07, 0.05); }
  }

  ability(form: FormId) {
    switch (form) {
      case 'star': this.hiss(60, 1900, 1.0, 1.1, { type: 'lowpass', atk: 0.3 }); this.hiss(1900, 70, 3.2, 0.9, { type: 'lowpass', at: 0.9 }); this.tone(70, 26, 3, 0.6, { type: 'sawtooth', cut: 240, dry: true }); break;
      case 'planet': [55, 82.4, 110, 165].forEach((f, i) => this.tone(f, f * 1.5, 3.4, 0.17, { at: i * 0.14, atk: 0.7, wet: 1, dry: true })); this.hiss(200, 1400, 2.6, 0.26, { atk: 1.1 }); break;
      case 'whale': this.whale(0.26); this.tone(52, 38, 3, 0.5, { atk: 0.4, dry: true }); break;
      case 'dolphin': this.clicks(22, 0.30); this.tone(2100, 5200, 0.2, 0.07, { at: 0.06, wet: 1, dry: true, atk: 0.03 }); [0.42, 0.7, 0.98].forEach((at, i) => this.tone(3400, 3300, 0.12, 0.05 / (i + 1), { at, wet: 1, dry: true })); break;
      case 'crab': this.hiss(5200, 900, 0.05, 1.2, { q: 0.6, dry: true }); this.tone(240, 58, 0.17, 0.7, { dry: true }); for (let i = 0; i < 14; i++) { const f = rand(420, 1700); this.tone(f, f * 1.8, 0.06, 0.11, { at: 0.06 + Math.random() * 0.8, dry: true }); } break;
      case 'manta': this.hiss(220, 1500, 1.2, 0.6, { atk: 0.4 }); this.tone(98, 196, 1.1, 0.22, { atk: 0.3, wet: 1 }); break;
      case 'turtle': this.hiss(900, 180, 0.9, 0.6); this.tone(130, 98, 0.6, 0.32, { type: 'triangle', wet: 0.6 }); break;
      case 'fish': for (let i = 0; i < 16; i++) this.hiss(rand(900, 3600), 600, 0.07, 0.3, { at: Math.random() * 0.4, q: 2, dry: true }); break;
      case 'orca': this.clicks(26, 0.36); this.orca(0.16, 0.18); this.orca(0.06, 1.5); this.tone(120, 90, 0.9, 0.2, { wet: 0.8 }); break;
      case 'shark': this.hiss(240, 1100, 0.32, 0.9, { atk: 0.05, q: 0.5 }); this.hiss(1100, 160, 1.1, 0.55, { at: 0.28, q: 0.5 }); this.tone(74, 38, 0.9, 0.75, { dry: true, atk: 0.02 }); break;
      case 'bird': for (let i = 0; i < 3; i++) this.hiss(320, 1300, 0.20, 0.5, { at: i * 0.17, atk: 0.06, q: 0.6, dry: true }); this.gulls(0.07); break;
      case 'butterfly': [0, 4, 7, 11, 14, 19].forEach((s, i) => this.bell(hz(784, s), 0.035, i * 0.05)); this.hiss(3000, 7000, 0.5, 0.06, { atk: 0.2, dry: true }); break;
      case 'dragonfly': this.tone(170, 260, 0.35, 0.10, { type: 'sawtooth', cut: 1500, dry: true, atk: 0.03 }); [12, 16, 21].forEach((s, i) => this.bell(hz(659, s), 0.03, i * 0.04)); break;
      case 'octopus': this.tone(210, 62, 0.42, 0.55, { type: 'triangle', cut: 700, dry: true, atk: 0.01 }); this.hiss(700, 130, 1.5, 0.75, { type: 'lowpass', atk: 0.03 }); for (let i = 0; i < 10; i++) { const f = rand(130, 360); this.tone(f, f * 1.7, 0.1, 0.13, { at: 0.08 + Math.random() * 0.7, dry: true }); } break;
      case 'squid': [0, 5, 9, 14, 17, 21].forEach((s, i) => this.tone(hz(620, s), hz(620, s + 3), 0.22, 0.05, { at: i * 0.045, atk: 0.02, wet: 0.9, dry: true })); this.hiss(500, 2600, 0.3, 0.3, { atk: 0.08 }); break;
      case 'giant-squid': this.tone(58, 29, 1.6, 0.9, { dry: true, atk: 0.02 }); this.hiss(110, 1500, 0.5, 1.1, { type: 'lowpass', atk: 0.12, dry: true }); this.hiss(1500, 80, 2.0, 0.8, { type: 'lowpass', at: 0.4 }); this.tone(196, 98, 1.8, 0.10, { atk: 0.3, vib: 0.03, wet: 1.4, dry: true }); break;
      case 'custom': this.hiss(420, 2600, 0.4, 0.5, { atk: 0.05, q: 0.9, dry: true }); [0, 7, 12].forEach((s, i) => this.bell(hz(392, s), 0.05, i * 0.05)); break;
      case 'micro': PENTA.slice(0, 7).forEach((s, i) => this.bell(hz(440, s), 0.075, i * 0.075)); break;
      case 'atom': [0, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(hz(220, s), hz(220, s) * 1.004, 3.4, 0.075, { at: i * 0.045, atk: 0.05, wet: 1.2, dry: true })); this.tone(55, 55, 2.4, 0.3, { atk: 0.02, dry: true }); break;
    }
  }
  /** Water torn open and let go: a rising rip, a thump under it, and a colour of its own for each kind of body. */
  dash(form: FormId) {
    const m = FORMS[form].metres, big = Math.max(0.6, Math.min(2.2, Math.pow(m / 2.5, 0.3))), air = form === 'bird' || form === 'butterfly' || form === 'dragonfly';
    this.hiss(380 / big, 3400 / big, 0.17 * big, 0.62, { atk: 0.03, q: 0.9, dry: true }); this.hiss(2600 / big, 260 / big, 0.42 * big, 0.42, { at: 0.13 * big, atk: 0.02, q: 0.7, dry: true }); if (air) return;
    this.tone(170 / big, 46 / big, 0.26 * big, 0.55, { dry: true, atk: 0.006 }); this.tone(330 / big, 760 / big, 0.2, 0.09, { type: 'triangle', atk: 0.02, wet: 0.5, dry: true });
    if (form === 'crab') for (let i = 0; i < 7; i++) this.hiss(rand(2400, 4600), 1500, 0.02, 0.4, { at: i * 0.032, q: 3, dry: true });
    else if (form === 'octopus' || form === 'squid' || form === 'giant-squid') for (let i = 0; i < 5; i++) { const f = rand(180, 420) / big; this.tone(f, f * 2.1, 0.09, 0.14, { at: 0.05 + i * 0.05, dry: true }); }
  }
  /** Jaws, or a whip of arms: a snap with a rush of water behind it. */
  bite(form: FormId) { const big = form === 'shark' ? 1 : 1.5; this.hiss(700 / big, 2800 / big, 0.12, 0.7, { atk: 0.02, q: 0.8, dry: true }); this.tone(190 / big, 52 / big, 0.16, 0.6, { at: 0.07, dry: true, atk: 0.004 }); this.hiss(3800, 900, 0.045, 0.7, { at: 0.09, q: 1.2, dry: true }); }
  /** Teeth meeting: a crunch, a gulp and a stream of bubbles. */
  crunch(size: number) { const b = Math.max(0.7, Math.min(2, Math.sqrt(size + 0.4))); for (let i = 0; i < 4; i++) this.hiss(rand(2200, 3600) / b, 700 / b, 0.035, 0.5, { at: 0.03 + i * 0.045, q: 1.6, dry: true }); this.tone(150 / b, 58 / b, 0.18, 0.55, { at: 0.02, atk: 0.004, dry: true }); this.tone(240 / b, 90 / b, 0.16, 0.3, { at: 0.26, type: 'triangle', atk: 0.02, dry: true }); for (let i = 0; i < 8; i++) { const f = rand(300, 900); this.tone(f, f * 1.7, 0.07, 0.10, { at: 0.12 + i * 0.05, dry: true }); } }
  /** Something heavy arriving. `near` is 0..1. */
  thud(size: number, near = 1) { const b = Math.max(0.7, Math.min(2.4, Math.sqrt(size / 2.5))); this.tone(120 / b, 30, 0.5, 0.95 * near, { dry: true, atk: 0.004 }); this.hiss(900 / b, 120, 0.4, 0.8 * near, { type: 'lowpass', dry: true }); for (let i = 0; i < 7; i++) { const f = rand(180, 620); this.tone(f, f * 1.7, 0.08, 0.12 * near, { at: 0.08 + Math.random() * 0.5, dry: true }); } }
  /** The whole pod calling at once: overlapping, urgent and rising. */
  alarm(first: boolean, near = 1) { const g = (first ? 0.17 : 0.08) * near; this.clicks(first ? 20 : 10, 0.3 * near); for (let i = 0; i < (first ? 3 : 1); i++) this.orca(g * (1 - i * 0.2), 0.05 + i * 0.32); if (first) this.tone(92, 150, 1.1, 0.3 * near, { type: 'sawtooth', cut: 420, atk: 0.08, wet: 0.9 }); }
  /** Voices, feet and jaws of the land eras. `near` is 0..1. */
  era(kind: EraVoice, species: string, size: number, near = 1) {
    const b = Math.max(0.5, Math.min(2.6, Math.pow(size / 2.5, 0.55))), g = near; if (g < 0.03) return; switch (kind) {
      case 'roar': if (size > 6) { this.tone(74, 31, 2.7, 0.95 * g, { type: 'sawtooth', cut: 340, atk: 0.12, vib: 0.05, wet: 1.2, dry: true }); this.tone(148, 52, 2.3, 0.4 * g, { type: 'square', cut: 520, atk: 0.09, vib: 0.08, wet: 1, dry: true }); this.hiss(1500, 170, 2.4, 0.75 * g, { atk: 0.1, q: 0.6, dry: true }); this.tone(27, 24, 3, 0.8 * g, { atk: 0.2, dry: true }); }
        else for (let i = 0; i < 4; i++) { const at = [0, 0.95, 1.65, 2.2][i], k = [1, 0.75, 0.5, 0.32][i] * g; this.tone(165 / b, 72 / b, i ? 0.5 : 1.0, 0.75 * k, { at, type: 'sawtooth', cut: 620, atk: 0.09, vib: 0.05, wet: 1.1, dry: true }); this.hiss(900, 240, i ? 0.45 : 0.95, 0.6 * k, { at, atk: 0.08, q: 0.7, dry: true }); } break;
      case 'sonar': for (let i = 0; i < 9; i++) this.tone(7600, 2900, 0.035, 0.11 * g, { at: i * i * 0.004 + i * 0.026, atk: 0.002, wet: 0.5, dry: true }); [0.34, 0.6, 0.92].forEach((at, i) => this.tone(4300, 3300, 0.12, (0.05 * g) / (i + 1), { at, wet: 1.3, dry: true })); break;
      case 'pack': for (let i = 0; i < 3; i++) this.tone(760 + i * 90, 1500 + i * 60, 0.13, 0.17 * g, { at: i * 0.16, type: 'sawtooth', cut: 3000, atk: 0.012, vib: 0.05, wet: 0.7, dry: true }); break;
      case 'growl': this.tone(62 / Math.sqrt(b), 40, 1.1, 0.6 * g, { type: 'sawtooth', cut: 300, atk: 0.08, vib: 0.06, wet: 0.6, dry: true }); break;
      case 'step': if (size > 6) { this.tone(58, 27, 0.34, 0.85 * g, { atk: 0.005, dry: true }); this.hiss(520, 110, 0.26, 0.5 * g, { type: 'lowpass', dry: true }); } else this.hiss(1500 / b, 520 / b, 0.05, 0.10 * g, { q: 0.8, dry: true }); break;
      case 'bite': if (size > 6) this.tone(120, 40, 0.24, 0.8 * g, { at: 0.12, atk: 0.004, dry: true }); this.hiss(700 / b, 2400 / b, 0.15, 0.55 * g, { atk: 0.03, q: 0.8, dry: true }); this.hiss(3000 / b, 700, 0.05, 0.6 * g, { at: 0.13, q: 1.2, dry: true }); break;
      case 'eat': this.tone(2600, 5200, 0.07, 0.10 * g, { atk: 0.004, wet: 0.5, dry: true }); this.bell(1318, 0.05 * g, 0.04); break;
      case 'swoop': this.hiss(260, 1900, 0.6, 0.55 * g, { atk: 0.25, q: 0.7, dry: true }); this.hiss(1900, 380, 0.9, 0.4 * g, { at: 0.5, q: 0.7, dry: true }); break;
      case 'dash': this.hiss(420 / b, 2200 / b, 0.22, 0.4 * g, { atk: 0.04, q: 0.8, dry: true }); if (species !== 'bat' && species !== 'pteranodon') this.tone(130 / b, 48, 0.2, 0.4 * g, { atk: 0.006, dry: true }); break;
      case 'splash': this.splash(8 * g, false, size); break; case 'spent': this.spent(); break; case 'thud': this.thud(size, g); break;
    }
  }
  /** Not recharged yet. */
  spent() { this.tone(150, 118, 0.09, 0.10, { type: 'triangle', dry: true }); }
  splash(v: number, out: boolean, size: number) { const g = Math.min(1, 0.25 + v / 16); this.hiss(out ? 900 : 3200, out ? 5200 : 240, 0.5 + size * 0.03, g, { dry: true, q: 0.4 }); this.hiss(4200, 1800, 1.2, g * 0.4, { at: 0.06, dry: true, q: 0.5 }); this.tone(150 / Math.sqrt(size), 42, 0.45, g * (out ? 0.25 : 0.7), { dry: true }); if (!out) for (let i = 0; i < 9; i++) { const f = rand(260, 900); this.tone(f, f * 1.6, 0.08, 0.12, { at: 0.12 + Math.random() * 0.8 }); } }
  /** Pitch bends toward the size you are heading for. */
  shift(inward: boolean, long = 1.6) { this.hiss(inward ? 220 : 2600, inward ? 3600 : 160, long, 0.5, { atk: long * 0.4, q: 0.7, dry: true }); this.tone(inward ? 110 : 660, inward ? 880 : 82, long, 0.10, { atk: long * 0.4, wet: 1, dry: true }); }
  become(form: FormId) { const s = Math.max(-14, Math.min(20, 8 - Math.log2(FORMS[form].metres) * 3)); [0, 4, 7, 12].forEach((k, i) => this.bell(hz(262, s + k), 0.085, i * 0.065)); this.hiss(500, 2400, 0.7, 0.3, { atk: 0.3 }); }
  chime(n: number) { this.bell(hz(523, PENTA[Math.min(10, n)]), 0.075); }
  cosmic() { [0, 4, 7, 12, 16, 19, 24, 28].forEach((k, i) => this.bell(hz(196, k), 0.12, i * 0.09)); }
}
