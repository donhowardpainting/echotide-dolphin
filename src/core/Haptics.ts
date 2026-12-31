import { settings } from './Settings';

/** Distinct things a hand can feel. */
export type Feel = 'sonar' | 'song' | 'pulse' | 'breach' | 'splash' | 'dash' | 'strike' | 'hit' | 'eat' | 'hurt' | 'trick' | 'thud' | 'morph' | 'possess'
  | 'smash' | 'forge' | 'tide' | 'quake' | 'sling' | 'supernova' | 'telegraph' | 'dodge' | 'counter' | 'nemesis' | 'reclaim' | 'rally' | 'tick'
  | 'stun' | 'trap' | 'veil' | 'shield' | 'rush' | 'slam' | 'grab' | 'strobe' | 'climb' | 'sense' | 'rank'
  | 'wonder' | 'bloom' | 'gift' | 'ebb' | 'wake';
/** One pulse: milliseconds, the heavy low motor, the light high one, and a gap before it. */
interface Pulse { ms: number; strong: number; weak: number; after?: number }
/** `rank` decides who wins when two land together: a splash is never cut short by a dash. */
const FEELS: Record<Feel, { rank: number; pulses: Pulse[] }> = {
  sonar:   { rank: 1, pulses: [{ ms: 45, strong: 0, weak: 0.55 }, { ms: 70, strong: 0.05, weak: 0.28, after: 130 }] }, // out, and back
  pulse:   { rank: 1, pulses: [{ ms: 110, strong: 0.2, weak: 0.45 }] },
  song:    { rank: 2, pulses: [{ ms: 420, strong: 0.55, weak: 0.25 }] },
  trick:   { rank: 1, pulses: [{ ms: 60, strong: 0.1, weak: 0.5 }] },
  dash:    { rank: 2, pulses: [{ ms: 130, strong: 0.35, weak: 0.65 }] },
  eat:     { rank: 2, pulses: [{ ms: 60, strong: 0.5, weak: 0.3 }, { ms: 60, strong: 0.35, weak: 0.2, after: 90 }] },
  strike:  { rank: 3, pulses: [{ ms: 90, strong: 0.7, weak: 0.4 }] },
  thud:    { rank: 3, pulses: [{ ms: 120, strong: 0.6, weak: 0.1 }] },
  hit:     { rank: 4, pulses: [{ ms: 150, strong: 0.9, weak: 0.6 }] },
  breach:  { rank: 4, pulses: [{ ms: 200, strong: 0.45, weak: 0.9 }] }, // spray
  splash:  { rank: 5, pulses: [{ ms: 280, strong: 1, weak: 0.45 }] }, // weight
  hurt:    { rank: 5, pulses: [{ ms: 240, strong: 1, weak: 0.8 }] },
  morph:   { rank: 4, pulses: [{ ms: 220, strong: 0.15, weak: 0.4 }, { ms: 320, strong: 0.6, weak: 0.2, after: 240 }] }, // a rising hum, then arrival
  possess: { rank: 4, pulses: [{ ms: 90, strong: 0.15, weak: 0.6 }, { ms: 170, strong: 0.65, weak: 0.3, after: 140 }] }, // two heartbeats
  tick:      { rank: 0, pulses: [{ ms: 24, strong: 0, weak: 0.4 }] },
  smash:     { rank: 3, pulses: [{ ms: 55, strong: 0.85, weak: 1 }, { ms: 80, strong: 0.2, weak: 0.4, after: 75 }] }, // a crack, then splinters
  forge:     { rank: 5, pulses: [{ ms: 90, strong: 1, weak: 1 }, { ms: 260, strong: 0.7, weak: 0.3, after: 130 }, { ms: 180, strong: 0.25, weak: 0.5, after: 270 }] },
  tide:      { rank: 2, pulses: [{ ms: 260, strong: 0.5, weak: 0.1 }] },
  quake:     { rank: 5, pulses: [{ ms: 220, strong: 1, weak: 0.5 }, { ms: 340, strong: 0.7, weak: 0.15, after: 240 }] },
  sling:     { rank: 3, pulses: [{ ms: 90, strong: 0.15, weak: 0.5 }, { ms: 150, strong: 0.55, weak: 0.9, after: 95 }] }, // in, round, and away
  supernova: { rank: 9, pulses: [{ ms: 140, strong: 1, weak: 1 }, { ms: 700, strong: 1, weak: 0.7, after: 230 }, { ms: 900, strong: 0.55, weak: 0.2, after: 720 }] },
  telegraph: { rank: 3, pulses: [{ ms: 60, strong: 0.2, weak: 0.3 }, { ms: 80, strong: 0.4, weak: 0.45, after: 210 }, { ms: 120, strong: 0.65, weak: 0.65, after: 210 }] }, // closing in
  dodge:     { rank: 7, pulses: [{ ms: 40, strong: 0, weak: 1 }, { ms: 170, strong: 0.8, weak: 0.35, after: 110 }] },
  counter:   { rank: 7, pulses: [{ ms: 200, strong: 1, weak: 1 }] },
  nemesis:   { rank: 6, pulses: [{ ms: 160, strong: 0.9, weak: 0.1 }, { ms: 420, strong: 0.9, weak: 0.2, after: 260 }] },
  reclaim:   { rank: 8, pulses: [{ ms: 90, strong: 0.4, weak: 0.9 }, { ms: 90, strong: 0.6, weak: 0.9, after: 140 }, { ms: 380, strong: 1, weak: 0.8, after: 140 }] },
  // version 8: the second and third abilities
  stun:      { rank: 6, pulses: [{ ms: 60, strong: 0.3, weak: 1 }, { ms: 140, strong: 0.55, weak: 0.7, after: 80 }] },
  trap:      { rank: 6, pulses: [{ ms: 160, strong: 0.15, weak: 0.35 }, { ms: 180, strong: 0.3, weak: 0.45, after: 170 }, { ms: 220, strong: 0.5, weak: 0.55, after: 190 }] }, // bubbles, gathering
  veil:      { rank: 6, pulses: [{ ms: 260, strong: 0.05, weak: 0.38 }, { ms: 200, strong: 0.02, weak: 0.14, after: 270 }] }, // fading out
  shield:    { rank: 6, pulses: [{ ms: 70, strong: 0.8, weak: 0.1 }, { ms: 70, strong: 0.8, weak: 0.1, after: 110 }] }, // shut, and locked
  rush:      { rank: 6, pulses: [{ ms: 90, strong: 0.4, weak: 0.7 }, { ms: 240, strong: 0.7, weak: 0.9, after: 95 }] },
  slam:      { rank: 6, pulses: [{ ms: 170, strong: 1, weak: 0.8 }, { ms: 320, strong: 0.7, weak: 0.2, after: 180 }] },
  grab:      { rank: 6, pulses: [{ ms: 80, strong: 0.6, weak: 0.6 }, { ms: 380, strong: 0.85, weak: 0.25, after: 110 }] },
  strobe:    { rank: 6, pulses: [{ ms: 45, strong: 0.1, weak: 1 }, { ms: 45, strong: 0.1, weak: 0.9, after: 95 }, { ms: 45, strong: 0.1, weak: 0.8, after: 95 }] },
  climb:     { rank: 6, pulses: [{ ms: 200, strong: 0.15, weak: 0.3 }, { ms: 260, strong: 0.25, weak: 0.65, after: 200 }] },
  sense:     { rank: 6, pulses: [{ ms: 90, strong: 0.45, weak: 0.1 }, { ms: 130, strong: 0.55, weak: 0.15, after: 220 }] }, // a heartbeat that is not yours
  rank:      { rank: 8, pulses: [{ ms: 80, strong: 0.2, weak: 0.7 }, { ms: 80, strong: 0.35, weak: 0.8, after: 130 }, { ms: 260, strong: 0.7, weak: 0.9, after: 130 }] },
  // the good moments, and the hard one
  wonder:    { rank: 8, pulses: [{ ms: 160, strong: 0.05, weak: 0.3 }, { ms: 200, strong: 0.15, weak: 0.5, after: 190 }, { ms: 360, strong: 0.35, weak: 0.25, after: 230 }] }, // a breath in, and held
  bloom:     { rank: 8, pulses: [{ ms: 180, strong: 0.1, weak: 0.25 }, { ms: 220, strong: 0.25, weak: 0.5, after: 200 }, { ms: 260, strong: 0.5, weak: 0.8, after: 240 }, { ms: 420, strong: 0.3, weak: 0.2, after: 290 }] }, // opening
  gift:      { rank: 6, pulses: [{ ms: 50, strong: 0.1, weak: 0.5 }, { ms: 110, strong: 0.25, weak: 0.6, after: 100 }] },
  ebb:       { rank: 9, pulses: [{ ms: 300, strong: 0.7, weak: 0.3 }, { ms: 360, strong: 0.4, weak: 0.12, after: 380 }, { ms: 460, strong: 0.18, weak: 0.04, after: 460 }] }, // a heart, slowing
  wake:      { rank: 6, pulses: [{ ms: 260, strong: 0.05, weak: 0.22 }, { ms: 220, strong: 0.3, weak: 0.4, after: 300 }] },
  rally:     { rank: 4, pulses: [{ ms: 170, strong: 0.25, weak: 0.55 }, { ms: 300, strong: 0.6, weak: 0.35, after: 220 }] },
};
export interface Rumble { feel: Feel; type: 'dual-rumble' | 'pulse'; duration: number; strongMagnitude: number; weakMagnitude: number; at: number }
type Motor = { playEffect?: (type: string, o: object) => Promise<unknown> | undefined; pulse?: (value: number, ms: number) => Promise<unknown> | undefined };

