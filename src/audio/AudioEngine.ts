import type { RegionId } from '../core/regions';
import type { FormId, WorldId } from '../core/forms';
import { FORMS } from '../core/forms';
import type { BiomeId } from '../core/biomes';
import type { KitSound } from '../core/abilities';
import { clamp, damp } from '../core/math';
import { VOICES, type VoiceName } from './voices';

export interface AudioFrame { form: FormId; world: WorldId; above: boolean; speed: number; stride: number; depth: number; hidden: boolean; /** 0..1 nearness of breaking surf. */ shore: number; /** 0..1 how hard wings are working. */ wings: number; /** Mid-trick rotation speed. */ whirl: number; /** Which water it is, in the modern sea. */ biome?: BiomeId; /** Which sea, or the one being crossed into. */ region?: RegionId }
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
/** The sea sounds different in each biome: lapping light, a slow green rumble, a hum with nobody behind it, and old timber. */
const WATERS: Record<BiomeId, Bed> = {
  shallows: BEDS.ocean,
  kelp:  { noise: [165, 0.55, 0.44], drone: [[49, 73.4, 98, 146.8], 0.085, 330, 'triangle'] },
  abyss: { noise: [110, 0.9, 0.24],  drone: [[41.2, 61.9, 87.3, 123.8], 0.15, 640, 'sine'] },
  wreck: { noise: [235, 0.6, 0.32],  drone: [[55, 65.4, 98, 130.8], 0.07, 290, 'sawtooth'] },
};
/** Each of the other seas shifts the open-water bed a little: higher and thinner under ice, low and close over the trench. [noise pitch, noise gain, drone pitch, drone gain] */
const SEAS: Partial<Record<RegionId, [number, number, number, number]>> = { chesapeake: [0.82, 1.1, 0.89, 1], mediterranean: [1.12, 0.9, 1.122, 1], pacific: [0.76, 1.05, 0.794, 1.15], antarctica: [1.5, 0.8, 1.335, 0.9], arctic: [1.4, 0.95, 1.189, 1], 'great-barrier-reef': [1.2, 1, 1.06, 0.95], 'mariana-trench': [0.55, 1.15, 0.667, 1.5] };
const FAR = new Map<RegionId, Bed>(Object.entries(SEAS).map(([id, [n, g, d, k]]) => { const { noise: N, drone: D } = BEDS.ocean; return [id as RegionId, { noise: [N[0] * n, N[1], N[2] * g], drone: [D[0].map((f) => f * d), D[1] * k, D[2] * d, D[3]] }]; }));
const bedOf = (f: AudioFrame) => (f.world === 'ocean' && f.biome ? (f.biome === 'shallows' && f.region && FAR.get(f.region)) || WATERS[f.biome] : BEDS[f.world]);
/** Sounds for the way an animal moves. */
export type Cue = 'swell' | 'ride' | 'coast' | 'jet' | 'shimmer' | 'breath' | 'burrow' | 'ambush' | 'thermal' | 'dive' | 'plunge' | 'pounce' | 'rustle' | 'ping';
export type EraVoice = 'roar' | 'sonar' | 'thud' | 'step' | 'bite' | 'pack' | 'growl' | 'dash' | 'splash' | 'spent' | 'eat' | 'swoop';
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], hz = (b: number, s: number) => b * Math.pow(2, s / 12), rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Where the hydrophone chain sits under water and in open air: low-pass corner, chest resonance in dB, and the share of each room. */
const UNDER = { cut: 3400, deep: 26, boost: 7.5, cavern: 0.6, open: 0 }, OVER = { cut: 19000, boost: 0, cavern: 0.05, open: 0.3 };
/** Kinds, as the food webs name them, to the voice each one warns with. */
const WARNS: Partial<Record<string, VoiceName>> = { lion: 'growl', lioness: 'growl', trex: 'trex-growl', mosasaurus: 'mosasaur', orca: 'orca', hyena: 'hyena', velociraptor: 'raptor' };
/**
 * All sound is synthesised, and silent until the first gesture. Everything in the world is heard through one hydrophone: under water it
 * muffles the highs, warms the lows and rings like a cavern; the moment the lens breaks the surface it opens into plain air.
 */
