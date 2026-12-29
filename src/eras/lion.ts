import { noise3, rng } from '../core/math';
import type { Station, V3 } from '../creatures/Geo';
import { furDetail, lightFur } from '../creatures/lod';
import type { Model } from './beasts';
import { EAR, HARD, hex, Hull, JAW, LEATHER, type Lock, mix, mottle, scaled, Sculpt, TRUNK, unit3, type RGB } from './Sculpt';

const T0 = [TRUNK, 0, 0, 0], PI = Math.PI;
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));

const TORSO: Station[] = [[-1.06, 0.118, 0.105, 0.130, 0.365], [-0.92, 0.152, 0.158, 0.200, 0.305], [-0.76, 0.180, 0.185, 0.260, 0.215], [-0.58, 0.202, 0.205, 0.305, 0.112], [-0.42, 0.207, 0.215, 0.315, 0.045], [-0.22, 0.208, 0.205, 0.300, 0.025], [0.02, 0.205, 0.195, 0.268, 0.025], [0.24, 0.180, 0.190, 0.215, 0.038], [0.44, 0.178, 0.205, 0.200, 0.040], [0.60, 0.160, 0.185, 0.185, 0.028], [0.72, 0.105, 0.125, 0.130, 0.030], [0.79, 0.035, 0.045, 0.050, 0.055]];
const SKULL: Station[] = [[-0.92, 0.085, 0.085, 0.095, 0.385], [-1.00, 0.138, 0.120, 0.125, 0.392], [-1.08, 0.150, 0.114, 0.128, 0.398], [-1.155, 0.140, 0.094, 0.116, 0.392], [-1.215, 0.119, 0.078, 0.102, 0.380], [-1.265, 0.101, 0.071, 0.090, 0.366], [-1.315, 0.091, 0.066, 0.079, 0.356], [-1.365, 0.089, 0.059, 0.071, 0.351], [-1.402, 0.083, 0.055, 0.066, 0.348], [-1.426, 0.066, 0.049, 0.054, 0.346], [-1.438, 0.040, 0.034, 0.034, 0.345], [-1.442, 0.010, 0.010, 0.010, 0.345]];
/** Where the mane grows: from behind the ears down over the chest and shoulders. */
const RUFF: Station[] = [[-1.105, 0.142, 0.108, 0.130, 0.395], [-1.06, 0.172, 0.142, 0.170, 0.385], [-0.98, 0.205, 0.178, 0.235, 0.350], [-0.86, 0.226, 0.200, 0.320, 0.285], [-0.72, 0.236, 0.212, 0.365, 0.200], [-0.56, 0.226, 0.214, 0.350, 0.115], [-0.40, 0.208, 0.214, 0.318, 0.045], [-0.28, 0.206, 0.207, 0.303, 0.028]];
/** The dark undercoat that keeps daylight out of it. */
const UNDER: Station[] = [[-1.085, 0.135, 0.100, 0.125, 0.395], [-1.04, 0.168, 0.138, 0.170, 0.380], [-0.96, 0.198, 0.172, 0.230, 0.340], [-0.86, 0.212, 0.186, 0.300, 0.285], [-0.72, 0.216, 0.190, 0.330, 0.200], [-0.60, 0.196, 0.178, 0.315, 0.125], [-0.50, 0.150, 0.150, 0.250, 0.080]];

