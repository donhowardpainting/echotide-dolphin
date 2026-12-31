import { Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type Scene } from 'three';
import { clamp, rng } from '../core/math';
import { seaMaterial, usePart } from '../core/materials';
import type { Terrain } from '../worlds/Terrain';
import type { Solid, Solids, Touch } from '../worlds/Solids';
import { fishGeo } from './models';
import { Geo } from './Geo';

const T: Touch = { d: 0, n: new Vector3(), solid: null as unknown as Solid };
const M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), P = new Vector3(), D = new Vector3();

/** Seconds before an eaten fish is replaced, of which the first few tenths are spent disappearing. */
const GONE = 16, SUCK = 0.22;

/** A second opinion on where some fish should be going: a velocity for each, and how much it counts, 0..1. */
export interface SchoolGuide { readonly want: Float32Array; readonly say: Float32Array }

/** Bait ball. Each fish watches a rotating handful of neighbours, the ball's swirl, and anything big enough to eat it. */
export class School {
  readonly n: number; readonly pos: Float32Array; readonly vel: Float32Array; /** Set by the learned AI while it is on. */ guide: SchoolGuide | null = null; private mesh: InstancedMesh; private ph: InstancedBufferAttribute; private tick = 0;
  centre = new Vector3(6, -5, -7); private home = new Vector3(6, -5, -7); herd: { c: Vector3; t: number; r: number; dir: Vector3 } | null = null; burst = 0; leader: Vector3 | null = null; private t = 0; /** Which way the two halves part when something comes through, and seconds until each eaten fish is replaced. */ private readonly cut = new Vector3(); private readonly gone: Float32Array; private readonly jaws = new Vector3();
  constructor(scene: Scene, n: number, seed: number) {
    this.n = n; this.gone = new Float32Array(n); const R = rng(seed ^ 0xf15); this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); const g = fishGeo(false).clone(); this.ph = new InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('aPh', this.ph);
    const m = usePart(seaMaterial({ side: DoubleSide, vhead: 'attribute vec2 aPh;', local: `{ float s = clamp((p.z + .15) / .30, 0., 1.1); float o = sin(aPh.x - s * 3.6) * (.05 + s * s) * .034; p.x += o; n.z -= n.x * cos(aPh.x - s * 3.6) * s * -.5; }`,
      frag: `float y = vO.y; alb = mix(vec3(.62, .74, .74), vec3(.045, .22, .30), smoothstep(-.004, .020, y)); alb = mix(alb, SOLAR * vec3(1., .82, .5), smoothstep(.0035, .0015, abs(y - .004)) * .9); alb = mix(alb, SOLAR, step(2.5, vPart.x) * .85) * vTint; alb = mix(alb, vec3(.01), smoothstep(.0085, .006, length(vO.zy - vec2(-.122, .003)))); gloss = 1.1; sss = .15; N = normalize(N + vec3(0., .25 * sin(vO.z * 160.), 0.));`, noShadow: true }));
    this.mesh = new InstancedMesh(g, m, n); this.mesh.frustumCulled = false; const c = new Color(); for (let i = 0; i < n; i++) { this.mesh.setColorAt(i, c.setScalar(0.8 + R() * 0.35)); this.ph.setX(i, R() * 6); } scene.add(this.mesh); this.reset();
  }
  reset() { const R = rng(911); this.centre.copy(this.home); this.herd = null; this.burst = 0; this.t = 0; this.gone.fill(0); this.cut.set(0, 0, 0); for (let i = 0; i < this.n; i++) { const a = R() * 6.28, r = 1 + R() * 2.4, y = (R() - 0.5) * 3.4; this.pos.set([this.centre.x + Math.cos(a) * r, this.centre.y + y, this.centre.z + Math.sin(a) * r], i * 3); this.vel.set([-Math.sin(a) * 1.6, 0, Math.cos(a) * 1.6], i * 3); } }
  /** Carry the whole school, and its round, to somewhere else: for keeping company with somebody crossing an ocean. */
  shift(x: number, z: number) { const dx = x - this.centre.x, dz = z - this.centre.z; this.centre.x += dx; this.centre.z += dz; this.home.x = x; this.home.z = z; this.herd = null; for (let i = 0; i < this.n; i++) { this.pos[i * 3] += dx; this.pos[i * 3 + 2] += dz; } }
  /** And back to where it lives. */ settle() { if (this.home.x !== 6 || this.home.z !== -7) this.shift(6, -7); }
  step(dt: number, ter: Terrain, threats: { p: Vector3; r: number }[], solids: Solids) {
    const p = this.pos, v = this.vel, n = this.n; this.t += dt; this.tick++; this.burst = Math.max(0, this.burst - dt * 0.7);
    const goal = this.leader ?? P.set(this.home.x + 9 * Math.sin(this.t * 0.07), this.home.y + 1.2 * Math.sin(this.t * 0.11), this.home.z + 9 * Math.cos(this.t * 0.05) - 9);
    if (this.herd) { this.herd.t -= dt; this.herd.c.addScaledVector(this.herd.dir, dt); this.centre.lerp(this.herd.c, 1 - Math.exp(-1.5 * dt)); if (this.herd.t < 0) this.herd = null; } else this.centre.lerp(goal, 1 - Math.exp(-(this.leader ? 2.2 : 0.5) * dt));
    const c = this.centre, R0 = this.herd ? this.herd.r : this.leader ? 1.5 : 2.3 + 0.5 * Math.sin(this.t * 0.4), sw = this.herd ? 3.4 : 1.9;
    for (let i = 0; i < n; i++) {
      const j = i * 3; if (this.gone[i] > 0) { // drawn into the jaws, then gone; a newcomer joins from the open side later
        const g = (this.gone[i] -= dt), J = this.jaws; if (g > GONE - SUCK) { const k = 1 - Math.exp(-22 * dt); p[j] += (J.x - p[j]) * k; p[j + 1] += (J.y - p[j + 1]) * k; p[j + 2] += (J.z - p[j + 2]) * k; } else if (g <= 0) { this.gone[i] = 0; const a = i * 2.4; p[j] = c.x + Math.cos(a) * 9; p[j + 1] = Math.min(-1, c.y); p[j + 2] = c.z + Math.sin(a) * 9; v[j] = v[j + 1] = v[j + 2] = 0; } continue; }
      let x = p[j], y = p[j + 1], z = p[j + 2], ax = 0, ay = 0, az = 0; const dx = x - c.x, dy = y - c.y, dz = z - c.z, r = Math.hypot(dx, dz) + 1e-3, lane = R0 * (0.45 + 0.8 * ((i * 0.618) % 1)), pull = (lane - r) * 1.7;
      ax += (dx / r) * pull - (dz / r) * sw * 1.3; az += (dz / r) * pull + (dx / r) * sw * 1.3; ay += (((i * 0.381) % 1) - 0.5) * R0 * 1.5 - dy; ay *= 1.3;
      for (let k = 1; k <= 7; k++) { const o = ((i + k * 17 + this.tick * 3) % n) * 3, ex = x - p[o], ey = y - p[o + 1], ez = z - p[o + 2], d2 = ex * ex + ey * ey + ez * ez + 1e-4; if (d2 < 0.32) { const f = (0.32 - d2) * 22 / Math.sqrt(d2) * 0.4; ax += ex * f; ay += ey * f; az += ez * f; } else if (d2 < 2.2) { ax += (v[o] - v[j]) * 0.35; ay += (v[o + 1] - v[j + 1]) * 0.35; az += (v[o + 2] - v[j + 2]) * 0.35; } }
      let scare = 0; for (const h of threats) { const ex = x - h.p.x, ey = y - h.p.y, ez = z - h.p.z, d = Math.hypot(ex, ey, ez), q = 1 - d / h.r; if (q > 0) { const f = (q * q * 44 + q * 9) / (d + 0.05); ax += ex * f; ay += ey * f; az += ez * f; scare = Math.max(scare, q); } }
      if (this.burst > 0.3) { const f = (this.burst - 0.3) * 34 / (Math.hypot(dx, dy, dz) + 0.4); ax += dx * f; ay += dy * f; az += dz * f; const h = this.cut, s = Math.sign(dx * h.x + dz * h.z) * (this.burst - 0.3) * 40; ax += h.x * s; az += h.z * s; scare = 1; }
      if (this.guide) { const g = this.guide.want, w = this.guide.say[i] * 1.8; ax += (g[j] - v[j]) * w; ay += (g[j + 1] - v[j + 1]) * w; az += (g[j + 2] - v[j + 2]) * w; }
      v[j] += ax * dt; v[j + 1] += ay * dt; v[j + 2] += az * dt; const s = Math.hypot(v[j], v[j + 1], v[j + 2]), top = (this.leader || this.herd ? 4.2 : 2.5) + scare * 5, lo = 1.1, k = s > top ? 1 + (top / s - 1) * Math.min(1, dt * 7) : s < lo ? lo / Math.max(s, 0.01) : 1; v[j] *= k; v[j + 1] *= k * 0.995; v[j + 2] *= k;
      x += v[j] * dt; y += v[j + 1] * dt; z += v[j + 2] * dt; if (solids.touch(x, y, z, 0.12, T)) { const q = Math.min(0.12 - T.d, 6 * dt), vn = v[j] * T.n.x + v[j + 1] * T.n.y + v[j + 2] * T.n.z; x += T.n.x * q; y += T.n.y * q; z += T.n.z * q; if (vn < 0) { v[j] -= T.n.x * vn; v[j + 1] -= T.n.y * vn; v[j + 2] -= T.n.z * vn; } } const fl = ter.height(x, z) + 0.35; if (y < fl) { y = fl; v[j + 1] = Math.abs(v[j + 1]) * 0.5; } if (y > -0.7) { y = -0.7; v[j + 1] = -Math.abs(v[j + 1]) * 0.5; } p[j] = x; p[j + 1] = y; p[j + 2] = z; this.ph.setX(i, this.ph.getX(i) + dt * (6 + s * 5));
    }
  }
  draw() { for (let i = 0; i < this.n; i++) { const j = i * 3; D.set(this.vel[j], this.vel[j + 1] * 0.8, this.vel[j + 2]).normalize(); const yaw = Math.atan2(-D.x, -D.z), pit = Math.asin(clamp(D.y, -1, 1)); Q.set(Math.sin(pit / 2) * Math.cos(yaw / 2), Math.cos(pit / 2) * Math.sin(yaw / 2), -Math.sin(pit / 2) * Math.sin(yaw / 2), Math.cos(pit / 2) * Math.cos(yaw / 2)); const g = this.gone[i], s = (1.05 + ((i * 0.77) % 1) * 0.5) * (g <= 0 ? 1 : Math.max(0.0001, (g - GONE + SUCK) / SUCK)); M.compose(P.set(this.pos[j], this.pos[j + 1], this.pos[j + 2]), Q, S.set(s, s * 1.1, s)); this.mesh.setMatrixAt(i, M); } this.mesh.instanceMatrix.needsUpdate = true; this.ph.needsUpdate = true; }
  /** Break outward as one body, parting to either side of whatever is coming through, then close up again. */
  scatter(along?: Vector3) { this.burst = Math.max(this.burst, 1); const l = along ? Math.hypot(along.x, along.z) : 0; if (along && l > 0.5) this.cut.set(-along.z / l, 0, along.x / l); else this.cut.set(0, 0, 0); }
  /** Take up to `most` fish within r of a mouth. @returns how many were eaten. */
  eat(q: Vector3, r: number, most: number) { let k = 0; for (let i = 0; i < this.n && k < most; i++) { const j = i * 3; if (this.gone[i] > 0 || (this.pos[j] - q.x) ** 2 + (this.pos[j + 1] - q.y) ** 2 + (this.pos[j + 2] - q.z) ** 2 > r * r) continue; this.gone[i] = GONE + i % 5; k++; } if (k) this.jaws.copy(q); return k; }
  alive(i: number) { return this.gone[i] <= 0; }
  /** Fish alive in the ball right now. */ get count() { let k = 0; for (const g of this.gone) if (g <= 0) k++; return k; }
  get scattering() { return this.burst > 0.1; }
  /** Share of the school within r of a point. */
  within(q: Vector3, r: number) { let k = 0; for (let i = 0; i < this.n; i++) { const j = i * 3; if (this.gone[i] <= 0 && (this.pos[j] - q.x) ** 2 + (this.pos[j + 1] - q.y) ** 2 + (this.pos[j + 2] - q.z) ** 2 < r * r) k++; } return k; }
}

