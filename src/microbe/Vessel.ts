import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, damp, smooth, TAU } from '../core/math';
import type { ZoneId } from './forms';

/** Places along the loop, 0..1, and half the length of each. */
export const ZONES: Record<Exclude<ZoneId, 'vessel'>, { at: number; half: number; wide: number }> = { gut: { at: 0.24, half: 0.095, wide: 7.6 }, gills: { at: 0.5, half: 0.085, wide: 6.6 }, heart: { at: 0.77, half: 0.07, wide: 9.2 } };
/** Where you come in, and where the way out opens in the wall. */ export const ENTRY = 0.03, EXIT = { u: 0.955, a: 0.5 };
const N = 480, PIPE = 5.2, UP = new Vector3(0, 1, 0);
export const lap = (a: number, b: number) => { const d = (((a - b) % 1) + 1.5) % 1; return d - 0.5; };
export interface Place { /** Along the loop, 0..1. */ u: number; /** From the middle, in units. */ d: number; /** Round the wall. */ a: number; i: number }

/** The inside of an animal as one winding loop: blood vessels, and three great rooms that they run through. Only shape and current, with nothing drawn. */
export class Vessel {
  readonly n = N; readonly p: Vector3[] = []; readonly t: Vector3[] = []; /** Across, and up, at each point. */ readonly x: Vector3[] = []; readonly y: Vector3[] = []; readonly length: number; readonly ds: number; bpm = 50; time = 0; /** 0..1, how hard the heart is squeezing now. */ beat = 0; calm = false;
  constructor() {
    const c = new CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU, r = 1 + 0.13 * Math.sin(a * 3 + 0.6); return new Vector3(Math.sin(a) * 66 * r, 6 * Math.sin(a * 2 + 0.4) + 3 * Math.sin(a * 3), Math.cos(a) * 47 * r); }), true, 'centripetal'); c.arcLengthDivisions = 1200; this.length = c.getLength(); this.ds = this.length / N;
    for (let i = 0; i < N; i++) { const t = c.getTangentAt(i / N).normalize(), x = new Vector3().crossVectors(t, UP).normalize(); this.p.push(c.getPointAt(i / N)); this.t.push(t); this.x.push(x); this.y.push(new Vector3().crossVectors(x, t)); }
  }
  /** How much this is each room, 0..1. */ weight(z: Exclude<ZoneId, 'vessel'>, u: number) { const Z = ZONES[z]; return 1 - smooth(Z.half - 0.03, Z.half + 0.022, Math.abs(lap(u, Z.at))); }
  zone(u: number): ZoneId { for (const z of ['gut', 'gills', 'heart'] as const) if (this.weight(z, u) > 0.5) return z; return 'vessel'; }
  /** From the middle to the wall. */ radius(u: number) { let r = PIPE + 0.5 * Math.sin(u * TAU * 9) * (1 - this.weight('gut', u)); for (const z of ['gut', 'gills', 'heart'] as const) r += ZONES[z].wide * this.weight(z, u) ** 1.4; return r; }
  /** The same, as the heart squeezes. */ now(u: number) { return this.radius(u) * (1 - (this.calm ? 0.02 : 0.075) * this.beat * this.weight('heart', u)); }
  /** Units a second along the middle: quick in the pipes, slow in the gut, and in the heart it comes in surges. */
  current(u: number) { const h = this.weight('heart', u); return (4.6 - 3.4 * this.weight('gut', u) - 1.9 * this.weight('gills', u) - 1.2 * h) * (1 + (0.35 + h * 1.5) * this.beat); }
  /** What it is at a point: fastest in the middle and nearly still at the wall. */ flow(q: Place, out: Vector3) { const k = q.d / this.radius(q.u); return out.copy(this.t[q.i]).multiplyScalar(this.current(q.u) * Math.max(0.12, 1 - k * k)); }
  step(dt: number) { this.time += dt; const ph = (this.time * this.bpm) / 60 % 1; const thump = (at: number, w: number) => Math.exp(-(((ph - at) / w) ** 2)); this.beat = damp(this.beat, Math.max(thump(0.12, 0.07), 0.6 * thump(0.36, 0.08)), 30, dt); }
  private readonly v = new Vector3();
  /** Where a point is in the loop. Looks near `from` first; without one, everywhere. */
  find(p: Vector3, q: Place, fresh = false) {
    let best = q.i, bd = Infinity; const look = (i: number) => { const k = (i + N) % N, d = this.p[k].distanceToSquared(p); if (d < bd) { bd = d; best = k; } }; if (fresh) for (let i = 0; i < N; i++) look(i); else for (let i = -8; i <= 8; i++) look(q.i + i);
    const v = this.v.copy(p).sub(this.p[best]), s = clamp(v.dot(this.t[best]), -this.ds, this.ds); v.addScaledVector(this.t[best], -s); q.i = best; q.u = (((best + s / this.ds) / N) + 1) % 1; q.d = v.length(); q.a = Math.atan2(v.dot(this.y[best]), v.dot(this.x[best])); return q;
  }
  /** The point `d` from the middle, `a` round from the side, at `u`. */
  point(u: number, d: number, a: number, out: Vector3) { const f = (((u % 1) + 1) % 1) * N, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f), c = Math.cos(a) * d, s = Math.sin(a) * d; return out.set(0, 0, 0).addScaledVector(this.p[i], 1 - k).addScaledVector(this.p[j], k).addScaledVector(this.x[i], c * (1 - k)).addScaledVector(this.x[j], c * k).addScaledVector(this.y[i], s * (1 - k)).addScaledVector(this.y[j], s * k); }
  /** Keep a body of this size off the wall. @returns whether it was touching. */
  hold(p: Vector3, q: Place, size: number) { const most = Math.max(0.5, this.now(q.u) - 0.7 - size); if (q.d <= most) return false; this.point(q.u, most, q.a, p); q.d = most; return true; }
}
