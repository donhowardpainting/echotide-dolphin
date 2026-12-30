import { clamp, rng, smooth, TAU, type Rng } from '../core/math';

/** Cells along each side of the dish. */ export const DISH = 128;
/** How far off the slime can smell a flake, in cells, going round whatever is in the way. */ const SMELL = 32;
const SENSE = 4.5, SPREAD = 0.72, TURN = 0.66, KEEP = 0.915, FULL = 6, HAVE = 0.9, MOST = 3000;
export interface Food { x: number; y: number; /** One of the stone cups, which are there for good. */ cup: boolean; linked: boolean; /** Seconds since the slime reached it. */ eaten: number }
export interface Cup { x: number; y: number }
/** Where it begins, the cups it has to join, and the bars of light it will not cross. All in -1..1 across the dish. */
export const START: Cup = { x: 0.02, y: 0.06 };
export const CUPS: readonly Cup[] = [{ x: -0.66, y: -0.42 }, { x: 0.08, y: -0.76 }, { x: 0.7, y: -0.34 }, { x: 0.56, y: 0.56 }, { x: -0.52, y: 0.6 }];
/** Ends and half width of each bar of light. */ export const LIGHTS: readonly (readonly [number, number, number, number, number])[] = [[-0.36, -0.5, -0.36, 0.14, 0.07], [0.02, -0.4, 0.5, -0.1, 0.065], [0.2, 0.42, 0.44, 0.2, 0.06]];
const cell = (v: number) => clamp(Math.round((v * 0.5 + 0.5) * (DISH - 1)), 1, DISH - 2);

/**
 * Physarum polycephalum, cheaply. A few thousand particles each smell ahead in three places, turn to the strongest and leave a trail, which
 * spreads and fades (Jones 2010). Where the trail joins two meals a vein forms along the cheapest way between them and is kept open by what
 * flows through it (Tero 2007), and once every cup is joined the veins nobody needs are let go: the experiment that redrew Tokyo's railways.
 */
