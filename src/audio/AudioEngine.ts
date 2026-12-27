import type { FormId, WorldId } from '../core/forms';
import { FORMS } from '../core/forms';

export interface AudioFrame { form: FormId; world: WorldId; above: boolean; speed: number; stride: number; depth: number; hidden: boolean }
interface Bed { noise: [freq: number, q: number, gain: number]; drone: [f: number[], gain: number, cut: number, type: OscillatorType] }
const BEDS: Record<WorldId, Bed> = {
  star:   { noise: [95, 0.6, 0.85],  drone: [[32.7, 49, 65.4, 98.6], 0.20, 210, 'sawtooth'] },
  planet: { noise: [420, 0.4, 0.05], drone: [[55, 82.4, 110, 164.8], 0.17, 900, 'sine'] },
  ocean:  { noise: [340, 0.5, 0.26], drone: [[73.4, 110, 146.8, 220], 0.05, 520, 'triangle'] },
  micro:  { noise: [1500, 0.7, 0.03], drone: [[146.8, 220, 293.7, 440], 0.055, 1500, 'sine'] },
  atom:   { noise: [4200, 1.2, 0.018], drone: [[110, 220.6, 331, 554.4], 0.085, 2600, 'sine'] },
};
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], hz = (b: number, s: number) => b * Math.pow(2, s / 12), rand = (a: number, b: number) => a + Math.random() * (b - a);

/** All sound is synthesised, and silent until the first gesture. The sea is one low-pass filter: leave the water and it opens. */
export class AudioEngine {
  ctx: AudioContext | null = null; muted = false; private master!: GainNode; private sea!: BiquadFilterNode; private dry!: GainNode; private verb!: ConvolverNode; private buf!: AudioBuffer; private nf!: BiquadFilterNode; private ng!: GainNode; private wind!: GainNode; private osc: OscillatorNode[] = []; private df!: BiquadFilterNode; private dg!: GainNode; private world: WorldId | '' = ''; private next = 0; private song = 3; private stride = 0; private above = false;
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

  frame(dt: number, f: AudioFrame) {
    const c = this.ctx; if (!c) return; if (f.hidden) { if (c.state === 'running') void c.suspend(); return; } if (c.state === 'suspended') void c.resume(); const t = c.currentTime;
    if (f.world !== this.world) { this.world = f.world; const b = BEDS[f.world]; this.nf.frequency.setTargetAtTime(b.noise[0], t, 0.4); this.nf.Q.setTargetAtTime(b.noise[1], t, 0.4); this.dg.gain.setTargetAtTime(b.drone[1], t, 0.7); this.df.frequency.setTargetAtTime(b.drone[2], t, 0.5); this.osc.forEach((o, i) => { o.type = b.drone[3]; o.frequency.setTargetAtTime(b.drone[0][i], t, 0.35); }); this.next = 1; }
    const sea = f.world === 'ocean', b = BEDS[f.world]; this.ng.gain.setTargetAtTime(b.noise[2] * (sea ? 0.6 + f.speed * 1.5 : 1), t, 0.15);
    this.sea.frequency.setTargetAtTime(!sea || f.above ? 17000 : Math.max(420, 1150 - f.depth * 16), t, f.above && !this.above ? 0.012 : 0.05); this.wind.gain.setTargetAtTime(sea && f.above ? 0.34 : 0, t, f.above ? 0.03 : 0.12); this.above = f.above;
    if (f.form === 'crab') { this.stride += f.stride * dt; if (this.stride > 1) { this.stride -= 1; this.hiss(rand(2200, 4200), 1600, 0.022, 0.32, { q: 3, dry: true }); } }
    this.next -= dt; if (sea) { this.song -= dt; if (this.song < 0) { this.song = rand(13, 24); this.whale(f.form === 'whale' ? 0.10 : 0.028); } }
    if (this.next > 0) return; this.next = 1;
    if (f.world === 'star') { this.next = rand(1.6, 4); this.hiss(160, 60, 1.8, 0.4, { type: 'lowpass', atk: 0.6 }); } else if (f.world === 'planet') { this.next = rand(2.5, 5); this.bell(hz(220, PENTA[(Math.random() * 7) | 0]), 0.035); }
    else if (f.world === 'micro') { this.next = rand(0.22, 0.8); this.bell(hz(587, PENTA[(Math.random() * 11) | 0]), rand(0.012, 0.045)); } else if (f.world === 'atom') { this.next = rand(0.5, 1.2); const k = PENTA[(Math.random() * 8) | 0]; [0, 7, 16].forEach((s, i) => this.tone(hz(440, k + s), hz(440, k + s) * 1.003, 2.4, 0.016, { at: i * 0.05, atk: 0.5, wet: 1, dry: true })); }
    else if (f.form === 'dolphin') { this.next = rand(3, 8); if (Math.random() < 0.5) this.clicks(9, 0.07); else this.whistle(0.022); } else { this.next = rand(0.5, 2.4); const g = rand(320, 900); this.tone(g, g * 1.7, 0.07, 0.05); }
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
      case 'micro': PENTA.slice(0, 7).forEach((s, i) => this.bell(hz(440, s), 0.075, i * 0.075)); break;
      case 'atom': [0, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(hz(220, s), hz(220, s) * 1.004, 3.4, 0.075, { at: i * 0.045, atk: 0.05, wet: 1.2, dry: true })); this.tone(55, 55, 2.4, 0.3, { atk: 0.02, dry: true }); break;
    }
  }
  splash(v: number, out: boolean, size: number) { const g = Math.min(1, 0.25 + v / 16); this.hiss(out ? 900 : 3200, out ? 5200 : 240, 0.5 + size * 0.03, g, { dry: true, q: 0.4 }); this.hiss(4200, 1800, 1.2, g * 0.4, { at: 0.06, dry: true, q: 0.5 }); this.tone(150 / Math.sqrt(size), 42, 0.45, g * (out ? 0.25 : 0.7), { dry: true }); if (!out) for (let i = 0; i < 9; i++) { const f = rand(260, 900); this.tone(f, f * 1.6, 0.08, 0.12, { at: 0.12 + Math.random() * 0.8 }); } }
  /** Pitch bends toward the size you are heading for. */
  shift(inward: boolean, long = 1.6) { this.hiss(inward ? 220 : 2600, inward ? 3600 : 160, long, 0.5, { atk: long * 0.4, q: 0.7, dry: true }); this.tone(inward ? 110 : 660, inward ? 880 : 82, long, 0.10, { atk: long * 0.4, wet: 1, dry: true }); }
  become(form: FormId) { const s = Math.max(-14, Math.min(20, 8 - Math.log2(FORMS[form].metres) * 3)); [0, 4, 7, 12].forEach((k, i) => this.bell(hz(262, s + k), 0.085, i * 0.065)); this.hiss(500, 2400, 0.7, 0.3, { atk: 0.3 }); }
  chime(n: number) { this.bell(hz(523, PENTA[Math.min(10, n)]), 0.075); }
  cosmic() { [0, 4, 7, 12, 16, 19, 24, 28].forEach((k, i) => this.bell(hz(196, k), 0.12, i * 0.09)); }
}
