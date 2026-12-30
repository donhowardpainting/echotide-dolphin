import { DoubleSide, Vector3 } from 'three';
import { noise3, TAU } from '../core/math';
import { Geo, type V3 } from '../creatures/Geo';
import { C, LodField, shafts, solid, woodFrag, type Spot } from '../worlds/regionKit';
import { jellies, midnight } from './DeepSeaFauna';
import { BAY, CAY } from './ground';
import { fishGeo, herd, keep, shoal, specks, Trail, trailCap, type Details, type Frames, type Kit } from './kit';

/** Light the water gives when it is stirred: how much of it this place has, from near the player (`uWho`) and with the swell. */
const STIRRED = 'float near = distance(c, uWho.xyz), go = exp(-near * near * .10) * uWho.w;';
/** Electric blue, now and then with a little green in it. */
const BLUE = 'mix(vec3(.05, .40, 1.7), vec3(.14, 1.15, 1.5), s.z)';
/** Single cells adrift through a round bay `r` across and from `lo` to `hi`: most of them dark until something comes by. */
function plankton(k: Kit, n: number, r: number, lo: number, hi: number, x = 0, z = 0) {
  specks(k, 'plankton', n, () => { const a = k.R() * TAU, d = Math.sqrt(k.R()) * r; const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, low = Math.max(lo, k.h(px, pz) + 0.15); return [px, low + (Math.max(low + 0.1, hi) - low) * k.R(), pz]; }, { size: 0.085, fade: 0.03, cap: 26, colour: BLUE,
    move: `c += vec3(sin(uTime * .23 + s.x * 40.), .4 * sin(uTime * .31 + s.y * 30.), cos(uTime * .19 + s.z * 50.)) * .9; ${STIRRED} float tw = pow(.5 + .5 * sin(uTime * (.5 + s.y) + s.x * 50.), 6.); c += normalize(c - uWho.xyz + vec3(1e-3)) * go * .5; k = step(c.y, -.05) * (.10 + .75 * tw + 3.2 * go); z *= 1. + 1.4 * go;` });
}

/** A palm or a mangrove: `y` of the roots' spread is what tells them apart. */
function mangrove(roots: number, seg: number, sub: number, leaves: number) {
  const g = new Geo(), r = (i: number, k: number) => 0.5 + 0.5 * Math.sin(i * 12.9 + k * 7.7); g.tube([[0, 1.2, 0], [0.1, 2.4, 0.06], [0, 3.6, 0.15]], [0.2, 0.17, 0.1], seg + 1, [0, 0, 0.3, 0], sub);
  for (let i = 0; i < roots; i++) { const a = (i / roots) * TAU + r(i, 1) * 0.4, d = 1.2 + 1.3 * r(i, 2), h = 1.25 + 0.9 * r(i, 3), c = Math.cos(a), n = Math.sin(a); g.tube([[c * 0.1, h, n * 0.1], [c * d * 0.5, h * 0.86, n * d * 0.5], [c * d * 0.88, 0.1, n * d * 0.88], [c * d, -1.6, n * d]], [0.085, 0.07, 0.06, 0.055], seg, [0, 0, i * 0.37, 0], sub); }
  for (let i = 0; i < leaves; i++) { const a = i * 2.4, d = 1.5 * Math.sqrt(i / leaves), s = 0.75 + 0.5 * r(i, 4); g.blob([Math.cos(a) * d, 3.3 + 1.1 * r(i, 5), Math.sin(a) * d], [s, s * 0.52, s], leaves > 5 ? 7 : 4, leaves > 5 ? 11 : 7, [1, 0, i, 0], (x, y, z) => 1 + 0.4 * noise3(x * 3 + i, y * 3, z * 3)); } return g.build();
}
const TREE = `if (vPart.x > .5) { vec4 a = texture(uNoise, vO.xz * 1.3 + vO.y), b = texture(uNoise, vO.zy * 4.); alb = mix(vec3(.02, .07, .025), vec3(.17, .33, .09), a.g * .6 + b.g * .5) * vTint; N = normalize(N + vec3(b.b - .5, a.a - .5, b.a - .5) * 1.7); sss = .6; ao = .45 + .55 * b.g; } else { ${woodFrag('#2c1d15', '#8a674a', 0, 0.6)} }`;
function palm() {
  const g = new Geo(), p: V3[] = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push([1.5 * t * t, -0.6 + 6.6 * t, 0.25 * t]); } g.tube(p, p.map((_, i) => 0.2 - 0.014 * i + (i ? 0 : 0.1)), 7, [0, 0, 0.4, 0], 2);
  for (let i = 0; i < 11; i++) { const a = i * 2.4, c = Math.cos(a), n = Math.sin(a), l = 2.7 + 0.5 * Math.sin(i * 5), up = 0.75 - (i % 3) * 0.35, b = g.n; for (let r = 0; r <= 5; r++) { const t = r / 5, d = t * l, y = 6 + up * d - 0.32 * d * d, w = 0.42 * Math.sin(0.3 + t * 2.5); for (const e of [-1, 0, 1]) g.v(1.5 + c * d - n * w * e, y - Math.abs(e) * w * 0.5, 0.25 + n * d + c * w * e, e * 0.5 + 0.5, t, [2, t, i, 0]); } for (let r = 0; r < 5; r++) for (const e of [0, 1]) { const q = b + r * 3 + e; g.idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } } return g.build();
}