export class Physarum {
  readonly trail = new Float32Array(DISH * DISH); private readonly next = new Float32Array(DISH * DISH); private readonly smell = new Float32Array(DISH * DISH); /** The same, of what it has not eaten yet. */ private readonly fresh = new Float32Array(DISH * DISH); /** The part of it nearest something new, where it reaches out. */ private tip = -1; /** 1 where it cannot or will not go. */ readonly wall = new Uint8Array(DISH * DISH); private readonly vein = new Float32Array(DISH * DISH);
  private readonly ax = new Float32Array(MOST); private readonly ay = new Float32Array(MOST); private readonly aa = new Float32Array(MOST); n = 0; foods: Food[] = []; solved = false; ticks = 0; private R: Rng; private readonly dist = new Float32Array(DISH * DISH); private readonly from = new Int32Array(DISH * DISH); private veins: number[] = [];
  /** RGBA for the picture: trail, vein, smell, light. */ readonly pixels = new Uint8Array(DISH * DISH * 4); onLink = (_: Food) => {}; onSolve = () => {};
  constructor(private readonly seed: number, private readonly most = MOST) {
    this.R = rng(seed); for (let y = 0; y < DISH; y++) for (let x = 0; x < DISH; x++) { const u = (x / (DISH - 1)) * 2 - 1, v = (y / (DISH - 1)) * 2 - 1; let lit = false, k = 0; for (const [ax, ay, bx, by, w] of LIGHTS) { const dx = bx - ax, dy = by - ay, t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy), 0, 1); const o = Math.hypot(u - ax - dx * t, v - ay - dy * t); if (o < w) lit = true; k = Math.max(k, smooth(w * 1.25, w * 0.5, o)); } const i = y * DISH + x; this.wall[i] = lit || Math.hypot(u, v) > 0.93 ? 1 : 0; this.pixels[i * 4 + 3] = k * 255; } this.reset();
  }
  reset() { this.R = rng(this.seed); this.trail.fill(0); this.vein.fill(0); this.veins = []; this.n = 0; this.ticks = 0; this.solved = false; this.foods = [{ ...START, cup: false, linked: true, eaten: 0 }, ...CUPS.map((c) => ({ ...c, cup: true, linked: false, eaten: 0 }))]; this.veins.push(this.at(START)); this.hatch(700, START); this.scent(); }
  private at(c: Cup) { return cell(c.y) * DISH + cell(c.x); }
  private hatch(n: number, c: Cup) { const R = this.R; for (let k = 0; k < n && this.n < this.most; k++) { const a = R() * TAU, r = Math.sqrt(R()) * 6; this.ax[this.n] = clamp(cell(c.x) + Math.cos(a) * r, 1, DISH - 2); this.ay[this.n] = clamp(cell(c.y) + Math.sin(a) * r, 1, DISH - 2); this.aa[this.n++] = R() * TAU; } }
  get cups() { return this.foods.filter((f) => f.cup); } get linked() { return this.cups.filter((f) => f.linked).length; } /** Flakes put down by hand. */ get flakes() { return this.foods.slice(1).filter((f) => !f.cup); }
  /** Cells with living slime in them. */ get cover() { let n = 0; for (const v of this.trail) if (v > HAVE) n++; return n; }
  /** How far the slime still is from a place, 0..2 across the dish. */ gap(x: number, y: number) { let d = 9; for (let j = 0; j < DISH; j++) for (let i = 0; i < DISH; i++) if (this.trail[j * DISH + i] > HAVE) d = Math.min(d, Math.hypot((i / (DISH - 1)) * 2 - 1 - x, (j / (DISH - 1)) * 2 - 1 - y)); return d; }
  /** Put a flake down. @returns false where there is no room for one. */
  feed(x: number, y: number) {
    if (this.solved || Math.hypot(x, y) > 0.9 || this.wall[this.at({ x, y })] || this.foods.some((f) => Math.hypot(f.x - x, f.y - y) < 0.07)) return false; const mine = this.flakes; if (mine.length >= 12) this.foods.splice(this.foods.indexOf(mine.find((f) => !f.linked) ?? mine[0]), 1); this.foods.push({ x, y, cup: false, linked: false, eaten: 0 }); this.scent(); return true;
  }
  /** Spread every smell outward through open ground. Only done when the menu changes. */
  private scent() {
    const S = this.smell, U = this.fresh, W = this.wall; S.fill(0); U.fill(0); const d = this.dist; for (const f of this.foods) { const k = f.linked ? 0.12 : f.cup ? 0.75 : 1; d.fill(1e9); let q = [this.at(f)]; d[q[0]] = 0; while (q.length) { const o: number[] = []; for (const i of q) { const v = k * Math.exp(-d[i] / 13) * FULL; if (v > S[i]) S[i] = v; if (!f.linked && v > U[i]) U[i] = v; if (d[i] >= (f.cup ? SMELL * 0.8 : SMELL)) continue; for (const [s, c] of NEAR) { const j = i + s; if (W[j] || d[j] <= d[i] + c) continue; if (d[j] > 1e8) o.push(j); d[j] = d[i] + c; } } q = o; } }
    let best = 0.2; this.tip = -1; for (const i of this.veins) if (U[i] > best) { best = U[i]; this.tip = i; }
  }
  /** Whether any part of it can smell something new. */ get reaching() { return this.tip >= 0; }
  /** The cheapest way from a cell to anywhere already joined: distance, less where the slime has been. */
  private path(start: number, goal: (i: number) => boolean, lean = 1): number[] {
    const d = this.dist, F = this.from, W = this.wall, T = this.trail, B: number[][] = []; d.fill(1e9); F.fill(-1); d[start] = 0; B[0] = [start]; for (let b = 0; b < B.length; b++) { const l = B[b]; if (!l) continue; for (let n = 0; n < l.length; n++) { const i = l[n]; if (Math.floor(d[i] * 4) < b) continue; if (goal(i)) { const o = [i]; let j = i; while (F[j] >= 0) o.push((j = F[j])); return o; } for (const [s, c] of NEAR) { const j = i + s; if (W[j]) continue; const e = d[i] + c * (lean ? 1 / (0.35 + Math.min(1.4, T[j] * 0.4 * lean)) : 1); if (e < d[j] - 1e-4) { d[j] = e; F[j] = i; const k = Math.floor(e * 4); (B[k] ??= []).push(j); } } } } return [];
  }
  private join(f: Food) {
    const own = new Set(this.veins), p = this.path(this.at(f), (i) => own.has(i)); if (!p.length) return; f.linked = true; f.eaten = 0; this.veins.push(...p); this.hatch(330, f); this.scent(); this.onLink(f); if (!this.solved && this.cups.every((c) => c.linked)) { this.solved = true; this.prune(); this.onSolve(); }
  }
  /** Every cup is joined. Keep only what carries the most for the least: the shortest tree between them, and one loop for safety. */
  private prune() {
    const keep: number[] = [this.at(START)], todo = this.cups.map((c) => this.at(c)); while (todo.length) { const own = new Set(keep); let best: number[] = [], bk = 0; todo.forEach((t, k) => { const p = this.path(t, (i) => own.has(i), 0); if (!best.length || p.length < best.length) { best = p; bk = k; } }); if (!best.length) break; keep.push(...best); todo.splice(bk, 1); }
    keep.push(...this.path(this.at(CUPS[3]), (i) => i === this.at(CUPS[4]), 0)); this.veins = keep; this.vein.fill(0); this.foods = this.foods.filter((f, i) => !i || f.cup); this.scent();
  }
  /** Solved before, on another visit: grow straight to the answer. */ finish() { if (this.solved) return; for (const f of this.cups) f.linked = true; this.solved = true; this.prune(); this.hatch(1800, START); for (let i = 0; i < this.n; i++) this.settle(i); for (let i = 0; i < 90; i++) this.tick(); this.paint(1); }
  private settle(i: number) { const R = this.R, c = this.veins[Math.floor(R() * this.veins.length)]; this.ax[i] = clamp((c % DISH) + R() * 2 - 1, 1, DISH - 2); this.ay[i] = clamp(Math.floor(c / DISH) + R() * 2 - 1, 1, DISH - 2); this.aa[i] = R() * TAU; }
  private taste(x: number, y: number) { const i = (y | 0) * DISH + (x | 0); return x < 1 || y < 1 || x >= DISH - 1 || y >= DISH - 1 || this.wall[i] ? -9 : Math.min(this.trail[i], FULL) * 0.5 + this.smell[i] * 1.7; }
  /** One beat. */
  tick() {
    const { ax, ay, aa, trail: T, wall: W, vein: V, smell: S } = this, R = this.R; this.ticks++;
    for (let i = 0; i < this.n; i++) {
      const x = ax[i], y = ay[i]; let a = aa[i]; const m = this.taste(x + Math.cos(a) * SENSE, y + Math.sin(a) * SENSE), l = this.taste(x + Math.cos(a - SPREAD) * SENSE, y + Math.sin(a - SPREAD) * SENSE), r = this.taste(x + Math.cos(a + SPREAD) * SENSE, y + Math.sin(a + SPREAD) * SENSE);
      if (m < l || m < r) a += l === r ? (R() - 0.5) * 2 * TURN : l > r ? -TURN : TURN; a += (R() - 0.5) * 0.34; const nx = x + Math.cos(a), ny = y + Math.sin(a), j = (ny | 0) * DISH + (nx | 0);
      if (nx < 1 || ny < 1 || nx >= DISH - 1 || ny >= DISH - 1 || W[j]) aa[i] = R() * TAU; else { ax[i] = nx; ay[i] = ny; aa[i] = a; T[j] = Math.min(FULL * 1.6, T[j] + 0.42); if (S[j] < 0.25 && T[j] < 1.6 && R() < 0.09) this.settle(i); /* nothing out here: draw back */ }
    }
    /* and a few at a time are pushed out toward whatever is new */ if (this.tip >= 0) for (let k = 0; k < 6; k++) { const i = Math.floor(R() * this.n); ax[i] = (this.tip % DISH) + R(); ay[i] = Math.floor(this.tip / DISH) + R(); aa[i] = R() * TAU; }
    /* veins are kept open by the flow in them, which goes one way and then the other */ const beat = this.ticks * 0.12; for (const c of this.veins) { V[c] = Math.min(1, V[c] + 0.05); T[c] = Math.min(FULL * 1.6, T[c] + 0.34 + 0.12 * Math.sin(beat)); }
    const N = this.next; for (let y = 1; y < DISH - 1; y++) for (let i = y * DISH + 1, e = i + DISH - 2; i < e; i++) N[i] = W[i] ? 0 : (T[i] * 0.52 + (T[i - 1] + T[i + 1] + T[i - DISH] + T[i + DISH]) * 0.085 + (T[i - DISH - 1] + T[i - DISH + 1] + T[i + DISH - 1] + T[i + DISH + 1]) * 0.035) * KEEP; T.set(N);
    if (this.ticks % 3 === 0) for (const f of [...this.foods]) { if (f.linked) { f.eaten += 0.2; continue; } const c = this.at(f); let k = 0; for (const [s] of NEAR) if (T[c + s] > HAVE) k++; if (k > 2) this.join(f); }
  }
  /** Ease the picture toward the dish, so a few beats a second look like one slow movement. */
  paint(k: number) { const P = this.pixels, T = this.trail, V = this.vein, S = this.smell; for (let i = 0, p = 0; i < T.length; i++, p += 4) { P[p] += (Math.min(255, (T[i] / (T[i] + 2.6)) * 340) - P[p]) * k; P[p + 1] += (V[i] * 255 - P[p + 1]) * k * 0.5; P[p + 2] = Math.min(255, S[i] * 42); } }
}
const NEAR: readonly (readonly [number, number])[] = [[1, 1], [-1, 1], [DISH, 1], [-DISH, 1], [DISH + 1, 1.414], [DISH - 1, 1.414], [-DISH + 1, 1.414], [-DISH - 1, 1.414]];
