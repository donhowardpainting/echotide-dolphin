import { rng, type Rng } from '../core/math';
import type { SeaMat } from '../core/materials';
import { Geo, type V3 } from '../creatures/Geo';
import { ERA_FRAG, ERA_HEAD, eraUniforms } from './shade';

/** Surface kinds of every plant: one shader draws them all. */
const BARK = 0, LEAF = 1, FROND = 2, SCALY = 3, CAP = 4;

/** A bunch of leaflets round a point, each a small folded diamond. `flat` squashes the bunch into a layer. */
function leaves(g: Geo, R: Rng, n: number, c: V3, r: V3, size: number, flat: number, sway: number) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, u = Math.sqrt(R()), h = (R() - 0.5) * 2, x = c[0] + Math.cos(a) * u * r[0], y = c[1] + h * r[1] * Math.sqrt(1 - u * u * 0.8), z = c[2] + Math.sin(a) * u * r[2], d = R() * 6.283, tilt = (R() - 0.5) * (1 - flat) * 2.4, l = size * (0.7 + 0.6 * R()), w = l * 0.36, dx = Math.cos(d), dz = Math.sin(d), roll = (R() - 0.5) * (1 - flat) * 2, p = [LEAF, sway, R(), h], b = g.n;
    g.v(x, y, z, 0.5, 0, p); g.v(x + dx * l * 0.5 - dz * w * 0.5, y + tilt * l * 0.5 + roll * w * 0.5, z + dz * l * 0.5 + dx * w * 0.5, 0, 0.5, p); g.v(x + dx * l * 0.5 + dz * w * 0.5, y + tilt * l * 0.5 - roll * w * 0.5, z + dz * l * 0.5 - dx * w * 0.5, 1, 0.5, p); g.v(x + dx * l, y + tilt * l - 0.08 * l, z + dz * l, 0.5, 1, p); g.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
}
/** One arching frond: a rib with a blade either side, cut into leaflets by the shader. */
function frond(g: Geo, o: V3, a: number, len: number, wide: number, rise: number, droop: number, rows = 8, seed = 0) {
  const b = g.n, dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i <= rows; i++) { const t = i / rows, r = len * t * (1 - 0.18 * t), y = o[1] + len * (rise * Math.sin(Math.min(1, t * 1.15) * 1.7) - droop * t * t), w = wide * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + t * 0.88)), 0.8), x = o[0] + dx * r, z = o[2] + dz * r, p = [FROND, t * 0.8, seed, t]; g.v(x - dz * w, y - w * 0.32, z + dx * w, 0, t, p); g.v(x, y, z, 0.5, t, p); g.v(x + dz * w, y - w * 0.32, z - dx * w, 1, t, p); }
  for (let i = 0; i < rows; i++) for (const k of [0, 1]) { const q = b + i * 3 + k; g.idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
}
const bark = (g: Geo, pts: V3[], r: number[], seg = 8, kind = BARK) => g.tube(pts, r, seg, [kind, 0, 0, 0], 3);

