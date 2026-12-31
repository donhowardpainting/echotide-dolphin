import { Color, DoubleSide, Matrix4, Mesh, Vector3, type BufferGeometry, type Group } from 'three';
import { noise3, rng, TAU, type Rng } from '../core/math';
import { seaMaterial, usePart } from '../core/materials';
import { Geo, type V3 } from '../creatures/Geo';
import { scatter, P } from './scatter';
import { Hull, Spar, type Solids } from './Solids';

/** Half the length, half the beam and the depth of the hold, metres. */
const L = 17, B = 5.4, DEEP = 6.2;
/** A point on the hull: s runs -1 bow to 1 stern, t runs 0 at the keel to 1 at the rail. */
function hull(s: number, t: number, side: number): V3 {
  const fore = s < 0 ? 1 - Math.pow(-s, 2.3) : 1 - 0.34 * Math.pow(s, 3), beam = B * Math.pow(Math.max(0, fore), 0.75), w = Math.pow(Math.sin(t * 1.5708), 0.62), sheer = 1.1 * s * s + (s > 0.5 ? 1.5 * (s - 0.5) : 0);
  return [side * beam * w * (1 + 0.05 * Math.sin(t * 6)), -DEEP * (1 - Math.pow(t, 1.5)) + (sheer + 1.4) * t, s * L];
}
/** The ship itself: keel, ribs, what planking the worms have left, broken decks and a fallen mast. aPart.x: 0 rib, 1 plank, 2 spar, 3 iron. */
function ship(R: Rng): BufferGeometry {
  const g = new Geo(), keel: V3[] = []; for (let i = 0; i <= 12; i++) { const s = -1 + i / 6; keel.push([0, -DEEP - 0.15 + (s < -0.8 ? (-0.8 - s) * 14 : 0), s * L]); } g.tube(keel, keel.map(() => 0.34), 6, [2, 0, 1, 0], 2);
  g.tube([[0, -3.4, -L - 0.1], [0, 0.4, -L - 0.9], [0, 2.9, -L - 1.7]], [0.36, 0.33, 0.28], 6, [2, 0, 2, 0], 3); g.tube([[0, 2.2, -L - 0.7], [0.1, 3.8, -L - 4.6], [0.2, 5.0, -L - 8]], [0.27, 0.2, 0.11], 7, [2, 0, 3, 0], 3); // stem and bowsprit
  for (let i = 0; i < 17; i++) for (const side of [-1, 1]) { const s = -0.92 + (i / 16) * 1.88, gone = R(), top = gone < 0.24 ? 0.45 + R() * 0.25 : 1 + R() * 0.12, pts: V3[] = []; for (let k = 0; k <= 6; k++) { const q = hull(s, Math.min(1, (k / 6) * top), side); if (k === 6 && top > 1) q[1] += (top - 1) * 7; pts.push(q); } g.tube(pts, pts.map((_, k) => 0.25 - k * 0.018), 5, [0, 0, i * 0.37 + side, side], 2); }
  const rows = 11, cols = 20; for (let r = 0; r < rows; r++) for (const side of [-1, 1]) { let from = -1; for (let c = 0; c <= cols; c++) { const s = -1 + (c / cols) * 1.97, m = noise3(s * 2.1 + side * 5, r * 0.34, 3), hole = m > (side > 0 ? 0.10 : 0.26) - (r > 7 ? 0.1 : 0) || c === cols; if (!hole) { if (from < 0) from = c; continue; } if (from >= 0 && c - from > 0) { const n = c - from, base = g.n, warp = (R() - 0.5) * 0.10; for (let k = 0; k <= n; k++) { const u = -1 + ((from + k) / cols) * 1.97, end = k === 0 || k === n ? (R() - 0.5) * 0.7 / L : 0; for (const e of [0, 1]) { const q = hull(Math.max(-1, u + end), (r + 0.06 + e * 0.88) / rows, side); q[0] += side * (0.24 + warp * Math.sin(k)); g.v(q[0], q[1], q[2], (from + k) * 0.5, e, [1, e, r * 1.7 + side, side]); } } for (let k = 0; k < n; k++) { const q = base + k * 2; g.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } from = -1; } }
  for (let i = 0; i < 20; i++) { const z = -11.5 + i * 1.28 + R() * 0.1, s = z / L, w = Math.abs(hull(s, 0.8, 1)[0]) * 0.94, y = -0.6 + s * s * 0.9; if (R() < 0.3 || (z > -4 && z < 2.5)) continue; const a = R() < 0.25 ? 0.4 : 1; g.box([-w * (1 - a), y - (1 - a) * 0.4, z], [w * a, 0.07, 0.5], [1, 0.5, i * 0.9, 0], 0, (1 - a) * 0.3); }
  g.box([0, 1.5, 13], [3.2, 1.5, 0.09], [1, 0.5, 4, 0]); g.box([0, 3.05, 14.8], [3.5, 0.08, 1.9], [1, 0.5, 7, 0]); g.box([0, -2.4, 16.9], [0.12, 3.0, 0.9], [2, 0.5, 5, 0]); // the stern cabin and the rudder
  g.tube([[0, -5.8, -1.4], [0.5, 2.5, -1.3], [1.2, 8.4, -1.0]], [0.46, 0.42, 0.37], 9, [2, 0, 6, 0], 4); g.tube([[1.5, 8.9, -0.8], [4.6, 6.4, 0.6], [9.4, 1.0, 2.6], [13.5, -3.9, 4.6]], [0.35, 0.33, 0.26, 0.16], 8, [2, 0, 8, 0], 4); // the main mast, snapped and leaning over the side
  g.tube([[7.0, 5.6, -2.6], [7.8, 3.0, 1.6], [8.8, 0.4, 6.2]], [0.13, 0.19, 0.12], 6, [2, 0, 9, 0], 3); g.tube([[-0.4, -5.5, 8.6], [-0.7, 1.2, 9.0], [-1.0, 6.6, 9.5]], [0.34, 0.3, 0.22], 8, [2, 0, 10, 0], 4); g.tube([[-4.4, 4.9, 8.9], [-0.9, 5.4, 9.3], [3.1, 4.2, 9.8]], [0.09, 0.15, 0.09], 6, [2, 0, 11, 0], 3);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.tube([[s * 4.9, 1.5, 6.6 + i * 0.7], [s * 2.2, 4.1, 8.3 + i * 0.25], [-0.8, 5.9, 9.4]], [0.035, 0.03, 0.03], 4, [3, 0, i, s], 3); // shrouds
  for (let i = 0; i < 5; i++) g.tube([[3.4 + (i % 2), -0.35, -9 + i * 3.6], [4.8 + (i % 2), -0.2, -9 + i * 3.6]], [0.26, 0.2], 9, [3, 0, i, 0], 2); // guns
  g.tube([[-9, -6.6, -12], [-9.6, -3.6, -12.4]], [0.17, 0.14], 7, [3, 0, 0, 0], 2); g.tube([[-11.6, -5.2, -12.6], [-10.4, -6.7, -12.2], [-9, -7.0, -12], [-7.6, -6.6, -11.8], [-6.6, -5.0, -11.4]], [0.06, 0.2, 0.24, 0.2, 0.06], 7, [3, 0, 0, 0], 4); return g.build(); // the anchor
}
/** Two-handled jar, half a metre tall. */
function amphora() { const g = new Geo(); g.tube([[0, 0, 0], [0, 0.10, 0], [0, 0.32, 0], [0, 0.55, 0], [0, 0.72, 0], [0, 0.86, 0], [0, 0.93, 0]], [0.03, 0.09, 0.22, 0.24, 0.11, 0.07, 0.115], 14, [0, 0, 0, 0], 3); for (const s of [-1, 1]) g.tube([[s * 0.07, 0.86, 0], [s * 0.24, 0.84, 0], [s * 0.21, 0.60, 0]], [0.025, 0.028, 0.025], 5, [0, 0, 0, 0], 4); return g.build(); }
function coins(R: Rng) { const g = new Geo(); for (let i = 0; i < 46; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.75, h = 0.42 * (1 - r) * (0.75 + R() * 0.4), q = 0.07 + R() * 0.03; g.tube([[Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(a) * r + (R() - 0.5) * 0.04, h + 0.028, Math.sin(a) * r + (R() - 0.5) * 0.04]], [q, q], 8, [0, 0, 0, 0]); } g.blob([0, 0, 0], [0.8, 0.36, 0.8], 5, 14, [0, 0, 0, 0]); g.blob([0.2, 0.42, 0.1], [0.14, 0.12, 0.14], 5, 8, [0, 0, 0, 0]); return g.build(); }

/** Three hundred years of worms, silt and coral on old oak. */
const WOOD = `vec4 a = texture(uNoise, vUv * vec2(1.3, .5) + vPart.z), b = texture(uNoise, vec2(vUv.x * .35, vUv.y * 2.6) + vPart.z * .3), m = texture(uNoise, vW.xz * .31 + vW.y * .2); float grain = b.g; alb = mix(vec3(.085, .060, .042), vec3(.33, .245, .165), grain * .6 + a.r * .5); alb *= .55 + .7 * a.g;
  if (vPart.x > .5 && vPart.x < 1.5) alb *= smoothstep(0., .10, vPart.y) * smoothstep(1., .90, vPart.y) * .5 + .5; if (vPart.x > 2.5) alb = mix(vec3(.05, .055, .055), vec3(.30, .14, .06), smoothstep(.45, .65, a.r));
  float grown = smoothstep(.50, .66, m.r + .22 * max(N.y, 0.)); alb = mix(alb, mix(vec3(.12, .20, .11), vec3(.62, .27, .20), smoothstep(.45, .62, m.g)), grown * .72); float barn = smoothstep(.72, .80, texture(uNoise, vW.xy * 1.9 + vW.z * .7).g); alb = mix(alb, vec3(.56, .55, .49), barn * .45);
  alb = mix(alb, SAND * .55, smoothstep(.45, .95, N.y) * .5); N = normalize(N + vec3(a.b - .5, b.a - .5, m.b - .5) * 1.2); ao = .65 + .35 * a.g; gloss = .04;`;

/** What of her cannot be swum through: the planking, the keel and the three spars, as they lie. The hold is open to whoever comes over the rail. */
export function wreckSolids(S: Solids, m: Matrix4) {
  S.add(new Hull('wreck', m, (s, t) => { const q = hull(s, t, 1); return [q[0], q[1]]; }, L, B)); const spar = (a: V3, b: V3, r: number) => S.add(new Spar('wreck', new Vector3(...a).applyMatrix4(m), new Vector3(...b).applyMatrix4(m), r));
  spar([0, -DEEP - 0.15, -0.8 * L], [0, -DEEP - 0.15, L], 0.4); spar([0, -3.4, -L - 0.1], [0, 2.9, -L - 1.7], 0.36); spar([0, 2.2, -L - 0.7], [0.2, 5, -L - 8], 0.24); spar([0, -5.8, -1.4], [1.2, 8.4, -1], 0.44); spar([1.5, 8.9, -0.8], [9.4, 1, 2.6], 0.34); spar([9.4, 1, 2.6], [13.5, -3.9, 4.6], 0.24); spar([-0.4, -5.5, 8.6], [-1, 6.6, 9.5], 0.32);
}
/** The wreck and everything that spilled out of her. */
export function shipwreck(root: Group, seed: number, x: number, z: number, height: (x: number, z: number) => number) {
  const R = rng(seed ^ 0x9a3e), y = height(x, z) + 5.4, m = usePart(seaMaterial({ side: DoubleSide, noShadow: true, frag: WOOD })), hulk = new Mesh(ship(R), m); hulk.position.set(x, y, z); hulk.rotation.set(0.05, 0.42, 0.26, 'YXZ'); hulk.updateMatrix(); hulk.matrixAutoUpdate = false; root.add(hulk);
  const spill = (n: number, near: number, far: number) => Array.from({ length: n }, () => { const a = R() * TAU, r = near + (far - near) * Math.pow(R(), 1.4), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; return new Vector3(px, height(px, pz), pz); }), C = (h: string) => new Color(h);
  scatter(root, amphora(), { noShadow: true, frag: 'vec4 a = texture(uNoise, vO.xy * 1.7 + vW.x), b = texture(uNoise, vO.zy * 4.); alb = vTint * (.55 + .6 * a.g); alb = mix(alb, vec3(.60, .58, .52), smoothstep(.55, .72, b.g) * .6); alb *= .8 + .2 * step(.5, fract(vO.y * 6.)); N = normalize(N + vec3(b.b - .5, a.a - .5, b.a - .5)); gloss = .08;' }, spill(46, 6.5, 20), () => { const s = 1.0 + R() * 0.8; P.y -= 0.14; return [s, s, s]; }, { cols: ['#C96F42', '#D9A06A', '#A9583A', '#8D7A62'].map(C), R, lean: 1.2 });
  scatter(root, coins(R), { noShadow: true, frag: 'float n = texture(uNoise, vO.xz * 3.1).g; alb = vec3(1., .68, .20) * (.55 + .7 * n); gloss = .8; float tw = smoothstep(.80, .95, texture(uNoise, vO.xz * 5. + V.xy * 1.5).g); emis = vec3(1.4, .85, .25) * (.06 + tw * .8);' }, spill(9, 5.5, 13), () => { const s = 0.8 + R() * 0.7; return [s, s, s]; }, { cols: [C('#ffffff')], R });
  // Loose ribs and planks half sunk in the silt.
  const beam = new Geo(); beam.tube([[-1.7, 0, 0], [-0.4, 0.12, 0], [1.7, 0.02, 0.1]], [0.13, 0.15, 0.09], 5, [2, 0, 3, 0], 3); beam.box([0.3, 0.02, 0.9], [1.5, 0.05, 0.2], [1, 0.5, 6, 0], 0.4); scatter(root, beam.build(), { noShadow: true, frag: WOOD }, spill(26, 6, 22), () => { const s = 0.7 + R() * 1.1; return [s, s, s]; }, { cols: [C('#ffffff')], R, lean: 0.2 });
  return hulk;
}
