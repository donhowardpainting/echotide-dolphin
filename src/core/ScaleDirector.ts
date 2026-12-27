import { FORMS, WORLDS, type FormId, type WorldId } from './forms';
import { clamp, damp } from './math';

export interface Hop { from: WorldId; to: WorldId; form: FormId; dur: number; t: number; inward: boolean; swapped: boolean }

/** Owns the one continuous physical scale (log10 metres) and the chain of lens dives between worlds. */
export class ScaleDirector {
  world: WorldId = 'ocean'; log = Math.log10(2.5); hop: Hop | null = null; private queue: Hop[] = [];
  onSwap = (_h: Hop) => {}; onArrive = (_h: Hop) => {}; onStart = (_h: Hop) => {};
  get busy() { return !!this.hop || this.queue.length > 0; }
  set(world: WorldId, form: FormId) { this.world = world; this.hop = null; this.queue = []; this.log = Math.log10(FORMS[form].metres); }
  /** Travel through every world in between; nothing is skipped, long trips just run faster. */
  plan(to: WorldId, form: FormId, host: FormId, pace = 1) {
    const a = WORLDS.indexOf(this.world), b = WORLDS.indexOf(to), n = Math.abs(b - a), d = Math.sign(b - a); if (!n || this.busy) return false;
    for (let i = 0; i < n; i++) { const f = WORLDS[a + d * i], t = WORLDS[a + d * (i + 1)]; this.queue.push({ from: f, to: t, form: i === n - 1 ? form : t === 'ocean' ? host : (t as FormId), dur: (n === 1 ? 1.9 : 1.05) * pace, t: 0, inward: d > 0, swapped: false }); } return true;
  }
  /** Step sideways to another time: a single lens hop between any two worlds, on the ladder or off it. */
  leap(to: WorldId, form: FormId, dur = 2, inward = true) { if (this.busy || to === this.world) return false; this.queue.push({ from: this.world, to, form, dur, t: 0, inward, swapped: false }); return true; }
  step(dt: number, form: FormId) {
    if (!this.hop && this.queue.length) { this.hop = this.queue.shift()!; this.onStart(this.hop); }
    const h = this.hop; if (!h) { this.log = damp(this.log, Math.log10(FORMS[form].metres), 3.2, dt); return; }
    h.t = Math.min(1, h.t + dt / h.dur); const a = Math.log10(FORMS[form].metres), b = Math.log10(FORMS[h.form].metres); this.log = damp(this.log, h.swapped ? a : b, 3.4, dt);
    if (!h.swapped && h.t > 0.5) { h.swapped = true; this.world = h.to; this.onSwap(h); } if (h.t >= 1) { this.hop = null; this.onArrive(h); }
  }
  /** Lens opening, 0 = only the larger world, 1 = only the smaller. */
  get p() { const h = this.hop; if (!h) return 0; const t = clamp(h.t, 0, 1), e = t * t * t * (t * (t * 6 - 15) + 10); return h.inward ? e : 1 - e; }
}
