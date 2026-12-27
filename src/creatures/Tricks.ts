import { Quaternion, Vector3 } from 'three';
import type { Ctl } from '../core/Input';
import { TAU } from '../core/math';

export type TrickId = 'backflip' | 'frontflip' | 'barrel' | 'spin' | 'corkscrew';
interface TrickDef { name: string; points: number; axis: (dir: number) => [number, number, number] }
/** Axes are in body space: +x is nose-up, -z is ahead. */
export const TRICKS: Record<TrickId, TrickDef> = {
  backflip:  { name: 'Backflip',    points: 120, axis: () => [1, 0, 0] },
  frontflip: { name: 'Frontflip',   points: 120, axis: () => [-1, 0, 0] },
  barrel:    { name: 'Barrel roll', points: 90,  axis: (d) => [0, 0, -d] },
  spin:      { name: '360 spin',    points: 100, axis: (d) => [0, -d, 0] },
  corkscrew: { name: 'Corkscrew',   points: 150, axis: (d) => [0.55, 0, -d] },
};
const CYCLE: TrickId[] = ['backflip', 'barrel', 'spin', 'frontflip', 'corkscrew'], COUNT = ['', '', 'Double', 'Triple', 'Quadruple'], isFlip = (t: TrickId) => t === 'backflip' || t === 'frontflip';

/** Read the stick the way a player means it. */
export function pickTrick(x: number, y: number, last: TrickId | undefined): TrickId | null {
  const ax = Math.abs(x), ay = Math.abs(y); if (Math.max(ax, ay) < 0.35) return null;
  if (Math.min(ax, ay) > 0.45 * Math.max(ax, ay) && Math.min(ax, ay) > 0.35) return 'corkscrew';
  if (ay > ax) return y > 0 ? 'backflip' : 'frontflip'; return last === 'barrel' ? 'spin' : 'barrel';
}
/** `DOUBLE FLIP`, `BARREL ROLL`: what just happened, given everything so far this leap. */
export function callout(log: readonly TrickId[]) {
  const last = log[log.length - 1]; let n = 0; for (let i = log.length - 1; i >= 0 && (log[i] === last || (isFlip(last) && isFlip(log[i]))); i--) n++;
  const name = n > 1 && isFlip(last) ? 'flip' : TRICKS[last].name; return n > 1 ? `${COUNT[Math.min(4, n)]} ${name}` : name;
}

const AX = new Vector3();
/** One leap's worth of acrobatics. Rotation is a single whole turn about one axis, so every trick ends exactly where it began. */
export class Tricks {
  cur: TrickId | null = null; t = 0; readonly log: TrickId[] = []; readonly q = new Quaternion(); private dir = 1; private dur = 0.6; private held = true; private chain = false; private queued: Ctl | null = null; private cycle = 0;
  constructor(private readonly tempo: number) {}
  /** 0..1 speed of rotation, for spray and wind. */
  get whirl() { return this.cur ? Math.sin(Math.PI * Math.min(1, this.t)) : 0; }
  get angle() { const t = Math.min(1, this.t); return TAU * (0.35 * t + 0.65 * t * t * (3 - 2 * t)); }
  takeOff(c: Ctl) { this.log.length = 0; this.held = Math.hypot(c.x, c.y) > 0.3; this.chain = false; this.queued = null; }
  trigger(x: number, y: number): boolean {
    if (this.cur) { if (this.t > 0.3) this.queued = { x, y, boost: false }; return false; }
    const id = pickTrick(x, y, this.log[this.log.length - 1]) ?? CYCLE[this.cycle++ % CYCLE.length]; this.cur = id; this.t = 0; this.dir = x < -0.2 ? -1 : 1; this.dur = this.tempo * (id === 'corkscrew' ? 1.15 : id === 'barrel' ? 0.85 : 1); this.log.push(id); return true;
  }
  step(dt: number, air: boolean, c: Ctl | null) {
    if (this.cur) {
      this.t += (dt / this.dur) * (air ? 1 : 1.7); if (this.t >= 1) { this.cur = null; this.t = 0; const k = this.queued; this.queued = null; if (air && k) this.trigger(k.x, k.y); }
    }
    if (air && c) { // a fresh flick starts a trick; keep holding to chain more of the same
      const m = Math.hypot(c.x, c.y); if (m < 0.3) this.held = this.chain = false; else if (m > 0.6 && (!this.held || this.chain) && !this.cur) { this.held = this.chain = true; this.trigger(c.x, c.y); }
    }
    if (this.cur) this.q.setFromAxisAngle(AX.set(...TRICKS[this.cur].axis(this.dir)).normalize(), this.angle); else this.q.identity();
  }
  clear() { this.cur = null; this.t = 0; this.log.length = 0; this.queued = null; this.held = true; this.chain = false; this.cycle = 0; this.q.identity(); }
}
