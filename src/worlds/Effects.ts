import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, NormalBlending, Points, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type Scene } from 'three';
import { G } from '../core/globals';
import { SEA, seaUniforms } from '../core/materials';
import { waveHeight } from './Waves';

const N = 3800; export const BUBBLE = 0, SPRAY = 1, SAND = 2, SPARK = 3, MIST = 4, INK = 5; /** As a bubble's tint: brighter, and it fades out before it reaches the lens. */ export const LIT = 2;
/** One ring-buffered pool for bubbles, spray, sand plumes and sparks, in metres so it works for crab and whale alike. */
export class Particles {
  readonly points: Points; private p = new Float32Array(N * 3); private d = new Float32Array(N * 4); private v = new Float32Array(N * 3); private life = new Float32Array(N); private max = new Float32Array(N); private wild = new Uint8Array(N); private i = 0; private g = new BufferGeometry();
  constructor(scene: Scene) {
    this.g.setAttribute('position', new BufferAttribute(this.p, 3)); this.g.setAttribute('aD', new BufferAttribute(this.d, 4));
    this.points = new Points(this.g, new ShaderMaterial({ uniforms: seaUniforms({ uPx: G.uPx }), transparent: true, depthWrite: false, blending: NormalBlending,
      vertexShader: `attribute vec4 aD; uniform float uPx; varying vec4 vD; varying vec3 vW; varying float vNear; void main(){ vD = aD; vW = position; vec4 v = viewMatrix * vec4(position, 1.); vNear = aD.y < .5 && aD.w > 1.5 ? smoothstep(.7, 1.8, -v.z) : smoothstep(.35, 1.5, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = aD.z <= 0. ? 0. : clamp(aD.x * uPx / max(-v.z, .02), 1.2, aD.y > .5 && aD.y < 1.5 ? uPx * .013 : aD.y > 4.5 ? uPx * .62 : 260.); if (aD.z <= 0.) gl_Position = vec4(9., 9., 9., 1.); }`,
      fragmentShader: `#define NO_SHADOW\n${SEA} varying vec4 vD; varying vec3 vW; varying float vNear; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1.) discard; vec3 c; float a; float k = vD.y;
        if (k < .5) { float rim = smoothstep(.55, .92, r) * smoothstep(1., .94, r); float hl = smoothstep(.34, .06, length(q - vec2(-.34, -.42))) + .5 * smoothstep(.22, .04, length(q - vec2(.30, .46))); c = mix(SURF * 1.1, FOAM * 1.25, rim * .8 + hl); a = clamp(rim * .75 + hl * .95 + .10, 0., 1.) * min(1., vD.z * 4.); if (vD.w > 1.5) { c = c * 1.25 + .12; a = min(1., a * 1.3 + .16 * min(1., vD.z * 4.)) * vNear; } }
        else if (k < 1.5) { /* drops: a bright lens with a dark waist, and now and then the whole sun in one */ vec3 L = vec3(q.x, -q.y, sqrt(max(0., 1. - r * r))); float hl = smoothstep(.40, .05, length(q - vec2(-.30, -.36))), tw = pow(max(.5 + .5 * sin(uTime * (11. + 9. * vD.w) + vD.w * 97.), 1e-5), 10.) * step(.45, fract(vD.w * 7.3)); vec3 s = sky(normalize(vec3(L.x, L.y * .8 + .25, L.z))); c = mix(s * .9 + .12, vec3(1., 1.02, 1.03), .62 + .25 * L.y) + vec3(1., .95, .84) * (hl * 1.6 + tw * 9. * smoothstep(.8, .0, r)); a = smoothstep(1., .62, r) * mix(.80, .98, hl) * smoothstep(.12, .03, vD.x * .4) * min(1., vD.z * 2.5); }
        else if (k < 2.5) { float n = texture(uNoise, q * .16 + vD.w).r; c = SAND * (.95 + .4 * (n - .5)); a = smoothstep(1., .1, r + (n - .5) * 1.1) * .34 * vD.z; }
        else if (k > 4.5) { float n = texture(uNoise, q * .17 + vD.w + uTime * .008).r, m = texture(uNoise, q * .43 - vD.w - uTime * .013).g; c = mix(vec3(.006, .005, .014), vec3(.050, .026, .060), m * .7); a = smoothstep(1., .15, r + (n - .5) * .95) * (.55 + .45 * m) * .62 * smoothstep(0., .45, vD.z) * smoothstep(1., .985, vD.z) * vNear; }
        else if (k > 3.5) { float n = texture(uNoise, q * .22 + vD.w).g; c = vec3(.94, .98, .99); a = smoothstep(1., 0., r) * smoothstep(.25, .8, n + .3 * (1. - r)) * .30 * vD.z; } else { c = mix(BIO, SOLAR, vD.w) * 2.4; a = pow(max(1. - r, 1e-5), 2.2) * min(1., vD.z * 2.); }
        gl_FragColor = vec4(k > 2.5 && k < 3.5 ? c : submerge(c * wildLight(vW), vW), a); }` })); this.points.frustumCulled = false; this.points.renderOrder = 20; scene.add(this.points);
  }
  emit(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, tint = Math.random(), wild = false) { const i = this.i; this.i = (i + 1) % N; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.d.set([size, kind, 1, tint], i * 4); this.life[i] = this.max[i] = life; this.wild[i] = wild ? 1 : 0; }
  step(dt: number, t: number) {
    for (let i = 0; i < N; i++) { if (this.life[i] <= 0) continue; this.life[i] -= dt; const j = i * 3, k = this.d[i * 4 + 1]; let dr = 1.6;
      if (k === BUBBLE) { this.v[j + 1] += (0.55 + this.d[i * 4] * 6 - this.v[j + 1]) * 2 * dt; this.p[j] += Math.sin(t * 7 + i) * 0.12 * dt; if (this.p[j + 1] > waveHeight(this.p[j], this.p[j + 2], t) - 0.02) this.life[i] = 0; } else if (k === SPRAY || k === MIST) { this.v[j + 1] -= 9.8 * dt; dr = k === MIST ? 1.5 : 0.35; if (k === MIST) { this.v[j + 1] += 5 * dt; this.d[i * 4] += dt * 0.7; } if (this.p[j + 1] < -0.5) this.life[i] = 0; } else if (k === SAND) { this.v[j + 1] -= 0.03 * dt; dr = 2.4; this.d[i * 4] += dt * 0.35 * this.d[i * 4]; } else if (k === INK) { dr = 1.5; this.v[j + 1] += 0.035 * dt; this.d[i * 4] += dt * 0.55 * this.d[i * 4] * (this.life[i] / this.max[i]) ** 3; } else dr = 1.2;
      const f = Math.exp(-dr * dt); this.v[j] *= f; this.v[j + 1] *= k === BUBBLE || k === SPRAY || k === MIST ? 1 : f; this.v[j + 2] *= f; for (let a = 0; a < 3; a++) this.p[j + a] += this.v[j + a] * dt; this.d[i * 4 + 2] = Math.max(0, this.life[i] / this.max[i]); }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.aD.needsUpdate = true;
  }
  /** Carry everything along with a body that has changed seas. */ carry(d: Vector3) { for (let i = 0; i < N; i++) { this.p[i * 3] += d.x; this.p[i * 3 + 1] += d.y; this.p[i * 3 + 2] += d.z; } this.g.attributes.position.needsUpdate = true; }
  /** How many of a kind are still drifting, not counting those other animals left. */
  count(kind: number) { let n = 0; for (let i = 0; i < N; i++) if (this.life[i] > 0 && this.d[i * 4 + 1] === kind && !this.wild[i]) n++; return n; }
  clear() { this.life.fill(0); for (let i = 0; i < N; i++) this.d[i * 4 + 2] = 0; }
}

