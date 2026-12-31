import { AdditiveBlending, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3, type BufferAttribute, type Scene } from 'three';
import type { Creature } from '../creatures/Creature';
import { TAU, type Rng } from '../core/math';

const N = 96, A = new Vector3(), B = new Vector3(), D = new Vector3(), S = new Vector3(), U = new Vector3(0, 1, 0);
/** Speed lines a dash leaves hanging in the water: thin ribbons that turn to face the lens and fade where they were drawn. */
export class Streaks {
  private g = new BufferGeometry(); private life = new Float32Array(N); private max = new Float32Array(N); private i = 0; private tint = new Color(); private due = 0; private readonly mesh: Mesh;
  constructor(scene: Scene) {
    const idx: number[] = [], uv: number[] = []; for (let i = 0; i < N; i++) { const k = i * 4; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); uv.push(-1, 0, 1, 0, -1, 1, 1, 1); }
    const f = (n: string, size: number) => this.g.setAttribute(n, new Float32BufferAttribute(new Float32Array(N * 4 * size), size).setUsage(DynamicDrawUsage)); f('position', 3); f('aEnd', 3); f('aInk', 4); f('aLife', 1); this.g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); this.g.setIndex(idx);
    this.mesh = new Mesh(this.g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      vertexShader: 'attribute vec3 aEnd; attribute vec4 aInk; attribute float aLife; varying vec2 q; varying vec4 vC; void main(){ q = uv; vec3 d = aEnd - position, P = position + d * uv.y, s = cross(d + vec3(1e-5), cameraPosition - P); s /= max(length(s), 1e-5); vC = vec4(aInk.rgb, aLife); gl_Position = projectionMatrix * viewMatrix * vec4(P + s * uv.x * aInk.w * (.35 + .65 * aLife), 1.); if (aLife <= 0.) gl_Position = vec4(9., 9., 9., 1.); }',
      fragmentShader: 'varying vec2 q; varying vec4 vC; void main(){ float a = pow(max(1. - abs(q.x), 1e-5), 1.6) * smoothstep(0., .25, q.y) * smoothstep(1., .55, q.y) * vC.a * vC.a; gl_FragColor = vec4(vC.rgb * a * .85, 1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** Lay lines round a dashing body, about 70 a second. */
  trail(c: Creature, dt: number, R: Rng) {
    const v = c.vel.length(); if (v < 0.2) return; D.copy(c.vel).multiplyScalar(1 / v); S.crossVectors(D, U).normalize(); B.crossVectors(S, D); this.tint.set(c.burst.def.tint); this.due += dt * 70;
    for (; this.due > 1; this.due--) { const a = R() * TAU, r = c.size * (0.10 + 0.16 * R()), along = (R() - 0.35) * c.size * 0.5, len = Math.min(c.size * 1.1, v * 0.16) * (0.5 + R() * 0.7), i = this.i; this.i = (i + 1) % N;
      A.copy(c.pos).addScaledVector(D, along).addScaledVector(S, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r); const p = this.g.attributes.position as BufferAttribute, e = this.g.attributes.aEnd as BufferAttribute, k = this.g.attributes.aInk as BufferAttribute;
      for (let j = i * 4; j < i * 4 + 4; j++) { p.setXYZ(j, A.x - D.x * len, A.y - D.y * len, A.z - D.z * len); e.setXYZ(j, A.x, A.y, A.z); k.setXYZW(j, this.tint.r, this.tint.g, this.tint.b, c.size * (0.004 + 0.007 * R())); } p.needsUpdate = e.needsUpdate = k.needsUpdate = true; this.life[i] = this.max[i] = 0.35 + R() * 0.3; }
  }
  /** The set of the current: long faint lines drifting past, all one way (`dir` is level and of unit length), `reach` metres about a place. `k` is how strong, 0..1. */
  current(at: Vector3, dir: { x: number; z: number }, reach: number, k: number, dt: number, R: Rng) {
    this.flow += dt * 16 * k; for (; this.flow > 1; this.flow--) {
      const i = this.i, side = (R() - 0.5) * 2.4 * reach, along = (R() * 2.2 - 0.6) * reach, y = at.y + (R() - 0.4) * 1.1 * reach, len = reach * (0.5 + 0.5 * R()); this.i = (i + 1) % N; const x = at.x + dir.x * along - dir.z * side, z = at.z + dir.z * along + dir.x * side, p = this.g.attributes.position as BufferAttribute, e = this.g.attributes.aEnd as BufferAttribute, c = this.g.attributes.aInk as BufferAttribute;
      for (let j = i * 4; j < i * 4 + 4; j++) { p.setXYZ(j, x, y, z); e.setXYZ(j, x + dir.x * len, y, z + dir.z * len); c.setXYZW(j, 0.30 * k, 0.55 * k, 0.60 * k, reach * 0.006); } p.needsUpdate = e.needsUpdate = c.needsUpdate = true; this.life[i] = this.max[i] = 0.9 + R() * 0.6;
    }
  }
  private flow = 0;
  step(dt: number) { const l = this.g.attributes.aLife as BufferAttribute; let any = false; for (let i = 0; i < N; i++) { this.life[i] = Math.max(0, this.life[i] - dt); const k = this.max[i] ? this.life[i] / this.max[i] : 0; if (k > 0) any = true; for (let j = 0; j < 4; j++) l.setX(i * 4 + j, k); } l.needsUpdate = any || this.mesh.visible; this.mesh.visible = any; }
  /** Carry the lines along with a body that has changed seas. */ carry(d: Vector3) { for (const n of ['position', 'aEnd']) { const a = this.g.attributes[n] as BufferAttribute; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) + d.x, a.getY(i) + d.y, a.getZ(i) + d.z); a.needsUpdate = true; } }
  clear() { this.life.fill(0); this.due = 0; this.step(0); }
}