/** Moon jellies: a pulsing bell, clover gonads and trailing veils, animated entirely on the GPU. */
export class Jellies {
  readonly n: number; private mesh: InstancedMesh; readonly at: Vector3[] = [];
  constructor(scene: Scene, n: number, seed: number) {
    this.n = n; const R = rng(seed ^ 0x3e11), g = new Geo(), seg = 40, rows = 14;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < seg; j++) { const t = i / rows, a = (j / seg) * 6.283, r = Math.sin(t * 1.72) * 0.5 * (1 + 0.05 * Math.pow(t, 8) * Math.cos(a * 16)), y = 0.26 * Math.cos(t * 1.72); g.v(r * Math.cos(a), y, r * Math.sin(a), j / seg, t, [0, t, a, 0]); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); g.idx.push(a, b, a + seg, b, b + seg, a + seg); }
    for (let k = 0; k < 28; k++) { const arm = k < 4, a = (k / (arm ? 4 : 24)) * 6.283 + 0.3, r = arm ? 0.09 : 0.485, L = arm ? 0.75 : 0.5 + R() * 0.4, w = arm ? 0.05 : 0.004, b = g.n; for (let i = 0; i <= 10; i++) { const t = i / 10; for (const e of [-1, 1]) g.v(Math.cos(a) * r - Math.sin(a) * w * e * (1 - t * 0.7), (arm ? 0.12 : -0.05) - t * L, Math.sin(a) * r + Math.cos(a) * w * e * (1 - t * 0.7), e, t, [arm ? 2 : 1, t, a, 0]); } for (let i = 0; i < 10; i++) { const q = b + i * 2; g.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const m = usePart(seaMaterial({ side: DoubleSide, transparent: true, noShadow: true, local: `vec3 o = (M * vec4(0., 0., 0., 1.)).xyz; float ph = uTime * 1.7 + o.x * 1.3 + o.z; float k = pow(max(.5 + .5 * sin(ph), 1e-5), 1.6); if (aPart.x < .5) { float e = aPart.y; p.xz *= 1. + (k - .5) * -.34 * e; p.y -= e * e * k * .10; p.y += .05 * k; } else { float e = aPart.y; p.xz *= 1. + (k - .5) * -.30 * (1. - e * .5); p.y -= k * .04; p.x += .10 * e * sin(ph * .7 - e * 5. + aPart.z); p.z += .10 * e * cos(ph * .6 - e * 4. + aPart.z * 2.); }`, world: 'w.y += .35 * sin(uTime * .35 + (M * vec4(0., 0., 0., 1.)).x);',
      frag: `float rim = pow(max(1. - abs(dot(N, V)), 1e-5), 1.8); float sun = .5 + .5 * caustic(vW, 2.); if (vPart.x < .5) { vec2 c = vO.xz * 2.; float an = atan(c.y, c.x); float clover = smoothstep(.055, .02, abs(length(c - .26 * vec2(cos(floor(an / 1.5708) * 1.5708 + .785), sin(floor(an / 1.5708) * 1.5708 + .785))) - .13)); float veins = smoothstep(.75, 1., abs(sin(an * 16.))) * vPart.y; alb = mix(vec3(.70, .90, .92), vec3(.95, .72, .60), clover); alpha = .10 + .62 * rim + .55 * clover + .14 * veins + .4 * smoothstep(.93, 1., vPart.y); emis = BIO * .10 * rim * sun + CORAL * .10 * clover; } else { alb = vec3(.86, .92, .90); alpha = (vPart.x > 1.5 ? .42 : .5) * (1. - vPart.y) ; } sss = 1.2; alpha *= exp(-distance(vW, cameraPosition) * .02);` }));
    this.mesh = new InstancedMesh(g.build(), m, n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; for (let i = 0; i < n; i++) { const p = new Vector3(-12 + R() * 34, -2.4 - R() * 3.6, -4 - R() * 44), s = 0.55 + R() * 0.75; this.at.push(p); M.compose(p, Q.setFromAxisAngle(D.set(R() - 0.5, 0.2, R() - 0.5).normalize(), R() * 0.7), S.setScalar(s)); this.mesh.setMatrixAt(i, M); } scene.add(this.mesh);
  }
}