export const BAY_FRAMES: Frames = {
  'mosquito-bay'(s) {
    const at: Spot[] = [], top = s.d.depth; for (let i = 0; i < 46; i++) { const a = (i / 46) * TAU + (s.R() - 0.5) * 0.08, off = Math.atan2(Math.sin(a - BAY.way), Math.cos(a - BAY.way)); if (Math.abs(off) < 0.5) continue; const r = BAY.r - 1.2 + s.R() * 3, x = Math.cos(a) * r, z = Math.sin(a) * r, y = s.h(x, z), k = 1.0 + s.R() * 0.6; if (y - top < -1.6) continue; at.push({ x, y: Math.max(y, top - 0.9), z, s: [k, k * (0.9 + s.R() * 0.4), k], yaw: s.R() * TAU, col: C(['#ffffff', '#dfffd0', '#fff0c0'][i % 3]) }); }
    s.tuned.push(new LodField(s.solid, mangrove(13, 6, 3, 9), mangrove(7, 3, 1, 4), s.mat('mangroves', () => solid({ side: DoubleSide, frag: TREE })), at, { near: 26, far: 120 })); for (const p of at) if (Math.hypot(p.x, p.z) < BAY.r) s.post([[p.x, p.y - 2, p.z], [p.x, p.y + 1, p.z]], 0.9);
  },
  'maldives-sea-of-stars'(s) {
    const top = s.d.depth, cz = CAY.v - s.d.at[1], at: Spot[] = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 1.2 + Math.sqrt(i) * 1.7, x = Math.cos(a) * r * 1.3, z = cz - 1 + Math.sin(a) * r, y = s.h(x, z), k = 0.8 + s.R() * 0.45; if (y < top + 0.15) continue; at.push({ x, y, z, s: [k, k, k], yaw: s.R() * TAU }); }
    s.tuned.push(new LodField(s.solid, palm(), palm(), s.mat('palms', () => solid({ side: DoubleSide, world: 'float h = max(p.y - 2., 0.); w.x += .012 * h * h * sin(uTime * .8 + M[3].z);', frag: `if (vPart.x > 1.5) { float a = texture(uNoise, vUv * vec2(1., 6.) + vPart.z).g; alb = mix(vec3(.03, .09, .02), vec3(.26, .42, .10), a); sss = .8; ao = .6 + .4 * vUv.y; } else { ${woodFrag('#4a3a28', '#a08a68', 0, 0.1)} }` })), at, { near: 60, far: 160 }));
  },
};