/** Lion and lioness: 2.5 m, shoulder 1.05 m. Origin at the chest line, feet 0.8 below. */
export function lion(maned: boolean): Model {
  const g = new Sculpt(), light = lightFur(), much = furDetail();
  const tawny = maned ? hex('#A67C4A') : hex('#AE8653'), saddle = maned ? hex('#7E5530') : hex('#8C663B'), cream = hex('#BFA47A'), white = hex('#CDBC9C'), umber = hex('#3A2618'), ink: RGB = [0.012, 0.008, 0.007], rose = hex('#3B2624');
  const coat = (x: number, y: number, z: number): RGB => mottle(mix(mix(tawny, saddle, sm(0.08, 0.25, y) * 0.65 + bell(z, -0.40, 0.14) * sm(0.12, -0.05, y) * sm(-0.24, -0.1, y) * 0.25), cream, sm(-0.08, -0.26, y - 0.05 * bell(z, 0.3, 0.3)) * 0.88), x, y, z, 4, 0.10);

  // ---- body: deep chest, straight back, a tucked waist
  let at = g.n; g.loft(TORSO, 58, 36);
  g.push(at, [0.15, 0.13, -0.42], [0.07, 0.16, 0.12], [0.020, 0.010, 0]).push(at, [0.13, 0.12, 0.44], [0.08, 0.14, 0.14], [0.020, 0.008, 0]); // shoulder blade and haunch
  g.push(at, [0.20, 0.02, -0.26], [0.08, 0.16, 0.05], [-0.013, 0, 0]).push(at, [0.18, 0.0, 0.27], [0.08, 0.16, 0.07], [-0.014, 0, 0]).push(at, [0, 0.26, -0.10], [0.05, 0.06, 0.22], [0, -0.012, 0]).push(at, [0.09, -0.25, 0.22], [0.09, 0.07, 0.14], [0, 0.018, 0]);
  for (let i = 0; i < 6; i++) g.push(at, [0.215, -0.07 - i * 0.004, -0.16 + i * 0.062], [0.05, 0.13, 0.017], [0.0042, 0, 0]); g.dye(coat);

  // ---- head: broad skull, straight nose, heavy square muzzle
  at = g.n; const from0 = g.idx.length; g.loft(SKULL, light ? 40 : 60, light ? 32 : 48);
  g.push(at, [0.118, 0.372, -1.145], [0.045, 0.045, 0.055], [0.013, -0.002, -0.006]) // cheekbone
    .push(at, [0.062, 0.449, -1.205], [0.036, 0.014, 0.028], [0.006, 0.006, -0.018]) // brow
    .push(at, [0.072, 0.414, -1.232], [0.026, 0.020, 0.030], [-0.012, -0.002, 0.016]) // socket
    .push(at, [0, 0.462, -1.215], [0.030, 0.025, 0.045], [0, -0.006, 0.004]).push(at, [0, 0.522, -1.10], [0.014, 0.03, 0.07], [0, -0.008, 0]) // stop, furrow
    .push(at, [0.032, 0.425, -1.30], [0.022, 0.020, 0.07], [0.010, 0.005, 0]) // a broad flat bridge
    .push(at, [0.050, 0.318, -1.385], [0.034, 0.030, 0.045], [0.014, -0.006, -0.008]).push(at, [0.080, 0.375, -1.315], [0.03, 0.022, 0.05], [-0.010, 0, 0]) // whisker pads, and the hollow above them
    .push(at, [0, 0.312, -1.44], [0.010, 0.030, 0.03], [0, 0, 0.012]);
  /* how far out the finished cheek is at a height and a depth, so that what grows on it is on it */ const skin = g.pos.slice(at * 3), tris = g.idx.slice(from0).map((i) => i - at);
  const cheek = (y: number, z: number) => { let far = 0; for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i] * 3, tris[i + 1] * 3, tris[i + 2] * 3], ay = skin[a + 1] - y, az = skin[a + 2] - z, by = skin[b + 1] - y, bz = skin[b + 2] - z, cy = skin[c + 1] - y, cz = skin[c + 2] - z, u = by * cz - bz * cy, v = cy * az - cz * ay, w = ay * bz - az * by, t = u + v + w; if (Math.abs(t) < 1e-12 || u * t < 0 || v * t < 0 || w * t < 0) continue; far = Math.max(far, (skin[a] * u + skin[b] * v + skin[c] * w) / t); } return far; };
  const face = (x: number, y: number, z: number): RGB => {
    const ax = Math.abs(x); let c = mix(tawny, saddle, sm(0.44, 0.53, y) * 0.5 + bell(ax, 0, 0.035) * sm(-1.18, -1.30, z) * sm(0.36, 0.41, y) * 0.45); c = mix(c, white, sm(0.355, 0.325, y) * sm(-1.18, -1.33, z) * 0.92 + 0); c = mix(c, cream, sm(0.34, 0.29, y) * 0.8);
    c = mix(c, white, bell(ax, 0.072, 0.030) * bell(y, 0.384, 0.016) * bell(z, -1.235, 0.05) * 0.75 + bell(ax, 0.056, 0.020) * bell(y, 0.462, 0.013) * sm(-1.12, -1.18, z) * 0.45); c = mix(c, umber, bell(ax, 0.045, 0.016) * bell(y, 0.402, 0.022) * bell(z, -1.265, 0.036) * 0.85); c = mix(c, umber, bell(ax, 0.036, 0.013) * bell(y, 0.385, 0.030) * bell(z, -1.310, 0.055) * 0.60 + bell(ax, 0.084, 0.020) * bell(y, 0.443, 0.010) * bell(z, -1.215, 0.04) * 0.60 + bell(ax, 0.018, 0.010) * sm(0.45, 0.48, y) * sm(-1.05, -1.12, z) * 0.30 + bell(ax, 0.085, 0.03) * bell(y, 0.355, 0.015) * bell(z, -1.30, 0.05) * 0.25);
    if (maned) c = mix(c, hex('#7A4A22'), sm(-1.165, -1.085, z + 0.02 * noise3(x * 30, y * 30, z * 30)) * 0.8);
    c = mix(c, ink, sm(1.35, 0.9, ax / (0.045 * (0.34 + 0.66 * sm(0.342, 0.384, y)))) * sm(0.335, 0.345, y) * sm(0.410, 0.398, y) * sm(-1.395, -1.415, z) * 0.8);
    return mottle(c, x, y, z, 14, 0.10);
  }; /* the lining of the mouth starts well inside the lip and comes in softly, so no line is drawn round the muzzle */ g.dye((x, y, z) => mix(face(x, y, z), hex('#6B3836'), sm(0.297, 0.284, y) * sm(-1.12, -1.18, z) * sm(-1.412, -1.385, z) * sm(0.066, 0.046, Math.abs(x))));
  // the lower jaw, with a pale bearded chin; everything inside is only seen when it opens
  g.pivots([0, 0.4, -0.95], [0, 0.325, -1.10]); at = g.n; g.loft([[-1.06, 0.104, 0.040, 0.066, 0.312], [-1.18, 0.100, 0.026, 0.064, 0.294], [-1.28, 0.084, 0.022, 0.060, 0.290], [-1.355, 0.066, 0.018, 0.054, 0.289], [-1.392, 0.050, 0.016, 0.044, 0.287], [-1.412, 0.018, 0.008, 0.018, 0.276]], 26, light ? 24 : 44, [JAW, 0, 0, 0]); g.push(at, [0, 0.240, -1.390], [0.035, 0.022, 0.03], [0, -0.003, -0.004]).dye((_x, y, z) => mix(mix(mix(mix(tawny, cream, 0.55 + 0.45 * sm(0.27, 0.24, y)), white, sm(-1.30, -1.38, z)), scaled(umber, 0.8), sm(0.278, 0.294, y) * sm(-1.14, -1.24, z) * 0.42), hex('#6B3836'), sm(0.300, 0.309, y) * sm(-1.12, -1.2, z)));
  at = g.n; g.blob([0, 0.307, -1.25], [0.044, 0.012, 0.115], 8, 14, [JAW, 0, 0, 0]).push(at, [0, 0.320, -1.25], [0.008, 0.01, 0.12], [0, -0.004, 0]).dye(hex('#A9545A'), LEATHER);
  g.pair((s) => { g.spike([s * 0.034, 0.290, -1.383], [s * 0.037, 0.338, -1.386], 0.0095, [JAW, 0, 0, 0], 8, [0, 0, -0.004]); for (let i = 0; i < 3; i++) g.spike([s * (0.050 + i * 0.008), 0.300, -1.33 + i * 0.045], [s * (0.050 + i * 0.008), 0.320, -1.325 + i * 0.045], 0.010, [JAW, 0, 0, 0], 5); }).dye(hex('#EFE3C4'), HARD);
  g.pivots([0, 0, 0], [0, 0, 0]);
  g.pair((s) => { g.spike([s * 0.041, 0.305, -1.374], [s * 0.043, 0.250, -1.368], 0.0115, T0, 8, [0, 0, -0.005]); for (let i = 0; i < 3; i++) { g.spike([s * (0.007 + i * 0.010), 0.296, -1.396 + i * 0.003], [s * (0.007 + i * 0.010), 0.282, -1.401 + i * 0.003], 0.0045, T0, 5); g.spike([s * (0.056 + i * 0.008), 0.296, -1.325 + i * 0.045], [s * (0.056 + i * 0.008), 0.274, -1.320 + i * 0.045], 0.011, T0, 5); } }).dye(hex('#EFE3C4'), HARD);
  // nose leather: wide above, narrow below, the nostrils opening to the sides, set flush into the muzzle
  at = g.n; g.blob([0, 0.372, -1.4260], [0.045, 0.029, 0.020], 16, 28, T0, undefined, 0.82).warp(at, (x, y, z) => { const k = 0.34 + 0.66 * sm(0.342, 0.384, y), u = Math.abs(x) / 0.045; return [x * k, y - 0.007 * u * u, z + 0.016 * u * u * k + 0.010 * sm(0.385, 0.402, y)]; }).push(at, [0.0235, 0.366, -1.446], [0.010, 0.0065, 0.014], [0.002, -0.001, 0.012]).push(at, [0, 0.372, -1.446], [0.004, 0.03, 0.012], [0, 0, 0.004]).dye((x, y, z) => mix(rose, ink, Math.min(1, bell(Math.abs(x), 0.0255, 0.0105) * bell(y, 0.366, 0.0085) * 1.25 + sm(0.386, 0.398, y) * 0.55 + sm(-1.432, -1.415, z) * 0.5)), LEATHER);
  g.tube([[0, 0.348, -1.4405], [0, 0.332, -1.4395], [0, 0.312, -1.4330]], [0.0017, 0.0012, 0.0012], 6, T0, 3).pair((s) => g.tube([[0, 0.313, -1.4330], [s * 0.020, 0.2965, -1.4290], [s * 0.044, 0.2850, -1.4120]], [0.0011, 0.0013, 0.0004], 6, T0, 4)).dye(mix(umber, rose, 0.35), LEATHER);
  g.pair((s) => g.eye([s * 0.0640, 0.4160, -1.2030], 0.0370, [s * 0.60, 0.10, -0.80], hex('#B5781F'), mix(tawny, umber, 0.45), 0, 0.80, 0.24, 1.62));

  // ---- ears: round, furred, black behind
  const patch = (_x: number, _y: number, _z: number, v: number): RGB => mix(mix(saddle, tawny, 0.4), ink, sm(0.30, 0.52, v) * sm(1.02, 0.90, v) * 0.92);
  g.pair((s) => g.ear([s * 0.116, 0.462, -1.055], [s * 0.62, 0.78, 0.04], [s * 0.38, 0.05, -0.92], 0.108, 0.060, 0.034, 0, patch, (_x, _y, _z, v) => mix(hex('#35231A'), mix(tawny, cream, 0.5), sm(0.45, 0.95, v)), 0.10));

  // ---- legs: shoulder and thigh melt into the flank
  const hull = new Hull(TORSO), PH = { fl: 0, fr: PI, bl: PI, br: 0 };
  g.pair((s) => {
    const f = s > 0 ? PH.fr : PH.fl, b = s > 0 ? PH.br : PH.bl; let from = g.n;
    g.leg(s, [0.122, 0.02, -0.46], [0.152, -0.315, -0.415], [[0.148, -0.52, -0.450], [0.143, -0.690, -0.468], [0.143, -0.755, -0.495]], [0.150, 0.118, 0.078], [0.074, 0.058, 0.050, 0.052], f, light ? 12 : 16); g.push(from, [s * 0.165, -0.12, -0.52], [0.06, 0.13, 0.05], [s * 0.008, 0, -0.012], false).push(from, [s * 0.15, -0.30, -0.36], [0.05, 0.05, 0.05], [0, 0, 0.014], false).weld(hull, from, 0.085);
    from = g.n; g.leg(s, [0.108, 0.01, 0.49], [0.158, -0.315, 0.385], [[0.146, -0.475, 0.555], [0.142, -0.545, 0.610], [0.142, -0.690, 0.565], [0.143, -0.755, 0.535]], [0.195, 0.158, 0.092], [0.082, 0.054, 0.050, 0.043, 0.046], b, light ? 12 : 16); g.push(from, [s * 0.17, -0.10, 0.55], [0.06, 0.14, 0.09], [s * 0.012, 0, 0.012], false).push(from, [s * 0.145, -0.535, 0.645], [0.03, 0.035, 0.03], [0, 0.004, 0.014], false).weld(hull, from, 0.095);
  }).dye((x, y, z) => { const inner = sm(0.155, 0.115, Math.abs(x)), low = sm(-0.18, -0.34, y); return mix(coat(x, y * (1 - sm(-0.10, -0.34, y)) - 0.02 * low, z), cream, Math.max(inner * 0.65 * sm(0, -0.12, y), sm(-0.55, -0.78, y) * 0.22)); });
  g.pair((s) => { for (const [front, z, ph] of [[true, -0.515, s > 0 ? PH.fr : PH.fl], [false, 0.515, s > 0 ? PH.br : PH.bl]] as const) paw(g, s, front, z, g.foot(s, ph, front)); });
  function paw(q: Sculpt, s: 1 | -1, front: boolean, z: number, part: number[]) {
    const k = front ? 1.06 : 0.95, X = s * 0.143, top = q.n; q.blob([X, -0.757, z - 0.010], [0.054 * k, 0.040, 0.066 * k], 10, 16, part); const toes: [number, number, number][] = [[-0.040, -0.052, 0.90], [-0.0145, -0.074, 1], [0.0155, -0.074, 1], [0.041, -0.050, 0.90]];
    for (const [dx, dz, r] of toes) q.blob([X + dx * k, -0.768, z + dz * k], [0.0205 * k * r, 0.0265 * r, 0.034 * k * r], 9, 12, part); q.dye((x, y, w) => mix(mix(mix(tawny, cream, 0.25), cream, sm(z - 0.04, z - 0.10, w) * 0.35), umber, bell(y, -0.800, 0.010) * 0.6 + sm(0.004, 0.0, Math.min(...toes.slice(1).map(([dx], i) => Math.abs(x - X - ((dx + toes[i][0]) / 2) * k)))) * sm(z - 0.045, z - 0.07, w) * 0.65)); void top;
    q.fine(() => { for (const [dx, dz] of toes) q.spike([X + dx * k, -0.766, z + (dz - 0.028) * k], [X + dx * k * 1.04, -0.787, z + (dz - 0.043) * k], 0.0052, part, 5, [0, 0.004, -0.003]); q.dye(hex('#2C2018'), HARD); });
  }

  // ---- tail, and its tuft
  const tail: V3[] = [[0, 0.115, 0.70], [0, 0.085, 0.84], [0, -0.03, 1.02], [0, -0.20, 1.22], [0, -0.315, 1.45], [0, -0.325, 1.66], [0, -0.285, 1.78]]; at = g.n; g.tube(tail, [0.058, 0.044, 0.033, 0.027, 0.023, 0.020, 0.010], light ? 9 : 12, T0, 6).weld(hull, at, 0.07).dye((x, y, z) => mix(mix(tawny, saddle, 0.35 + 0.3 * sm(0, 0.03, y - 0.1)), umber, sm(1.50, 1.68, z)) && mottle(mix(mix(tawny, saddle, 0.35), umber, sm(1.50, 1.68, z)), x, y, z, 6, 0.1));
  { const R = rng(7), L: Lock[] = [], n = Math.round((maned ? 170 : 90) * (light ? 0.35 : much)), wide = light ? 0.034 : 0.022; for (let i = 0; i < n; i++) { const t = R(), a = R() * 2 * PI, z = 1.58 + t * 0.20, y = z < 1.66 ? -0.325 : -0.325 + (z - 1.66) * 0.33, d = 0.42 - 0.25 * t, dark = R(); L.push({ p: [Math.cos(a) * 0.012, y + Math.sin(a) * 0.012, z], d: [Math.cos(a) * d, Math.sin(a) * d + 0.18, 0.95], out: [Math.cos(a), Math.sin(a), 0.1], len: (0.13 + 0.07 * R()) * (maned ? 1 : 0.72), wide, fall: 0.06, wave: 0.05, rank: 0.2, paint: (u) => mix(ink, mix(umber, hex('#6A4526'), dark * 0.6), u * 0.8) }); } g.grow(L, 11, undefined, light ? 3 : 5); }

  // ---- whiskers, chin and ears
  if (!light) g.fine(() => {
    const row = (r: number, i: number): [number, number] => [0.352 - r * 0.0105 - i * 0.0008, -1.398 + i * 0.0165 + (r % 2) * 0.007]; // three rows on the outside of the cheek pads, well clear of the lip
    g.pair((s) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const [y, z] = row(r, i); g.blob([s * (cheek(y, z) - 0.0002), y, z], [0.0014, 0.0022, 0.0024], 4, 6); } }).dye(scaled(umber, 0.6), LEATHER);
    g.pair((s) => { for (let k = 0; k < 9; k++) { const r = k % 3, i = 1 + Math.floor(k / 3), [y, z] = row(r, i), x = cheek(y, z) - 0.001; g.tube([[s * x, y, z], [s * (x + 0.060 + 0.008 * r), y - 0.004 - 0.012 * r, z + 0.024 + 0.010 * i], [s * (x + 0.112 + 0.010 * r), y - 0.026 - 0.022 * r, z + 0.060 + 0.026 * i]], [0.0008, 0.0006, 0.0002], 3, T0, 3); } }).dye([0.52, 0.47, 0.38], HARD);
  });
  { const R = rng(19), L: Lock[] = []; if (!light) for (const s of [1, -1]) for (let i = 0; i < Math.round(70 * much); i++) { const u = R(), c = R(); L.push({ p: [s * (0.100 + 0.034 * u), 0.470 + 0.034 * R(), -1.066 - 0.006 * R()], d: [s * (0.30 + 0.7 * u), 0.75, -0.45 + 0.3 * R()], out: unit3([s * 0.35, 0.2, -0.9]), len: 0.040 + 0.026 * R(), wide: 0.005, fall: 0.03, rank: 0.7, part: EAR, root: [s * 0.116, 0.462, -1.055], paint: (t) => mix(mix(saddle, tawny, 0.5), mix(tawny, cream, 0.3 + 0.7 * c), 0.2 + 0.8 * t) }); } g.grow(L, 5); }

  if (maned) mane(g, light, much);
  /* a cat's neck is short and its head is big: draw one back into the shoulders and let the other out a little */
  g.recast(([x, y, z]) => { const k = sm(-0.66, -1.0, z), e = 1 + 0.10 * k; return [x * e, 0.36 + (y - 0.36) * (y > -0.1 ? 1 + (e - 1) * sm(-0.1, 0.2, y) : 1) - 0.030 * k, z + 0.135 * k + Math.min(0, z + 1.0) * 0.10 - Math.min(0, z + 1.20) * 0.26]; });
  return { geo: g.finish(), bones: { neck: [-0.54, -0.90, 0.18], tail: [0.74, 1.78] }, look: { fur: 1 }, unit: 2.2 };
}

