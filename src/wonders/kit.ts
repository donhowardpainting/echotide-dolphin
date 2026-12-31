import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, NormalBlending, Points, Quaternion, ShaderMaterial, Vector3, Vector4, type Color, type Group, type Material, type Mesh } from 'three';
import { G } from '../core/globals';
import { noise3, TAU, type Rng } from '../core/math';
import { Geo, type V3 } from '../creatures/Geo';
import { fan, staghorn } from '../worlds/Flora';
import type { Site } from '../worlds/landmarks';
import { C, coralFrag, LodField, solid, type Spot, type Tuned } from '../worlds/regionKit';

/** The big, still parts of a wonder: ground, walls and what can be bumped into. Built with its sea, like any landmark. */
export type Frames = Record<string, (s: Site) => void>;
/** What the small and living parts are built with, once somebody is near enough to see them. Origin at the wonder's heart. */
export interface Kit {
  root: Group; R: Rng; /** 0.35 on a phone to 1. */ q: number; /** Ground under a place, from the heart. */ h(x: number, z: number): number; /** Depth of the heart. */ depth: number; tuned: Tuned[]; /** Whatever swims here leaves this behind it. */ trail: Trail | null;
  /** Kept for as long as the game runs, so coming back costs no compiling. */ mat(key: string, make: () => Material): Material;
}
/** Builds a little and stops for breath, over and over. */
export type Details = Record<string, (k: Kit) => Generator<void>>;

/** Whoever is being played: where, and how hard they are stirring the water, 0..1. */
export const WHO = { uWho: { value: new Vector4(0, 0, 0, 0) } };
const M = new Matrix4(), Q = new Quaternion(), V = new Vector3(), S = new Vector3(), UP = new Vector3(0, 1, 0), Z4 = [0, 0, 0, 0];
/** A number that is each instance's own, from where it was put. */
export const SEED = 'float seed(vec3 o){ return fract(sin(dot(o, vec3(12.9898, 39.346, 78.233))) * 4375.85); }\n';
/** The turn that points a nose at -z along `f`. */
export const ALONG = 'mat3 along(vec3 f){ f = normalize(f); vec3 r = normalize(cross(f, vec3(0., 1., 0.))), u = cross(r, f); return mat3(r, u, -f); }\n';