/** Rumble, wherever the browser and the controller have it, and nothing at all where they do not. */
export class Haptics {
  /** The last few pulses actually sent, newest last. */ readonly log: Rumble[] = []; private until = 0; private rank = 0; private timers: number[] = [];
  /** @param pad the controller in the player's hands now, or null when they are using something else. */
  constructor(private readonly pad: () => Gamepad | null) {}
  play(feel: Feel, k = 1) {
    if (!settings.vibration || !this.pad()) return; const f = FEELS[feel], now = performance.now(); if (now < this.until && f.rank < this.rank) return; this.stop(); this.rank = f.rank; let at = 0;
    for (const p of f.pulses) { at += p.after ?? 0; if (at) this.timers.push(window.setTimeout(() => this.send(feel, p, k), at)); else this.send(feel, p, k); this.until = now + at + p.ms; }
  }
  /** Drop pulses still waiting their turn. */
  stop() { for (const t of this.timers) clearTimeout(t); this.timers.length = 0; this.until = 0; }
  private send(feel: Feel, p: Pulse, k: number) {
    const pad = this.pad() as unknown as { vibrationActuator?: Motor | null; hapticActuators?: Motor[] } | null, unit = (v: number) => Math.round(Math.min(1, Math.max(0, v * k)) * 100) / 100, strong = unit(p.strong), weak = unit(p.weak); if (!pad) return;
    try {
      const v = pad.vibrationActuator, old = pad.hapticActuators?.[0]; let type: Rumble['type'], done: Promise<unknown> | undefined;
      if (v?.playEffect) { type = 'dual-rumble'; done = v.playEffect(type, { startDelay: 0, duration: p.ms, strongMagnitude: strong, weakMagnitude: weak }); }
      else if (old?.pulse) { type = 'pulse'; done = old.pulse(Math.max(strong, weak), p.ms); } else return;
      done?.catch?.(() => { /* unplugged mid-pulse, or the page is hidden */ }); this.log.push({ feel, type, duration: p.ms, strongMagnitude: strong, weakMagnitude: weak, at: Math.round(performance.now()) }); if (this.log.length > 24) this.log.shift();
    } catch { /* an actuator that is there in name only */ }
  }
}
