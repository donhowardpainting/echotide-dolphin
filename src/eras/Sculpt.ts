import { BufferAttribute, Color } from 'three';
import { noise3 } from '../core/math';
import { Geo, type V3 } from '../creatures/Geo';

export type RGB = [number, number, number];
/** Surface kinds, stored in the alpha of every vertex colour. */
export const COAT = 0, HARD = 1, EYEBALL = 2, SKIN = 3, HAIR = 4;
/** Part ids the beast shader animates. Everything else rides on the spine, neck and tail. */
export const TRUNK = 0, WING = 1, LIMB = 5, JAW = 13;

export const hex = (h: string): RGB => { const c = new Color(h); return [c.r, c.g, c.b]; };
export const mix = (a: RGB, b: RGB, t: number): RGB => { const k = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
export const scaled = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

type Dye = RGB | ((x: number, y: number, z: number, u: number) => RGB);

/** A Geo that also paints: after sculpting some parts, `dye` colours everything added since the last coat. */
export class Sculpt extends Geo {
  private tint: number[] = []; private done = 0; private readonly joints = new Map<string, [V3, V3]>();
  dye(c: Dye, kind = COAT) {
    for (let i = this.done; i < this.n; i++) { const k = typeof c === 'function' ? c(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2], this.part[i * 4 + 1]) : c; this.tint.push(k[0], k[1], k[2], kind); }
    this.done = this.n; return this;
  }
  /** Both sides at once: `f` is handed +1 and -1. */
  pair(f: (s: 1 | -1) => void) { f(1); f(-1); return this; }

  /** A jointed leg: hip to knee swings from the hip, the rest also bends at the knee. `phase` is its place in the stride. */
  leg(s: 1 | -1, hip: V3, knee: V3, rest: V3[], rUp: number[], rLow: number[], phase: number, seg = 10) {
    const m = (p: V3): V3 => [p[0] * s, p[1], p[2]], mid: V3 = [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2, (hip[2] + knee[2]) / 2 + (hip[2] - knee[2]) * 0.12];
    const top: V3 = [hip[0] - rUp[0] * 0.75, hip[1] + rUp[0] * 0.95, hip[2] - rUp[0] * 0.1], k = rLow[0] * 1.06; // the haunch closes to a dome inside the flank, and both halves meet at one width
    const from = this.n; this.joints.set(`${s}/${phase}/${hip[2] < 0}`, [m(hip), m(knee)]); this.pivots(m(hip), m(knee)); this.tube([m(top), m([(top[0] + hip[0]) / 2, (top[1] + hip[1]) / 2, hip[2]]), m(hip), m(mid), m(knee)], [rUp[0] * 0.05, rUp[0] * 0.66, rUp[0], rUp[1], k], seg + 4, [LIMB, 0, phase, s], 5);
    for (let i = from; i < this.n; i++) { const u = this.part[i * 4 + 1], c = (hip[0] + (knee[0] - hip[0]) * Math.max(0, u * 2 - 1)) * s, flat = 0.62 + 0.38 * u * u; this.pos[i * 3] = c + (this.pos[i * 3] - c) * flat; } // a thigh is a slab of muscle, not a pipe
    this.blob(m(knee), [k, k * 1.04, k], 6, seg, [LIMB, 1, phase, s * 2]); this.tube([m(knee), ...rest.map(m)], rLow, seg, [LIMB, 1, phase, s * 2], 4); return this;
  }
  /** Something fixed to the lower half of a leg already sculpted: the last one, or say whether it is a front one. */
  readonly foot = (s: 1 | -1, phase: number, front?: boolean) => { const j = front === undefined ? undefined : this.joints.get(`${s}/${phase}/${front}`); if (j) this.pivots(...j); return [LIMB, 1, phase, s * 2]; };
  /** Tapered spike from `a` to `b`. */
  spike(a: V3, b: V3, r: number, part: number[] = [TRUNK, 0, 0, 0], seg = 6, bend: V3 = [0, 0, 0]) { return this.tube([a, [(a[0] + b[0]) / 2 + bend[0], (a[1] + b[1]) / 2 + bend[1], (a[2] + b[2]) / 2 + bend[2]], b], [r, r * 0.66, r * 0.06], seg, part, 3); }
  /** Skin stretched between rays: each ray is a polyline from the body outward. Trailing edges scallop inward between them. */
  membrane(rays: V3[][], part: (u: number, v: number) => number[], cols = 5, rows = 9, scallop = 0.16) {
    const at = (r: V3[], u: number): V3 => { const x = u * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x)), t = x - i; return [r[i][0] + (r[i + 1][0] - r[i][0]) * t, r[i][1] + (r[i + 1][1] - r[i][1]) * t, r[i][2] + (r[i + 1][2] - r[i][2]) * t]; };
    for (let k = 0; k < rays.length - 1; k++) {
      const base = this.n; for (let j = 0; j <= cols; j++) for (let i = 0; i <= rows; i++) { const t = j / cols, cut = 1 - scallop * 4 * t * (1 - t), u = (i / rows) * cut, a = at(rays[k], u), b = at(rays[k + 1], u), sag = 0.05 * Math.sin(Math.PI * t) * u; this.v(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * Math.hypot(b[0] - a[0], b[2] - a[2]), a[2] + (b[2] - a[2]) * t, (k + t) * 1.7, u, part(u, (k + t) / (rays.length - 1))); }
      for (let j = 0; j < cols; j++) for (let i = 0; i < rows; i++) { const q = base + j * (rows + 1) + i; this.idx.push(q, q + 1, q + rows + 1, q + 1, q + rows + 2, q + rows + 1); }
    }
    return this;
  }
  finish() { const g = super.build(true); g.setAttribute('aCol', new BufferAttribute(new Float32Array(this.tint), 4)); return g; }
}
/** Blotchy variation for a painted coat. */
export const mottle = (c: RGB, x: number, y: number, z: number, f: number, k = 0.22): RGB => scaled(c, 1 + k * noise3(x * f, y * f, z * f));
