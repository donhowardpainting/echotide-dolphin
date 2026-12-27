import { DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, NormalBlending, Quaternion, ShaderMaterial, Vector3, type Scene } from 'three';
import { G } from '../core/globals';
import { rng, type Rng } from '../core/math';
import { Geo } from '../creatures/Geo';
import { CAVE } from './EraTerrain';

const M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), Y = new Vector3(0, 1, 0), P = new Vector3();
/** Night insects over the forest and under the cavern roof: almost invisible until sound finds them. */
export class Moths {
  readonly n = 150; readonly pos: Vector3[] = []; private readonly home: Vector3[] = []; private readonly lit: Float32Array; private readonly gone: Float32Array; private readonly mesh: InstancedMesh; private readonly attr: InstancedBufferAttribute; private readonly R: Rng; caught = 0;
  constructor(scene: Scene, ground: (x: number, z: number) => number, seed: number) {
    const R = (this.R = rng(seed ^ 0x307)), g = new Geo(); for (const s of [1, -1]) { const b = g.n; g.v(0, 0, -0.03, 0, 0, [1, 0, 0, s]); g.v(s * 0.11, 0, -0.07, 1, 0, [1, 1, 0, s]); g.v(0, 0, 0.05, 0, 1, [1, 0, 0, s]); g.v(s * 0.085, 0, 0.07, 1, 1, [1, 0.8, 0, s]); g.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } g.blob([0, 0, 0], [0.012, 0.012, 0.045], 5, 6, [0, 0, 0, 0]);
    for (let i = 0; i < this.n; i++) { const cave = i % 3 === 0, a = R() * 6.283, r = Math.sqrt(R()) * 16, x = cave ? CAVE.x + Math.cos(a) * r : (R() - 0.5) * 74, z = cave ? CAVE.z + Math.sin(a) * r : -60 - R() * 84; this.home.push(new Vector3(x, ground(x, z) + (cave ? 1.6 + R() * 8 : 1.4 + R() * 5.5), z)); this.pos.push(this.home[i].clone()); }
    this.lit = new Float32Array(this.n); this.gone = new Float32Array(this.n); this.mesh = new InstancedMesh(g.build(), new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { uTime: G.uTime, uSky: G.uSky }, vertexShader: 'attribute vec4 aPart; attribute float aLit; uniform float uTime; varying float vL, vS; void main(){ vec3 p = position; float id = float(gl_InstanceID), f = sin(uTime * 34. + id * 1.7) * .95; p.y += abs(p.x) * f; vS = aPart.y; vL = aLit; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p * (1. + 1.1 * aLit), 1.); }', fragmentShader: 'uniform vec3 uSky[4]; varying float vL, vS; void main(){ vec3 c = mix(uSky[1] * .55 + .05, vec3(.30, 1.9, 2.1) + vec3(.5, .2, .9) * vS, clamp(vL, 0., 1.)); gl_FragColor = vec4(c, .55 + .45 * vL); }' }), this.n); this.attr = new InstancedBufferAttribute(this.lit, 1); this.mesh.geometry.setAttribute('aLit', this.attr); this.mesh.frustumCulled = false; this.mesh.renderOrder = 18; scene.add(this.mesh);
  }
  reset() { this.lit.fill(0); this.gone.fill(0); this.caught = 0; }
  /** @returns index of a moth caught by a mouth at `at`, or -1. */
  step(dt: number, t: number, front: { at: Vector3; r: number } | null, eater: Vector3 | null, reach: number) {
    let got = -1; for (let i = 0; i < this.n; i++) {
      const h = this.home[i], p = this.pos[i], k = 0.5 + (i % 7) * 0.09, dx = Math.sin(t * k + i) * 1.5 + 0.5 * Math.sin(t * 2.3 + i * 3), dz = Math.cos(t * k * 0.8 + i * 2) * 1.5; P.set(h.x + dx, h.y + 0.7 * Math.sin(t * 1.3 + i * 1.3), h.z + dz); if (this.gone[i] > 0) { this.gone[i] -= dt; } const yaw = Math.atan2(p.x - P.x, p.z - P.z); p.copy(P); this.lit[i] = Math.max(0, this.lit[i] - dt / 6);
      if (front && this.gone[i] <= 0) { const d = p.distanceTo(front.at); if (d < front.r && d > front.r - 5) this.lit[i] = 1; } if (eater && got < 0 && this.gone[i] <= 0 && p.distanceTo(eater) < reach * (this.lit[i] > 0.05 ? 1.5 : 1)) { got = i; this.gone[i] = 14 + this.R() * 9; this.lit[i] = 0; this.caught++; } S.setScalar(this.gone[i] > 0 ? 0 : 1); M.compose(p, Q.setFromAxisAngle(Y, yaw), S); this.mesh.setMatrixAt(i, M);
    } this.mesh.instanceMatrix.needsUpdate = this.attr.needsUpdate = true; return got;
  }
  get glowing() { let n = 0; for (const v of this.lit) if (v > 0.05) n++; return n; }
  nearest(p: Vector3) { let b = this.pos[0], d = 1e9; this.pos.forEach((q, i) => { const e = q.distanceTo(p); if (this.gone[i] <= 0 && e < d) { d = e; b = q; } }); return b; }
}
