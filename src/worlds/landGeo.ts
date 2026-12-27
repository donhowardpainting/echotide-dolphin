import type { BufferGeometry } from 'three';
import { Vector3, DoubleSide } from 'three';
import type { Landmark } from '../core/countries';
import type { SeaMat } from '../core/materials';
import { TAU, type Rng } from '../core/math';
import { Geo, type V3 } from '../creatures/Geo';

/** Surface kinds; aPart = (kind, shade along the part, unused, wind flex in metres). */
const BARK = 0, LEAF = 1, PETAL = 2, STAMEN = 3, RED = 4, WHITE = 5, WOOD = 6, DARK = 7, GLASS = 8, GOLD = 9;

/** Every plant and building on every coast shares this one program, so changing country never compiles a shader. */
export const LAND: SeaMat = {
  side: DoubleSide,
  world: 'if (aPart.w > 0.) { vec3 o = (M * vec4(0., 0., 0., 1.)).xyz; float a = uTime * 1.25 + o.x * .33 + o.z * .27, g = .6 + .4 * sin(uTime * .37 + o.x * .06); w.x += aPart.w * g * (.7 * sin(a) + .3 * sin(a * 2.7 + p.y * 2.)); w.z += aPart.w * g * .6 * cos(a * .83 + p.x); w.y -= aPart.w * .22 * (1. + sin(a + p.z)); }',
  frag: `float k = floor(vPart.x + .5), s = vPart.y; float n = texture(uNoise, vO.xz * .9 + vO.y * .6).r, f = texture(uNoise, vO.xy * 3.1 + vO.z * 2.).g; ao = 1.;
    if (k < .5) { alb = mix(vec3(.20, .15, .105), vec3(.46, .38, .29), f) * (.72 + .28 * smoothstep(-.4, .5, sin(vO.y * 21. + n * 5.))); }
    else if (k < 1.5) { vec3 L = uLand[2]; alb = mix(L * .50, L * 1.5 + vec3(.05, .07, .0), s) * (.7 + .6 * n); alb *= 1. - .35 * smoothstep(.12, .0, abs(vUv.x - .5)); sss = .85; gloss = .16; }
    else if (k < 2.5) { alb = mix(vTint * vec3(.55, .30, .42), vTint, smoothstep(.0, .42, s)); alb = mix(alb, mix(vTint, vec3(1.), .55), smoothstep(.72, 1., s)); alb *= .86 + .22 * sin(vUv.x * 40.) * (1. - s); sss = 1.1; gloss = .10; }
    else if (k < 3.5) { alb = vec3(1., .74, .16) * (.7 + .5 * f); sss = .4; }
    else if (k < 4.5) { alb = vec3(.70, .075, .035) * (.78 + .4 * f); gloss = .12; }
    else if (k < 5.5) { alb = vec3(.86, .86, .82) * (.84 + .24 * f); }
    else if (k < 6.5) { alb = mix(vec3(.26, .17, .10), vec3(.50, .36, .22), f) * (.8 + .2 * sin(vUv.y * 50.)); }
    else if (k < 7.5) { alb = vec3(.045, .045, .055) + .05 * f; gloss = .14; }
    else if (k < 8.5) { alb = vec3(.95, .72, .34); emis = vec3(1., .62, .24) * .9; gloss = 1.; }
    else { alb = vec3(.92, .62, .06) * (.8 + .3 * f); }`,
};

