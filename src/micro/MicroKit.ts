import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Object3D, PlaneGeometry, Quaternion, Vector3, type Material } from 'three';
import { rng, type Rng } from '../core/math';
import { Geo, type V3 } from '../creatures/Geo';
import type { MicroQuality } from '../core/Settings';
import type { Subject } from './MicroSubjects';

/** The most that may be drawn at once, every level and mote counted, and how it is shared out: half to each of two levels, the rest adrift. */
export const CAP: Record<MicroQuality, number> = { low: 450, medium: 1100, high: 2200 };
export const SHARE: Record<MicroQuality, { level: number; motes: number; k: number; det: number; steps: number }> = { low: { level: 200, motes: 40, k: 0.2, det: 0, steps: 20 }, medium: { level: 490, motes: 110, k: 0.5, det: 1, steps: 30 }, high: { level: 990, motes: 200, k: 1, det: 2, steps: 44 } };

const ink = new Color();
/** A Geo that carries paint: everything sculpted after `dip` is that colour. */
export class Kit extends Geo {
  private readonly tint: number[] = []; private c: V3 = [1, 1, 1];
  dip(c: string | V3) { if (typeof c === 'string') { ink.set(c); this.c = [ink.r, ink.g, ink.b]; } else this.c = c; return this; }
  override v(x: number, y: number, z: number, u: number, v: number, p: number[]) { this.tint.push(...this.c); return super.v(x, y, z, u, v, p); }
  override build() { const g = super.build(); g.setAttribute('aCol', new BufferAttribute(new Float32Array(this.tint), 3)); return g; }
  ball(p: V3, r: number, d = 1) { return this.blob(p, [r, r, r], 4 + d * 2, 7 + d * 3); }
  rod(a: V3, b: V3, r: number, seg = 6) { return this.tube([a, b], [r, r], seg, [0, 0, 0, 0]); }
  /** Spun round y from [radius, height] pairs; `wave` shapes the radius by angle. */
  lathe(rows: [number, number][], seg: number, part: number[] = [0, 0, 0, 0], wave?: (a: number, i: number) => number) { const b = this.n, n = rows.length; for (let i = 0; i < n; i++) for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, r = rows[i][0] * (wave ? wave(a, i) : 1); this.v(Math.cos(a) * r, rows[i][1], Math.sin(a) * r, j / seg, i / (n - 1), [part[0], i / (n - 1), part[2], part[3]]); } for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const p = b + i * (seg + 1) + j; this.idx.push(p, p + seg + 1, p + 1, p + 1, p + seg + 1, p + seg + 2); } return this; }
  /** A block of something between two surfaces, with its sides closed: the way a slice looks under the lens. uv.y is 1 on top, and aPart.x is 1 on the cut sides. */
  slab(w: number, d: number, nx: number, nz: number, top: (x: number, z: number) => number, bot: (x: number, z: number) => number) {
    const at = (i: number, j: number): [number, number] => [(i / nx - 0.5) * w, (j / nz - 0.5) * d], face = (f: typeof top, up: boolean) => { const b = this.n; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, z] = at(i, j); this.v(x, f(x, z), z, i / nx, up ? 1 : 0, [0, 0, 0, 0]); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = b + j * (nx + 1) + i, q = p + nx + 1; if (up) this.idx.push(p, q, p + 1, p + 1, q, q + 1); else this.idx.push(p, p + 1, q, p + 1, q + 1, q); } };
    face(top, true); face(bot, false);
    const wall = (n: number, f: (k: number) => [number, number], flip: boolean) => { const rows = 5, b = this.n; for (let k = 0; k <= n; k++) { const [x, z] = f(k), a = bot(x, z), c = top(x, z); for (let r = 0; r <= rows; r++) this.v(x, a + (c - a) * (r / rows), z, k / n, r / rows, [1, 0, 0, 0]); } for (let k = 0; k < n; k++) for (let r = 0; r < rows; r++) { const p = b + k * (rows + 1) + r, q = p + rows + 1; if (flip) this.idx.push(p, p + 1, q, p + 1, q + 1, q); else this.idx.push(p, q, p + 1, p + 1, q, q + 1); } };
    wall(nx, (k) => at(k, nz), false); wall(nx, (k) => at(k, 0), true); wall(nz, (k) => at(nx, k), true); wall(nz, (k) => at(0, k), false); return this;
  }
}
/** Someone else's model, borrowed: our own copy, so that throwing it away is safe. */
export function borrow(g: BufferGeometry) { const c = new BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aPart'] as const) { const a = g.getAttribute(k); if (a) c.setAttribute(k, a.clone()); } if (g.index) c.setIndex(g.index.clone()); const n = c.getAttribute('position').count; c.setAttribute('aCol', new BufferAttribute(new Float32Array(n * 3).fill(1), 3)); if (!c.getAttribute('aPart')) c.setAttribute('aPart', new BufferAttribute(new Float32Array(n * 4), 4)); return c; }

export interface Item { p: V3; s?: number | V3; /** Turn, as Euler angles. */ e?: V3; /** Point its y this way. */ to?: V3; /** Spin about its own y first. */ spin?: number; c?: string | V3 }
export interface Mark { text: string; on: Object3D; at: Vector3 }
const O = new Object3D(), Q = new Quaternion(), UP = new Vector3(0, 1, 0), D = new Vector3(), MX = new Matrix4();

/** One stop on the way down: everything there is to see at it, within its share of the instances. */
export class Stage {
  readonly root = new Group(); readonly parts: InstancedMesh[] = []; readonly marks: Mark[] = []; /** What the way down goes through, in its own space. */ readonly focus = new Vector3(); used = 0; tick?: (t: number, dt: number, eye: Vector3) => void; readonly R: Rng; readonly k: number; readonly det: number; readonly steps: number; private readonly spins: [Object3D, number, Vector3][] = []; private readonly backs: Group[] = []; private readonly junk: Material[] = [];
  constructor(readonly s: Subject, readonly q: MicroQuality, seed: number) { const h = SHARE[q]; this.k = h.k; this.det = h.det; this.steps = h.steps; this.R = rng(seed); }
  /** So many at the highest quality, fewer below it. */ n(high: number) { return Math.max(1, Math.round(high * this.k)); }
  group(on: Object3D = this.root) { const g = new Group(); on.add(g); return g; }
  put(g: Kit | BufferGeometry, m: Material, items: readonly Item[], on: Object3D = this.root, order = 0) {
    const n = Math.min(items.length, SHARE[this.q].level - this.used); if (n <= 0) return null; const geo = g instanceof Kit ? g.build() : g, mesh = new InstancedMesh(geo, m, n); const tinted = items.some((i) => i.c);
    for (let i = 0; i < n; i++) { const it = items[i]; O.position.set(...it.p); O.quaternion.identity(); if (it.e) O.rotation.set(...it.e); if (it.to) O.quaternion.setFromUnitVectors(UP, D.set(...it.to).normalize()); if (it.spin) O.quaternion.multiply(Q.setFromAxisAngle(UP, it.spin)); if (typeof it.s === 'object') O.scale.set(...it.s); else O.scale.setScalar(it.s ?? 1); O.updateMatrix(); mesh.setMatrixAt(i, O.matrix); if (tinted) { if (typeof it.c === 'object') ink.setRGB(...it.c); else ink.set(it.c ?? '#fff'); mesh.setColorAt(i, ink); } }
    mesh.frustumCulled = false; mesh.renderOrder = order; on.add(mesh); this.parts.push(mesh); this.used += n; return mesh;
  }
  one(g: Kit | BufferGeometry, m: Material, it: Partial<Item> = {}, on?: Object3D, order = 0) { return this.put(g, m, [{ p: [0, 0, 0], ...it }], on, order); }
  /** Flat cards for things that are only light. */ sparks(m: Material, items: readonly Item[], on?: Object3D, order = 6) { return this.put(new PlaneGeometry(2, 2), m, items, on, order); }
  mark(text: string, at: V3, on: Object3D = this.root) { this.marks.push({ text, on, at: new Vector3(...at) }); }
  spin(o: Object3D, rate: number, axis: V3 = [0, 1, 0]) { this.spins.push([o, rate, new Vector3(...axis).normalize()]); }
  /** What is only scenery, and so stays on the far side however you turn. */ behind(on: Object3D = this.root) { const g = this.group(on); this.backs.push(g); return g; }
  own<T extends Material>(m: T) { this.junk.push(m); return m; }
  step(t: number, dt: number, eye: Vector3) { for (const [o, r, a] of this.spins) o.rotateOnAxis(a, r * dt); for (const b of this.backs) b.lookAt(eye); this.tick?.(t, dt, eye); }
  dispose() { for (const m of this.parts) { m.geometry.dispose(); m.dispose(); } for (const m of this.junk) m.dispose(); this.root.removeFromParent(); this.root.clear(); }
}
/** The point of a shape that faces `dir` most squarely, near the line through its middle. */
export function facing(m: InstancedMesh, dir: Vector3, wide = 0.16) {
  m.getMatrixAt(0, MX); const p = m.geometry.getAttribute('position'), v = new Vector3(), best = new Vector3(); let top = -1e9; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(MX); const along = v.dot(dir), off = Math.sqrt(Math.max(0, v.lengthSq() - along * along)), s = along - Math.max(0, off - wide) * 6 - off * 0.3; if (s > top) { top = s; best.copy(v); } } return best;
}
/** Points spread evenly in a ball. */
export function inBall(R: Rng, r: number, hole = 0): V3 { for (;;) { const x = R() * 2 - 1, y = R() * 2 - 1, z = R() * 2 - 1, l = x * x + y * y + z * z; if (l <= 1 && Math.sqrt(l) * r >= hole) return [x * r, y * r, z * r]; } }
