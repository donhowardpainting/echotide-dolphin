import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector3, type PerspectiveCamera, type Scene } from 'three';
import { G } from '../core/globals';
import { TAU, type Rng } from '../core/math';

interface Wave { m: Mesh<PlaneGeometry, ShaderMaterial>; t: number; life: number; r: number; flat: Vector3 | null }
/** Sparks and shock fronts for the scales that have no water to throw about. Sizes are in that world's own units. */
export class CosmicFx {
  private readonly p: Float32Array; private readonly v: Float32Array; private readonly c: Float32Array; private readonly d: Float32Array; private readonly max: Float32Array; private i = 0; private readonly g = new BufferGeometry(); private readonly waves: Wave[] = []; live = 0;
  constructor(scene: Scene, private readonly n: number, private readonly R: Rng, drag = 1.2) {
    this.drag = drag; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.d = new Float32Array(n * 2); this.max = new Float32Array(n).fill(1); this.g.setAttribute('position', new BufferAttribute(this.p, 3)); this.g.setAttribute('aC', new BufferAttribute(this.c, 3)); this.g.setAttribute('aD', new BufferAttribute(this.d, 2));
    const pts = new Points(this.g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPx: G.uPx }, vertexShader: 'attribute vec3 aC; attribute vec2 aD; uniform float uPx; varying vec3 vC; void main(){ vC = aC * min(1., aD.x * 1.8); vec4 e = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * e; gl_PointSize = clamp(aD.y * uPx / max(-e.z, .01), 1., 90.); if (aD.x <= 0.) gl_Position = vec4(9.); }', fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(vC * (pow(max(1. - r, 1e-5), 2.2) * 1.4 + smoothstep(.28, .0, r) * 1.6), 1.); }' })); pts.frustumCulled = false; pts.renderOrder = 24; scene.add(pts);
    for (let i = 0; i < 10; i++) { const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uC: { value: new Color() }, uK: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec2 q; void main(){ float r = length(q), f = 1. - uK, w = .035 + .10 * uK; float a = exp(-pow(max(abs((r - .88) / w), 1e-5), 2.)) * 1.5 + smoothstep(.2, .88, r) * step(r, .88) * .09 + exp(-r * r * 9.) * f * f * 1.4; gl_FragColor = vec4(uC * a * f * f * smoothstep(1., .93, r), 1.); }' })); m.visible = false; m.frustumCulled = false; m.renderOrder = 23; scene.add(m); this.waves.push({ m, t: 9, life: 1, r: 1, flat: null }); }
  }
  private readonly drag: number;
  /** Throw `n` sparks from `o`; `along` leans them all one way. */
  burst(o: Vector3, n: number, speed: number, size: number, life: number, colors: string[], along?: Vector3, spread = 1) {
    const R = this.R, C = colors.map((c) => new Color(c)); for (let k = 0; k < n; k++) { const i = this.i; this.i = (i + 1) % this.n; const y = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - y * y), s = speed * (0.25 + 0.75 * R()), c = C[(R() * C.length) | 0]; this.p.set([o.x, o.y, o.z], i * 3); this.v.set([Math.cos(a) * r * s * spread + (along?.x ?? 0), y * s * spread + (along?.y ?? 0), Math.sin(a) * r * s * spread + (along?.z ?? 0)], i * 3); this.c.set([c.r * 1.6, c.g * 1.6, c.b * 1.6], i * 3); this.max[i] = life * (0.5 + 0.7 * R()); this.d.set([1, size * (0.4 + R())], i * 2); }
  }
  /** A front of light, facing the lens, or lying flat against `flat` if it crosses a surface. */
  shock(o: Vector3, r: number, life: number, color: string, gain = 1, flat: Vector3 | null = null) { const w = this.waves.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a)); w.t = 0; w.life = life; w.r = r; w.flat = flat ? flat.clone() : null; w.m.position.copy(o); w.m.material.uniforms.uC.value.set(color).multiplyScalar(gain); w.m.visible = true; }
  step(dt: number) {
    const f = Math.exp(-this.drag * dt); let live = 0; for (let i = 0; i < this.n; i++) { const k = this.d[i * 2]; if (k <= 0) continue; this.d[i * 2] = Math.max(0, k - dt / this.max[i]); live++; for (let a = 0; a < 3; a++) { const j = i * 3 + a; this.p[j] += this.v[j] * dt; this.v[j] *= f; } } this.live = live;
    if (live || this.dirty) for (const a of ['position', 'aC', 'aD']) this.g.attributes[a].needsUpdate = true; this.dirty = live > 0; for (const w of this.waves) if (w.m.visible) { w.t += dt; if (w.t >= w.life) w.m.visible = false; }
  }
  private dirty = true;
  prepare(cam: PerspectiveCamera) { for (const w of this.waves) { if (!w.m.visible) continue; const k = w.t / w.life; w.m.material.uniforms.uK.value = k; w.m.scale.setScalar(Math.max(0.001, w.r * (1 - Math.pow(1 - k, 2.4)))); if (w.flat) w.m.lookAt(w.m.position.clone().add(w.flat)); else w.m.quaternion.copy(cam.quaternion); } }
  clear() { this.d.fill(0); this.dirty = true; for (const w of this.waves) { w.m.visible = false; w.t = 9; } }
}