const A = new Vector3(), B = new Vector3(), UP = new Vector3(0, 1, 0);
/** A tapered blade from `p` along `d`, folded along its midrib. */
function blade(g: Geo, p: Vector3, d: Vector3, len: number, wide: number, droop: number, kind: number, flex: [number, number], shade = 0.5, seg = 2) {
  A.crossVectors(d, UP); if (A.lengthSq() < 0.01) A.set(1, 0, 0); A.normalize(); const b = g.n;
  for (let i = 0; i <= seg; i++) { const t = i / seg, w = wide * Math.sin(Math.PI * Math.min(0.97, 0.16 + t * 0.82)), fl = flex[0] + (flex[1] - flex[0]) * t; B.copy(p).addScaledVector(d, len * t); B.y -= droop * t * t; for (const e of [-1, 0, 1]) g.v(B.x + A.x * w * e, B.y + (e ? wide * 0.35 : 0), B.z + A.z * w * e, e * 0.5 + 0.5, t, [kind, shade + (t - 0.5) * 0.4, 0, fl]); }
  for (let i = 0; i < seg; i++) for (const e of [0, 1]) { const q = b + i * 3 + e; g.idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
}

export function palm(R: Rng, detail: number): BufferGeometry {
  const g = new Geo(), H = 7, bend = 1.1 + R() * 1.3, pts: V3[] = [], rad: number[] = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([bend * t * t, -0.4 + (H + 0.4) * t, 0.25 * Math.sin(t * 3)]); rad.push(0.17 - 0.07 * t + 0.14 * Math.exp(-t * 14)); }
  g.tube(pts, rad, 9, [BARK, 0, 0, 0], 2); const top = new Vector3(...pts[8]); const d = new Vector3(), p = new Vector3(), side = new Vector3(), q = new Vector3();
  const fronds = 15, steps = detail > 0.7 ? 17 : detail > 0.5 ? 13 : 9;
  for (let f = 0; f < fronds; f++) {
    const a = f * 2.399 + R() * 0.3, e0 = 1.15 - (f / fronds) * 1.45 + R() * 0.15, L = 2.7 + R() * 0.7, spineP: V3[] = []; p.copy(top);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, e = e0 - t * (1.25 + 0.35 * (1 - e0)); d.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); spineP.push([p.x, p.y, p.z]); side.set(-Math.sin(a), 0, Math.cos(a)); const flex = 0.05 + 0.32 * t;
      if (i > 1) for (const s of [-1, 1]) { const l = 0.86 * Math.pow(Math.sin(Math.PI * (0.14 + 0.80 * t)), 0.8); q.copy(side).multiplyScalar(s * 0.86).addScaledVector(d, 0.55).normalize(); blade(g, p, q, l, 0.075 * (17 / steps), 0.24 * l + 0.10, LEAF, [flex, flex + 0.09], 0.25 + 0.5 * R(), 1); }
      p.addScaledVector(d, L / steps);
    }
    g.tube(spineP, spineP.map((_, i) => 0.032 - 0.026 * (i / steps)), 4, [LEAF, 0.7, 0, 0.12]);
  }
  for (let i = 0; i < 5; i++) g.blob([top.x + Math.cos(i * 1.3) * 0.2, top.y - 0.16, top.z + Math.sin(i * 1.3) * 0.2], [0.12, 0.14, 0.12], 5, 7, [WOOD, 0, 0, 0]);
  return g.build();
}
export function spruce(R: Rng): BufferGeometry {
  const g = new Geo(), H = 6.4; g.tube([[0, -0.5, 0], [0.04, H * 0.5, 0], [0, H, 0]], [0.17, 0.09, 0.015], 7, [BARK, 0, 0, 0], 3); const p = new Vector3(), d = new Vector3();
  for (let t = 0; t < 13; t++) { const k = t / 12, y = 0.8 + k * (H - 1.0), r = 1.75 * Math.pow(1 - k, 0.8) + 0.16, n = Math.round(13 - k * 5); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + t * 0.7 + R() * 0.25; p.set(0, y + R() * 0.14, 0); d.set(Math.cos(a), 0.10, Math.sin(a)); blade(g, p, d, r * (0.82 + R() * 0.3), 0.30 * r + 0.05, r * 0.42, LEAF, [0, 0.03 + 0.05 * k], 0.08 + 0.42 * R(), 3); } }
  return g.build();
}
export function shrub(R: Rng): BufferGeometry {
  const g = new Geo(), p = new Vector3(), d = new Vector3();
  for (let i = 0; i < 90; i++) { const a = R() * TAU, e = R() * 1.45, r = 0.28 + R() * 0.26; d.set(Math.cos(a) * Math.cos(e), Math.sin(e) * 0.9, Math.sin(a) * Math.cos(e)); p.copy(d).multiplyScalar(r).setY(d.y * r + 0.02); d.y += 0.25; d.normalize(); blade(g, p, d, 0.26 + R() * 0.12, 0.062, 0.10, LEAF, [0.02 * p.y, 0.05], 0.15 + 0.7 * (r - 0.28) / 0.26, 2); }
  return g.build();
}
/** Where the three blossoms sit on a flower plant, before instance scale. */
export const BLOSSOMS: V3[] = [[0.04, 0.60, 0.02], [-0.15, 0.43, 0.09], [0.13, 0.36, -0.12]];
export function flower(R: Rng): BufferGeometry {
  const g = new Geo(), p = new Vector3(), d = new Vector3();
  BLOSSOMS.forEach(([x, y, z], b) => {
    g.tube([[x * 0.1, -0.05, z * 0.1], [x * 0.7, y * 0.55, z * 0.7], [x, y, z]], [0.008, 0.006, 0.005], 5, [LEAF, 0.4, 0, 0.012], 3);
    for (let i = 0; i < 3; i++) { const a = R() * TAU, h = 0.1 + R() * 0.5; p.set(x * h, y * h, z * h); d.set(Math.cos(a), 0.55, Math.sin(a)).normalize(); blade(g, p, d, 0.16 + R() * 0.06, 0.034, 0.05, LEAF, [0.01, 0.02], 0.45 + 0.3 * R(), 3); }
    const r = [0.105, 0.09, 0.078][b], tilt = 0.4, off = R() * TAU;
    for (let i = 0; i < 5; i++) { // cupped, ruffled petals
      const a = off + (i / 5) * TAU, c = Math.cos(a), s = Math.sin(a), base = g.n, U = 5, V = 4;
      for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) { const t = v / V, k = (u / U) * 2 - 1, w = r * 0.62 * Math.pow(Math.sin(Math.PI * (0.10 + 0.70 * t)), 0.8), out = r * t * (1 - 0.14 * k * k), lift = r * (0.62 * t - 0.42 * t * t * t) + 0.10 * r * Math.sin(k * 5 + i) * t * t - 0.12 * r * k * k; const X = c * out - s * w * k, Z = s * out + c * w * k; g.v(x + X, y + lift + X * tilt * 0.5, z + Z, k * 0.5 + 0.5, t, [PETAL, t, 0, 0.014]); }
      for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) { const q = base + v * (U + 1) + u; g.idx.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1); }
    }
    g.tube([[x, y, z], [x + 0.012, y + r * 0.5, z], [x + 0.028, y + r * 0.86, z + 0.004]], [0.005, 0.004, 0.010], 6, [STAMEN, 0, 0, 0.014], 3);
  });
  return g.build();
}