export class AudioEngine {
  ctx: AudioContext | null = null; muted = false; private master!: GainNode; private sea!: BiquadFilterNode; private dry!: GainNode; private verb!: ConvolverNode; private buf!: AudioBuffer; private nf!: BiquadFilterNode; private ng!: GainNode; private wind!: GainNode; private osc: OscillatorNode[] = []; private df!: BiquadFilterNode; private dg!: GainNode; private world = ''; private lap = 2; private next = 0; private song = 3; private stride = 0; private above = false; private gull = 2; private flutter = 0;
  private echo!: GainNode; private hydro!: BiquadFilterNode; private warm!: BiquadFilterNode; private ui!: GainNode; private room!: ConvolverNode; private caveG!: GainNode; private roomG!: GainNode; private readonly cache = new Map<string, AudioBuffer[]>(); /** 1 under water, 0 in air, eased. */ private under = 1; private cutoff = UNDER.cut; private called = 0; private readonly heard: { voice: string; at: number }[] = [];
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const c = (this.ctx = new AudioContext()); void c.resume(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -15; comp.ratio.value = 5; comp.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0; this.master.gain.setTargetAtTime(this.muted ? 0 : 0.75, c.currentTime, 0.5); this.master.connect(comp); this.sea = c.createBiquadFilter(); this.sea.type = 'lowpass'; this.sea.frequency.value = 900; this.sea.Q.value = 0.4; this.sea.connect(this.master); this.ui = c.createGain(); this.ui.connect(this.master); this.dry = c.createGain(); this.hydro = c.createBiquadFilter(); this.hydro.type = 'lowpass'; this.hydro.frequency.value = this.cutoff; this.hydro.Q.value = 0.7; this.warm = c.createBiquadFilter(); this.warm.type = 'peaking'; this.warm.frequency.value = 230; this.warm.Q.value = 0.8; this.warm.gain.value = UNDER.boost * this.under; this.dry.connect(this.warm); this.warm.connect(this.hydro); this.hydro.connect(this.master);
      const space = (sec: number, pow: number, dark: number) => { const v = c.createConvolver(), n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { y += (Math.random() * 2 - 1 - y) * (dark + (1 - dark) * Math.exp(-i / n * 5)); d[i] = y * Math.pow(1 - i / n, pow) * (i < c.sampleRate * 0.012 ? 0.2 : 1); } for (const [at, g] of [[0.031, 0.5], [0.057, 0.38], [0.093, 0.3], [0.151, 0.2]]) d[Math.floor((at + k * 0.004) * c.sampleRate)] += g; } v.buffer = b; return v; };
      const cave = space(4.5, 2.6, 0.10); this.room = space(1.9, 4.2, 0.5); this.caveG = c.createGain(); this.roomG = c.createGain(); this.caveG.gain.value = UNDER.cavern; this.roomG.gain.value = UNDER.open; cave.connect(this.caveG); this.caveG.connect(this.warm); this.room.connect(this.roomG); this.roomG.connect(this.master); this.echo = c.createGain(); this.echo.connect(cave); this.echo.connect(this.room);
      this.verb = c.createConvolver(); const L = c.sampleRate * 4, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3); } this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.42; this.verb.connect(vg); vg.connect(this.master);
      this.buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); const d = this.buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.94 * b + 0.06 * w; d[i] = w * 0.4 + b * 2.2; }
      const loop = (rate: number) => { const s = c.createBufferSource(); s.buffer = this.buf; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
      this.nf = c.createBiquadFilter(); this.nf.type = 'bandpass'; this.ng = c.createGain(); this.ng.gain.value = 0; loop(0.8).connect(this.nf); this.nf.connect(this.ng); this.ng.connect(this.sea);
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900; wf.Q.value = 0.4; this.wind = c.createGain(); this.wind.gain.value = 0; loop(1.1).connect(wf); wf.connect(this.wind); this.wind.connect(this.dry);
      this.df = c.createBiquadFilter(); this.df.type = 'lowpass'; this.dg = c.createGain(); this.dg.gain.value = 0; this.df.connect(this.dg); this.dg.connect(this.master); this.dg.connect(this.verb); for (let i = 0; i < 4; i++) { const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); g.gain.value = 0.32; l.frequency.value = 0.05 + i * 0.037; lg.gain.value = 0.14; l.connect(lg); lg.connect(g.gain); o.detune.value = (i - 1.5) * 5; o.connect(g); g.connect(this.df); o.start(); l.start(); this.osc.push(o); }
    } catch { this.ctx = null; }
  }
  setMuted(m: boolean) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.75, this.ctx.currentTime, 0.06); }

  private tone(f0: number, f1: number, len: number, g: number, o: { type?: OscillatorType; at?: number; wet?: number; dry?: boolean; ui?: boolean; atk?: number; vib?: number; cut?: number } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), e = c.createGain(), a = o.atk ?? 0.008; s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(12, f1), t + len); if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.2; lg.gain.value = f0 * o.vib; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + len); }
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + len); let n: AudioNode = s; if (o.cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cut; f.Q.value = 3; s.connect(f); n = f; } n.connect(e); e.connect(o.ui ? this.ui : o.dry ? this.dry : this.sea); if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; e.connect(w); w.connect(this.verb); } s.start(t); s.stop(t + len + 0.05);
  }
  private hiss(f0: number, f1: number, len: number, g: number, o: { at?: number; q?: number; type?: BiquadFilterType; dry?: boolean; atk?: number } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain(); s.buffer = this.buf; s.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + (o.atk ?? 0.008)); e.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(e); e.connect(o.dry ? this.dry : this.sea); s.start(t, Math.random() * 3); s.stop(t + len + 0.05);
  }
  private bell(f: number, g: number, at = 0) { this.tone(f, f, 1.9, g, { at, wet: 0.9, ui: true, atk: 0.003 }); this.tone(f * 2.76, f * 2.75, 0.6, g * 0.3, { at, wet: 0.6, ui: true, atk: 0.002 }); }
  /** Speak. `g` is loudness and `b` how big the animal is for its kind. @returns the name, or null for one nobody has. */
  voice(name: string, g = 1, b = 1, at = 0) {
    if (!(name in VOICES)) return null; const v = name as VoiceName; this.called++; this.heard.push({ voice: v, at: Math.round(performance.now()) }); if (this.heard.length > 16) this.heard.shift(); const c = this.ctx; if (!c || c.state !== 'running' || this.muted) return v; const size = clamp(b, 0.5, 2);
    // A few takes of each are kept, so a voice never repeats exactly and is never built twice in a row.
    const parts = VOICES[v](size), key = `${v}:${size.toFixed(1)}`, take = (Math.random() * 3) | 0; parts.forEach((p, i) => {
      const id = `${key}:${i}`; let set = this.cache.get(id); if (!set) this.cache.set(id, (set = [])); let buf = set[take]; if (!buf) { const d = p.make(c.sampleRate); buf = set[take] = c.createBuffer(1, d.length, c.sampleRate); buf.getChannelData(0).set(d); if (this.cache.size > 90) this.cache.delete(this.cache.keys().next().value!); }
      const T = p.t, t = c.currentTime + at + (T.at ?? 0) + 0.005, s = c.createBufferSource(), out = c.createGain(), L = buf.duration; s.buffer = buf; s.playbackRate.value = (T.rate ?? 1) * rand(0.97, 1.03); out.gain.value = T.gain * g; for (const f of T.formants) { const q = c.createBiquadFilter(), k = c.createGain(); q.type = 'bandpass'; q.Q.value = f.q; q.frequency.setValueAtTime(Math.min(f.f, 18000), t); if (f.to) q.frequency.exponentialRampToValueAtTime(Math.min(f.to, 18000), t + L); k.gain.value = f.g * 1.6; s.connect(q); q.connect(k); k.connect(out); }
      if (T.body) { const q = c.createBiquadFilter(), k = c.createGain(); q.type = 'lowpass'; q.frequency.value = T.cut ?? 1000; k.gain.value = T.body; s.connect(q); q.connect(k); k.connect(out); } out.connect(this.dry); if (T.space) { const w = c.createGain(); w.gain.value = T.space; out.connect(w); w.connect(this.echo); } s.start(t);
    }); return v;
  }
  private whale(g: number) { this.voice('whale', g * 3.4); } private clicks(g: number) { this.voice('clicks', g * 2.6); } private orca(g: number, at = 0) { this.voice('orca', g * 5, 1, at); } private gulls(g: number) { this.voice('gull', g * 14); }
  /** What a hydrophone would say about itself, for the debug view and tests. */
  get state() { return { context: this.ctx?.state ?? 'locked', submerged: this.under > 0.5, immersion: this.under, cutoff: Math.round(this.cutoff), resonance: +(UNDER.boost * this.under).toFixed(2), voices: this.called, recent: this.heard.map((h) => h.voice), last: this.heard.at(-1)?.voice ?? null, catalogue: Object.keys(VOICES) }; }

  /** Air tearing past a spinning body, then a bright note that climbs with every trick in the leap. */
  trick(n: number) { this.hiss(420, 2600, 0.26, 0.5, { atk: 0.10, q: 1.1, dry: true }); this.hiss(2600, 500, 0.34, 0.34, { at: 0.24, atk: 0.04, q: 1.1, dry: true }); const k = PENTA[Math.min(10, 2 + n * 2)]; [0, 4, 7].forEach((s, i) => this.bell(hz(523, k + s), 0.06, 0.05 + i * 0.055)); }
  /** A clean landing after tricks. */
  flourish(n: number) { for (let i = 0; i < 3 + Math.min(4, n); i++) this.bell(hz(392, PENTA[Math.min(10, i * 2)]), 0.07, 0.12 + i * 0.07); }

  frame(dt: number, f: AudioFrame) {
    const wetWorld = f.world === 'ocean' || f.world === 'cretaceous', deep = wetWorld && !f.above ? 1 : 0; this.under = damp(this.under, deep, deep ? 9 : 24, dt); if (Math.abs(this.under - deep) < 0.004) this.under = deep; this.cutoff = Math.exp(Math.log(OVER.cut) + (Math.log(Math.max(1500, UNDER.cut - f.depth * UNDER.deep)) - Math.log(OVER.cut)) * this.under);
    const c = this.ctx; if (!c) return; if (f.hidden) { if (c.state === 'running') void c.suspend(); return; } if (c.state === 'suspended') void c.resume(); const t = c.currentTime;
    const place = f.world === 'ocean' ? `ocean ${f.biome ?? 'shallows'} ${f.region ?? ''}` : f.world; if (place !== this.world) { const slow = this.world.startsWith('ocean') && place.startsWith('ocean') ? 3 : 1; this.world = place; const b = bedOf(f); this.nf.frequency.setTargetAtTime(b.noise[0], t, 0.4 * slow); this.nf.Q.setTargetAtTime(b.noise[1], t, 0.4 * slow); this.dg.gain.setTargetAtTime(b.drone[1], t, 0.7 * slow); this.df.frequency.setTargetAtTime(b.drone[2], t, 0.5 * slow); this.osc.forEach((o, i) => { o.type = b.drone[3]; o.frequency.setTargetAtTime(b.drone[0][i], t, 0.35 * slow); }); this.next = 1; }
    this.hydro.frequency.setTargetAtTime(this.cutoff, t, 0.02); this.warm.gain.setTargetAtTime(UNDER.boost * this.under, t, 0.03); this.caveG.gain.setTargetAtTime(OVER.cavern + (UNDER.cavern - OVER.cavern) * this.under, t, 0.05); this.roomG.gain.setTargetAtTime(OVER.open * (1 - this.under), t, 0.05);
    const wild = f.world === 'savanna' || f.world === 'cretaceous', sea = f.world === 'ocean' || f.world === 'cretaceous', b = bedOf(f); this.ng.gain.setTargetAtTime(b.noise[2] * (sea ? 0.6 + f.speed * 1.5 : 1), t, 0.15);
    this.sea.frequency.setTargetAtTime(!sea || f.above ? 17000 : Math.max(420, 1150 - f.depth * 16), t, f.above && !this.above ? 0.012 : 0.05); this.wind.gain.setTargetAtTime(sea && f.above ? 0.16 + 0.22 * f.shore * (0.7 + 0.3 * Math.sin(t * 0.8)) + 0.24 * f.speed * (f.form === 'bird' ? 1 : 0.4) + 0.3 * f.whirl : 0, t, f.above ? 0.03 : 0.12); if (wild && f.above) this.wind.gain.setTargetAtTime(0.07 + 0.26 * f.speed * (f.wings > 0 ? 1 : 0.35), t, 0.1); this.above = f.above;
    if (f.form === 'crab') { this.stride += f.stride * dt; if (this.stride > 1) { this.stride -= 1; this.hiss(rand(2200, 4200), 1600, 0.022, 0.32, { q: 3, dry: true }); } }
    if (f.world === 'ocean' && f.above) { this.gull -= dt; if (this.gull < 0) { this.gull = rand(3.5, 9); this.gulls(f.form === 'bird' ? 0.05 : 0.022 + 0.02 * f.shore); } }
    if (f.wings > 0.05) { this.flutter -= dt * (f.form === 'bird' || f.form === 'pteranodon' ? 1.5 + f.wings * 2.4 : f.form === 'dragonfly' ? 26 : 9); if (this.flutter < 0) { this.flutter = 1; if (f.form === 'bird' || f.form === 'pteranodon') this.hiss(300, 900, 0.22, 0.22 * f.wings, { atk: 0.07, q: 0.7, dry: true }); else this.hiss(rand(1500, 2300), 1100, 0.045, 0.07, { atk: 0.012, q: 1.5, dry: true }); } }
    if (f.world === 'ocean' && !f.above) this.water(dt, f.biome ?? 'shallows');
    this.next -= dt; if (f.world === 'ocean') { this.song -= dt; if (this.song < 0) { this.song = rand(13, 24); this.whale(f.form === 'whale' ? 0.10 : 0.028); } }
    if (this.next > 0) return; this.next = 1;
    if (f.world === 'star') { this.next = rand(1.6, 4); this.hiss(160, 60, 1.8, 0.4, { type: 'lowpass', atk: 0.6 }); } else if (f.world === 'planet') { this.next = rand(2.5, 5); this.bell(hz(220, PENTA[(Math.random() * 7) | 0]), 0.035); }
    else if (f.world === 'micro') { this.next = rand(0.22, 0.8); this.bell(hz(587, PENTA[(Math.random() * 11) | 0]), rand(0.012, 0.045)); } else if (f.world === 'atom') { this.next = rand(0.5, 1.2); const k = PENTA[(Math.random() * 8) | 0]; [0, 7, 16].forEach((s, i) => this.tone(hz(440, k + s), hz(440, k + s) * 1.003, 2.4, 0.016, { at: i * 0.05, atk: 0.5, wet: 1, dry: true })); }
    else if (f.world === 'savanna') { this.next = rand(0.25, 1.1); const k = rand(3400, 4600); for (let i = 0; i < 4; i++) this.tone(k, k * 0.985, 0.03, 0.010, { at: i * 0.05, dry: true, wet: 0.3 }); if (Math.random() < 0.16) this.voice('songbird', 0.7); else if (Math.random() < 0.03) this.voice('hyena', 0.16); else if (Math.random() < 0.012) this.voice('lion', 0.13); }
    else if (f.world === 'cretaceous') { this.next = rand(0.8, 3.2); if (!f.above) { if (Math.random() < 0.3) this.voice('mosasaur', 0.13); } else if (Math.random() < 0.12) this.voice('trex-growl', 0.12); else if (Math.random() < 0.3) this.voice('pteranodon', 0.10); else this.voice('chirp', 0.22); if (Math.random() < 0.12) this.hiss(90, 45, 2.6, 0.35, { type: 'lowpass', atk: 0.9 }); }
    else if (f.form === 'orca') { this.next = rand(4, 9); if (Math.random() < 0.4) this.clicks(0.10); else if (Math.random() < 0.7) this.orca(0.06); else this.voice('orca-whistle', 0.5); } else if (f.form === 'dolphin') { this.next = rand(3, 8); if (Math.random() < 0.5) this.clicks(0.09); else this.voice('whistle', 0.5); } else if (f.above) this.next = 1; else { this.next = rand(0.5, 2.4); const g = rand(320, 900); this.tone(g, g * 1.7, 0.07, 0.05); }
  }

  /** Now and then, something only this biome would do. */
  private water(dt: number, b: BiomeId) {
    if ((this.lap -= dt) > 0) return; if (b === 'shallows') { this.lap = rand(3.5, 7); this.hiss(320, 1250, 2.6, 0.13, { atk: 1.2, q: 0.5 }); this.hiss(1250, 300, 2.8, 0.10, { at: 1.7, atk: 0.7, q: 0.5 }); }
    else if (b === 'kelp') { this.lap = rand(3, 7); this.hiss(70, 190, 4.2, 0.55, { type: 'lowpass', atk: 1.9 }); if (Math.random() < 0.5) for (let i = 0; i < 5; i++) this.tone(rand(95, 150), rand(70, 100), 0.09, 0.09, { at: i * rand(0.08, 0.15), type: 'triangle', wet: 0.5 }); }
    else if (b === 'abyss') { this.lap = rand(4, 9); const f = hz(110, [0, 1, 6, 8, 13][(Math.random() * 5) | 0]); this.tone(f, f * rand(0.94, 1.06), 5.2, 0.075, { atk: 2, vib: 0.006, wet: 1.4, dry: true }); this.tone(f * 1.498, f * 1.52, 4.6, 0.035, { at: 0.6, atk: 1.9, wet: 1.4, dry: true }); if (Math.random() < 0.4) this.bell(hz(1174, PENTA[(Math.random() * 6) | 0]), 0.012, 1); }
    else { this.lap = rand(3, 8); const f = rand(70, 120); this.tone(f, f * rand(1.25, 1.6), rand(0.7, 1.4), 0.17, { type: 'sawtooth', cut: 420, atk: 0.25, vib: 0.05, wet: 0.8 }); if (Math.random() < 0.35) this.bell(rand(300, 380), 0.02, 0.5); }
  }
  // ------------------------------------------------------------ versions 9 and 10
  /** Coming into a biome. */
  arrive(b: BiomeId) { const r = { shallows: 392, kelp: 294, abyss: 196, wreck: 220 }[b], s = b === 'abyss' ? [0, 6, 13] : b === 'wreck' ? [0, 3, 10] : [0, 4, 9]; s.forEach((k, i) => this.bell(hz(r, k), 0.045, i * 0.16)); this.lap = 1.5; }
  /** A Leviathan: a chest the size of a ship, then its own colour on top. `dying` falls away to nothing. */
  roar(id: 'kraken' | 'megalodon' | 'leviathan', dying = false) {
    const L = dying ? 3.8 : 2.6, k = dying ? 0.55 : 1; this.tone(id === 'leviathan' ? 74 : 58, (id === 'leviathan' ? 38 : 30) * k, L, 0.95, { type: 'sawtooth', cut: 260, atk: 0.12, vib: 0.05, wet: 0.7, ui: true }); this.tone(44, 22, L, 0.8, { ui: true, atk: 0.06 }); this.hiss(1100, 70, L, 0.8, { type: 'lowpass', atk: 0.10, dry: true });
    if (id === 'kraken') { for (let i = 0; i < 12; i++) { const f = rand(120, 300); this.tone(f, f * 1.8, 0.11, 0.15, { at: 0.2 + i * 0.09, dry: true }); } this.tone(150, 60 * k, 1.7, 0.3, { at: 0.2, type: 'square', cut: 480, vib: 0.12, wet: 0.6, ui: true }); }
    else if (id === 'megalodon') { this.voice('mosasaur', 0.9, 1.8); this.hiss(2400, 300, 0.7, 0.5, { at: 0.1, q: 0.6, dry: true }); } else { this.tone(196, 740 * k, 1.5, 0.18, { at: 0.15, atk: 0.4, vib: 0.03, wet: 1.4, ui: true }); this.tone(740, 147 * k, 1.8, 0.16, { at: 1.3, atk: 0.2, vib: 0.04, wet: 1.4, ui: true }); }
  }
  /** It is about to strike: a growl, and a pulse that quickens for as long as there is to stop it. */
  titanWarn(id: 'kraken' | 'megalodon' | 'leviathan') { this.tone(id === 'leviathan' ? 90 : 62, id === 'leviathan' ? 190 : 118, 1.9, 0.5, { type: 'sawtooth', cut: 380, atk: 0.7, vib: 0.06, wet: 0.5, ui: true }); [0, 0.46, 0.84, 1.16, 1.42, 1.62, 1.78].forEach((at, i) => { this.tone(92 + i * 8, 46, 0.14, 0.38 + i * 0.05, { at, atk: 0.004, ui: true }); this.tone(880, 890, 0.07, 0.03 + i * 0.006, { at, atk: 0.003, type: 'triangle', ui: true }); }); }
  /** The blow itself. */
  titanStrike(m: string) {
    if (m === 'beam') { this.tone(330, 312, 1.9, 0.22, { type: 'sawtooth', cut: 2100, atk: 0.04, vib: 0.03, wet: 0.8, ui: true }); this.tone(82, 78, 1.9, 0.5, { type: 'square', cut: 420, atk: 0.04, ui: true }); this.hiss(5200, 2600, 1.8, 0.3, { atk: 0.05, q: 1.4, dry: true }); }
    else if (m === 'vortex' || m === 'surge') { this.hiss(160, 1100, 2.6, 0.8, { atk: 0.7, q: 1.3, dry: true }); this.tone(64, 118, 2.5, 0.45, { atk: 0.6, vib: 0.10, ui: true }); }
    else if (m === 'shakeoff' || m === 'roll') { for (let i = 0; i < 3; i++) { this.hiss(260, 1900, 0.4, 0.8, { at: i * 0.38, atk: 0.16, q: 0.7, dry: true }); this.tone(52, 88, 0.42, 0.6, { at: i * 0.38, atk: 0.12, ui: true }); } }
    else if (m === 'dive' || m === 'sound') { this.hiss(900, 110, 2.6, 0.7, { type: 'lowpass', atk: 0.5, dry: true }); this.tone(92, 34, 2.4, 0.5, { atk: 0.4, ui: true }); }
    else { this.hiss(240, 2400, 0.5, 1, { atk: 0.12, q: 0.6, dry: true }); this.hiss(2400, 160, 0.9, 0.7, { at: 0.35, q: 0.6, dry: true }); this.tone(130, 36, 0.8, 0.8, { at: 0.2, atk: 0.01, ui: true }); }
  }
  /** A weak point struck. `big` when that broke the blow. */
  weakPoint(big: boolean) { this.hiss(7600, 600, 0.18, 0.8, { q: 0.5, atk: 0.001, dry: true }); this.tone(big ? 210 : 260, 34, 0.42, 0.85, { ui: true, atk: 0.002 }); (big ? [0, 7, 12, 19, 24] : [12, 19]).forEach((s, i) => this.bell(hz(587, s), big ? 0.075 : 0.055, 0.02 + i * 0.055)); }
  lock(on: boolean) { this.tone(on ? 740 : 620, on ? 1110 : 440, 0.08, 0.07, { ui: true, atk: 0.003 }); if (on) this.tone(1110, 1112, 0.10, 0.06, { ui: true, at: 0.08, atk: 0.003 }); }
  shatter(crystal: boolean) { if (crystal) { for (let i = 0; i < 6; i++) this.bell(rand(1400, 3000), 0.026, i * 0.035); this.hiss(9000, 3000, 0.14, 0.4, { q: 1.5, atk: 0.001, dry: true }); } else { for (let i = 0; i < 6; i++) this.hiss(rand(500, 1500), 240, 0.06, 0.6, { at: i * rand(0.02, 0.05), q: 2, dry: true }); this.tone(170, 55, 0.22, 0.7, { atk: 0.002, dry: true }); } }
  orb() { const k = PENTA[(this.sung = (this.sung + 1) % 8)]; this.tone(hz(784, k), hz(784, k) * 1.01, 0.35, 0.05, { ui: true, atk: 0.003, wet: 0.5 }); } private sung = 0;
  shutter() { this.hiss(6500, 2600, 0.035, 0.7, { q: 1.2, atk: 0.001, dry: true }); this.hiss(4200, 1500, 0.05, 0.6, { at: 0.085, q: 1.2, atk: 0.001, dry: true }); this.tone(1600, 700, 0.03, 0.06, { ui: true, atk: 0.001 }); }
  equip() { [0, 7].forEach((s, i) => this.bell(hz(659, s), 0.05, i * 0.07)); this.hiss(1200, 5200, 0.22, 0.14, { atk: 0.05, dry: true }); }
  // ---- the hunt. Every blow is a crack you hear and a thud you feel, with the water closing after it.
  /** Body against body. `k` about 1 for a ram and 2 for everything you have. */
  ram(k = 1) { this.hiss(3200, 420, 0.07, 0.7 * k, { q: 0.6, atk: 0.001, dry: true }); this.tone(150, 34, 0.34 + 0.1 * k, Math.min(1.1, 0.8 * k), { atk: 0.002, ui: true }); this.tone(62, 27, 0.7, 0.5 * k, { at: 0.02, atk: 0.004, ui: true }); this.hiss(700, 120, 0.55, 0.4 * k, { at: 0.05, type: 'lowpass', atk: 0.02, dry: true }); }
  /** Coiling, then away. */
  coil() { this.hiss(220, 1700, 0.32, 0.55, { atk: 0.14, q: 0.8, dry: true }); this.tone(58, 120, 0.3, 0.3, { atk: 0.1, ui: true }); }
  /** Jaws, shutting. */
  jaws() { this.hiss(5200, 900, 0.045, 0.85, { q: 0.9, atk: 0.001, dry: true }); this.tone(320, 64, 0.12, 0.6, { type: 'triangle', atk: 0.001, ui: true }); this.tone(88, 40, 0.3, 0.55, { at: 0.02, ui: true, atk: 0.003 }); }
  /** One shake of the head while holding on; `n` counts them. */
  shakeHold(n: number) { this.tone(120 + (n % 2) * 26, 52, 0.14, 0.55, { atk: 0.004, ui: true }); this.hiss(1100 + (n % 2) * 500, 320, 0.13, 0.42, { q: 1.1, atk: 0.008, dry: true }); for (let i = 0; i < 3; i++) this.tone(rand(320, 700), rand(800, 1300), 0.06, 0.06, { at: i * 0.03, dry: true }); }
  /** Flukes, flat, with everything behind them. */
  tailSlap() { this.hiss(6200, 1200, 0.05, 1, { q: 0.4, atk: 0.001, dry: true }); this.hiss(1500, 140, 0.6, 0.8, { at: 0.02, type: 'lowpass', atk: 0.004, dry: true }); this.tone(196, 38, 0.30, 0.95, { atk: 0.001, ui: true }); }
  /** Seven tonnes out of the air. */
  slam() { this.ram(1.5); this.tone(46, 21, 1.5, 1, { at: 0.03, atk: 0.01, ui: true }); this.hiss(5200, 700, 1.3, 0.7, { at: 0.06, q: 0.4, atk: 0.03, dry: true }); this.hiss(420, 70, 1.8, 0.8, { at: 0.1, type: 'lowpass', atk: 0.05, dry: true }); }
  /** Over and out of the way. */
  corkscrew() { this.hiss(500, 2600, 0.22, 0.5, { atk: 0.05, q: 1.4, dry: true }); this.hiss(2600, 600, 0.3, 0.36, { at: 0.16, atk: 0.03, q: 1.4, dry: true }); }
  /** An order, in clicks and a short phrase of its own, and the pod answering. */
  podCommand(c: 'surround' | 'wave' | 'herd' | 'fallback') { const n = { surround: [0, 3, 7], wave: [0, 0, 7, 12], herd: [0, 5, 12], fallback: [12, 5, 0] }[c]; this.clicks(0.16); n.forEach((k, i) => this.tone(hz(880, k), hz(880, k) * (c === 'fallback' ? 0.86 : 1.12), 0.17, 0.085, { at: 0.05 + i * 0.10, atk: 0.012, wet: 0.9, ui: true })); this.orca(0.05, 0.42); }
  /** The whole pod, at once. */
  syncStrike() { this.ram(1.7); [0, 7, 12, 16, 19, 24].forEach((k, i) => this.bell(hz(392, k), 0.075, 0.03 + i * 0.045)); this.tone(98, 392, 0.6, 0.16, { atk: 0.05, wet: 1.2, ui: true }); this.orca(0.08, 0.2); }
  /** Not much air left. */
  gasp() { [0, 0.26].forEach((at) => { this.tone(74, 50, 0.2, 0.5, { at, atk: 0.01, ui: true }); this.tone(587, 554, 0.13, 0.045, { at, atk: 0.01, ui: true }); }); }
  /** The giant sings; `k` is how near it is. */
  giant(k: number) { this.voice('blue-whale', 0.35 + 1.5 * k); }
  /** It gives way, and is given its due. */
  tribute() { this.giant(0.9); [[0, 7], [4, 11], [7, 14], [12, 19, 24]].forEach((c, i) => c.forEach((k) => this.tone(hz(131, k), hz(131, k) * 1.002, 2.6, 0.06, { at: 0.8 + i * 0.7, type: 'triangle', atk: 0.4, wet: 1.2, ui: true }))); [12, 16, 19, 24].forEach((k, i) => this.bell(hz(523, k), 0.045, 3.2 + i * 0.16)); }
  /** A trophy earned; longer if it opened something. */
  fanfare(n: number) { [0, 4, 7, 12].concat(n ? [16, 19] : []).forEach((s, i) => { this.bell(hz(523, s), 0.075, i * 0.10); this.tone(hz(262, s), hz(262, s), 0.5, 0.05, { at: i * 0.10, type: 'triangle', atk: 0.01, wet: 0.7, ui: true }); }); }
  /** A Leviathan beaten. */
  /** A body becoming another: a held breath of light, a climb through a chord, and a bell at the top for each age. */
  metamorphosis(n: number) { this.hiss(300, 5200, 1.3, 0.24, { atk: 1.0, q: 1.4 }); [0, 4, 7, 11, 14, 16, 19, 23].forEach((s, i) => this.bell(hz(392, s), 0.05, 0.1 + i * 0.085)); [0, 7, 12, 16].forEach((s) => this.tone(hz(196, s), hz(196, s) * 1.004, 2.8, 0.06, { at: 0.75, type: 'triangle', atk: 0.12, wet: 1, ui: true })); for (let i = 0; i <= n; i++) this.bell(hz(1568, [0, 4, 7][i] ?? 12), 0.06, 0.85 + i * 0.13); }
  triumph() { [[0, 7, 12], [5, 12, 17], [7, 14, 19], [12, 19, 24, 28]].forEach((c, i) => c.forEach((s) => this.tone(hz(131, s), hz(131, s) * 1.002, i === 3 ? 3.2 : 0.7, 0.085, { at: 0.5 + i * 0.32, type: 'sawtooth', cut: 1700, atk: 0.03, wet: 0.9, ui: true }))); [12, 16, 19, 24, 28].forEach((s, i) => this.bell(hz(523, s), 0.05, 1.5 + i * 0.09)); }

  /** The second and third abilities: `big` 0..1 is how large the animal is, and lowers everything. */
  kit(k: KitSound, big = 0.3) {
    const d = 1.35 - 0.75 * big; switch (k) {
      case 'burst': this.tone(1900 * d, 220 * d, 0.22, 0.5, { type: 'square', cut: 3200, dry: true }); this.hiss(4200 * d, 500, 0.3, 0.8, { q: 0.7, dry: true }); this.tone(110 * d, 45, 0.4, 0.7, { dry: true }); break;
      case 'veil': this.hiss(3200, 240, 0.9, 0.4, { atk: 0.12, q: 1.4, dry: true }); this.tone(620 * d, 180 * d, 1, 0.12, { atk: 0.15, wet: 1, dry: true }); break;
      case 'bubbles': for (let i = 0; i < 26; i++) { const f = rand(260, 1100) * d; this.tone(f, f * 1.9, 0.08, 0.13, { at: i * 0.045 + Math.random() * 0.05, dry: true }); } this.hiss(300, 1500, 1.2, 0.3, { atk: 0.4, dry: true }); break;
      case 'rush': this.hiss(260 * d, 2600 * d, 0.24, 0.8, { atk: 0.08, q: 0.8, dry: true }); this.hiss(2600 * d, 260, 0.5, 0.55, { at: 0.2, q: 0.8, dry: true }); this.tone(70 * d, 190 * d, 0.35, 0.4, { type: 'sawtooth', cut: 600, dry: true }); break;
      case 'quake': this.tone(92 * d, 24, 1.1, 1.1, { dry: true }); this.hiss(900, 60, 1.2, 1, { type: 'lowpass', dry: true }); this.hiss(1800, 300, 0.25, 0.6, { dry: true }); this.tone(48 * d, 30, 1.5, 0.5, { at: 0.12, type: 'sawtooth', cut: 160, dry: true }); break;
      case 'shield': this.tone(180 * d, 176 * d, 0.5, 0.5, { type: 'triangle', dry: true, wet: 0.5 }); this.hiss(1500, 500, 0.07, 0.8, { q: 2, dry: true }); this.tone(540 * d, 538 * d, 1.1, 0.13, { at: 0.08, wet: 1, dry: true }); break;
      case 'strobe': for (let i = 0; i < 6; i++) { const f = (900 + i * 170) * d; this.tone(f, f * 1.01, 0.09, 0.17, { at: i * 0.095, type: 'triangle', wet: 0.8, dry: true }); } break;
      case 'grab': this.hiss(700, 1700, 0.16, 0.7, { q: 1.5, dry: true }); this.tone(230 * d, 70 * d, 0.5, 0.6, { at: 0.12, type: 'sawtooth', cut: 520, dry: true }); this.tone(60, 36, 0.5, 0.8, { at: 0.16, dry: true }); break;
      case 'climb': [0, 5, 7, 12].forEach((s, i) => this.tone(hz(196 * d, s), hz(196 * d, s) * 1.02, 0.7, 0.13, { at: i * 0.09, atk: 0.06, wet: 0.8, dry: true })); this.hiss(300, 1900, 1.1, 0.4, { atk: 0.4, dry: true }); break;
      case 'sense': this.tone(62, 44, 0.2, 0.9, { dry: true }); this.tone(58, 40, 0.24, 0.7, { at: 0.24, dry: true }); this.tone(880 * d, 1320 * d, 0.9, 0.07, { at: 0.1, atk: 0.2, wet: 1, dry: true }); break;
    }
  }
  /** A species known a little better. */
  rankUp(r: number) { [0, 4, 7, 12, 16].slice(0, r + 1).forEach((s, i) => this.bell(hz(440, s), 0.08, i * 0.09)); }

  ability(form: FormId) {
    switch (form) {
      case 'star': this.hiss(60, 1900, 1.0, 1.1, { type: 'lowpass', atk: 0.3 }); this.hiss(1900, 70, 3.2, 0.9, { type: 'lowpass', at: 0.9 }); this.tone(70, 26, 3, 0.6, { type: 'sawtooth', cut: 240, dry: true }); break;
      case 'planet': [55, 82.4, 110, 165].forEach((f, i) => this.tone(f, f * 1.5, 3.4, 0.17, { at: i * 0.14, atk: 0.7, wet: 1, dry: true })); this.hiss(200, 1400, 2.6, 0.26, { atk: 1.1 }); break;
      case 'whale': this.whale(0.3); this.tone(52, 38, 3, 0.5, { atk: 0.4, dry: true }); break;
      case 'dolphin': this.voice('dolphin', 1.15); break;
      case 'crab': this.voice('crab', 1); this.hiss(5200, 900, 0.05, 1.2, { q: 0.6, dry: true }); this.tone(240, 58, 0.17, 0.7, { dry: true }); for (let i = 0; i < 14; i++) { const f = rand(420, 1700); this.tone(f, f * 1.8, 0.06, 0.11, { at: 0.06 + Math.random() * 0.8, dry: true }); } break;
      case 'manta': this.hiss(220, 1500, 1.2, 0.6, { atk: 0.4 }); this.tone(98, 196, 1.1, 0.22, { atk: 0.3, wet: 1 }); break;
      case 'turtle': this.hiss(900, 180, 0.9, 0.6); this.tone(130, 98, 0.6, 0.32, { type: 'triangle', wet: 0.6 }); break;
      case 'fish': for (let i = 0; i < 16; i++) this.hiss(rand(900, 3600), 600, 0.07, 0.3, { at: Math.random() * 0.4, q: 2, dry: true }); break;
      case 'orca': this.clicks(0.36); this.orca(0.18, 0.4); this.orca(0.08, 1.7); this.tone(120, 90, 0.9, 0.2, { wet: 0.8 }); break;
      case 'shark': this.hiss(240, 1100, 0.32, 0.9, { atk: 0.05, q: 0.5 }); this.hiss(1100, 160, 1.1, 0.55, { at: 0.28, q: 0.5 }); this.tone(74, 38, 0.9, 0.75, { dry: true, atk: 0.02 }); break;
      case 'bird': for (let i = 0; i < 3; i++) this.hiss(320, 1300, 0.20, 0.5, { at: i * 0.17, atk: 0.06, q: 0.6, dry: true }); this.gulls(0.07); break;
      case 'butterfly': [0, 4, 7, 11, 14, 19].forEach((s, i) => this.bell(hz(784, s), 0.035, i * 0.05)); this.hiss(3000, 7000, 0.5, 0.06, { atk: 0.2, dry: true }); break;
      case 'dragonfly': this.tone(170, 260, 0.35, 0.10, { type: 'sawtooth', cut: 1500, dry: true, atk: 0.03 }); [12, 16, 21].forEach((s, i) => this.bell(hz(659, s), 0.03, i * 0.04)); break;
      case 'octopus': this.tone(210, 62, 0.42, 0.55, { type: 'triangle', cut: 700, dry: true, atk: 0.01 }); this.hiss(700, 130, 1.5, 0.75, { type: 'lowpass', atk: 0.03 }); for (let i = 0; i < 10; i++) { const f = rand(130, 360); this.tone(f, f * 1.7, 0.1, 0.13, { at: 0.08 + Math.random() * 0.7, dry: true }); } break;
      case 'squid': [0, 5, 9, 14, 17, 21].forEach((s, i) => this.tone(hz(620, s), hz(620, s + 3), 0.22, 0.05, { at: i * 0.045, atk: 0.02, wet: 0.9, dry: true })); this.hiss(500, 2600, 0.3, 0.3, { atk: 0.08 }); break;
      case 'giant-squid': this.tone(58, 29, 1.6, 0.9, { dry: true, atk: 0.02 }); this.hiss(110, 1500, 0.5, 1.1, { type: 'lowpass', atk: 0.12, dry: true }); this.hiss(1500, 80, 2.0, 0.8, { type: 'lowpass', at: 0.4 }); this.tone(196, 98, 1.8, 0.10, { atk: 0.3, vib: 0.03, wet: 1.4, dry: true }); break;
      case 'urchin': for (let i = 0; i < 12; i++) this.tone(rand(1500, 2900), 900, 0.03, 0.06, { at: i * 0.022, type: 'triangle', dry: true }); this.hiss(2400, 5200, 0.3, 0.14, { atk: 0.05, q: 2, dry: true }); break;
      case 'sea-lion': for (let i = 0; i < 4; i++) { const at = i * 0.2, f = rand(290, 350); this.tone(f, f * 0.72, 0.15, 0.32, { at, type: 'sawtooth', cut: 1300, atk: 0.012, vib: 0.05, wet: 0.5, dry: true }); this.hiss(700, 1500, 0.12, 0.2, { at, q: 1.4, dry: true }); } this.hiss(300, 1500, 0.7, 0.3, { at: 0.1, atk: 0.2 }); break;
      case 'sardine': for (let i = 0; i < 26; i++) this.hiss(rand(1800, 5200), 1200, 0.05, 0.2, { at: Math.random() * 0.9, q: 2.4, dry: true }); this.hiss(300, 1700, 1.4, 0.3, { atk: 0.6 }); break;
      case 'chicken': for (let i = 0; i < 5; i++) { const f = i === 3 ? 620 : rand(410, 470); this.tone(f, f * (i === 3 ? 1.3 : 0.8), i === 3 ? 0.22 : 0.07, 0.14, { at: i * 0.13, type: 'sawtooth', cut: 1700, atk: 0.008, dry: true }); } for (let i = 0; i < 6; i++) this.hiss(500, 1500, 0.07, 0.3, { at: 0.05 + i * 0.09, atk: 0.02, q: 0.7, dry: true }); break;
      case 'human': this.hiss(260, 1300, 1.1, 0.45, { atk: 0.25, q: 0.6 }); for (let i = 0; i < 7; i++) { const f = rand(300, 700); this.tone(f, f * 1.7, 0.08, 0.07, { at: 0.1 + i * 0.09, dry: true }); } break;
      case 'jellyfish': [0, 7, 12, 16, 19].forEach((s, i) => this.tone(hz(294, s), hz(294, s) * 1.006, 2.2, 0.045, { at: i * 0.12, atk: 0.4, wet: 1.2, ui: true })); this.hiss(2400, 5200, 0.9, 0.05, { atk: 0.3, q: 2 }); break;
      case 'frog': [0, 0.17].forEach((at) => { for (let i = 0; i < 5; i++) this.tone(480 + i * 18, 390, 0.022, 0.2, { at: at + i * 0.024, type: 'sawtooth', cut: 1500, atk: 0.003, dry: true }); }); this.hiss(2600, 800, 0.05, 0.4, { at: 0.36, q: 1.5, dry: true }); break;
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
  alarm(first: boolean, near = 1) { const g = (first ? 0.17 : 0.08) * near; this.clicks(0.3 * near); for (let i = 0; i < (first ? 3 : 1); i++) this.orca(g * (1 - i * 0.2), 0.05 + i * 0.32); if (first) this.tone(92, 150, 1.1, 0.3 * near, { type: 'sawtooth', cut: 420, atk: 0.08, wet: 0.9 }); }
  /** Voices, feet and jaws of the land eras. `near` is 0..1. */
  era(kind: EraVoice, species: string, size: number, near = 1) {
    const b = Math.max(0.5, Math.min(2.6, Math.pow(size / 2.5, 0.55))), g = near; if (g < 0.03) return; switch (kind) {
      case 'roar': this.voice(species === 'mosasaurus' ? 'mosasaur' : species === 'pteranodon' ? 'pteranodon' : size > 6 ? 'trex' : 'lion', g, size > 6 ? size / 12 : size / 2.5); if (size > 6) this.tone(33, 27, 2.6, 0.55 * g, { atk: 0.2, dry: true }); break;
      case 'sonar': for (let i = 0; i < 9; i++) this.tone(7600, 2900, 0.035, 0.11 * g, { at: i * i * 0.004 + i * 0.026, atk: 0.002, wet: 0.5, dry: true }); [0.34, 0.6, 0.92].forEach((at, i) => this.tone(4300, 3300, 0.12, (0.05 * g) / (i + 1), { at, wet: 1.3, dry: true })); break;
      case 'pack': this.voice(species === 'hyena' ? 'hyena' : 'raptor', g); break;
      case 'growl': this.voice(size > 6 ? 'trex-growl' : 'growl', g, clamp(size / 2.5, 0.6, 1.6)); break;
      case 'step': if (size > 6) { this.tone(58, 27, 0.34, 0.85 * g, { atk: 0.005, dry: true }); this.tone(38, 24, 0.62, 0.7 * g, { atk: 0.012, at: 0.02, dry: true }); this.hiss(2100, 420, 0.16, 0.10 * g, { at: 0.07, q: 0.6, dry: true }); this.hiss(520, 110, 0.26, 0.5 * g, { type: 'lowpass', dry: true }); } else this.hiss(1500 / b, 520 / b, 0.05, 0.10 * g, { q: 0.8, dry: true }); break;
      case 'bite': if (size > 6) this.tone(120, 40, 0.24, 0.8 * g, { at: 0.12, atk: 0.004, dry: true }); this.hiss(700 / b, 2400 / b, 0.15, 0.55 * g, { atk: 0.03, q: 0.8, dry: true }); this.hiss(3000 / b, 700, 0.05, 0.6 * g, { at: 0.13, q: 1.2, dry: true }); break;
      case 'eat': this.tone(2600, 5200, 0.07, 0.10 * g, { atk: 0.004, wet: 0.5, dry: true }); this.bell(1318, 0.05 * g, 0.04); break;
      case 'swoop': this.voice('pteranodon', g * 0.8); this.hiss(260, 1900, 0.6, 0.55 * g, { atk: 0.25, q: 0.7, dry: true }); this.hiss(1900, 380, 0.9, 0.4 * g, { at: 0.5, q: 0.7, dry: true }); break;
      case 'dash': this.hiss(420 / b, 2200 / b, 0.22, 0.4 * g, { atk: 0.04, q: 0.8, dry: true }); if (species !== 'bat' && species !== 'pteranodon') this.tone(130 / b, 48, 0.2, 0.4 * g, { atk: 0.006, dry: true }); break;
      case 'splash': this.splash(8 * g, false, size); break; case 'spent': this.spent(); break; case 'thud': this.thud(size, g); break;
    }
  }
  /** Movement, heard. `k` is how much of it, 0..1.5; most are quiet enough to be felt rather than noticed, and all are silent until there is a context. */
  cue(kind: Cue, k = 1) {
    switch (kind) {
      case 'swell': { const n = Math.max(0, Math.min(4, Math.round(k * 3))), r = hz(196, PENTA[n]); [0, 7, 12, 16].forEach((s, i) => this.tone(hz(r, s), hz(r, s) * 1.003, 1.5 + i * 0.12, 0.032 * Math.min(1.2, 0.6 + k * 0.4), { at: i * 0.05, type: 'triangle', atk: 0.28, wet: 0.9, ui: true })); this.bell(hz(r, 24), 0.022 * k, 0.24); break; }
      case 'ride': this.hiss(900, 3600, 0.9, 0.16 * k, { atk: 0.4, q: 0.9 }); [0, 4, 7].forEach((s, i) => this.bell(hz(784, s), 0.018 * k, i * 0.08)); break;
      case 'coast': this.hiss(1500, 260, 1.5, 0.20 * k, { atk: 0.16, q: 0.6 }); break;
      case 'jet': this.hiss(420, 3000, 0.13, 0.6 * k, { atk: 0.015, q: 0.7, dry: true }); this.hiss(2200, 240, 0.5, 0.3 * k, { at: 0.1, q: 0.6, dry: true }); this.tone(210, 64, 0.2, 0.34 * k, { atk: 0.005, dry: true }); break;
      case 'shimmer': [0, 5, 9, 14].forEach((s, i) => this.tone(hz(988, s), hz(988, s) * 0.97, 0.5, 0.016 * k, { at: i * 0.045, atk: 0.06, wet: 1, ui: true })); break;
      case 'breath': this.hiss(1100, 2600, 0.34, 0.34 * k, { atk: 0.05, q: 0.7, dry: true }); this.hiss(1900, 700, 0.6, 0.20 * k, { at: 0.4, atk: 0.2, q: 0.8, dry: true }); for (let i = 0; i < 6; i++) { const f = rand(320, 760); this.tone(f, f * 1.7, 0.08, 0.07 * k, { at: 0.1 + i * 0.07, dry: true }); } break;
      case 'burrow': for (let i = 0; i < 9; i++) this.hiss(rand(1400, 3400), rand(500, 900), 0.05, 0.30 * k, { at: i * 0.035, q: 1.6, dry: true }); this.hiss(700, 180, 0.45, 0.3 * k, { type: 'lowpass', atk: 0.05, dry: true }); break;
      case 'ambush': this.hiss(500, 4200, 0.12, 0.5 * k, { atk: 0.008, q: 0.8, dry: true }); this.tone(180, 420, 0.09, 0.16 * k, { type: 'triangle', atk: 0.004, dry: true }); for (let i = 0; i < 5; i++) this.hiss(rand(2400, 4600), 1500, 0.02, 0.3 * k, { at: 0.05 + i * 0.03, q: 3, dry: true }); break;
      case 'thermal': this.hiss(260, 900, 2.2, 0.26 * k, { atk: 0.9, q: 0.8, dry: true }); [0, 7, 14].forEach((s, i) => this.tone(hz(220, s), hz(220, s) * 1.01, 2, 0.022 * k, { at: i * 0.14, atk: 0.7, wet: 0.9, ui: true })); break;
      case 'dive': this.hiss(420, 3000, 0.95, 0.34 * k, { atk: 0.6, q: 1.1, dry: true }); break;
      case 'plunge': this.hiss(5200, 500, 0.3, 0.55 * k, { atk: 0.003, q: 0.4, dry: true }); this.tone(130, 44, 0.4, 0.5 * k, { atk: 0.004, dry: true }); this.hiss(500, 2400, 0.7, 0.26 * k, { at: 0.18, atk: 0.25, q: 0.8, dry: true }); break;
      case 'pounce': this.hiss(240, 2100, 0.26, 0.5 * k, { atk: 0.05, q: 0.7, dry: true }); this.tone(110, 46, 0.24, 0.5 * k, { atk: 0.005, dry: true }); break;
      case 'rustle': this.hiss(2600, 1700, 0.5, 0.07 * k, { atk: 0.2, q: 1.2, dry: true }); break;
      case 'ping': this.tone(3100, 2300, 0.16, 0.035 * k, { atk: 0.003, wet: 1.1, dry: true }); break;
    }
  }
  /** Not recharged yet. */
  spent() { this.tone(150, 118, 0.09, 0.10, { type: 'triangle', dry: true }); }
  splash(v: number, out: boolean, size: number) { const g = Math.min(1, 0.25 + v / 16); /* the slap, the crown falling back in pieces, and the bubble that closes over it */ this.hiss(7200, 2600, 0.07, g * 0.7, { dry: true, q: 0.3, atk: 0.002 }); for (let i = 0; i < 7; i++) this.hiss(rand(2400, 6800), rand(900, 2200), rand(0.05, 0.16), g * rand(0.06, 0.2), { at: 0.16 + Math.random() * 0.75, q: 1.1, dry: true }); if (!out) this.tone(96 / Math.sqrt(size), 210 / Math.sqrt(size), 0.34, g * 0.34, { at: 0.13, atk: 0.05, dry: true }); this.hiss(out ? 900 : 3200, out ? 5200 : 240, 0.5 + size * 0.03, g, { dry: true, q: 0.4 }); this.hiss(4200, 1800, 1.2, g * 0.4, { at: 0.06, dry: true, q: 0.5 }); this.tone(150 / Math.sqrt(size), 42, 0.45, g * (out ? 0.25 : 0.7), { dry: true }); if (!out) for (let i = 0; i < 9; i++) { const f = rand(260, 900); this.tone(f, f * 1.6, 0.08, 0.12, { at: 0.12 + Math.random() * 0.8 }); } }
  /** Pitch bends toward the size you are heading for. */
  shift(inward: boolean, long = 1.6) { this.hiss(inward ? 220 : 2600, inward ? 3600 : 160, long, 0.5, { atk: long * 0.4, q: 0.7, dry: true }); this.tone(inward ? 110 : 660, inward ? 880 : 82, long, 0.10, { atk: long * 0.4, wet: 1, dry: true }); }
  become(form: FormId) { const own: Partial<Record<FormId, VoiceName>> = { dolphin: 'whistle', whale: 'whale', orca: 'orca', lion: 'lion-grunt', trex: 'trex-growl', velociraptor: 'raptor', pteranodon: 'pteranodon', bird: 'gull', crab: 'crab', mosasaurus: 'mosasaur' }; if (own[form]) this.voice(own[form]!, 0.5, 1, 0.35); const s = Math.max(-14, Math.min(20, 8 - Math.log2(FORMS[form].metres) * 3)); [0, 4, 7, 12].forEach((k, i) => this.bell(hz(262, s + k), 0.085, i * 0.065)); this.hiss(500, 2400, 0.7, 0.3, { atk: 0.3 }); }
  // ------------------------------------------------------------ version 7: powers and blows
  tick() { this.tone(1250, 1500, 0.035, 0.05, { ui: true, atk: 0.002 }); }
  smash(n: number, gold = false) { const k = Math.min(1, 0.55 + n * 0.12); this.hiss(9000, 700, 0.16, 0.9 * k, { q: 0.4, dry: true, atk: 0.001 }); this.tone(320, 38, 0.32, 0.95 * k, { ui: true, atk: 0.002 }); this.tone(2400, 300, 0.10, 0.18 * k, { type: 'square', ui: true, atk: 0.001, cut: 5200 }); for (let i = 0; i < 4 + n * 2; i++) this.hiss(rand(3500, 9500), rand(1800, 4000), 0.03, 0.22 * k, { at: 0.04 + Math.random() * 0.26, q: 3, dry: true }); [0, 7, 12, 16].slice(0, Math.min(4, n)).forEach((s, i) => this.bell(hz(gold ? 659 : 494, s), 0.055, 0.05 + i * 0.05)); }
  forge(i: number) { const r = hz(98, [0, 3, 7, 12][i] ?? 0); this.tone(48, 30, 1.6, 0.9, { ui: true, atk: 0.004 }); this.hiss(200, 5200, 0.5, 0.6, { atk: 0.02, q: 0.5, dry: true }); this.hiss(5200, 160, 1.9, 0.5, { at: 0.12, q: 0.5, dry: true }); [1, 2, 3, 4, 6, 8].forEach((h, k) => this.tone(r * h * 2, r * h * 2.004, 2.4 - k * 0.2, 0.13 / (1 + k * 0.5), { at: k * 0.05, atk: 0.02, wet: 0.9, ui: true })); }
  impact(k: number) { this.tone(64, 19, 2.4, 1.1 * k, { ui: true, atk: 0.004 }); this.hiss(6000, 90, 2.6, 1.0 * k, { type: 'lowpass', atk: 0.006, dry: true }); this.hiss(900, 60, 3.6, 0.6 * k, { type: 'lowpass', at: 0.3, atk: 0.4, dry: true }); for (let i = 0; i < 12; i++) this.hiss(rand(900, 3600), 400, 0.09, 0.22 * k, { at: 0.3 + Math.random() * 1.5, q: 2, dry: true }); }
  incoming() { this.hiss(700, 5200, 1.3, 0.34, { atk: 0.9, q: 1.4, dry: true }); this.tone(1500, 240, 1.4, 0.06, { type: 'sawtooth', cut: 2200, atk: 0.5, ui: true }); }
  rumble(k: number) { this.tone(41, 24, 1.7, 0.7 * k, { ui: true, atk: 0.08, vib: 0.12 }); this.hiss(260, 60, 1.9, 0.75 * k, { type: 'lowpass', atk: 0.12, dry: true }); }
  tide(k: number) { this.hiss(140, 620, 1.1, 0.3 + 0.3 * k, { type: 'lowpass', atk: 0.5, dry: true }); this.tone(55, 55 * (1 + k * 0.5), 1.0, 0.16, { atk: 0.3, wet: 0.8, ui: true }); }
  gale() { this.hiss(240, 1300, 2.8, 0.55, { atk: 1.2, q: 0.8, dry: true }); this.hiss(1300, 380, 2.4, 0.4, { at: 1.4, atk: 0.6, q: 1.2, dry: true }); }
  thunder() { this.hiss(3800, 160, 0.4, 0.5, { type: 'lowpass', dry: true, atk: 0.004 }); this.hiss(320, 46, 3.4, 0.9, { type: 'lowpass', at: 0.12, atk: 0.1, dry: true }); }
  sling(v: number) { const f = 180 + v * 160; this.tone(f, f * 3.2, 0.34, 0.16, { type: 'triangle', atk: 0.12, ui: true, wet: 0.6 }); this.tone(f * 3.2, f * 1.1, 0.7, 0.13, { at: 0.32, atk: 0.01, ui: true, wet: 0.9 }); this.hiss(500, 4200, 0.5, 0.36, { atk: 0.2, q: 1.2, dry: true }); }
  supernova() { this.hiss(9000, 5000, 0.10, 1, { q: 0.3, dry: true, atk: 0.001 }); this.tone(92, 17, 4.6, 1.2, { ui: true, atk: 0.006 }); this.hiss(9000, 60, 5.2, 1.1, { type: 'lowpass', at: 0.05, atk: 0.02, dry: true }); [0, 7, 12, 19, 24, 28, 31, 36].forEach((s, i) => this.tone(hz(110, s), hz(110, s) * 1.004, 5.5, 0.075, { at: 0.5 + i * 0.09, atk: 0.6, wet: 1.3, ui: true })); }
  climate(c: string) { if (c === 'ice') { for (let i = 0; i < 9; i++) this.hiss(rand(3000, 9000), 1800, 0.05, 0.22, { at: i * 0.07 + Math.random() * 0.1, q: 4, dry: true }); [24, 19, 12, 7].forEach((s, i) => this.bell(hz(392, s), 0.05, i * 0.09)); } else if (c === 'tropical') { this.voice('songbird', 1.2); [0, 4, 7, 11, 14].forEach((s, i) => this.bell(hz(330, s), 0.05, i * 0.08)); } else this.tone(330, 220, 0.6, 0.08, { ui: true, atk: 0.05, wet: 0.8 }); }
  god(on: boolean) { (on ? [0, 7, 12, 19] : [12, 7, 0]).forEach((s, i) => this.tone(hz(131, s), hz(131, s) * 1.003, 1.3, 0.11, { at: i * 0.07, atk: 0.02, wet: 0.9, ui: true, type: 'triangle' })); }
  abyss(on: boolean) { this.tone(on ? 110 : 42, on ? 31 : 120, 2.2, 0.5, { ui: true, atk: 0.3 }); this.hiss(on ? 1500 : 160, on ? 90 : 2200, 2, 0.3, { type: 'lowpass', atk: 0.4, dry: true }); }
  /** Muscles drawing tight: a heartbeat that quickens under a voice of its own. */
  telegraph(kind: string, size: number) { const v = WARNS[kind]; if (v) this.voice(v, 0.75, clamp(size / 6, 0.7, 1.5)); else this.tone(46, 74, 0.8, 0.5, { type: 'sawtooth', cut: 210, atk: 0.3, dry: true }); [0, 0.3, 0.52, 0.68].forEach((at, i) => this.tone(78 + i * 9, 40, 0.13, 0.42 + i * 0.12, { at, atk: 0.004, ui: true })); this.tone(520, 1180, 0.78, 0.035, { type: 'triangle', atk: 0.5, ui: true }); }
  lunge(kind: string, size: number) { this.hiss(300, 2600, 0.24, 0.8, { atk: 0.04, q: 0.6, dry: true }); if (kind === 'trex' || kind === 'lion' || kind === 'lioness') this.voice(kind === 'trex' ? 'trex-growl' : 'lion-grunt', 1); else this.tone(120 / Math.sqrt(size / 3), 44, 0.3, 0.6, { dry: true, atk: 0.005 }); }
  dodge() { this.hiss(5200, 500, 0.34, 0.5, { q: 0.8, atk: 0.004, dry: true }); this.tone(1760, 1770, 0.9, 0.09, { ui: true, atk: 0.002, wet: 1 }); this.tone(2640, 2650, 0.7, 0.05, { at: 0.03, ui: true, atk: 0.002, wet: 1 }); this.tone(190, 60, 0.7, 0.4, { ui: true, atk: 0.01 }); }
  counter(size: number) { this.thud(size, 1); this.hiss(6400, 420, 0.2, 0.9, { q: 0.4, atk: 0.002, dry: true }); this.tone(220, 32, 0.5, 0.9, { ui: true, atk: 0.003 }); [0, 7, 12].forEach((s, i) => this.bell(hz(392, s), 0.06, 0.06 + i * 0.05)); }
  nemesis() { [0, 1, 6].forEach((s, i) => this.tone(hz(65, s), hz(65, s) * 0.99, 2.8, 0.26, { at: i * 0.16, type: 'sawtooth', cut: 420, atk: 0.08, wet: 1, ui: true })); this.tone(40, 28, 2.4, 0.6, { ui: true, atk: 0.01 }); }
  summon(kind: string, size: number) { this.nemesis(); if (kind === 'trex') this.voice('trex', 0.9, 1); else if (kind === 'lion') this.voice('lion', 0.9, 1); else if (WARNS[kind]) this.voice(WARNS[kind]!, 0.9, clamp(size / 6, 0.7, 1.4)); }
  /** The rally: this body's own voice, long and twice over. */
  whistle(form: FormId) { const v: Partial<Record<FormId, VoiceName>> = { whale: 'whale', orca: 'orca', lion: 'lion-grunt', trex: 'trex-growl', velociraptor: 'raptor', pteranodon: 'pteranodon', bird: 'gull', mosasaurus: 'mosasaur', crab: 'crab' }, n = v[form] ?? 'whistle'; this.voice(n, 1.3); if (n !== 'whale') this.voice(n, 1.1, 1, 0.75); [0, 7, 12].forEach((s, i) => this.tone(hz(294, s), hz(294, s), 1.1, 0.05, { at: 0.15 + i * 0.16, atk: 0.05, wet: 1.1, ui: true })); }
  /** Lub-dub, from the inside: 0..1 how near the heart is. */ heartbeat(k: number) { this.tone(58, 36, 0.24, 0.6 * k, { ui: true, atk: 0.008 }); this.tone(50, 32, 0.28, 0.42 * k, { ui: true, at: 0.24, atk: 0.01 }); }
  chime(n: number) { this.bell(hz(523, PENTA[Math.min(10, n)]), 0.075); }
  cosmic() { [0, 4, 7, 12, 16, 19, 24, 28].forEach((k, i) => this.bell(hz(196, k), 0.12, i * 0.09)); }
}
