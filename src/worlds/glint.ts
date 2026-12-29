import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Points, ShaderMaterial, type Scene, type Vector3 } from 'three';
import { G } from '../core/globals';
import { Geo } from '../creatures/Geo';

/** A `Geo` whose parts carry a colour of their own instead of a part id: build a part, then tint what is new. */
export class Cast extends Geo {
  private from = 0;
  /** `glow` is how much of its light is its own. */
  tint(hex: string, glow = 0.15) { const c = new Color(hex); for (let i = this.from; i < this.n; i++) { this.part[i * 4] = c.r; this.part[i * 4 + 1] = c.g; this.part[i * 4 + 2] = c.b; this.part[i * 4 + 3] = glow; } this.from = this.n; return this; }
}
/** One polished surface for everything there is to pick up or chase, single or instanced, so there is only one shader to compile. A line of light runs over it now and then. */
export const GLINT = new ShaderMaterial({ transparent: true, side: DoubleSide, uniforms: { uTime: G.uTime, uSun: G.uSun },
  vertexShader: `attribute vec4 aPart; varying vec4 vC; varying vec3 vN, vW, vO; void main(){ vC = aPart; vO = position; vec4 w = vec4(position, 1.); vec3 n = normal;
    #ifdef USE_INSTANCING
      w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
    #endif
    w = modelMatrix * w; vW = w.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime; uniform vec3 uSun; varying vec4 vC; varying vec3 vN, vW, vO; void main(){ vec3 to = cameraPosition - vW; float d = length(to); vec3 V = to / max(d, 1e-4), N = vN / max(length(vN), 1e-5); if (dot(N, V) < 0.) N = -N;
    float rim = pow(max(1. - dot(N, V), 1e-5), 2.6), spec = pow(max(dot(N, normalize(uSun + V + 1e-4)), 1e-5), 42.), run = smoothstep(.955, 1., sin(dot(vO, vec3(2.1, 3.4, 1.3)) - uTime * 1.9));
    vec3 c = vC.rgb * (.34 + .62 * (.5 + .5 * dot(N, uSun)) + vC.a * (1.05 + .35 * sin(uTime * 2.6))) + mix(vC.rgb, vec3(1.), .55) * (rim * .5 + spec * .8 + run * .4); gl_FragColor = vec4(c, smoothstep(105., 70., d)); }` });

/** Soft round lights: one draw for as many as a scene needs, and nothing made while it runs. */
export class Auras {
  private readonly p: Float32Array; private readonly c: Float32Array; private readonly d: Float32Array; private readonly pts: Points; private live = false;
  constructor(scene: Scene, n: number) {
    this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.d = new Float32Array(n * 2); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(this.p, 3)); g.setAttribute('aC', new BufferAttribute(this.c, 3)); g.setAttribute('aD', new BufferAttribute(this.d, 2));
    this.pts = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPx: G.uPx, uTime: G.uTime },
      vertexShader: 'attribute vec3 aC; attribute vec2 aD; uniform float uPx, uTime; varying vec3 c; varying float k; void main(){ c = aC; vec4 v = viewMatrix * vec4(position, 1.); k = aD.y * smoothstep(105., 60., -v.z) * (.86 + .14 * sin(uTime * 2.2 + position.x)); gl_Position = k > .002 ? projectionMatrix * v : vec4(9., 9., 9., 1.); gl_PointSize = clamp(aD.x * uPx / max(-v.z, .05), 1., uPx * .30); }',
      fragmentShader: 'varying vec3 c; varying float k; void main(){ float r = length(gl_PointCoord * 2. - 1.); if (r > 1.) discard; gl_FragColor = vec4(c * k * (.55 * pow(max(1. - r, 1e-5), 2.4) + .10 * smoothstep(.10, .0, abs(r - .74))), 1.); }' })); this.pts.frustumCulled = false; this.pts.renderOrder = 19; this.pts.visible = false; scene.add(this.pts);
  }
  /** `k` 0 puts it out. */ set(i: number, at: Vector3, col: Color, size: number, k: number) { this.p[i * 3] = at.x; this.p[i * 3 + 1] = at.y; this.p[i * 3 + 2] = at.z; this.c[i * 3] = col.r; this.c[i * 3 + 1] = col.g; this.c[i * 3 + 2] = col.b; this.d[i * 2] = size; this.d[i * 2 + 1] = k; if (k > 0) this.live = true; }
  out(i: number) { this.d[i * 2 + 1] = 0; }
  /** Send this step's lights to the card. */ flush() { const was = this.pts.visible; this.pts.visible = this.live; if (this.live || was) { const a = this.pts.geometry.attributes; a.position.needsUpdate = a.aC.needsUpdate = a.aD.needsUpdate = true; } this.live = false; }
}
