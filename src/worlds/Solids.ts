import { Matrix4, Vector3 } from 'three';
import { G } from '../core/globals';
import { clamp, noise2, noise3 } from '../core/math';

/**
 * Everything in the sea that cannot be swum through. Each solid knows the shape it is drawn with, so what a body bumps into, slides along,
 * leaps over and climbs out on is the thing in the picture and not a ball somewhere inside it.
 */
export type SolidKind = 'iceberg' | 'floe' | 'sea-stack' | 'rock' | 'coral' | 'wreck';
/** Where a point is against a solid: metres outside its skin (negative inside), and which way is out. */
export interface Probe { d: number; n: Vector3 }
export interface Touch extends Probe { solid: Solid }

const NONE = -1e9, CELL = 8, REACH = 1.2, MAX = 1.42, GRID = 40;
const E1 = new Vector3(), E2 = new Vector3(), SWAY = { x: 0, y: 0 };

/** A skin that can be seen whole from the middle: `m` is how far out it is in a direction, of a ball (pw 1) or a block with rounded shoulders. */
export interface Star { key: string; m: ((x: number, y: number, z: number) => number) | null; pw: number }
/** The very noise `rock` in regionKit is carved with. */
export const rockSkin = (rough: number, seed: number) => (x: number, y: number, z: number) => 1 + rough * (noise3(x * 1.5 + seed, y * 1.5, z * 1.5) + 0.5 * noise3(x * 3.7 + seed, y * 3.7, z * 3.7));
export const BALL: Star = { key: 'ball', m: null, pw: 1 };
export const rockStar = (rough: number, seed: number): Star => ({ key: `rock ${rough} ${seed}`, m: rockSkin(rough, seed), pw: 1 });
/** The same for `strata`, without its thinnest bands. */
export const strataStar = (seed: number): Star => ({ key: `strata ${seed}`, m: (x, y, z) => 1 + 0.13 * noise3(x * 1.8 + seed, y * 3, z * 1.8) + 0.05 * noise3(x * 5, y * 9 + seed, z * 5), pw: 0.42 });
/** Outline of a plate of pack ice; `floePlate` in regionKit is cut with it. */
export const floeRim = (cos: number, sin: number) => 0.86 + 0.2 * noise2(cos * 1.6 + 3, sin * 1.6);

/** How far out from the middle a point is, 1 being the skin. */
function out(s: Star, x: number, y: number, z: number) {
  const l = s.pw === 1 ? Math.hypot(x, y, z) : Math.pow(Math.pow(Math.abs(x), 2 / s.pw) + Math.pow(Math.abs(y), 2 / s.pw) + Math.pow(Math.abs(z), 2 / s.pw), s.pw / 2);
  return l < 1e-4 || !s.m ? l : l / s.m(x / l, y / l, z / l);
}
/** Highest point of each shape over its own floor, worked out where it is first asked for and kept: every berg of one cut shares it. */
const TOPS = new Map<string, Float32Array>();
function crown(s: Star, x: number, z: number) {
  if (!s.m && s.pw === 1) { const q = 1 - x * x - z * z; return q > 0 ? Math.sqrt(q) : NONE; } const n = GRID + 1; let t = TOPS.get(s.key); if (!t) TOPS.set(s.key, (t = new Float32Array(n * n).fill(NaN)));
  const at = (px: number, pz: number) => { let y = MAX; for (; y > -0.1; y -= 0.05) if (out(s, px, y, pz) < 1) break; if (y <= -0.1) return NONE; let a = y, b = y + 0.05; for (let i = 0; i < 7; i++) { const c = (a + b) / 2; if (out(s, px, c, pz) < 1) a = c; else b = c; } return a; };
  const fx = ((x / MAX + 1) / 2) * GRID, fz = ((z / MAX + 1) / 2) * GRID; if (fx < 0 || fz < 0 || fx >= GRID || fz >= GRID) return NONE; const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const c = (a: number, b: number) => { const k = b * n + a; if (Number.isNaN(t![k])) t![k] = at((a / GRID * 2 - 1) * MAX, (b / GRID * 2 - 1) * MAX); return t![k]; }, a = c(i, j), b = c(i + 1, j), d = c(i, j + 1), e = c(i + 1, j + 1);
  return Math.min(a, b, d, e) < -1 ? at(x, z) : (a + (b - a) * u) * (1 - v) + (d + (e - d) * u) * v;
}