export interface Speck { /** Metres across. */ size: number; /** GLSL: moves `c` (world), sets `k` (how bright) and `z` (size). `s` is four numbers of its own, `o` where it began. */ move: string; /** GLSL for its colour. */ colour: string; /** Smoke, not light. */ dark?: boolean; /** How fast distance swallows it. */ fade?: number; /** Most pixels across. */ cap?: number; order?: number }
/** A cloud of points, all of its motion worked out on the card. */
export function specks(k: Kit, key: string, n: number, put: (i: number) => V3, o: Speck): Points {
  const p = new Float32Array(n * 3), s = new Float32Array(n * 4); for (let i = 0; i < n; i++) p.set(put(i), i * 3); for (let i = 0; i < n * 4; i++) s[i] = k.R(); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aS', new BufferAttribute(s, 4));
  const m = new Points(g, k.mat(`specks ${key}`, () => new ShaderMaterial({ transparent: true, depthWrite: false, blending: o.dark ? NormalBlending : AdditiveBlending, uniforms: { uTime: G.uTime, uPx: G.uPx, uNoise: G.uNoise, ...WHO },
    vertexShader: `attribute vec4 aS; uniform float uTime, uPx; uniform sampler2D uNoise; uniform vec4 uWho; varying vec4 s; varying float k; void main(){ s = aS; vec3 o = (modelMatrix * vec4(position, 1.)).xyz, c = o; k = 1.; float z = ${o.size.toFixed(3)} * (.4 + 1.2 * s.w * s.w); { ${o.move} } vec4 v = viewMatrix * vec4(c, 1.); float d = max(-v.z, .05), px = z * uPx / d; k *= exp(-d * ${(o.fade ?? 0.022).toFixed(3)}) * smoothstep(.3, 1.4, d) * min(1., px * .7); gl_Position = k > .002 ? projectionMatrix * v : vec4(2., 2., 2., 1.); gl_PointSize = clamp(px, 1.5, ${(o.cap ?? 90).toFixed(1)}); }`,
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec4 s; varying float k; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1.) discard; vec3 c = ${o.colour}; ${o.dark ? 'float f = texture2D(uNoise, q * .16 + s.xy + uTime * .01).g; gl_FragColor = vec4(c * (.5 + f), smoothstep(1., .15, r + (f - .5) * .9) * k);' : 'gl_FragColor = vec4(c * k * (pow(1. - r, 2.6) + .7 * smoothstep(.28, .0, r)), 1.);'} }` })));
  m.frustumCulled = false; m.renderOrder = o.order ?? (o.dark ? 18 : 22); k.root.add(m); k.tuned.push({ tune: (d) => g.setDrawRange(0, Math.max(8, Math.round(n * d))), update() { /* the card does it all */ } }); return m;
}

/** Many of one animal or thing in one draw call, each moved on the card. `tune` thins them out. */
export function herd(k: Kit, g: BufferGeometry, m: Material, at: { p: V3; s: number; yaw?: number; col?: Color; tall?: number }[], order = 0) {
  const o = new InstancedMesh(g, m, at.length); at.forEach((a, i) => { o.setMatrixAt(i, M.compose(V.set(...a.p), Q.setFromAxisAngle(UP, a.yaw ?? 0), S.set(a.s, a.s * (a.tall ?? 1), a.s))); o.setColorAt(i, a.col ?? WHITE); }); o.frustumCulled = false; o.renderOrder = order; k.root.add(o); k.tuned.push({ tune: (d) => { o.count = Math.max(1, Math.round(at.length * Math.min(1, 0.25 + d))); }, update() { /* the card does it all */ } }); return o;
}
const WHITE = C('#ffffff');
/** Something the sea's own kit made: give it a material that is kept. */
export function keep<T extends Mesh>(k: Kit, key: string, m: T): T { const own = m.material as Material, kept = k.mat(key, () => own); if (kept !== own) { own.dispose(); m.material = kept; } k.root.add(m); return m; }

/** A fish an arm long at scale 1, nose at -z. aPart.x: 0 body, 1 fins, 2 eye; aPart.y runs from nose to tail. */
export function fishGeo(tall = 1, seg = 8, rings = 9) {
  const g = new Geo(); g.loft([[-0.5, 0.012, 0.015, 0.015], [-0.38, 0.055, 0.075 * tall, 0.07 * tall], [-0.12, 0.085, 0.14 * tall, 0.13 * tall], [0.16, 0.055, 0.1 * tall, 0.085 * tall], [0.36, 0.018, 0.035, 0.03]], rings, seg, Z4); for (let i = 0; i < g.n; i++) g.part[i * 4 + 1] = g.pos[i * 3 + 2] + 0.5;
  const fin = (a: V3, b: V3, c: V3) => { const i = g.n; for (const p of [a, b, c]) g.v(p[0], p[1], p[2], 0, 0, [1, p[2] + 0.5, 0, 0]); g.idx.push(i, i + 1, i + 2, i, i + 2, i + 1); }; for (const e of [-1, 1]) { fin([0, 0, 0.32], [0, e * 0.17 * Math.sqrt(tall), 0.56], [0, e * 0.02, 0.44]); g.blob([e * 0.047, 0.022 * tall, -0.36], [0.012, 0.02, 0.02], 4, 6, [2, 0.14, 0, 0]); } fin([0, 0.11 * tall, -0.16], [0, 0.22 * tall, 0.1], [0, 0.07 * tall, 0.2]); fin([0, -0.09 * tall, 0.02], [0, -0.18 * tall, 0.18], [0, -0.05 * tall, 0.22]); return g.build();
}
/** GLSL for a shoal: each instance's place in it, carried round one loop together. `way` gives the loop, and is written for each shoal. */
export const shoal = (way: string, beat = 9) => ({
  vhead: `${SEED}${ALONG}vec3 way(float t){ return ${way}; } float when(vec3 o){ float s = seed(o); return uTime * .16 + (s - .5) * .34 + .05 * smoothstep(.72, 1., sin(uTime * .7 + s * 2.4)); }\n`,
  local: `vec3 o = M[3].xyz; float t = when(o), s = seed(o); vec3 f = way(t + .02) - way(t); f.y *= .5; f.x += .2 * length(f) * sin(uTime * 1.1 + s * 40.); p.x += .07 * sin(uTime * ${beat.toFixed(1)} + s * 40. - aPart.y * 5.) * aPart.y * aPart.y; mat3 B = along(f + vec3(1e-4)); p = B * p; n = B * n;`,
  world: 'vec3 o = M[3].xyz; float s = seed(o); w.xyz += way(when(o)) + .3 * vec3(sin(uTime * .9 + s * 30.), sin(uTime * .7 + s * 50.), cos(uTime * .8 + s * 20.));',
});

/** Coral colonies at given places, near and far. */
export function reefs(s: Pick<Site, 'solid' | 'R' | 'q' | 'tuned' | 'mat'>, at: V3[], size: [number, number], lit: number, cols: string[]) {
  const c = cols.map(C), R = s.R, half = (h: number): Spot[] => at.filter((_, i) => i % 3 % 2 === h).map((p) => { const z = size[0] + (size[1] - size[0]) * R(); return { x: p[0], y: p[1] - 0.06, z: p[2], s: [z, z * (0.8 + R() * 0.5), z], yaw: R() * TAU, lean: [(R() - 0.5) * 0.5, (R() - 0.5) * 0.5], col: c[Math.floor(R() * c.length)] }; });
  s.tuned.push(new LodField(s.solid, staghorn(R, 0.7 * s.q), staghorn(R, 0.12), s.mat('wonder coral', () => solid({ frag: coralFrag(lit), noShadow: true })), half(0), { near: 18, far: 70 }), new LodField(s.solid, fan(R), fan(R), s.mat('wonder fan', () => solid({ frag: coralFrag(lit), side: 2, noShadow: true })), half(1), { near: 18, far: 64 }));
}
/** A stone or ice needle hanging from y = 0 down to -1. */
export function needle(seg: number, rows: number, seed: number) { const g = new Geo(), p: V3[] = [], r: number[] = []; for (let i = 0; i <= rows; i++) { const t = i / rows; p.push([0.12 * noise3(t * 2, seed, 1) * t, 0.12 - 1.12 * t, 0.12 * noise3(t * 2, seed, 6) * t]); r.push(0.5 * (1 - t) ** 0.85 * (1 + 0.25 * noise3(t * 7, seed, 3)) + 0.02); } g.tube(p, r, seg, Z4, 1); return g.build(); }
/** A shell turned round the upright axis: `ring` gives radius and height for a place along it (0..1) and an angle. Leave out what `open` says is open. */
export function turned(rows: number, seg: number, ring: (t: number, a: number) => [r: number, y: number], open?: (t: number, a: number) => boolean) {
  const g = new Geo(); for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, [r, y] = ring(i / rows, a); g.v(Math.cos(a) * r, y, Math.sin(a) * r, j / seg, i / rows, [0, i / rows, 0, 0]); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { if (open?.((i + 0.5) / rows, ((j + 0.5) / seg) * TAU)) continue; const b = i * (seg + 1) + j, c = b + seg + 1; g.idx.push(b, b + 1, c, b + 1, c + 1, c); } return g.build();
}

/** Seconds a stirred cell goes on glowing. */ const LIFE = 2.8;
/**
 * The light a swimmer leaves behind: a ring of points, written over from the oldest once it is full, so it never grows. Each remembers only
 * where and when it was stirred; the card fades it and lets it drift.
 */
export class Trail {
  readonly points: Points; private readonly p: BufferAttribute; private readonly b: BufferAttribute; private head = 0; private owed = 0; private wake = 0; /** Points lit in all. */ lit = 0; private last = -1e3;
  constructor(k: Kit, readonly cap: number, readonly reach: number) {
    const g = new BufferGeometry(); this.p = new BufferAttribute(new Float32Array(cap * 3), 3).setUsage(DynamicDrawUsage) as BufferAttribute; this.b = new BufferAttribute(new Float32Array(cap * 4).fill(-1e3), 4).setUsage(DynamicDrawUsage) as BufferAttribute; g.setAttribute('position', this.p); g.setAttribute('aB', this.b);
    this.points = new Points(g, k.mat('trail', () => new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uPx: G.uPx },
      vertexShader: `attribute vec4 aB; uniform float uTime, uPx; varying float k, h, soft; void main(){ float age = uTime - aB.x, t = age / ${LIFE.toFixed(1)}, sd = aB.z; vec3 c = (modelMatrix * vec4(position, 1.)).xyz; c += vec3(sin(sd * 40. + age * 1.7), .6 * sin(sd * 70. + age * 1.3) + .25, cos(sd * 55. + age * 1.5)) * (.10 + .22 * age) * (.3 + sd); soft = step(.86, sd); vec4 v = viewMatrix * vec4(c, 1.); float d = max(-v.z, .05), z = mix(.045 + .11 * aB.w * aB.w, 1.3 + 1.5 * aB.w, soft);
        k = aB.y * exp(-d * .018) * smoothstep(.25, 1.2, d) * smoothstep(0., .03, t) * pow(max(1. - t, 0.), 1.7) * mix(.65 + .75 * pow(.5 + .5 * sin(uTime * (7. + 9. * sd) + sd * 90.), 2.), .26, soft); h = sd; gl_Position = age < 0. || t > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * v; gl_PointSize = clamp(z * uPx / d, 1.5, mix(34., 170., soft)); }`,
      fragmentShader: 'varying float k, h, soft; void main(){ float r = length(gl_PointCoord * 2. - 1.); if (r > 1.) discard; vec3 c = mix(vec3(.04, .42, 1.75), vec3(.16, 1.25, 1.65), fract(h * 7.)); gl_FragColor = vec4(k * mix(c * pow(1. - r, 2.2) * 1.5 + vec3(.55, .95, 1.) * smoothstep(.34, .0, r), c * pow(1. - r, 2.), soft), 1.); }' }))); this.points.frustumCulled = false; this.points.renderOrder = 23; k.root.add(this.points);
  }
  /** Stir the water at a place, measured from the root. */
  private stir(x: number, y: number, z: number, k: number, R: Rng) {
    const i = this.head; this.head = (i + 1) % this.cap; this.lit++; this.last = G.uTime.value; this.p.setXYZ(i, x, y, z); this.b.setXYZW(i, G.uTime.value - R() * 0.03, k, R(), R()); this.p.addUpdateRange(i * 3, 3); this.b.addUpdateRange(i * 4, 4); this.p.needsUpdate = this.b.needsUpdate = true;
  }
  /** One swimmer, for one step. `f` is where its nose points, `size` how long it is. */
  swim(dt: number, p: Vector3, f: Vector3, size: number, speed: number, share: number, origin: Vector3, R: Rng) {
    const go = Math.min(1, speed / 9), n = this.cap * (0.10 + 0.27 * go) * share * dt; let owe: number; if (share === 1) { this.owed += n; owe = Math.floor(this.owed); this.owed -= owe; } else { this.wake += n; owe = Math.floor(this.wake); this.wake -= owe; }
    for (; owe > 0; owe--) { const t = R() ** 0.7 * 0.62 - 0.3, a = R() * TAU, r = size * (0.06 + 0.13 * R()) * (0.5 + go), s = -t * size - R() * speed * dt; this.stir(p.x - origin.x + f.x * s + Math.cos(a) * r, p.y - origin.y + f.y * s + Math.sin(a) * r * 0.7, p.z - origin.z + f.z * s + Math.sin(a) * r, 0.55 + 0.6 * go, R); }
  }
  /** Still glowing. */ get live() { return G.uTime.value - this.last < LIFE; }
}
export const trailCap = (q: number) => (q < 0.66 ? 360 : 720);