/** Umbrella thorn: a short trunk, a few reaching limbs, and leaf held in one flat layer. */
export function acacia(seed: number) {
  const g = new Geo(), R = rng(seed); bark(g, [[0, -0.5, 0], [0.10, 0.9, 0.05], [-0.05, 1.9, 0.1]], [0.34, 0.25, 0.21], 9); const n = 6;
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R() * 0.6, r = 1.8 + R() * 1.7, y = 4.75 + R() * 0.55, x = Math.cos(a) * r, z = Math.sin(a) * r; bark(g, [[-0.05, 1.8, 0.1], [x * 0.35, 3.0, z * 0.35], [x * 0.8, y - 0.55, z * 0.8], [x * 1.05, y - 0.05, z * 1.05]], [0.15, 0.10, 0.06, 0.02], 6); leaves(g, R, 150, [x, y, z], [1.75, 0.30, 1.75], 0.52, 0.86, 0.3); }
  leaves(g, R, 230, [0, 5.35, 0], [2.3, 0.34, 2.3], 0.54, 0.86, 0.3); return g.build();
}
/** Tall forest tree with buttress roots, a broken canopy and hanging vines. */
export function forestTree(seed: number) {
  const g = new Geo(), R = rng(seed); bark(g, [[0, -0.8, 0], [0.12, 3, 0], [-0.15, 7, 0.2], [0.1, 10.8, 0]], [0.62, 0.42, 0.34, 0.20], 10); for (let i = 0; i < 5; i++) { const a = i * 1.257 + R() * 0.5; bark(g, [[Math.cos(a) * 1.35, -0.5, Math.sin(a) * 1.35], [Math.cos(a) * 0.62, 0.35, Math.sin(a) * 0.62], [Math.cos(a) * 0.2, 1.9, Math.sin(a) * 0.2]], [0.10, 0.17, 0.10], 6); }
  for (let i = 0; i < 8; i++) { const a = i * 0.8 + R() * 0.5, r = 1.9 + R() * 2.2, y = 7.8 + R() * 4.6, x = Math.cos(a) * r, z = Math.sin(a) * r; bark(g, [[0, y - 2.8, 0], [x * 0.5, y - 1.0, z * 0.5], [x, y, z]], [0.15, 0.09, 0.03], 5); leaves(g, R, 84, [x, y + 0.2, z], [1.9, 0.9, 1.9], 0.66, 0.35, 0.4); if (i % 2) { const v = 2.2 + R() * 3.5; bark(g, [[x * 0.8, y - 0.2, z * 0.8], [x * 0.82, y - v * 0.6, z * 0.86], [x * 0.78, y - v, z * 0.8]], [0.022, 0.018, 0.010], 4); } } leaves(g, R, 130, [0, 12.4, 0], [2.4, 1.0, 2.4], 0.66, 0.35, 0.4); return g.build();
}
export function bush(seed: number) { const g = new Geo(), R = rng(seed); for (let i = 0; i < 5; i++) { const a = R() * 6.283, r = R() * 0.45; bark(g, [[0, -0.2, 0], [Math.cos(a) * r, 0.5, Math.sin(a) * r]], [0.03, 0.012], 4); } leaves(g, R, 190, [0, 0.55, 0], [0.85, 0.55, 0.85], 0.27, 0.2, 0.5); return g.build(); }
/** Giant ground fern. */
export function fern(seed: number) { const g = new Geo(), R = rng(seed); for (let i = 0; i < 14; i++) frond(g, [0, 0, 0], i * 0.449 * 2.4 + R() * 0.3, 1.5 + R() * 0.9, 0.27 + R() * 0.08, 0.42 + R() * 0.30, 0.42 + R() * 0.25, 8, R()); return g.build(); }
/** Cycad: a scaly barrel with a stiff crown. */
export function cycad(seed: number) { const g = new Geo(), R = rng(seed); bark(g, [[0, -0.3, 0], [0.03, 0.5, 0], [0, 1.05, 0.02]], [0.30, 0.34, 0.24], 11, SCALY); for (let i = 0; i < 24; i++) frond(g, [0, 1.02, 0], i * 2.4, 1.35 + R() * 0.45, 0.17, 0.62 - 0.020 * i, 0.10 + 0.024 * i, 6, R()); g.blob([0, 1.2, 0], [0.14, 0.26, 0.14], 8, 9, [SCALY, 0, 0, 0]); return g.build(); }
export function treeFern(seed: number) { const g = new Geo(), R = rng(seed), h = 4.6; bark(g, [[0, -0.5, 0], [0.18, 1.7, 0.06], [0.06, 3.4, 0.12], [0, h, 0]], [0.27, 0.20, 0.18, 0.19], 9, SCALY); for (let i = 0; i < 17; i++) frond(g, [0, h - 0.05, 0], i * 2.4, 2.5 + R() * 0.9, 0.46, 0.44 - 0.022 * i, 0.30 + 0.030 * i, 8, R()); return g.build(); }
/** Araucaria: a bare mast with whorls of drooping boughs near the top. */
export function araucaria(seed: number) { const g = new Geo(), R = rng(seed), H = 17; bark(g, [[0, -1, 0], [0.1, 5, 0.1], [-0.1, 11, 0], [0, H, 0]], [0.62, 0.42, 0.30, 0.08], 10, SCALY); for (let k = 0; k < 7; k++) { const y = 8.6 + k * 1.28, r = 4.4 * Math.pow(1 - k / 8.2, 0.75); for (let i = 0; i < 9; i++) frond(g, [0, y + R() * 0.5, 0], i * 0.698 + k * 0.4 + R() * 0.3, r * (0.85 + R() * 0.3), 0.62 * (1 - k * 0.06), 0.16, 0.24 + 0.1 * R(), 6, R()); } return g.build(); }
/** A cluster of luminous caps for dark places. */
export function mushrooms(seed: number) { const g = new Geo(), R = rng(seed); for (let i = 0; i < 6; i++) { const a = R() * 6.283, r = R() * 0.42, h = 0.16 + R() * 0.34, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.07 + R() * 0.11; g.tube([[x, -0.05, z], [x + 0.02, h * 0.6, z], [x, h, z]], [0.022, 0.016, 0.018], 6, [CAP, 0, 0, 0], 2); g.blob([x, h, z], [w, w * 0.55, w], 7, 12, [CAP, 1, R(), 0], (_x, y) => (y < 0 ? 0.55 : 1)); } return g.build(); }