export const GLOW_DETAILS: Details = {
  *'mosquito-bay'(k) {
    const q = k.q; k.trail = new Trail(k, trailCap(q), 25); yield; plankton(k, Math.round(2600 * q), BAY.r + 2, -4, k.depth - 0.15); yield;
    /* comb jellies live in the bay too, and flash when they are touched */ jellies(k, Array.from({ length: 9 }, () => { const a = k.R() * TAU, r = 4 + k.R() * 12; return [Math.cos(a) * r, -1.6 + k.R() * 3, Math.sin(a) * r] as V3; }), [0.16, 0.34], ['#38c8ff', '#5affd8', '#6a9cff']); yield;
    /* silversides, each a streak of light */ herd(k, fishGeo(0.7), k.mat('bay fish', () => solid({ noShadow: true, side: DoubleSide, ...shoal('vec3(10. * sin(t), .5 * sin(t * 2.3), 9. * cos(t))', 11), frag: 'alb = vec3(.10, .16, .20); gloss = .7; emis = mix(vec3(.02, .35, 1.3), vec3(.10, 1., 1.4), vPart.y) * (.10 + .8 * smoothstep(.45, 1., vPart.y) + .5 * pow(1. - abs(dot(N, V)), 2.)); if (vPart.x > 1.5) emis = vec3(0.);' })), Array.from({ length: Math.round(110 * q) }, () => ({ p: [(k.R() - 0.5) * 5, -1.6 + (k.R() - 0.5) * 2, (k.R() - 0.5) * 5] as V3, s: 0.3 + k.R() * 0.22 }))); yield;
    keep(k, 'moonbeams', shafts([[-4, -3, 2], [5, 2, 2.6], [-8, 6, 1.7], [1, 9, 2.1]].map(([x, z, r]) => ({ p: new Vector3(x, k.depth - 0.4, z), r, tall: 8 })), '#5C9CFF', 0.16));
  },
  *'maldives-sea-of-stars'(k) {
    const q = k.q, top = k.depth, cz = CAY.v - 37; k.trail = new Trail(k, trailCap(q), 26); yield;
    /* along the edge of the sand, where the surf breaks: found by walking out from the middle of the cay until it gets wet */
    const edge: number[] = []; for (let i = 0; i < 180; i++) { const a = (i / 180) * TAU; let r = 2; while (r < 34 && k.h(Math.cos(a) * r, cz + Math.sin(a) * r) > top - 0.12) r += 0.25; edge.push(r); } yield;
    const shore = (i: number): V3 => { /* most of it where it is seen from */ const a = i % 5 ? TAU * (0.25 + (k.R() - 0.5) * 0.56) : k.R() * TAU, r = edge[Math.floor((((a / TAU) % 1) + 1) % 1 * 180) % 180] - 1.4 + k.R() ** 1.7 * 15, x = Math.cos(a) * r, z = cz + Math.sin(a) * r, g = k.h(x, z); return [x, g + 0.05 + 0.12 * k.R(), z]; };
    specks(k, 'shore stars', Math.round(5200 * q), shore, { size: 0.1, fade: 0.02, cap: 30, colour: BLUE, move: `float dp = max(-o.y, 0.); ${STIRRED} float wave = pow(.5 + .5 * sin(uTime * .95 + dp * 1.5 + 1.1 * texture2D(uNoise, o.xz * .03).r * 6.), 5.), tw = pow(.5 + .5 * sin(uTime * (1. + 3. * s.y) + s.x * 60.), 4.); c.y += wave * .35 * s.z; k = (.16 + .5 * tw + 1.9 * wave * (.35 + tw)) * exp(-dp * .11) + 3. * go; z *= .8 + .9 * wave;` }); yield;
    plankton(k, Math.round(2400 * q), 24, -9, top - 0.15, 0, 4); yield;
    jellies(k, Array.from({ length: 8 }, () => { const a = k.R() * Math.PI, r = 6 + k.R() * 13; return [Math.cos(a) * r, -1.5 - k.R() * 5, 1 + Math.sin(a) * r] as V3; }), [0.3, 0.6], ['#6ab8ff', '#8affea', '#a89cff']);
  },
  *'deep-sea-lights'(k) { yield* midnight(k); },
};