/** One unmistakable thing on each shore. Built at the origin, seaward face toward +x. */
export function landmark(kind: Landmark): BufferGeometry {
  const g = new Geo(), post = (x: number, z: number, y0: number, y1: number, r: number, k: number, tx = 0, tz = 0) => g.tube([[x, y0, z], [x + tx, y1, z + tz]], [r, r * 0.9], 14, [k, 0, 0, 0]);
  if (kind === 'torii') {
    for (const s of [-1, 1]) { post(0, s * 2.55, -3.5, 5.6, 0.34, RED, 0, -s * 0.18); post(0, s * 2.55, -3.5, 1.0, 0.44, DARK); for (const t of [-1, 1]) { post(t * 1.2, s * 2.6, -3.5, 2.7, 0.17, RED); g.box([t * 0.6, 1.9, s * 2.58], [0.75, 0.12, 0.08], [RED, 0, 0, 0]); } }
    g.box([0, 4.45, 0], [0.16, 0.27, 3.35], [RED, 0, 0, 0]); g.box([0, 5.0, 0], [0.13, 0.42, 0.26], [RED, 0, 0, 0]);
    for (let i = -6; i < 6; i++) { const z = (i + 0.5) * 0.68, y = 5.62 + 0.017 * z * z; for (const [dy, h, w, k] of [[0, 0.2, 0.27, RED], [0.34, 0.15, 0.36, RED], [0.54, 0.075, 0.46, DARK]] as const) g.box([0, y + dy, z], [0.36, h, w], [k, 0, 0, 0], Math.PI / 2); }
  } else if (kind === 'lighthouse') {
    const rad = (y: number) => 2.05 - y * 0.062; for (let i = 0; i < 8; i++) { const y = i * 1.75; g.tube([[0, y - (i ? 0 : 2), 0], [0, y + 1.75, 0]], [rad(y), rad(y + 1.75)], 28, [i % 2 ? RED : WHITE, 0, 0, 0]); }
    g.tube([[0, 14, 0], [0, 14.3, 0]], [1.75, 1.75], 28, [DARK, 0, 0, 0]); g.tube([[0, 14.3, 0], [0, 15.9, 0]], [0.85, 0.85], 12, [GLASS, 0, 0, 0]); g.tube([[0, 15.9, 0], [0, 16.3, 0], [0, 17.3, 0]], [1.25, 1.05, 0.06], 20, [RED, 0, 0, 0]);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; post(Math.cos(a) * 1.65, Math.sin(a) * 1.65, 14.3, 15.1, 0.03, DARK); } g.box([5.2, 1.2, 1], [1.9, 1.7, 2.3], [WHITE, 0, 0, 0]); g.box([4.2, 3.22, 1], [1.2, 0.09, 2.6], [RED, 0, 0, 0], 0, 0.5); g.box([6.2, 3.22, 1], [1.2, 0.09, 2.6], [RED, 0, 0, 0], 0, -0.5); g.box([5.2, 3.0, 1], [0.95, 0.36, 2.28], [WHITE, 0, 0, 0]);
  } else if (kind === 'cabin') {
    for (const [z, s] of [[0, 1], [8.4, 0.86]] as const) {
      g.box([0, 2.2 * s, z], [3.6 * s, 1.5 * s, 2.5 * s], [RED, 0, 0, 0]); for (const e of [-1, 1]) { g.box([0, 4.55 * s, z + e * 1.56 * s], [4.05 * s, 0.11, 1.56 * s], [DARK, 0, 0, 0]); }
      const b = g.n; for (const x of [-3.6 * s, 3.6 * s]) { g.v(x, 3.7 * s, z - 2.5 * s, 0, 0, [RED, 0, 0, 0]); g.v(x, 5.15 * s, z, 0.5, 1, [RED, 0, 0, 0]); g.v(x, 3.7 * s, z + 2.5 * s, 1, 0, [RED, 0, 0, 0]); } g.idx.push(b, b + 1, b + 2, b + 3, b + 4, b + 5);
      // pitch the two roof slabs about the ridge
      for (let i = g.n - 6 - 48; i < g.n - 6; i++) { const k = i * 3, dz = g.pos[k + 2] - z; g.pos[k + 1] += (1.55 * s - Math.abs(dz)) * 0.68 - 0.02 * s; }
      for (const y of [1.0, 2.9]) for (const w of [-1.25, 1.25]) { g.box([3.62 * s, (y + 0.4) * s, z + w * s], [0.05, 0.42 * s, 0.38 * s], [WHITE, 0, 0, 0]); g.box([3.66 * s, (y + 0.4) * s, z + w * s], [0.05, 0.32 * s, 0.28 * s], [GLASS, 0, 0, 0]); }
      for (const x of [-3, 0, 3]) for (const w of [-2.1, 2.1]) post(x * s, z + w * s, -4, 0.9 * s, 0.13, WOOD);
    }
    g.box([5.6, 0.75, 4], [2.2, 0.1, 7.4], [WOOD, 0, 0, 0]); for (const z of [-3, 1.5, 6, 11]) post(7.4, z, -4, 0.8, 0.12, WOOD);
  } else if (kind === 'boat') {
    for (let i = -3; i <= 3; i++) g.tube([[-0.32 * i * 0.8, 0.18, -3.1 + Math.abs(i) * 0.12], [-0.32 * i, 0.10, 0], [-0.32 * i * 0.8, 0.22, 3.1 - Math.abs(i) * 0.12]], [0.10, 0.19, 0.09], 9, [i % 2 ? GOLD : WOOD, 0, 0, 0], 4);
    post(0, -0.7, 0, 6.2, 0.07, WOOD, 0, -0.5); g.box([0, 0.55, 1.1], [0.7, 0.06, 0.4], [RED, 0, 0, 0]);
    const S = 9, b = g.n; for (let i = 0; i <= S; i++) for (let j = 0; j <= S; j++) { const t = i / S, u = j / S, w = 3.9 * Math.pow(1 - t, 0.85), kind = i > 6 ? RED : i > 4 ? GOLD : WHITE; g.v(0.55 * Math.sin(u * Math.PI) * (1 - t), 0.75 + t * 5.3, -1.15 + u * w - 0.45 * t, u, t, [kind, 0, 0, 0.05 * u * (1 - t)]); }
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const q = b + i * (S + 1) + j; g.idx.push(q, q + 1, q + S + 1, q + 1, q + S + 2, q + S + 1); }
  } else {
    for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) post(x * 1.25, z * 1.25, -1.5, 2.6, 0.11, WHITE, -x * 0.25, -z * 0.25);
    g.box([0, 2.65, 0], [2.1, 0.09, 1.7], [WOOD, 0, 0, 0]); g.box([-0.3, 3.7, 0], [1.2, 1.0, 1.3], [GOLD, 0, 0, 0]); g.box([0.92, 3.95, 0], [0.04, 0.45, 0.9], [GLASS, 0, 0, 0]); for (const s of [-1, 1]) g.box([-0.2, 4.98, s * 0.8], [1.75, 0.07, 0.95], [RED, 0, 0, 0]);
    g.box([2.7, 1.2, 0], [1.75, 0.07, 0.6], [WOOD, 0, 0, 0], 0, -0.95); for (const z of [-9, 9]) { post(3.4, z, -1, 2.7, 0.035, WHITE); for (const [y, k] of [[2.5, RED], [2.15, GOLD]] as const) { const b = g.n; for (let i = 0; i <= 5; i++) for (const e of [-1, 1]) g.v(3.4, y + e * 0.17, z + i * 0.2, i / 5, e, [k, 0, 0, 0.02 + i * 0.03]); for (let i = 0; i < 5; i++) { const q = b + i * 2; g.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }
  }
  return g.build();
}
