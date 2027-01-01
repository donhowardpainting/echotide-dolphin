/** How many pixels the sea is drawn with, steered by how long each frame takes. Resolution goes down only when frames are late, and is tried again once they have been on time for a while. */
export interface ScalerRange { /** As low as it may go, a share of full resolution. */ floor: number; /** Where it begins. */ start?: number }

/** A frame is late over this many milliseconds (about 48 a second, so that a 50 Hz screen is never late), very late over the next, and on time under the last. */
const LATE = 20.6, CRAWL = 29, FINE = 17.6, /** Seconds to a reading. */ WINDOW = 1, /** Seconds after a change in which the new picture is still settling. */ SETTLE = 0.6, /** On time for this long before it tries a step up, and the longest it ever waits. */ PATIENCE = 6, LONGEST = 120, UP = 0.1, /** A late reading this soon after a step up was that step's doing. */ BLAME = 12, /** Seconds to leave it alone where fewer pixels made no difference, doubled each time up to the next. */ LEAVE = 45, LEAVES = 720, /** What a phone saving its battery takes over a frame, whatever is in it. */ SAVER = 1000 / 30;

export class Scaler {
  k: number; /** As high as it may go: lowered only when the graphics memory was taken away. */ private top = 1; private floor: number;
  private t = 0; private n = 0; private sum = 0; private calm = SETTLE; private fine = 0; private late = 0; private wait = PATIENCE; private since = 1e3; private held = 0; private leave = LEAVE; private saver = false;
  /** What it was before the last steps down, and how long a frame took then. */ private before: { k: number; ms: number; steps: number } | null = null;
  constructor(r: ScalerRange) { this.floor = Math.min(1, r.floor); this.k = Math.max(this.floor, Math.min(1, r.start ?? 1)); }
  /** Still late, with as few pixels as it is allowed or where fewer make no difference: something else has to give. */ get strained() { return this.late > 2 && !this.saver && (this.held > 0 || this.k <= this.floor + 0.001); }
  /** Another range, for another setting; it starts again from full. */
  range(r: ScalerRange) { this.floor = Math.min(this.top, r.floor); this.k = Math.max(this.floor, Math.min(this.top, r.start ?? 1)); this.fine = this.late = this.held = 0; this.wait = PATIENCE; this.since = 1e3; this.before = null; this.rest(); }
  /** Never above this share of what it is now, for the rest of the visit. */
  cut(share: number) { this.k = Math.max(0.5, this.k * share); this.top = this.k; this.floor = Math.min(this.floor, this.top); this.before = null; this.rest(); }
  /** Forget the reading under way: something other than drawing took the time. */
  rest() { this.t = this.n = this.sum = 0; this.calm = SETTLE; }
  private to(k: number) { this.k = Math.max(this.floor, Math.min(this.top, k)); this.fine = 0; this.rest(); return true; }
  /** One frame, in seconds. @returns whether the size has changed. */
  step(real: number): boolean {
    if (real > 0.2) { this.rest(); return false; } this.since += real; if (this.held > 0) this.held -= real; if (this.calm > 0) { this.calm -= real; return false; }
    this.t += real; this.sum += real * 1000; this.n++; if (this.t < WINDOW) return false; const ms = this.sum / this.n; this.t = this.n = this.sum = 0;
    if (ms <= LATE) { this.late = 0; this.before = null; if (ms > FINE) { this.fine = 0; return false; } this.fine += WINDOW; if (this.k >= this.top - 0.001 || this.fine < this.wait) return false; this.since = 0; return this.to(this.k + UP); }
    this.fine = 0; this.late++; this.saver = Math.abs(ms - SAVER) < 0.7; if (this.held > 0) return false; if (ms < CRAWL && this.late < 2) return false;
    /* two steps down and no faster: it is not the pixels. A battery saver holds a phone to 30 whatever is drawn, so it may as well be sharp */
    const b = this.before; if (b && b.steps >= 2 && ms > b.ms * 0.93) { this.held = this.leave; this.leave = Math.min(LEAVES, this.leave * 2); this.before = null; return this.k < b.k ? this.to(b.k) : false; }
    if (this.k <= this.floor + 0.001) return false; if (this.since < BLAME) this.wait = Math.min(LONGEST, this.wait * 2); if (b) b.steps++; else this.before = { k: this.k, ms, steps: 1 }; return this.to(this.k * (ms > CRAWL ? 0.78 : 0.88));
  }
}