/** The mane: a dark ruff, then thousands of cards of hair combed out from the face, back over the crown and shoulders, and down the chest. */
function mane(g: Sculpt, light: boolean, much: number) {
  const espresso = hex('#24150D'), brown = hex('#4A2A16'), russet = hex('#8A4F24'), amber = hex('#B97A38'), ochre = hex('#D9AC66'), hull = new Hull(RUFF, SKULL, TORSO), ruff = new Hull(RUFF), R = rng(31);
  g.loft(UNDER, light ? 20 : 30, light ? 22 : 32, T0, (z, a) => 1 + 0.05 * noise3(z * 9, Math.cos(a) * 3, Math.sin(a) * 3)).dye((x, y, z) => mottle(mix(mix(brown, russet, sm(-1.02, -1.09, z) * 0.7), espresso, sm(-1.05, -0.8, z) * 0.6 + sm(0.3, 0, y) * 0.4), x, y, z, 12, 0.3));
  const total = Math.round((light ? 620 : 3300) * (light ? 1 : much)), wide = light ? 0.060 : 0.030 / Math.sqrt(Math.sqrt(much)), L: Lock[] = [];
  const guides = Array.from({ length: light ? 70 : 230 }, () => { const z = -1.10 + 0.74 * Math.pow(R(), 1.2), a = R() * PI * 2; return { ...ruff.on(0, z, a), tone: 0.72 + 0.50 * R(), swing: (R() - 0.5) * 0.5, dark: (R() - 0.5) * 0.3 }; });
  for (let tries = 0; L.length < total && tries < total * 6; tries++) {
    const f = Math.pow(R(), 1.25), z = -1.10 + f * 0.80, a = R() * PI * 2, s = Math.sin(a), c = Math.cos(a), edge = 1 - sm(-1.10, -0.93, z), back = sm(-0.86, -0.36, z), low = sm(0.25, -0.75, s), high = sm(0.35, 0.95, s), { p, out } = ruff.on(0, z, a), clump = noise3(p[0] * 13 + 3, p[1] * 13, p[2] * 13), drift = noise3(p[0] * 5, p[1] * 5 + 9, p[2] * 5);
    /* thins out over the shoulder, and runs on down the spine and the breastbone */ if (R() < sm(-0.60, -0.40, z - 0.16 * high - 0.02 * low - drift * 0.10)) continue; if (edge > 0.6 && high > 0.8 && R() < 0.3) continue;
    const under = R() < 0.30, stray = !under && R() < 0.07, side = 1 - Math.max(low, high), reach = (0.150 + 0.085 * side + 0.155 * low - 0.015 * high) * (1 + 0.18 * back) * (1 - 0.30 * edge * (0.4 + 0.6 * high)) * (0.82 + 0.36 * R() + 0.35 * clump) * (under ? 0.95 : 1) * (stray ? 1.18 : 1);
    const lift = (under ? 0.35 : 0.62) * (1 - 0.45 * back) + 0.55 * edge + (stray ? 0.25 : 0), d: V3 = [out[0] * lift + c * 0.10 + (R() - 0.5) * 0.22 + drift * 0.30, out[1] * lift - 0.46 * (1 - high) - 0.20 * low + (R() - 0.5) * 0.14 + clump * 0.22, 0.58 + 0.42 * back + 0.25 * high - 0.40 * low * (1 - back) - 0.50 * edge + (R() - 0.5) * 0.18 + clump * 0.18];
    /* each belongs to the nearest lock, and leans to its point */ let G = guides[0], best = 9; for (const q of guides) { const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + 0.6 * (q.p[2] - p[2]) ** 2; if (e < best) { best = e; G = q; } } const dn = Math.hypot(...d), rim = sm(-0.66, -0.46, z) * (1 - 0.6 * low), len = reach * (1 - 0.45 * rim), point: V3 = [G.p[0] + G.out[0] * 0.03 + ((d[0] + G.swing * s) / dn) * len, G.p[1] + (d[1] / dn - 0.22) * len, G.p[2] + ((d[2] + G.swing * 0.5) / dn) * len];
    /* gold round the face and over the crown, darker down the throat, chest and back edge */ const D = Math.max(0, Math.min(1, 0.10 + 0.62 * sm(-1.06, -0.62, z) * (1 - 0.35 * high) + 0.42 * low * sm(-1.10, -0.95, z) + (under ? 0.35 : 0) + drift * 0.45 + clump * 0.22 + (R() - 0.5) * 0.18 + G.dark)), root = mix(mix(russet, brown, 0.6), espresso, D * 0.9 + 0.1), mid = mix(amber, mix(brown, espresso, 0.35), D), tip = mix(ochre, mix(russet, brown, 0.55), Math.min(1, D * 1.12)), tone = G.tone * (0.90 + 0.2 * R()), skin = hex('#A87B48');
    L.push({ p: [p[0] - out[0] * 0.012, p[1] - out[1] * 0.012, p[2]], d, out: unit3([out[0], out[1] + 0.12, out[2] - 0.35 * edge]), len, tip: stray ? undefined : point, wide: wide * (0.75 + 0.5 * R()) * (stray ? 0.5 : 1), fall: (under ? 0.05 : 0.095) + 0.05 * low + 0.03 * high, wave: 0.035 + 0.05 * R(), rank: under ? 0 : stray ? 0.8 : 0.35, lift: under ? 0.004 : 0.012 + 0.020 * R(), paint: (t) => mix(scaled(t < 0.45 ? mix(root, mid, sm(0, 0.45, t)) : mix(mid, tip, sm(0.40, 1, t)), tone), skin, rim * 0.75 * (1 - 0.5 * t)) });
  }
  /* short hair creeping forward over the cheeks and brow, so the face has no edge */ const cheek = new Hull(SKULL), F = light ? 90 : Math.round(900 * much); for (let i = 0; i < F; i++) { const t = R(), a = R() * PI * 2, s = Math.sin(a), c = Math.cos(a), z = -1.070 - 0.115 * t * (1 - 0.40 * sm(0.2, 0.9, s)) - 0.03 * t * sm(0.2, -0.6, s), { p, out } = cheek.on(0, z, a); if (s > 0.35 && s < 0.86 && Math.abs(c) > 0.35 && z > -1.10) continue; const k = R(), D = sm(-0.2, -0.9, s) * 0.5 * R(), len = (0.120 - 0.095 * t) * (0.8 + 0.5 * R()) * (light ? 1.3 : 1); L.push({ p: [p[0] + out[0] * 0.003, p[1] + out[1] * 0.003, z], d: [out[0] * (0.75 - 0.35 * t) + (R() - 0.5) * 0.25, out[1] * (0.75 - 0.35 * t) - 0.22, 0.75], out, len: len + 0.012, wide: wide * 0.5, fall: 0.05, rank: 0.4, lift: 0.013 - 0.004 * t, paint: (u) => scaled(mix(mix(hex('#A67C4A'), russet, (0.30 + 0.3 * k) * (1 - t)), mix(mix(ochre, amber, k), brown, D), u * (1 - 0.65 * t)), 0.9 + 0.2 * k) }); }
  g.grow(L, 47, hull, light ? 4 : 6);
}
