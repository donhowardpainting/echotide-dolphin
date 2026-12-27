import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

export type V3 = [number, number, number];
/** Loft station: z along the body, half width, height above and below the centreline, centreline y, x. */
export type Station = [z: number, w: number, top: number, bot: number, yc?: number, xc?: number];
/** Fin section: leading edge, trailing edge, thickness. */
export type Section = [le: V3, te: V3, thick: number];

const cr = (a: number, b: number, c: number, d: number, t: number) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); };
/** Catmull-Rom through rows of numbers. */
export function spline(rows: number[][], u: number) {
  const n = rows.length - 1, x = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(x), t = x - i, at = (k: number) => rows[Math.min(n, Math.max(0, k))];
  return at(i).map((_, c) => cr(at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c], t));
}

/**
 * Accumulates sculpted parts into one mesh. aPart = (part id, 0..1 along the part, phase, side)
 * so a single vertex shader can animate a whole animal.
 */
export class Geo {
  pos: number[] = []; uv: number[] = []; part: number[] = []; pivA: number[] = []; pivB: number[] = []; idx: number[] = [];
  private pa: V3 = [0, 0, 0]; private pb: V3 = [0, 0, 0];
  get n() { return this.pos.length / 3; }
  pivots(a: V3, b: V3) { this.pa = a; this.pb = b; return this; }
  v(x: number, y: number, z: number, u: number, v: number, p: number[]) { this.pos.push(x, y, z); this.uv.push(u, v); this.part.push(p[0], p[1], p[2], p[3]); this.pivA.push(...this.pa); this.pivB.push(...this.pb); return this.n - 1; }
  /** Parts are closed solids, so the sign of their volume tells us whether to turn them right side out. */
  private fix(i0: number) {
    const I = this.idx, P = this.pos; let cx = 0, cy = 0, cz = 0, vol = 0; const k = I.length - i0; for (let i = i0; i < I.length; i++) { cx += P[I[i] * 3] / k; cy += P[I[i] * 3 + 1] / k; cz += P[I[i] * 3 + 2] / k; }
    for (let i = i0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ax = P[a] - cx, ay = P[a + 1] - cy, az = P[a + 2] - cz, bx = P[b] - cx, by = P[b + 1] - cy, bz = P[b + 2] - cz, dx = P[c] - cx, dy = P[c + 1] - cy, dz = P[c + 2] - cz; vol += ax * (by * dz - bz * dy) + ay * (bz * dx - bx * dz) + az * (bx * dy - by * dx); }
    if (vol < 0) for (let i = i0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } return this;
  }
  private skin(base: number, rows: number, seg: number, flip = false) { for (let i = 0; i < rows - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * seg + j, b = base + i * seg + ((j + 1) % seg), c = a + seg, d = b + seg; if (flip) this.idx.push(a, c, b, b, c, d); else this.idx.push(a, b, c, b, d, c); } }
  private cap(c: number, ring: number, seg: number, flip: boolean) { for (let j = 0; j < seg; j++) { const a = ring + j, b = ring + ((j + 1) % seg); if (flip) this.idx.push(c, a, b); else this.idx.push(c, b, a); } }