export abstract class Solid {
  id = 0; /** Half of the box it fits in. */ readonly half = new Vector3(); /** Highest point of it, still water. */ peak = 0;
  constructor(readonly kind: SolidKind, readonly x: number, readonly y: number, readonly z: number, /** Afloat, and moving with the swell. */ readonly afloat = false) {}
  /** How far the swell has carried it, the same sum as its shader does. */
  sway(o = SWAY) { const t = G.uTime.value; if (!this.afloat) { o.x = o.y = 0; } else if (this.kind === 'floe') { o.x = 0; o.y = 0.16 * Math.sin(t * 0.8 + this.x * 0.2); } else { o.x = 0.5 * Math.sin(t * 0.11 + this.z); o.y = 0.22 * Math.sin(t * 0.5 + this.x); } return o; }
  /** @returns whether the point is near enough to say. */ abstract probe(x: number, y: number, z: number, o: Probe): boolean;
  /** Top of it over a place, or far below if it is not there. */ abstract top(x: number, z: number): number;
}
/** A carved lump: bergs, boulders, stacks and coral heads. */
export class Lump extends Solid {
  private readonly c: number; private readonly s: number;
  constructor(kind: SolidKind, x: number, y: number, z: number, private readonly r: readonly [number, number, number], private readonly star: Star, yaw = 0, afloat = false) {
    super(kind, x, y, z, afloat); this.c = Math.cos(yaw); this.s = Math.sin(yaw); const k = star.m ? 1.3 : 1, w = Math.max(r[0], r[2]) * k * (star.pw < 1 ? 1.25 : 1); this.half.set(w, r[1] * k, w); let t = NONE; for (const [u, v] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) t = Math.max(t, crown(star, u, v)); this.peak = y + t * r[1];
  }
  probe(x: number, y: number, z: number, o: Probe) {
    const w = this.sway(), dx = x - this.x - w.x, dy = y - this.y - w.y, dz = z - this.z, { c, s, r, star } = this, qx = (dx * c - dz * s) / r[0], qy = dy / r[1], qz = (dx * s + dz * c) / r[2];
    const f = out(star, qx, qy, qz) - 1, e = 0.02; let gx = (out(star, qx + e, qy, qz) - 1 - f) / e / r[0], gy = (out(star, qx, qy + e, qz) - 1 - f) / e / r[1], gz = (out(star, qx, qy, qz + e) - 1 - f) / e / r[2]; const l = Math.hypot(gx, gy, gz); if (l < 1e-5) { o.n.set(0, 1, 0); o.d = f * Math.min(...r); return true; }
    gx /= l; gy /= l; gz /= l; o.n.set(gx * c + gz * s, gy, -gx * s + gz * c); o.d = f / l; return true;
  }
  top(x: number, z: number) { const w = this.sway(), dx = x - this.x - w.x, dz = z - this.z, t = crown(this.star, (dx * this.c - dz * this.s) / this.r[0], (dx * this.s + dz * this.c) / this.r[2]); return t < -1 ? NONE : this.y + w.y + t * this.r[1]; }
}
/** Flat on top and steep at the sides: pack ice, and columns of basalt. */
export class Slab extends Solid {
  private readonly c: number; private readonly s: number;
  constructor(kind: SolidKind, x: number, y: number, z: number, private readonly r: readonly [number, number, number], private readonly cut: { rim: (c: number, s: number) => number; up: number; down: number }, yaw = 0, afloat = false) { super(kind, x, y, z, afloat); this.c = Math.cos(yaw); this.s = Math.sin(yaw); const w = Math.max(r[0], r[2]) * 1.15; this.half.set(w, r[1] * Math.max(cut.up, cut.down), w); this.peak = y + r[1] * cut.up; }
  probe(x: number, y: number, z: number, o: Probe) {
    const w = this.sway(), dx = x - this.x - w.x, dz = z - this.z, { c, s, r, cut } = this, lx = dx * c - dz * s, lz = dx * s + dz * c, l = Math.max(1e-4, Math.hypot(lx, lz)), u = Math.hypot(lx / r[0], lz / r[2]) || 1, rim = (l / u) * cut.rim(lx / r[0] / u, lz / r[2] / u), side = l - rim, ly = y - this.y - w.y, up = ly - r[1] * cut.up, down = -r[1] * cut.down - ly, over = Math.max(up, down), sy = up > down ? 1 : -1, hx = dx / l, hz = dz / l;
    if (side > 0 && over > 0) { o.d = Math.hypot(side, over); o.n.set((hx * side) / o.d, (sy * over) / o.d, (hz * side) / o.d); } else if (side > over) { o.d = side; o.n.set(hx, 0, hz); } else { o.d = over; o.n.set(0, sy, 0); } return true;
  }
  top(x: number, z: number) { const w = this.sway(), dx = x - this.x - w.x, dz = z - this.z, lx = (dx * this.c - dz * this.s) / this.r[0], lz = (dx * this.s + dz * this.c) / this.r[2], u = Math.hypot(lx, lz); return u < 1e-3 || u < this.cut.rim(lx / u, lz / u) * 0.995 ? this.peak + w.y : NONE; }
}
/** A spar: a mast, a bowsprit. */
export class Spar extends Solid {
  constructor(kind: SolidKind, private readonly a: Vector3, private readonly b: Vector3, private readonly r: number) { super(kind, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); this.half.set(Math.abs(a.x - b.x) / 2 + r, Math.abs(a.y - b.y) / 2 + r, Math.abs(a.z - b.z) / 2 + r); this.peak = Math.max(a.y, b.y) + r; }
  probe(x: number, y: number, z: number, o: Probe) { const d = E1.copy(this.b).sub(this.a), t = clamp(E2.set(x, y, z).sub(this.a).dot(d) / d.lengthSq(), 0, 1); o.n.set(x, y, z).sub(this.a).addScaledVector(d, -t); const l = o.n.length(); o.d = l - this.r; if (l > 1e-4) o.n.multiplyScalar(1 / l); else o.n.set(0, 1, 0); return true; }
  top() { return NONE; }
}
/** The planking of a ship that lies open to the sky: it can be swum into over the rail, and not through the side. `at` is the half breadth and height at s (bow -1, stern 1) and t (keel 0, rail 1). */
export class Hull extends Solid {
  private readonly inv: Matrix4;
  constructor(kind: SolidKind, private readonly m: Matrix4, private readonly at: (s: number, t: number) => readonly [number, number], private readonly long: number, wide: number, private readonly thick = 0.32) { const p = new Vector3().setFromMatrixPosition(m); super(kind, p.x, p.y, p.z); this.inv = m.clone().invert(); const r = Math.hypot(long, wide) + 1; this.half.set(r, 10, r); this.peak = p.y + 3; }
  probe(x: number, y: number, z: number, o: Probe) {
    const p = E1.set(x, y, z).applyMatrix4(this.inv), s = clamp(p.z / this.long, -1, 1), side = p.x < 0 ? -1 : 1, ax = Math.abs(p.x), off = (t: number) => { const [bx, by] = this.at(s, t); return Math.hypot(ax - bx, p.y - by); }; let t = 0, best = 1e9; for (let i = 0; i <= 12; i++) { const d = off(i / 12); if (d < best) { best = d; t = i / 12; } } for (let w = 1 / 24; w > 0.004; w /= 2) for (const q of [t - w, t + w]) if (q >= 0 && q <= 1) { const d = off(q); if (d < best) { best = d; t = q; } }
    const [bx, by] = this.at(s, t), nx = ax - bx, ny = p.y - by, ds = 0.02, [cx, cy] = this.at(clamp(s + ds, -1, 1), t), [dx, dy] = this.at(clamp(s - ds, -1, 1), t), past = p.z - s * this.long, nz = past || -((cx - dx) * nx + (cy - dy) * ny) / (2 * ds * this.long), l = Math.hypot(nx, ny, nz); if (l < 1e-4) return false;
    o.d = (past ? l : (best * best) / l) - this.thick; o.n.set((nx / l) * side, ny / l, nz / l).transformDirection(this.m); return true;
  }
  top() { return NONE; }
}

