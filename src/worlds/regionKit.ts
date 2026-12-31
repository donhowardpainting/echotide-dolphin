import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Material, Matrix4, Mesh, NormalBlending, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type BufferGeometry, type Object3D } from 'three';
import { G } from '../core/globals';
import { seaMaterial, usePart, type SeaMat } from '../core/materials';
import { noise3, TAU, type Rng } from '../core/math';
import { Geo } from '../creatures/Geo';
import { LAMP_GLSL, LAMPS } from './lamps';
import { floeRim, rockSkin } from './Solids';

const M = new Matrix4(), Q = new Quaternion(), E = new Quaternion(), S = new Vector3(), P = new Vector3(), T = new Vector3(), UP = new Vector3(0, 1, 0);
export const C = (h: string) => new Color(h);

// ------------------------------------------------------------ surfaces
/** Noise wrapped round a solid from three sides, so nothing sculpted needs unwrapping. `W` weights are worked out once. */
const TRI = 'vec3 tw(vec3 n){ vec3 w = pow(max(abs(n), vec3(1e-4)), vec3(4.)); return w / (w.x + w.y + w.z); } vec4 tri(vec3 p, vec3 w, float k){ return texture(uNoise, p.xz * k) * w.y + texture(uNoise, p.zy * k + .37) * w.x + texture(uNoise, p.xy * k + .71) * w.z; }\n';
const rgb = (h: string) => { const c = C(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
/** Every solid thing in a region: the sea's own light model, plus the lamps. */
export function solid(o: SeaMat, part = true) {
  const m = seaMaterial({ ...o, uniforms: { ...LAMPS, ...o.uniforms }, fhead: LAMP_GLSL + TRI + (o.fhead ?? ''), frag: `${o.frag ?? ''} emis += lamps(vW, N, alb);` }); return part ? usePart(m) : m;
}
export interface Stone { dark: string; pale: string; /** How much has grown on it. */ grow?: number; moss?: string; crust?: string; /** Metres between big features. */ k?: number; /** GLSL after the colour is mixed: `a` coarse, `b` fine, `m` broad noise. */ more?: string; frost?: number; vary?: boolean }
export const stoneFrag = ({ dark, pale, grow = 0.6, moss = '#1f3d22', crust = '#9c4a5c', k = 0.2, more = '', frost = 0, vary }: Stone) => `vec3 w3 = tw(N); vec4 a = tri(vW, w3, ${k.toFixed(3)}), b = tri(vW, w3, ${(k * 5.3).toFixed(3)}), m = tri(vW, w3, ${(k * 0.31).toFixed(3)});
  alb = mix(${rgb(dark)}, ${rgb(pale)}, clamp(a.g * .75 + b.g * .5 - .12, 0., 1.))${vary ? ' * vTint' : ''}; float up = max(N.y, 0.), gr = smoothstep(.50, .66, m.r + .16 * up + .22 * (b.r - .5)) * ${grow.toFixed(2)}; alb = mix(alb, mix(${rgb(moss)}, ${rgb(crust)}, smoothstep(.46, .60, a.r)) * (.6 + .8 * b.g), gr);
  alb = mix(alb, vec3(.70, .80, .88), ${frost.toFixed(2)} * smoothstep(.25, .85, up + (b.r - .5) * .7)); N = normalize(N + vec3(a.b + b.a - 1., b.b - .5, a.a + b.b - 1.) * 1.1); ao = .55 + .5 * b.g; gloss = .04; ${more}`;
/** Old timber, laid down along its uv. */
export const woodFrag = (dark: string, pale: string, frost = 0, grow = 0.6) => `vec4 a = texture(uNoise, vUv * vec2(1.3, .5) + vPart.z), b = texture(uNoise, vec2(vUv.x * .35, vUv.y * 2.6) + vPart.z * .3), m = texture(uNoise, vW.xz * .31 + vW.y * .2); alb = mix(${rgb(dark)}, ${rgb(pale)}, clamp(b.g * .65 + a.r * .5, 0., 1.)) * (.55 + .7 * a.g);
  float grown = smoothstep(.50, .66, m.r + .2 * max(N.y, 0.)) * ${grow.toFixed(2)}; alb = mix(alb, mix(vec3(.12, .20, .11), vec3(.55, .27, .20), smoothstep(.45, .62, m.g)), grown); alb = mix(alb, vec3(.56, .55, .49), smoothstep(.72, .80, texture(uNoise, vW.xy * 1.9 + vW.z * .7).g) * .4);
  if (vPart.x > 2.5) { alb = mix(${rgb('#7a5a1c')}, ${rgb('#e0a63c')}, a.g); gloss = .7; } alb = mix(alb, vec3(.74, .84, .92), ${frost.toFixed(2)} * max(smoothstep(.15, .8, N.y + (a.r - .5) * .9), .75 * smoothstep(.52, .70, b.r + .25 * m.g))); N = normalize(N + vec3(a.b - .5, b.a - .5, m.b - .5) * 1.1); ao = .6 + .4 * a.g; if (gloss < .5) gloss = .05;`;
export const boneFrag = 'vec4 a = texture(uNoise, vO.xy * .7 + vO.z * .3), b = texture(uNoise, vO.zy * 2.3 + vO.x); alb = mix(vec3(.30, .235, .165), vec3(.86, .78, .62), clamp(a.g * .6 + b.g * .55, 0., 1.)); alb *= mix(.45, 1., smoothstep(.12, .42, b.g)); N = normalize(N + vec3(b.b - .5, a.a - .5, b.a - .5) * 1.0); sss = .15; gloss = .12; ao = .6 + .4 * a.g;';
/** Living ice: dark where it is thick, bright along every edge and crack. */
export const iceFrag = (glow = 1) => `vec3 w3 = tw(N); vec4 a = tri(vW, w3, .085), b = tri(vW, w3, .46); float f = pow(clamp(1. - abs(dot(N, V)), 1e-4, 1.), 1.7), cr = smoothstep(.030, .0, abs(a.r - .5)) + .5 * smoothstep(.020, .0, abs(b.r - .52)); alb = mix(vec3(.42, .66, .80), vec3(.88, .95, .99), clamp(a.g * .6 + b.g * .5, 0., 1.)); N = normalize(N + vec3(a.b + b.b - 1., b.a - .5, a.a - .5) * .9);
  emis = (mix(vec3(.012, .07, .19), vec3(.05, .34, .50), a.g) * (.35 + .9 * f) + vec3(.22, .85, 1.) * cr * .42) * ${glow.toFixed(2)}; sss = 1.1; gloss = .55; ao = .7 + .3 * b.g;`;
/** Coral, in its instance's own colour, paler at the growing tips. */
export const coralFrag = (lit = 0.1) => `vec4 a = texture(uNoise, vUv * vec2(3., 11.) + vO.xz), b = texture(uNoise, vW.xz * .4 + vW.y * .3); float tip = smoothstep(.55, 1., vUv.y); alb = mix(vTint * .5, vTint, smoothstep(0., .6, vUv.y)); alb = mix(alb, mix(vTint, FOAM, .55), tip * .8); alb *= .7 + .6 * a.g; emis = vTint * tip * ${lit.toFixed(2)}; sss = .4; gloss = .06; ao = .55 + .45 * smoothstep(-.05, .6, vUv.y);`;
export const mesh = (g: BufferGeometry, m: Material, x = 0, y = 0, z = 0, yaw = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.rotation.y = yaw; return o; };

// ------------------------------------------------------------ shapes
/** A stone with flat facets and a rough skin; `det` 0 to 4. */
export function rock(det: number, rough: number, seed: number, sq = 1): BufferGeometry {
  const g = new IcosahedronGeometry(1, det), p = g.attributes.position, v = new Vector3(), n = g.attributes.normal, skin = rockSkin(rough, seed), at = (q: Vector3) => skin(q.x, q.y, q.z), e = new Vector3(), r = new Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = at(v), d = 0.06; r.set(at(e.copy(v).setX(v.x + d).normalize()) - k, at(e.copy(v).setY(v.y + d).normalize()) - k, at(e.copy(v).setZ(v.z + d).normalize()) - k).multiplyScalar(1 / d); e.copy(v).addScaledVector(r.addScaledVector(v, -r.dot(v)), -1).normalize(); n.setXYZ(i, e.x, e.y, e.z); p.setXYZ(i, v.x * k, v.y * k * sq, v.z * k); }
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(p.count * 4), 4)); return g;
}
/** A plate of pack ice: flat on top, a lip, and a keel drawn in underneath. */
export function floePlate(n: number) {
  const g = new Geo(), t = g.v(0, 1, 0, 0.5, 0.5, [1, 0, 0, 0]), b = g.v(0, -1.6, 0, 0.5, 0.5, [0, 0, 0, 0]), ring = (y: number, k: number, p: number) => { const s = g.n; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = k * floeRim(Math.cos(a), Math.sin(a)); g.v(Math.cos(a) * r, y, Math.sin(a) * r, i / n, y, [p, 0, 0, 0]); } return s; };
  const r1 = ring(1, 0.96, 1), r2 = ring(0.85, 1, 0), r3 = ring(-0.6, 0.95, 0), r4 = ring(-1.4, 0.6, 0); for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.idx.push(t, r1 + j, r1 + i, b, r4 + i, r4 + j); for (const [p, q] of [[r1, r2], [r2, r3], [r3, r4]]) g.idx.push(p + i, p + j, q + i, p + j, q + j, q + i); } return g.build();
}
/** A block of layered cliff: square shouldered, with harder bands standing proud. */
export function strata(rings: number, seg: number, seed: number) { return new Geo().blob([0, 0, 0], [1, 1, 1], rings, seg, [0, 0, 0, 0], (x, y, z) => 1 + 0.13 * noise3(x * 1.8 + seed, y * 3, z * 1.8) + 0.05 * noise3(x * 5, y * 9 + seed, z * 5) + 0.045 * Math.sign(Math.sin(y * 13)), 0.42).build(); }
/** Weed and fronds dissolve, grain by grain, when the lens is about to swim through them. */
export const YIELD = 'float near = length(vW - cameraPosition) / (uLens * 1.7); if (near < 1. && near < .62 + .38 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;\n';
/** A fluted column of marble, a metre across and standing on y = 0. Broken off short if asked. */
export function column(g: Geo, x: number, z: number, h: number, r = 0.55, whole = true, seg = 20) {
  g.box([x, 0.16, z], [r * 1.45, 0.16, r * 1.45], [0, 0, 0, 0]); g.tube([[x, 0.3, z], [x, 0.46, z], [x, 0.62, z]], [r * 1.3, r * 1.34, r * 1.05], seg, [0, 0, 0, 0]);
  const b = g.n; g.tube([[x, 0.6, z], [x, h * 0.35, z], [x, h * 0.7, z], [x, h, z]], [r, r * 0.98, r * 0.92, r * 0.84], seg, [0, 0, 0, 0], 3); for (let i = b; i < g.n; i++) { const dx = g.pos[i * 3] - x, dz = g.pos[i * 3 + 2] - z, k = (i - b) % 2 ? 0.88 : 1; g.pos[i * 3] = x + dx * k; g.pos[i * 3 + 2] = z + dz * k; }
  if (whole) { g.tube([[x, h - 0.05, z], [x, h + 0.2, z], [x, h + 0.34, z]], [r * 0.9, r * 1.2, r * 1.4], seg, [0, 0, 0, 0]); g.box([x, h + 0.46, z], [r * 1.55, 0.14, r * 1.55], [0, 0, 0, 0]); }
}
/** A half hoop of rough rock from one foot to the other. */
export function arch(span: number, height: number, thick: number, seed: number, seg = 14, sub = 5) {
  const g = new Geo(), n = 9, pts: [number, number, number][] = [], r: number[] = []; for (let i = 0; i <= n; i++) { const t = i / n, a = Math.PI * t; pts.push([-Math.cos(a) * span * 0.5, Math.sin(a) ** 0.72 * height - 1.2, noise3(t * 2, seed, 0) * thick * 0.6]); r.push(thick * (1.35 - 0.62 * Math.sin(a)) * (1 + 0.3 * noise3(t * 4, seed, 2))); } g.tube(pts, r, seg, [0, 0, 0, 0], sub);
  for (let i = 0; i < g.n; i++) { const x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2], k = 0.24 * thick * noise3(x * 0.5 + seed, y * 0.5, z * 0.8) + 0.12 * thick * noise3(x * 1.7, y * 1.7 + seed, z * 1.7); g.pos[i * 3 + 1] = y + k; g.pos[i * 3 + 2] = z + k * 1.4; g.pos[i * 3] = x + k * 0.7; } return g;
}
/** A tuft of ribbons, one high. */
export function ribbons(R: Rng, n: number, rows: number, width: number, spread: number) {
  const g = new Geo(); for (let i = 0; i < n; i++) { const a = R() * TAU, r = Math.sqrt(R()) * spread, h = 0.6 + R() * 0.4, l = R() * TAU, b = g.n, x = Math.cos(a) * r, z = Math.sin(a) * r, bend = 0.12 + R() * 0.2; for (let k = 0; k <= rows; k++) { const t = k / rows; for (const e of [-1, 1]) g.v(x + Math.cos(l) * bend * t * t - Math.sin(l) * width * e * (1 - t * 0.8), h * t, z + Math.sin(l) * bend * t * t + Math.cos(l) * width * e * (1 - t * 0.8), e * 0.5 + 0.5, t, [2, t, i, 0]); } for (let k = 0; k < rows; k++) { const q = b + k * 2; g.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } return g.build();
}
/** Clump of oysters, or of tube worms: short tubes leaning out of one root. */
export function cluster(R: Rng, n: number, seg: number, spread: number, tall: number, r: number, plume: boolean) {
  const g = new Geo(); for (let i = 0; i < n; i++) { const a = i * 2.4, o = Math.sqrt(i / n) * spread, h = tall * (0.55 + R() * 0.55), x = Math.cos(a) * o, z = Math.sin(a) * o, l = 0.25 + R() * 0.3; if (plume) { g.tube([[x, -0.1, z], [x * (1 + l * 0.5), h * 0.6, z * (1 + l * 0.5)], [x * (1 + l), h, z * (1 + l)]], [r, r * 0.9, r * 0.8], seg, [0, 0, i, 0], 2); g.blob([x * (1 + l), h + r * 2.2, z * (1 + l)], [r * 1.5, r * 3.2, r * 1.5], 4, seg, [1, 0, i, 0]); } else g.blob([x, h * 0.4, z], [r * (0.7 + R() * 0.5), h * 0.6, r * 0.35], 3, seg, [0, 0, i, 0], (px, py) => 1 + 0.2 * Math.sin(px * 9 + py * 7 + i)); } return g.build();
}

// ------------------------------------------------------------ level of detail
export interface Spot { x: number; y: number; z: number; s: [number, number, number]; yaw?: number; lean?: [number, number]; col?: Color }
/** Things that need telling how good the picture should be, and where the lens is. */
export interface Tuned { tune(density: number, reach: number): void; update(eye: Vector3, force?: boolean): void; /** Every one of them at once, simply, to be photographed for the shadows. */ cast?(): void }
/**
 * One kind of scenery, however many there are, in two draw calls: the near ones in full, the middle distance in a simple shape, and
 * nothing beyond the reach of the water. Which is which is worked out again whenever the lens has moved a little.
 */
export class LodField implements Tuned {
  /** So many at the head of the list are solid: they are drawn however thin the rest are spread, since nobody should run into what cannot be seen. */ firm = 0;
  private readonly hi: InstancedMesh; private readonly lo: InstancedMesh; private readonly at: Matrix4[]; private readonly eye = new Vector3(1e9, 0, 0); private density = 1; private reach = 1;
  constructor(root: Object3D, near: BufferGeometry, mid: BufferGeometry, mat: Material, private readonly spots: Spot[], private readonly far: { near: number; far: number }) {
    const n = Math.max(1, spots.length); this.hi = new InstancedMesh(near, mat, n); this.lo = new InstancedMesh(mid, mat, n); this.at = spots.map((p) => { Q.setFromUnitVectors(UP, T.set(p.lean?.[0] ?? 0, 1, p.lean?.[1] ?? 0).normalize()).multiply(E.setFromAxisAngle(UP, p.yaw ?? 0)); return new Matrix4().compose(P.set(p.x, p.y, p.z), Q, S.set(...p.s)); });
    for (const m of [this.hi, this.lo]) { m.frustumCulled = false; m.setColorAt(0, new Color(1, 1, 1)); m.count = 0; root.add(m); }
  }
  tune(density: number, reach: number) { this.density = density; this.reach = reach; this.eye.x = 1e9; }
  update(eye: Vector3, force = false) {
    if (!force && this.eye.distanceToSquared(eye) < 9) return; this.eye.copy(eye); const n = Math.max(this.firm, Math.ceil(this.spots.length * this.density)), a = this.far.near * this.reach, b = this.far.far * this.reach; let i = 0, j = 0;
    for (let k = 0; k < n; k++) { const p = this.spots[k], d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) - Math.max(p.s[0], p.s[1]) * 0.7; if (d > b) continue; if (d < a) { this.hi.setMatrixAt(i, this.at[k]); this.hi.setColorAt(i++, p.col ?? WHITE); } else { this.lo.setMatrixAt(j, this.at[k]); this.lo.setColorAt(j++, p.col ?? WHITE); } }
    for (const [m, c] of [[this.hi, i], [this.lo, j]] as const) { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
  cast() { this.spots.forEach((p, i) => { this.lo.setMatrixAt(i, this.at[i]); this.lo.setColorAt(i, p.col ?? WHITE); }); this.lo.count = this.spots.length; this.lo.visible = this.lo.count > 0; this.hi.count = 0; this.hi.visible = false; this.lo.instanceMatrix.needsUpdate = true; this.eye.x = 1e9; }
  get drawn() { return { near: this.hi.count, mid: this.lo.count, all: this.spots.length }; }
}
const WHITE = new Color(1, 1, 1);

// ------------------------------------------------------------ light and smoke
/** Specks of living light on instanced cards. `float`: wrapped round the lens in a box. `rise`: up out of a hole in the seabed. */
export class Glints implements Tuned {
  readonly mesh: InstancedMesh; private density = 1;
  constructor(root: Object3D, R: Rng, private readonly n: number, o: { mode: 'float' | 'rise'; box?: number; from?: Vector3[]; tall?: number; spread?: number; size: number; colour: string }) {
    const g = new PlaneGeometry(1, 1), s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); g.setAttribute('aS', new InstancedBufferAttribute(s, 4)); const rise = o.mode === 'rise', box = (o.box ?? 40).toFixed(1);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uK: { value: 1 } },
      vertexShader: `attribute vec4 aS; uniform float uTime; varying vec2 q; varying vec4 s; varying float k; void main(){ s = aS; q = position.xy * 2.; vec3 c = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float z = ${o.size.toFixed(3)} * (.35 + 1.3 * aS.w * aS.w);
        ${rise ? `float t = fract(aS.x + uTime * (.045 + .06 * aS.y)), a = aS.z * 6.283 + t * 5.; c += vec3(cos(a), 0., sin(a)) * (.25 + ${(o.spread ?? 2).toFixed(1)} * t * (.3 + aS.y)); c.y += t * ${(o.tall ?? 20).toFixed(1)}; c.x += sin(uTime * .6 + c.y * .4) * t * 1.6; k = smoothstep(0., .06, t) * pow(1. - t, 1.4);` : `c += vec3(sin(uTime * .21 + aS.w * 40.), .5 * sin(uTime * .3 + aS.x * 30.), cos(uTime * .17 + aS.y * 50.)) * .8; c = mod(c - cameraPosition, ${box}) - ${box} * .5 + cameraPosition; float d = distance(c, cameraPosition); k = smoothstep(${box} * .5, ${box} * .28, d) * smoothstep(.4, 2., d) * step(c.y, -1.) * (.35 + .65 * pow(.5 + .5 * sin(uTime * (.5 + aS.z) + aS.x * 40.), 2.));`}
        vec4 v = viewMatrix * vec4(c, 1.); k *= exp(v.z * .022); v.xy += position.xy * z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform float uTime, uK; varying vec2 q; varying vec4 s; varying float k; void main(){ float r = length(q); if (r > 1.) discard; vec3 c = ${o.colour}; gl_FragColor = vec4(c * k * uK * (pow(1. - r, 2.6) + .7 * smoothstep(.28, .0, r)), 1.); }` }), n);
    for (let i = 0; i < n; i++) { if (rise) { P.copy(o.from![i % o.from!.length]); M.makeTranslation(P.x, P.y, P.z); } else M.makeTranslation(R() * 200, R() * 200, R() * 200); this.mesh.setMatrixAt(i, M); } this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; root.add(this.mesh);
  }
  set glow(k: number) { (this.mesh.material as ShaderMaterial).uniforms.uK.value = k; this.mesh.visible = k > 0.01; }
  tune(density: number) { this.density = density; this.mesh.count = Math.max(8, Math.round(this.n * this.density)); } update() { /* the shader keeps up by itself */ }
}
/** Hot mineral smoke: dark above, lit from below, shimmering at the edges. */
export function plumes(at: Vector3[], tall: number, wide: number) {
  const g = new CylinderGeometry(wide, wide * 0.16, tall, 18, 14, true); g.translate(0, tall / 2, 0); const m = new InstancedMesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: NormalBlending, uniforms: { uTime: G.uTime, uNoise: G.uNoise },
    vertexShader: 'uniform float uTime; varying vec2 u; varying vec3 n, w; void main(){ u = uv; vec4 q = modelMatrix * instanceMatrix * vec4(position, 1.); float h = uv.y; q.x += h * h * 2.6 * sin(uTime * .35 + q.z) + h * .5 * sin(uTime * 1.3 + h * 9.); q.z += h * h * 2.2 * cos(uTime * .29 + q.x * .4) + h * .4 * cos(uTime * 1.1 + h * 8.); float ang = uv.x * 6.283; q.xz += normalize(position.xz) * h * (.75 * sin(h * 26. - uTime * 2.1 + ang * 2.) + .45 * sin(h * 47. - uTime * 3.3 - ang * 3.)); w = q.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: 'uniform float uTime; uniform sampler2D uNoise; varying vec2 u; varying vec3 n, w; void main(){ vec3 V = normalize(cameraPosition - w); float f = pow(abs(dot(normalize(n), V)), 1.9), s = texture(uNoise, vec2(u.x * 2., u.y * 1.5 - uTime * .16)).g, t = texture(uNoise, vec2(u.x * 5. + u.y, u.y * 4. - uTime * .33)).r, d = distance(w, cameraPosition), a = f * smoothstep(.30, .72, s * .62 + t * .5) * smoothstep(1., .5, u.y) * smoothstep(0., .03, u.y); vec3 c = mix(vec3(1.9, .58, .10), vec3(.26, .12, .085), smoothstep(.0, .10, u.y)) * (.6 + .8 * s); c = mix(c, vec3(.040, .042, .055) * (.4 + 1.5 * s), smoothstep(.08, .32, u.y)); gl_FragColor = vec4(c, a * mix(.95, .8, u.y) * exp(-d * .012)); }' }), at.length);
  at.forEach((p, i) => { m.setMatrixAt(i, M.makeRotationY(i * 1.9).setPosition(p)); }); m.frustumCulled = false; m.renderOrder = 18; return m;
}
/** Leaning shafts of daylight, each a soft hollow cone hanging from the surface. */
export function shafts(at: { p: Vector3; r: number; tall: number }[], colour: string, k: number) {
  const g = new CylinderGeometry(0.62, 1.25, 1, 16, 1, true); g.translate(0, -0.5, 0); const m = new InstancedMesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uNoise: G.uNoise, uSunW: G.uSunW, uC: { value: C(colour) }, uK: { value: k } },
    vertexShader: 'uniform vec3 uSunW; varying vec2 u; varying vec3 n, w; void main(){ u = uv; vec4 q = modelMatrix * instanceMatrix * vec4(position, 1.); float down = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).y - q.y; q.xz -= uSunW.xz / uSunW.y * down; w = q.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: 'uniform float uTime, uK; uniform vec3 uC; uniform sampler2D uNoise; varying vec2 u; varying vec3 n, w; void main(){ vec3 V = normalize(cameraPosition - w); V.y = 0.; float f = pow(abs(dot(normalize(vec3(n.x, 0., n.z)), V / max(length(V), .01))), 2.2), s = texture(uNoise, vec2(u.x * 3., uTime * .02 + w.x * .03)).g, d = distance(w, cameraPosition); gl_FragColor = vec4(uC * f * (.35 + .9 * s) * pow(u.y, 1.25) * smoothstep(1., .94, u.y) * smoothstep(1., 6., d) * exp(-d * .016) * uK, 1.); }' }), at.length);
  at.forEach((s, i) => m.setMatrixAt(i, M.makeScale(s.r, s.tall, s.r).setPosition(s.p))); m.frustumCulled = false; m.renderOrder = 20; return m;
}

/** Give back everything a tree of objects holds on the GPU. Shared uniforms are textures of the game's own and are left alone. */
export function release(root: Group) { for (const _ of releasing(root)); }
/** The same, one object at a time. */
export function* releasing(root: Group): Generator<void> {
  root.removeFromParent(); const seen = new Set<object>(), all: Mesh[] = []; root.traverse((o) => { if ((o as Mesh).geometry) all.push(o as Mesh); });
  for (const m of all) { if (!seen.has(m.geometry)) { seen.add(m.geometry); m.geometry.dispose(); } for (const k of Array.isArray(m.material) ? m.material : [m.material]) if (!seen.has(k)) { seen.add(k); k.dispose(); } if ((m as InstancedMesh).isInstancedMesh) (m as InstancedMesh).dispose(); yield; } root.clear();
}