interface Ring { m: Mesh<BufferGeometry, ShaderMaterial>; t: number; life: number; r0: number; r1: number; v: Vector3; o: Vector3; delay: number }
const Zp = new Vector3(0, 0, 1), /** Thickness of a sonar torus against its radius. */ TUBE = 0.026;
/** Sound you can see: travelling sonar tori, whale-song shells and claw-snap vortex rings. */
export class Rings {
  private pool: Ring[] = []; private at = 0;
  constructor(scene: Scene) {
    const torus = new TorusGeometry(1, TUBE, 8, 96), shell = new SphereGeometry(1, 96, 64), fat = new TorusGeometry(1, 0.13, 12, 48);
    for (let i = 0; i < 24; i++) { const kind = i < 14 ? 0 : i < 19 ? 1 : 2; const m = new Mesh([torus, shell, fat][kind] as BufferGeometry, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uC: { value: new Color() }, uA: { value: 0 }, uK: { value: kind }, /* how thick a torus is against its usual, and the thickness of it in metres */ uThin: { value: 1 }, uTube: { value: 0 }, uTime: G.uTime, uNoise: G.uNoise },
      vertexShader: 'uniform float uThin; varying vec3 vN, vW, vO; varying float vEdge; void main(){ /* a wide ring seen edge-on is only a line ruled across the picture, so it goes as the lens comes level with it */ float R = length(modelMatrix[0].xyz); vec3 e = cameraPosition - modelMatrix[3].xyz; float h = abs(dot(e, modelMatrix[2].xyz)) / (R * max(R, length(e))); vEdge = mix(1., smoothstep(.03, .2, h), smoothstep(2., 5., R)); vO = position; vec3 p = position; if (uThin < 1.) { vec3 c = vec3(normalize(p.xy), 0.); p = c + (p - c) * uThin; } vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform vec3 uC; uniform float uA, uK, uThin, uTube, uTime; uniform sampler2D uNoise; varying vec3 vN, vW, vO; varying float vEdge; void main(){ vec3 V = normalize(cameraPosition - vW); float f = 1. - abs(dot(normalize(vN), V)); float a = uK < .5 ? .5 + .9 * f : uK < 1.5 ? pow(max(f, 1e-5), 3.4) * (.55 + .45 * sin(vO.y * 60. - uTime * 8.)) * 1.1 + .035 : (.25 + 1.2 * f * f) * (.55 + .8 * texture(uNoise, vO.xy * .5 + uTime * .2).g); /* a fine ripple has no hard rim */ if (uThin < 1.) a = .9 * pow(max(1. - f, 0.), 1.5); /* and no ring is a slab of flat colour across the picture when the lens is beside or inside it */ if (uTube > 0.) a *= uThin < 1. ? smoothstep(3., 15., distance(cameraPosition, vW)) : smoothstep(1.5, 9., distance(cameraPosition, vW) / uTube); a *= smoothstep(.05, .8, distance(cameraPosition, vW) / (.2 + length(vW - cameraPosition) * .2)); if (uK < .5) a *= vEdge; gl_FragColor = vec4(uC * a * uA, 1.); }' })); m.visible = false; m.frustumCulled = false; m.renderOrder = 22; scene.add(m); this.pool.push({ m, t: 9, life: 1, r0: 0, r1: 1, v: new Vector3(), o: new Vector3(), delay: 0 }); }
  }
  fire(kind: 0 | 1 | 2, o: Vector3, dir: Vector3, speed: number, r0: number, r1: number, life: number, color: string, delay = 0, gain = 1, thin = 1) {
    const [a, b] = [[0, 14], [14, 19], [19, 24]][kind]; let r = this.pool[a]; for (let i = a; i < b; i++) { const k = this.pool[a + ((this.at + i) % (b - a))]; if (!k.m.visible) { r = k; break; } } this.at++;
    r.t = 0; r.delay = delay; r.life = life; r.r0 = r0; r.r1 = r1; r.o.copy(o); r.v.copy(dir).multiplyScalar(speed); r.m.quaternion.copy(new Quaternion().setFromUnitVectors(Zp, dir)); r.m.material.uniforms.uC.value.set(color).multiplyScalar(gain); r.m.visible = true; r.m.material.uniforms.uA.value = 0; r.m.material.uniforms.uThin.value = thin;
  }
  step(dt: number) { for (const r of this.pool) { if (!r.m.visible) continue; if (r.delay > 0) { r.delay -= dt; continue; } r.t += dt; const k = r.t / r.life; if (k >= 1) { r.m.visible = false; continue; } r.o.addScaledVector(r.v, dt); r.m.position.copy(r.o); r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 1.7))); const u = r.m.material.uniforms; u.uTube.value = u.uK.value ? 0 : TUBE * r.m.scale.x * u.uThin.value; r.m.material.uniforms.uA.value = Math.min(1, k * 12) * Math.pow(1 - k, 1.4) * 1.5; } }
  clear() { for (const r of this.pool) r.m.visible = false; }
}