const P: Probe = { d: 0, n: new Vector3() };
/** All the solids of one sea, by place. */
export class Solids {
  readonly all: Solid[] = []; /** Low enough, and afloat or bare of the water, to haul out on. */ readonly rests: Solid[] = []; private readonly grid = new Map<number, Solid[]>(); /** Top of the ice shelf over a place, if this sea has one. */ shelf: ((x: number, z: number) => number) | null = null; /** The ground here is already shaped to them, as it is on the home reef. */ paved = false;
  add(s: Solid) {
    s.id = this.all.length; this.all.push(s); if (s.peak > 0.35 && s.kind !== 'wreck') this.rests.push(s); const w = s.half.x + REACH, d = s.half.z + REACH;
    for (let i = Math.floor((s.x - w) / CELL); i <= Math.floor((s.x + w) / CELL); i++) for (let j = Math.floor((s.z - d) / CELL); j <= Math.floor((s.z + d) / CELL); j++) { const k = (i + 512) * 1024 + j + 512, l = this.grid.get(k); if (l) l.push(s); else this.grid.set(k, [s]); } return s;
  }
  near(x: number, z: number): readonly Solid[] { return this.grid.get((Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512) ?? EMPTY; }
  /** The solid a ball is deepest into, if any. */
  touch(x: number, y: number, z: number, r: number, o: Touch): boolean {
    let deep = r; for (const s of this.near(x, z)) { const h = s.half, m = Math.min(r, REACH) + 0.6; if (Math.abs(x - s.x) > h.x + m || Math.abs(y - s.y) > h.y + m || Math.abs(z - s.z) > h.z + m) continue; if (s.probe(x, y, z, P) && P.d < deep) { deep = P.d; o.d = P.d; o.n.copy(P.n); o.solid = s; } } return deep < r;
  }
  /** What would be stood on at a place by feet no lower than `y`: the highest top not above it. */
  deck(x: number, z: number, y = 1e9, o?: { solid: Solid | null }): number { let t = NONE; for (const s of this.near(x, z)) { if (Math.abs(x - s.x) > s.half.x + 0.6 || Math.abs(z - s.z) > s.half.z + 0.6) continue; const h = s.top(x, z); if (h <= y && h > t) { t = h; if (o) o.solid = s; } } return t; }
  /** Metres from a point to the nearest skin of one kind, or of any; found along the line to its middle when it is far off. */
  nearest(x: number, y: number, z: number, kind?: SolidKind | null, ok?: (s: Solid) => boolean): { solid: Solid; d: number } | null { let b: Solid | null = null, d = 1e9; for (const s of this.all) { if ((kind && s.kind !== kind) || (ok && !ok(s))) continue; const q = this.gap(s, x, y, z, d); if (q < d) { d = q; b = s; } } return b && { solid: b, d }; }
  gap(s: Solid, x: number, y: number, z: number, best = 1e9) {
    const bx = Math.hypot(Math.max(0, Math.abs(x - s.x) - s.half.x), Math.max(0, Math.abs(y - s.y) - s.half.y), Math.max(0, Math.abs(z - s.z) - s.half.z)); if (bx > best) return bx; /* walk toward it by the gap it gives until the skin is met */ let px = x, py = y, pz = z; for (let i = 0; i < 24; i++) { if (!s.probe(px, py, pz, P)) break; if (P.d < 0.02) break; const k = Math.min(P.d, 3) * 0.8; px -= P.n.x * k; py -= P.n.y * k; pz -= P.n.z * k; } s.probe(x, y, z, P); return P.d < 0.02 ? P.d : Math.max(0.02, Math.hypot(px - x, py - y, pz - z));
  }
  /** Move a point out of whatever it is in, all at once. Only for putting bodies down, never for one that is being watched. */
  free(p: Vector3, r: number) { const t: Touch = { d: 0, n: new Vector3(), solid: this.all[0] }; for (let i = 0; i < 40 && this.touch(p.x, p.y, p.z, r, t); i++) { p.addScaledVector(t.n, r - t.d + 0.05); if (p.y > -r) { p.x += t.n.x * 0.5; p.z += t.n.z * 0.5; p.y = -r; } } return p; }
  /** How much of the line from here along `d` is clear for something this wide, 0..1. */
  sight(p: Vector3, d: Vector3, r: number) { const L = d.length(), n = Math.min(24, Math.ceil(L / 0.35)); for (let i = 1; i <= n; i++) { const k = i / n; if (this.touch(p.x + d.x * k, p.y + d.y * k, p.z + d.z * k, r, SEE)) return Math.max(0.12, (i - 1) / n); } return 1; }
  clear() { this.all.length = this.rests.length = 0; this.grid.clear(); this.shelf = null; }
}
const EMPTY: readonly Solid[] = [], SEE: Touch = { d: 0, n: new Vector3(), solid: null as unknown as Solid };
