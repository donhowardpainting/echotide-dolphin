import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, ShaderMaterial, Vector3, type Scene } from 'three';
import { G } from '../core/globals';
import { damp, smooth } from '../core/math';

/** One column of rising air: where, how wide, how fast it climbs (m/s), and the heights it runs between. */
export type Column = [x: number, z: number, r: number, up: number, base: number, top: number];
const M = new Matrix4(), RIBBONS = 7, STEPS = 44;

/** Warm air going up, drawn as a few pale ribbons winding about it: enough to steer for, never enough to hide the view. */
export class Thermals {
  private readonly mesh: InstancedMesh; private readonly uK = { value: 0 }; private readonly n: number;
  constructor(scene: Scene, readonly columns: Column[]) {
    const at: number[] = [], idx: number[] = []; for (let i = 0; i < RIBBONS; i++) for (let j = 0; j <= STEPS; j++) { const b = at.length / 3; at.push(j / STEPS, -1, i, j / STEPS, 1, i); if (j < STEPS) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setIndex(idx); this.n = columns.length;
    this.mesh = new InstancedMesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uK: this.uK },
      vertexShader: `uniform float uTime; varying float vA, vS; void main(){ float t = position.x, id = position.z + float(gl_InstanceID) * 3.7, turn = id * 2.4 + t * 5.2 - uTime * .22, wide = .34 + .5 * fract(id * .618) + .10 * sin(t * 9. + id); vec3 p = vec3(cos(turn) * wide, t, sin(turn) * wide); vec4 w = instanceMatrix * vec4(p, 1.); float r = length(instanceMatrix[0].xyz); w.y += position.y * r * .035 * (1. + .5 * sin(t * 14. - uTime * 1.3 + id)); w.xz += position.y * r * .012 * vec2(-sin(turn), cos(turn));
        float d = distance((modelMatrix * w).xyz, cameraPosition) / r, s = fract(t * 1.6 - uTime * .11 + id * .37); vS = position.y; vA = smoothstep(0., .12, t) * smoothstep(1., .7, t) * smoothstep(0., .35, s) * smoothstep(1., .55, s) * smoothstep(.12, .7, d) * smoothstep(15., 5., d); gl_Position = projectionMatrix * viewMatrix * modelMatrix * w; }`,
      fragmentShader: 'uniform float uK; varying float vA, vS; void main(){ float e = 1. - vS * vS; gl_FragColor = vec4(vec3(1., .95, .84) * e * vA * uK * .20, 1.); }' }), Math.max(1, this.n));
    this.mesh.count = this.n; this.mesh.frustumCulled = false; this.mesh.renderOrder = 18; this.mesh.visible = false; scene.add(this.mesh); this.place();
  }
  /** Stand every ribbon where its column now is. */
  place() { this.columns.forEach(([x, z, r, , base, top], i) => this.mesh.setMatrixAt(i, M.makeScale(r, top - base, r).setPosition(x, base, z))); this.mesh.instanceMatrix.needsUpdate = true; }
  /** How fast the air is rising here, m/s. */
  lift(p: Vector3) { let k = 0; for (let i = 0; i < this.n; i++) { const c = this.columns[i], dx = p.x - c[0], dz = p.z - c[1], r = c[2]; if (Math.abs(dx) > r || Math.abs(dz) > r) continue; const h = c[5] - c[4]; k = Math.max(k, c[3] * smooth(r, r * 0.35, Math.hypot(dx, dz)) * smooth(c[5], c[5] - h * 0.3, p.y)); } return k; }
  /** Only somebody with wings can see them. */
  step(dt: number, seen: boolean) { this.uK.value = damp(this.uK.value, seen ? 1 : 0, 1.6, dt); this.mesh.visible = this.uK.value > 0.01; }
}