/** The one plant shader: wind, passing bodies, bark, leaflets, fronds and glowing caps. */
export const FOLIAGE: SeaMat = {
  uniforms: { ...eraUniforms }, fog: 'air(c, vW)', side: 2, vhead: 'uniform vec4 uTreadV; varying float vFade2;', fhead: `${ERA_HEAD} uniform vec3 uLeaf;`,
  world: `vec3 o = (M * vec4(0., 0., 0., 1.)).xyz; float k = aPart.y, ph = uTime * 1.3 + o.x * .23 + o.z * .31; w.xyz += k * vec3(.13 * sin(ph + p.y) + .05 * sin(uTime * 4.1 + p.x * 3. + p.z), .05 * sin(ph * 1.7 + p.x * 2.), .10 * cos(ph * .8 + p.z)); vec2 e = w.xz - uTreadV.xz; float r = length(e), R = uTreadV.w * 1.25, u = smoothstep(R, R * .25, r) * step(.5, k) * smoothstep(uTreadV.w * 2.6, .0, w.y - uTreadV.y); w.xz += e / max(r, .05) * u * R * .55; w.y -= u * R * .22;`,
  frag: `float kind = vPart.x; vec4 n1 = texture(uNoise, vO.zy * vec2(1.3, .30) + vO.x), n2 = texture(uNoise, vO.xz * 1.7 + vO.y * .9); float dc = length(vW - cameraPosition) / uLens; if (kind > .5 && dc < 1. && dc < .55 + .45 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) discard;
    if (kind < .5) { alb = vec3(.20, .135, .085) * (.45 + 1.1 * n1.g) * mix(vec3(1.), vec3(.75, 1., .55), smoothstep(.5, .8, n2.r) * .6); N = normalize(N + vec3(n1.b - .5, 0., n1.a - .5) * 1.6); gloss = .03; }
    else if (kind < 1.5) { float a = abs(vUv.x - .5) * 2., rib = smoothstep(.10, .02, a); alb = uLeaf * vTint * (.62 + .75 * vPart.z) * (1. + .5 * rib) * (.70 + .5 * smoothstep(-1., 1., vPart.w)); alb = mix(alb, alb.grb * vec3(1.6, .75, .6), step(.93, vPart.z) * .7); sss = 1.5; N = normalize(N * .55 + vec3(0., .75, 0.)); gloss = .05; }
    else if (kind < 2.5) { float a = abs(vUv.x - .5) * 2., t = vUv.y, s = fract(t * 19. - a * 1.15), lf = smoothstep(.0, .16, s) * smoothstep(.98, .72, s); if (a > .09 && lf < .12 + .5 * a * a) discard; alb = uLeaf * vTint * (.55 + .55 * lf + .35 * t) * (.8 + .4 * vPart.z); alb = mix(alb, vec3(.24, .19, .06), smoothstep(.10, .03, a) * .6); alb = mix(alb, vec3(.36, .22, .07), smoothstep(.86, 1., t) * .4 * step(.5, vPart.z)); sss = 1.6; N = normalize(N * .8 + vec3(0., .4, 0.)); gloss = .07; }
    else if (kind < 3.5) { vec2 k = vec2(vUv.x * 14., vO.y * 7.); k.x += .5 * step(1., mod(k.y, 2.)); vec2 f = fract(k) - .5; float sc = 1. - smoothstep(.20, .50, length(f * vec2(1., .9))); alb = mix(vec3(.055, .040, .028), vec3(.27, .19, .11), sc * .8 + .3 * n1.r) * (.7 + .5 * n2.g); N = normalize(N + vec3(f.x, -f.y, 0.) * .4); gloss = .02; }
    else { float cap = vPart.y; vec3 glow = mix(vec3(.10, .95, 1.), vec3(.55, .25, 1.), step(.55, vPart.z)); alb = vec3(.55, .50, .44); emis += glow * mix(.10, .85, cap) * (.65 + .35 * sin(uTime * .8 + vW.x * 2.)) * (.35 + .65 * uDusk); }
    ao *= .55 + .45 * smoothstep(0., 2.2, vO.y + .5); ${ERA_FRAG}`,
};