/** Expanding energy fronts that light every surface they cross (read by sea.glsl). */
export class Pulses {
  private s = G.uPulse.value.map(() => ({ v: 0, max: 0, a: 0 })); private i = 0;
  fire(o: Vector3, speed: number, max: number, color: string, strength: number) { const i = this.i; this.i = (i + 1) % 4; const c = new Color(color); G.uPulse.value[i].set(o.x, o.y, o.z, 0.01); G.uPulseC.value[i].set(c.r, c.g, c.b, strength); this.s[i] = { v: speed, max, a: strength }; }
  step(dt: number) { this.s.forEach((s, i) => { const p = G.uPulse.value[i]; if (p.w < 0) return; p.w += s.v * dt; G.uPulseC.value[i].w = s.a * Math.pow(Math.max(0, 1 - p.w / s.max), 1.2); if (p.w > s.max) p.w = -1; }); }
  clear() { for (const p of G.uPulse.value) p.w = -1; }
}
export class Splashes {
  private i = 0; fire(x: number, z: number, s: number) { G.uSplash.value[this.i].set(x, z, 0.02, s); this.i = (this.i + 1) % 6; }
  step(dt: number) { for (const s of G.uSplash.value) if (s.w > 0) { s.z += dt; if (s.z > 7) s.w = 0; } }
  clear() { for (const s of G.uSplash.value) s.set(0, 0, 0, 0); }
}
