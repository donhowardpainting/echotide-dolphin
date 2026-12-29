import { BufferAttribute, Color } from 'three';
import { noise3, rng } from '../core/math';
import { Geo, spline, type Station, type V3 } from '../creatures/Geo';

export type RGB = [number, number, number];
/** Surface kinds, stored in the alpha of every vertex colour. */
export const COAT = 0, HARD = 1, EYEBALL = 2, SKIN = 3, HAIR = 4, /** A flat card of many hairs. */ FUR = 5, /** A whole eye: lids, rim, iris and pupil, painted by the shader. */ IRIS = 6, /** Bare damp skin: noses, lips, pads. */ LEATHER = 7;
/** Part ids the beast shader animates. Everything else rides on the spine, neck and tail. */
export const TRUNK = 0, WING = 1, LIMB = 5, /** Laid flat when running, stalking or roaring. */ EAR = 11, JAW = 13;

export const hex = (h: string): RGB => { const c = new Color(h); return [c.r, c.g, c.b]; };
export const mix = (a: RGB, b: RGB, t: number): RGB => { const k = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
export const scaled = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]) || 1e-9;
export const unit3 = (a: V3): V3 => { const l = len3(a); return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth01 = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** The space inside one or more lofted bodies, so hair can lie on them and limbs can melt into them. */
export class Hull {
  private readonly rows: number[][][];
  constructor(...bodies: Station[][]) { this.rows = bodies.map((b) => { const r = b.map((s) => [s[0], s[1], s[2], s[3], s[4] ?? 0]); return Array.from({ length: 81 }, (_, i) => spline(r, i / 80)); }); }
  /** Half width, height above and below the centreline, and the centreline, of one body at z. */
  private at(k: number, z: number) { const r = this.rows[k]; if (z < r[0][0] || z > r[80][0]) return null; let a = 0, b = 80; while (b - a > 1) { const m = (a + b) >> 1; if (r[m][0] <= z) a = m; else b = m; } const t = (z - r[a][0]) / Math.max(1e-9, r[b][0] - r[a][0]); return r[a].map((v, i) => v + (r[b][i] - v) * t); }
  /** Roughly how far under the surface a point is (below zero: outside), and which way is out. */
  probe(p: V3): { deep: number; out: V3 } {
    let deep = -1e9, out: V3 = [0, 1, 0]; for (let k = 0; k < this.rows.length; k++) { const s = this.at(k, p[2]); if (!s) continue; const w = Math.max(1e-4, s[1]), y = p[1] - s[4], h = Math.max(1e-4, y > 0 ? s[2] : s[3]), e = Math.hypot(p[0] / w, y / h), l = Math.hypot(p[0], y), d = e < 1e-4 ? Math.min(w, h) : (l / e) * (1 - e); if (d > deep) { deep = d; out = unit3([p[0] / (w * w), y / (h * h) + 1e-6, 0]); } } return { deep, out };
  }
  /** A point of body `k` at z and angle a round it, and the way out there. */
  on(k: number, z: number, a: number): { p: V3; out: V3 } {
    const s = this.at(k, z) ?? this.rows[k][0], c = Math.cos(a), n = Math.sin(a), h = n > 0 ? s[2] : s[3], u = this.at(k, z - 0.01) ?? s, v = this.at(k, z + 0.01) ?? s, slope = ((v[1] + v[2] + v[3]) - (u[1] + u[2] + u[3])) / 3 / 0.02; return { p: [c * s[1], s[4] + n * h, z], out: unit3([c / Math.max(1e-4, s[1]), n / Math.max(1e-4, h), 0].map((q, i) => (i === 2 ? -slope / Math.max(1e-4, (s[1] + h) / 2) : q)) as V3) };
  }
}
/** One flat card of hair: where it grows, which way it starts out, and how it falls. */
export interface Lock { p: V3; d: V3; /** Which way is out of the pelt, for the light. */ out: V3; len: number; wide: number; /** How soon its own weight bends it down. */ fall?: number; /** Sideways wave. */ wave?: number; /** 0 is drawn first and dropped last. */ rank?: number; /** Never lie closer than this to the hull. */ lift?: number; part?: number; root?: V3; /** Where the lock it belongs to comes to a point. */ tip?: V3; paint: (t: number) => RGB }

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

  /** A jointed leg, in one continuous skin: hip to knee swings from the hip, the rest also bends at the knee, and the flesh between shares the bend. `phase` is its place in the stride. */
  leg(s: 1 | -1, hip: V3, knee: V3, rest: V3[], rUp: number[], rLow: number[], phase: number, seg = 10) {
    const m = (p: V3): V3 => [p[0] * s, p[1], p[2]], mid: V3 = [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2, (hip[2] + knee[2]) / 2 + (hip[2] - knee[2]) * 0.12];
    const top: V3 = [hip[0] - rUp[0] * 0.75, hip[1] + rUp[0] * 0.95, hip[2] - rUp[0] * 0.1]; // the haunch closes to a dome inside the flank
    const from = this.n, pts = [m(top), m([(top[0] + hip[0]) / 2, (top[1] + hip[1]) / 2, hip[2]]), m(hip), m(mid), m(knee), ...rest.map(m)], n = pts.length - 1; this.joints.set(`${s}/${phase}/${hip[2] < 0}`, [m(hip), m(knee)]); this.pivots(m(hip), m(knee));
    this.tube(pts, [rUp[0] * 0.05, rUp[0] * 0.66, rUp[0], rUp[1], (rUp[2] ?? rLow[0]) * 0.35 + rLow[0] * 0.7, ...rLow.slice(1, rest.length + 1)], seg + 6, [LIMB, 0, phase, s], 5);
    for (let i = from; i < this.n; i++) { const x = this.part[i * 4 + 1] * n, u = Math.min(1, x / 4), c = (hip[0] + (knee[0] - hip[0]) * Math.max(0, u * 2 - 1)) * s, flat = 0.62 + 0.38 * u * u; if (x < 4) this.pos[i * 3] = c + (this.pos[i * 3] - c) * flat; /* a thigh is a slab of muscle, not a pipe */ this.part[i * 4 + 1] = Math.min(1, u); this.part[i * 4 + 3] = s * (1 + smooth01((x - 3.45) / 1.1)); }
    return this;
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

  // ---- modelling: soft brushes over what is already there
  /** Push everything since vertex `from` near `c` by `d`, softly; `r` is the reach along each axis. Unless told otherwise the other side of the animal gets the same. */
  push(from: number, c: V3, r: number | V3, d: V3, both = c[0] !== 0) {
    const R: V3 = typeof r === 'number' ? [r, r, r] : r, P = this.pos; for (const s of both ? [1, -1] : [1]) for (let i = from; i < this.n; i++) { const a = (P[i * 3] - c[0] * s) / R[0], b = (P[i * 3 + 1] - c[1]) / R[1], e = (P[i * 3 + 2] - c[2]) / R[2], q = a * a + b * b + e * e; if (q > 6) continue; const k = Math.exp(-q); P[i * 3] += d[0] * s * k; P[i * 3 + 1] += d[1] * k; P[i * 3 + 2] += d[2] * k; } return this;
  }
  /** Move every vertex since `from` to wherever `f` says. */
  warp(from: number, f: (x: number, y: number, z: number) => V3) { const P = this.pos; for (let i = from; i < this.n; i++) { const q = f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2]; } return this; }
  /** Move everything sculpted so far, joints and roots and all, except the legs. */
  recast(f: (p: V3) => V3) { for (const a of [this.pos, this.pivA, this.pivB]) for (let i = 0; i < this.n; i++) { const kind = this.tint[i * 4 + 3]; if (a !== this.pos && (this.part[i * 4] === LIMB || kind === IRIS || (a === this.pivB && kind === FUR))) continue; const q = f([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]); a[i * 3] = q[0]; a[i * 3 + 1] = q[1]; a[i * 3 + 2] = q[2]; } return this; }
  private readonly after: ((n: Float32Array) => void)[] = [];
  /** Light the parts since `from` as if they grew out of `h`: where they enter it their surface turns to follow its own, so no edge shows. */
  weld(h: Hull, from: number, margin: number) { const to = this.n; this.after.push((N) => { for (let i = from; i < to; i++) { const { deep, out } = h.probe([this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]), k = 1 - smooth01((-deep - margin * 0.12) / margin); if (k <= 0) continue; const n = unit3([N[i * 3] + (out[0] - N[i * 3]) * k, N[i * 3 + 1] + (out[1] - N[i * 3 + 1]) * k, N[i * 3 + 2] + (out[2] - N[i * 3 + 2]) * k]); N.set(n, i * 3); } }); return this; }

  // ---- eyes
  /** An eye with its lids, looking along `gaze`. `slit` 0 is a round pupil and 1 a cat's or a crocodile's; `open` is how wide, and `zoom` fits the drawing to a ball sunk deep in its socket. Its own colours are painted by the shader. */
  eye(c: V3, r: number, gaze: V3, iris: RGB, lid: RGB, slit = 0, open = 1, roll = 0, zoom = 1) {
    const f = unit3(gaze), side = f[0] < 0 ? -1 : 1; let x = unit3(cross3([0, 1, 0], f)); x = [x[0] * -side, x[1] * -side, x[2] * -side]; /* towards the outer corner */ let y = cross3(f, x); if (y[1] < 0) y = [-y[0], -y[1], -y[2]]; const cr = Math.cos(roll), sr = Math.sin(roll), X: V3 = [x[0] * cr + y[0] * sr, x[1] * cr + y[1] * sr, x[2] * cr + y[2] * sr], Y: V3 = [y[0] * cr - x[0] * sr, y[1] * cr - x[1] * sr, y[2] * cr - x[2] * sr];
    this.pivots(lid, [0, 0, 0]); const base = this.n, rings = 12, seg = 20; for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) { const th = (i / rings) * Math.PI * 0.62, a = (j / seg) * Math.PI * 2, s = Math.sin(th), k = Math.cos(th), u = Math.cos(a), v = Math.sin(a), q = (th / (Math.PI / 2)) * zoom; this.v(c[0] + r * (f[0] * k + (X[0] * u + Y[0] * v) * s), c[1] + r * (f[1] * k + (X[1] * u + Y[1] * v) * s), c[2] + r * (f[2] * k + (X[2] * u + Y[2] * v) * s), u * q, v * q, [TRUNK, 0, slit, open]); }
    const at = this.idx.length; for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const p = base + i * seg + j, q = base + i * seg + ((j + 1) % seg); this.idx.push(p, p + seg, q, q, p + seg, q + seg); }
    const [A, B, C] = [this.idx[at + 6 * seg], this.idx[at + 6 * seg + 1], this.idx[at + 6 * seg + 2]].map((i) => this.pos.slice(i * 3, i * 3 + 3) as V3), n = cross3([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]); if (n[0] * (A[0] - c[0]) + n[1] * (A[1] - c[1]) + n[2] * (A[2] - c[2]) < 0) for (let i = at; i < this.idx.length; i += 3) { const t = this.idx[i]; this.idx[i] = this.idx[i + 1]; this.idx[i + 1] = t; }
    this.pivots([0, 0, 0], [0, 0, 0]); return this.dye(iris, IRIS);
  }
  /** A cupped ear: `up` to its tip, open towards `face`. The hollow and the back are painted apart. `point` 0 is round, 1 sharp. */
  ear(base: V3, up: V3, face: V3, h: number, w: number, cup: number, point: number, back: Dye, inner: Dye, thick = 0.05) {
    const U = unit3(up), F = unit3(face), R = unit3(cross3(U, F)), rows = 9, cols = 10; for (const front of [0, 1]) {
      this.pivots(base, [0, 0, 0]); const at = this.n; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const v = 1 - Math.pow(1 - i / rows, 1.9), u = (j / cols) * 2 - 1, round = Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.6))), sharp = (1 - v) * (0.72 + 1.1 * v), prof = (0.62 + 0.38 * smooth01(v * 3)) * (round + (sharp - round) * point), dish = cup * (1 - u * u) * (1 - 0.45 * v) - front * thick * h * (1 - u * u) * (1 - v * v) - cup * 0.35 * v * v; this.v(base[0] + U[0] * h * v + R[0] * w * prof * u - F[0] * dish, base[1] + U[1] * h * v + R[1] * w * prof * u - F[1] * dish, base[2] + U[2] * h * v + R[2] * w * prof * u - F[2] * dish, j / cols, v, [EAR, v, 0, 0]); }
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const q = at + i * (cols + 1) + j; if (front) this.idx.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1); else this.idx.push(q, q + cols + 1, q + 1, q + 1, q + cols + 1, q + cols + 2); } this.dye(front ? inner : back);
    } this.pivots([0, 0, 0], [0, 0, 0]); return this;
  }

  // ---- hair
  private readonly cards: { rank: number; idx: number[] }[] = []; private readonly lit: [number, V3][] = [];
  /** Grow cards of hair. They are drawn after everything else, in an order that lets any number of them be left out. */
  grow(locks: Lock[], seed: number, h?: Hull, seg = 5) {
    const R = rng(seed); for (const L of locks) {
      const at = this.n, step = L.len / seg, id = R(), curl = (R() - 0.5) * 2, roll = (R() - 0.5) * 0.9; let p: V3 = [...L.p], d = unit3(L.d), out = L.out; const root = L.root ?? L.p, part = L.part ?? TRUNK; if (this.done !== this.n) this.dye([0.5, 0.5, 0.5]);
      for (let i = 0; i <= seg; i++) {
        const t = i / seg; if (i) { p = [p[0] + d[0] * step, p[1] + d[1] * step, p[2] + d[2] * step]; if (L.tip) { const k = 0.34 * t * t; p = [p[0] + (L.tip[0] - p[0]) * k, p[1] + (L.tip[1] - p[1]) * k, p[2] + (L.tip[2] - p[2]) * k]; } if (h) { const q = h.probe(p), need = (L.lift ?? 0) * Math.min(1, t * 2); if (q.deep > -need) { const k = q.deep + need; p = [p[0] + q.out[0] * k, p[1] + q.out[1] * k, p[2]]; d = unit3([d[0] + q.out[0] * 0.25, d[1] + q.out[1] * 0.25, d[2]]); } if (q.deep > -0.4) out = unit3([out[0] * 0.6 + q.out[0] * 0.4, out[1] * 0.6 + q.out[1] * 0.4, out[2]]); } }
        const across = unit3(cross3(d, out)), up = cross3(across, d), c = Math.cos(roll), s = Math.sin(roll), S: V3 = [across[0] * c + up[0] * s, across[1] * c + up[1] * s, across[2] * c + up[2] * s], w = (L.wide / 2) * (0.72 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.75))), sway = (L.wave ?? 0) * L.len * Math.sin(t * 4.2 + id * 6) * t * curl, n = unit3([out[0] + d[0] * 0.25, out[1] + d[1] * 0.25, out[2] + d[2] * 0.25]), k = L.paint(t);
        for (const e of [-1, 1]) { this.pivots(root, d); const v = this.v(p[0] + S[0] * (w * e + sway), p[1] + S[1] * (w * e + sway), p[2] + S[2] * (w * e + sway), e * 0.5 + 0.5, t, [part, t, id, L.wide]); this.lit.push([v, n]); this.tint.push(k[0], k[1], k[2], FUR); }
        const g = (L.fall ?? 0) * (0.35 + t) * 5 / seg; d = unit3([d[0], d[1] - g, d[2]]);
      }
      this.done = this.n; const I: number[] = []; for (let i = 0; i < seg; i++) { const q = at + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } this.cards.push({ rank: (L.rank ?? 0.5) + R() * 0.75, idx: I });
    } this.pivots([0, 0, 0], [0, 0, 0]); return this;
  }
  /** Whatever `f` sculpts is a finishing touch, drawn only up close. */
  fine(f: () => void) { const at = this.idx.length; f(); this.cards.push({ rank: 9, idx: this.idx.splice(at) }); return this; }

  finish() {
    const solid = this.idx.length; this.cards.sort((a, b) => a.rank - b.rank); const cuts = [solid]; for (const c of this.cards) { for (const i of c.idx) this.idx.push(i); cuts.push(this.idx.length); }
    const g = super.build(true), N = g.attributes.normal.array as Float32Array; for (const f of this.after) f(N); for (const [i, n] of this.lit) N.set(n, i * 3);
    g.setAttribute('aCol', new BufferAttribute(new Float32Array(this.tint), 4)); if (this.cards.length) g.userData.cuts = cuts; return g;
  }
}
/** Squares off one side of a loft (`up` 1 the top, -1 the bottom), so that upper and lower jaw meet along lips instead of two round edges. */
export const lip = (a: number, up: 1 | -1) => Math.sin(a) * up > 0 ? Math.pow(Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5, -0.2) : 1;
/** Blotchy variation for a painted coat. */
export const mottle = (c: RGB, x: number, y: number, z: number, f: number, k = 0.22): RGB => scaled(c, 1 + k * noise3(x * f, y * f, z * f));
