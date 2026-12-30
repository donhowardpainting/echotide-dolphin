import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type Object3D, type PerspectiveCamera, type ShaderMaterial } from 'three';
import { HOLLOW_LIGHT, mushroomMaterial } from './glow';
import { SPECIES, type Kind } from './species';

/** One mushroom. `up` is which way it grows, if not straight up. */
export interface Sprout { x: number; y: number; z: number; /** Height in metres. */ s: number; yaw: number; up?: [number, number, number]; glow: number; tint: number; /** 0 still underground .. 1 grown. */ grow: number; /** On the Hollow's clock. */ touched: number }
const Q = new Quaternion(), E = new Quaternion(), UP = new Vector3(0, 1, 0), P = new Vector3(), S = new Vector3(), T = new Vector3(), F = new Vector3();

/** All of one kind, in two draw calls: the near ones in full and the rest simply. Sorted afresh whenever the lens has moved a little; what is behind it is left out. */
export class Grove {
  readonly at: Sprout[] = []; readonly mat: ShaderMaterial; private hi: InstancedMesh | null = null; private lo: InstancedMesh | null = null; private fxHi!: InstancedBufferAttribute; private fxLo!: InstancedBufferAttribute; private ms: Matrix4[] = [];
  constructor(private readonly root: Object3D, readonly kind: Kind, light: typeof HOLLOW_LIGHT = HOLLOW_LIGHT) { this.mat = mushroomMaterial(SPECIES[kind].coat, light); }
  add(x: number, y: number, z: number, s: number, yaw: number, o: Partial<Sprout> = {}) { this.at.push({ x, y, z, s, yaw, glow: 1, tint: 0.5, grow: 1, touched: -99, ...o }); return this.at.length - 1; }
  /** Once every one has been planted. */
  build() {
    const n = this.at.length; if (!n) return; const make = (d: number) => { const g = SPECIES[this.kind].build(d), fx = new InstancedBufferAttribute(new Float32Array(n * 4), 4); fx.setUsage(DynamicDrawUsage); g.setAttribute('iFx', fx); const m = new InstancedMesh(g, this.mat, n); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; this.root.add(m); return [m, fx] as const; };
    [this.hi, this.fxHi] = make(1); [this.lo, this.fxLo] = make(0); this.ms = this.at.map(() => new Matrix4()); this.at.forEach((_, i) => this.stand(i));
  }
  private stand(i: number) { const p = this.at[i], k = Math.max(1e-4, p.s * p.grow); Q.setFromAxisAngle(UP, p.yaw); if (p.up) Q.premultiply(E.setFromUnitVectors(UP, T.set(...p.up).normalize())); this.ms[i].compose(P.set(p.x, p.y, p.z), Q, S.setScalar(k)); }
  /** Push one up out of the ground, or back. */ grow(i: number, k: number) { this.at[i].grow = k; this.stand(i); }
  sort(cam: PerspectiveCamera, near: number) {
    const { hi, lo } = this; if (!hi || !lo) return; const e = cam.position; cam.getWorldDirection(F); let a = 0, b = 0; for (let i = 0; i < this.at.length; i++) {
      const p = this.at[i]; if (p.grow < 0.01) continue; const h = p.s * 0.5, dx = p.x - e.x, dy = p.y + h - e.y, dz = p.z - e.z, d = Math.hypot(dx, dy, dz), r = p.s; if (d > r * 1.2 && dx * F.x + dy * F.y + dz * F.z < d * 0.26 - r) continue; const close = d < near * (0.55 + p.s) + r * 0.6, m = close ? hi : lo, k = close ? a++ : b++; m.setMatrixAt(k, this.ms[i]); (close ? this.fxHi : this.fxLo).setXYZW(k, p.yaw * 7.3 + p.x, p.touched, p.glow, p.tint); }
    for (const [m, n, fx] of [[hi, a, this.fxHi], [lo, b, this.fxLo]] as const) { m.count = n; m.visible = n > 0; if (!n) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; fx.clearUpdateRanges(); fx.addUpdateRange(0, n * 4); fx.needsUpdate = true; }
  }
  get drawn() { return { near: this.hi?.count ?? 0, far: this.lo?.count ?? 0, all: this.at.filter((p) => p.grow > 0.01).length }; }
}