  /** Organic body lofted along z. `sq` > 1 squares the cross-section, `mod` displaces the radius. */
  loft(st: Station[], rings: number, seg: number, part: number[] = [0, 0, 0, 0], mod?: (z: number, a: number) => number) {
    const i0 = this.idx.length; const rows = st.map((s) => [s[0], s[1], s[2], s[3], s[4] ?? 0, s[5] ?? 0]), base = this.n, z0 = rows[0][0], z1 = rows[rows.length - 1][0];
    for (let i = 0; i < rings; i++) { const u = i / (rings - 1), [z, w, t, b, yc, xc] = spline(rows, u); for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI * 2, m = mod ? mod(z, a) : 1, s = Math.sin(a); this.v(xc + Math.cos(a) * Math.max(w, 0) * m, yc + s * Math.max(s > 0 ? t : b, 0) * m, z, j / seg, (z - z0) / (z1 - z0), [part[0], u, part[2], part[3]]); } }
    this.skin(base, rings, seg);
    const f = rows[0], l = rows[rows.length - 1], c0 = this.v(f[5], f[4], f[0], 0, 0, [part[0], 0, part[2], part[3]]), c1 = this.v(l[5], l[4], l[0], 0, 1, [part[0], 1, part[2], part[3]]); this.cap(c0, base, seg, false); this.cap(c1, base + (rings - 1) * seg, seg, true); return this.fix(i0);
  }
  /** Fin/wing: smooth foil lofted through sections, root to tip. */
  foil(secs: Section[], span: number, chord: number, part: number[], mod?: (s: number) => number) {
    const i0 = this.idx.length; const rows = secs.map((s) => [...s[0], ...s[1], s[2]]), base = this.n, seg = chord * 2, C = new Vector3(), S = new Vector3(), U = new Vector3();
    for (let i = 0; i < span; i++) {
      const u = i / (span - 1), r = spline(rows, u), r2 = spline(rows, Math.min(1, u + 0.01)), r1 = spline(rows, Math.max(0, u - 0.01)); C.set(r[3] - r[0], r[4] - r[1], r[5] - r[2]); S.set(r2[0] + r2[3] - r1[0] - r1[3], r2[1] + r2[4] - r1[1] - r1[4], r2[2] + r2[5] - r1[2] - r1[5]); U.crossVectors(C, S).normalize(); const k = mod ? mod(u) : 0;
      for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI * 2, x = 0.5 - 0.5 * Math.cos(a), th = Math.sin(a) * (0.35 + 0.65 * (1 - x)) * r[6]; const le = 1 - x; this.v(r[0] + C.x * (x - k * le) + U.x * th, r[1] + C.y * (x - k * le) + U.y * th, r[2] + C.z * (x - k * le) + U.z * th, x, u, [part[0], u, part[2], part[3]]); }
    }
    this.skin(base, span, seg); const mid = (row: number) => { const r = spline(rows, row); return this.v((r[0] + r[3]) / 2, (r[1] + r[4]) / 2, (r[2] + r[5]) / 2, 0.5, row, [part[0], row, part[2], part[3]]); }; this.cap(mid(0), base, seg, false); this.cap(mid(1), base + (span - 1) * seg, seg, true); return this.fix(i0);
  }
  /** Superellipsoid. */
  blob(c: V3, r: V3, rings: number, seg: number, part: number[] = [0, 0, 0, 0], mod?: (x: number, y: number, z: number) => number, pw = 1) {
    const i0 = this.idx.length; const base = this.n, sp = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), pw);
    for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) { const ph = (i / rings) * Math.PI, th = (j / seg) * Math.PI * 2, x = sp(Math.sin(ph)) * sp(Math.cos(th)), y = sp(Math.cos(ph)), z = sp(Math.sin(ph)) * sp(Math.sin(th)), m = mod ? mod(x, y, z) : 1; this.v(c[0] + x * r[0] * m, c[1] + y * r[1] * m, c[2] + z * r[2] * m, j / seg, i / rings, part); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = base + i * seg + j, b = base + i * seg + ((j + 1) % seg); this.idx.push(a, b, a + seg, b, b + seg, a + seg); } return this.fix(i0);
  }
  /** Tube through points with per-point radius. part[1] runs 0..1 along it. */
  tube(pts: V3[], rad: number[], seg: number, part: number[], sub = 1, v0 = 0, v1 = 1) {
    const i0 = this.idx.length; const base = this.n, rows = pts.map((p, i) => [...p, rad[i]]), N = (pts.length - 1) * sub + 1, T = new Vector3(), A = new Vector3(), B = new Vector3(), P = new Vector3(0.31, 0.94, 0.13);
    for (let i = 0; i < N; i++) { const u = i / (N - 1), r = sub > 1 ? spline(rows, u) : rows[i], a = sub > 1 ? spline(rows, Math.max(0, u - 0.02)) : rows[Math.max(0, i - 1)], b = sub > 1 ? spline(rows, Math.min(1, u + 0.02)) : rows[Math.min(N - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); A.crossVectors(T, P); if (A.lengthSq() < 0.02) A.set(1, 0, 0).cross(T); A.normalize(); B.crossVectors(T, A); P.crossVectors(A, T).normalize();
      for (let j = 0; j < seg; j++) { const t = (j / seg) * Math.PI * 2, c = Math.cos(t) * r[3], s = Math.sin(t) * r[3]; this.v(r[0] + A.x * c + B.x * s, r[1] + A.y * c + B.y * s, r[2] + A.z * c + B.z * s, j / seg, v0 + (v1 - v0) * u, [part[0], u, part[2], part[3]]); } }
    this.skin(base, N, seg); const e = pts[pts.length - 1], c = this.v(e[0] + T.x * rad[rad.length - 1] * 0.6, e[1] + T.y * rad[rad.length - 1] * 0.6, e[2] + T.z * rad[rad.length - 1] * 0.6, 0, v1, [part[0], 1, part[2], part[3]]); this.cap(c, base + (N - 1) * seg, seg, true); return this.fix(i0);
  }
  /** Flat-shaded box, optionally turned about y then rolled about z. */
  box(c: V3, r: V3, part: number[], yaw = 0, roll = 0) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll), put = (x: number, y: number, z: number, u: number, v: number) => { const X = x * cr - y * sr, Y = x * sr + y * cr; return this.v(c[0] + X * cy + z * sy, c[1] + Y, c[2] - X * sy + z * cy, u, v, part); };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const p = (u: number, v: number) => { const q: V3 = [0, 0, 0]; q[a] = s * r[a]; q[(a + 1) % 3] = u * s * r[(a + 1) % 3]; q[(a + 2) % 3] = v * r[(a + 2) % 3]; return put(q[0], q[1], q[2], u * 0.5 + 0.5, v * 0.5 + 0.5); }; const i = p(-1, -1), j = p(1, -1), k = p(1, 1), l = p(-1, 1); this.idx.push(i, j, k, i, k, l); } return this;
  }
  build(pivots = false) {
    const g = new BufferGeometry(), f = (a: number[], n: number) => new BufferAttribute(new Float32Array(a), n); g.setAttribute('position', f(this.pos, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('aPart', f(this.part, 4)); if (pivots) { g.setAttribute('aPivA', f(this.pivA, 3)); g.setAttribute('aPivB', f(this.pivB, 3)); }
    g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}
/** Mirror fin sections across x=0 (order reversed so winding stays outward). */
export const mirror = (s: Section[]): Section[] => s.map(([a, b, t]) => [[-a[0], a[1], a[2]], [-b[0], b[1], b[2]], t]);
