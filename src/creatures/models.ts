import { SPECIMEN } from '../core/genome';
import { beastSkin } from '../eras/beastSkin';
import { chimera } from '../eras/chimera';
import { DoubleSide, Mesh, Vector4, type BufferGeometry, type ShaderMaterial } from 'three';
import { noise3, rng } from '../core/math';
import { seaMaterial, usePart } from '../core/materials';
import type { OceanForm } from '../core/forms';
import { Geo, mirror, type Section, type Station, type V3 } from './Geo';
import { AURA, GLOW_SEA, KIT, VEIL, BODY, CLAW, DACTYL, DORSAL, EYE, flap, FLUKE, HEAD, LEG, PEC, spine, STALK, WEB, WET, type SkinDef } from './skinkit';
import { Sculpt } from '../eras/Sculpt';
import { lightFur } from './lod';
import { CEPH_GEO, CEPH_SKIN } from './cephalopods';
import { PLUMAGE, WILD_GEO, WILD_SKIN } from './wild';
import { NEW_GEO, NEW_SKIN, YOUNG_GEO, YOUNG_SKIN, type YoungModel } from '../animals/models';
import { withPapillae } from '../animals/papillae';

// ------------------------------------------------------------------ dolphin
function dolphinGeo() {
  const g = new Sculpt();
  const st: Station[] = [
    [-1.27, 0.012, 0.010, 0.010, -0.066], [-1.25, 0.032, 0.022, 0.024, -0.066], [-1.17, 0.045, 0.030, 0.034, -0.064], [-1.07, 0.055, 0.036, 0.045, -0.058], [-1.00, 0.068, 0.055, 0.056, -0.052],
    [-0.955, 0.094, 0.112, 0.070, -0.046], [-0.89, 0.126, 0.165, 0.094, -0.038], [-0.78, 0.160, 0.198, 0.132, -0.028], [-0.60, 0.196, 0.222, 0.180, -0.012], [-0.38, 0.220, 0.240, 0.220, 0], [-0.12, 0.226, 0.246, 0.236, 0],
    [0.14, 0.210, 0.236, 0.218, 0], [0.38, 0.172, 0.206, 0.178, 0.004], [0.60, 0.124, 0.164, 0.132, 0.010], [0.79, 0.078, 0.122, 0.096, 0.014], [0.94, 0.046, 0.086, 0.070, 0.016], [1.05, 0.032, 0.054, 0.048, 0.016], [1.13, 0.028, 0.030, 0.030, 0.016], [1.18, 0.010, 0.012, 0.012, 0.016],
  ];
  g.loft(st, lightFur() ? 68 : 120, lightFur() ? 34 : 48, [BODY, 0, 0, 0]);
  const pec: Section[] = [[[0.150, -0.105, -0.62], [0.160, -0.115, -0.40], 0.030], [[0.235, -0.165, -0.585], [0.225, -0.160, -0.375], 0.026], [[0.345, -0.235, -0.480], [0.315, -0.215, -0.325], 0.018], [[0.425, -0.290, -0.355], [0.405, -0.275, -0.262], 0.010], [[0.462, -0.316, -0.262], [0.458, -0.313, -0.236], 0.003]];
  g.push(0, [0.05, 0.030, -0.975], [0.09, 0.035, 0.022], [0, -0.012, 0.006]).push(0, [0, 0.13, -0.86], [0.09, 0.06, 0.07], [0, 0.008, -0.006]).push(0, [0.130, -0.004, -0.812], [0.03, 0.030, 0.045], [0.006, 0, 0]).push(0, [0, -0.09, -0.80], [0.09, 0.05, 0.12], [0, 0.008, 0]);
  g.foil(pec, 28, 13, [PEC, 0, 0, 1]).foil(mirror(pec), 28, 13, [PEC, 0, 0, -1]);
  g.foil([[[0, 0.205, -0.13], [0, 0.190, 0.24], 0.030], [[0, 0.300, -0.030], [0, 0.285, 0.205], 0.024], [[0, 0.395, 0.095], [0, 0.380, 0.225], 0.015], [[0, 0.462, 0.205], [0, 0.452, 0.262], 0.008], [[0, 0.486, 0.285], [0, 0.483, 0.298], 0.002]], 28, 13, [DORSAL, 0, 0, 0]);
  const fl: Section[] = [[[0, 0.016, 0.98], [0, 0.016, 1.205], 0.030], [[0.085, 0.016, 1.035], [0.080, 0.016, 1.262], 0.022], [[0.200, 0.016, 1.135], [0.195, 0.016, 1.290], 0.014], [[0.300, 0.016, 1.240], [0.296, 0.016, 1.325], 0.008], [[0.352, 0.016, 1.325], [0.350, 0.016, 1.348], 0.002]];
  g.foil(fl, 28, 13, [FLUKE, 0, 0, 1]).foil(mirror(fl), 28, 13, [FLUKE, 0, 0, -1]);
  for (const s of [-1, 1]) g.blob([s * 0.1425, -0.012, -0.815], [0.0150, 0.0150, 0.0165], 12, 16, [EYE, 0, 0, s]);
  return g.build();
}

// ------------------------------------------------------------------ humpback
function whaleGeo() {
  const g = new Geo();
  const st: Station[] = [
    [-7.55, 0.10, 0.06, 0.10, -0.20], [-7.45, 0.42, 0.18, 0.36, -0.20], [-7.05, 0.86, 0.34, 0.74, -0.16], [-6.3, 1.20, 0.52, 1.14, -0.08], [-5.3, 1.45, 0.80, 1.52, 0], [-4.2, 1.60, 1.12, 1.78, 0], [-2.9, 1.70, 1.38, 1.86, 0], [-1.3, 1.70, 1.50, 1.72, 0],
    [0.4, 1.56, 1.46, 1.46, 0.04], [2.0, 1.26, 1.26, 1.14, 0.10], [3.4, 0.92, 1.00, 0.84, 0.16], [4.7, 0.58, 0.74, 0.60, 0.20], [5.8, 0.34, 0.50, 0.42, 0.20], [6.5, 0.22, 0.28, 0.26, 0.20], [7.0, 0.10, 0.10, 0.10, 0.20],
  ];
  // Pleats are real geometry along the throat; the shader only deepens them.
  g.loft(st, 84, 120, [BODY, 0, 0, 0], (z, a) => { const s = Math.sin(a), throat = Math.max(0, Math.min(1, (-s - 0.12) * 3)) * Math.max(0, Math.min(1, (0.6 - z) / 2.2)) * Math.max(0, Math.min(1, (z + 7.3) * 1.5)); return 1 - throat * 0.028 * (0.5 + 0.5 * Math.cos(a * 60)); });
  const n = 14, pec: Section[] = []; // five-metre flippers, scalloped leading edge
  for (let i = 0; i <= n; i++) { const t = i / n, sweep = -3.55 + 2.9 * t * t + 0.5 * t, ch = (1.18 * (1 - t * 0.62)) * (t > 0.86 ? Math.sqrt(Math.max(0.02, (1 - t) / 0.14)) : 1), x = 1.32 + 4.1 * t - 0.5 * t * t, y = -0.62 - 1.5 * t + 0.35 * t * t; pec.push([[x, y, sweep], [x - 0.16, y - 0.06, sweep + ch], 0.20 * (1 - t * 0.8)]); }
  const scallop = (s: number) => 0.10 * Math.pow(Math.abs(Math.sin(s * 31)), 0.7) * (s > 0.08 ? 1 : 0);
  g.foil(pec, 74, 9, [PEC, 0, 0, 1], scallop).foil(mirror(pec), 74, 9, [PEC, 0, 0, -1], scallop);
  g.foil([[[0, 1.18, 1.35], [0, 0.95, 3.1], 0.22], [[0, 1.46, 1.95], [0, 1.28, 2.75], 0.14], [[0, 1.66, 2.5], [0, 1.58, 2.78], 0.05], [[0, 1.70, 2.74], [0, 1.68, 2.80], 0.01]], 12, 8, [DORSAL, 0, 0, 0]);
  const fl: Section[] = [[[0, 0.2, 6.1], [0, 0.2, 7.12], 0.17], [[0.55, 0.2, 6.35], [0.5, 0.2, 7.55], 0.13], [[1.25, 0.2, 6.75], [1.2, 0.2, 7.72], 0.09], [[1.95, 0.2, 7.20], [1.9, 0.2, 7.82], 0.05], [[2.42, 0.2, 7.72], [2.4, 0.2, 7.98], 0.02], [[2.55, 0.2, 7.98], [2.54, 0.2, 8.04], 0.004]];
  const saw = (s: number) => -0.02 * Math.sin(s * 60); g.foil(fl, 44, 9, [FLUKE, 0, 0, 1], saw).foil(mirror(fl), 44, 9, [FLUKE, 0, 0, -1], saw);
  /* acorn barnacles on the chin, the lip and the tips of the flippers */
  { const R = rng(77); for (let i = 0; i < (lightFur() ? 24 : 80); i++) { const s = R() < 0.5 ? -1 : 1, k = i % 3, z = k ? -7.35 + R() * 0.7 : -4.9 + R() * 0.5, u = (z + 7.55) / 3.2, hw = 0.30 + 1.35 * Math.sqrt(Math.max(0, u)), r = 0.030 + 0.045 * R(), a = k ? -0.5 - R() * 0.8 : -0.25 - R() * 0.3, x = s * Math.cos(a) * hw * 0.92, y = -0.16 + Math.sin(a) * (0.30 + 1.2 * Math.sqrt(Math.max(0, u))) * 0.90; g.blob([x, y, z], [r, r, r], 5, 9, [BODY, 0.02, 3, 0], (px, py, pz) => 1 - 0.35 * Math.max(0, px * s * 0.8 - py * 0.5) ** 6 - 0.0 * pz); } }
  for (const s of [-1, 1]) { g.blob([s * 1.475, -0.34, -4.55], [0.060, 0.085, 0.095], 12, 16, [EYE, 0, 0, s]); for (let i = 0; i < 9; i++) g.blob([s * (0.30 + 0.07 * i), 0.20 + 0.035 * i + (i % 2) * 0.05, -7.0 + i * 0.27], [0.065, 0.05, 0.065], 5, 8, [BODY, 0.05, 0, 0]); }
  for (let i = 0; i < 7; i++) g.blob([0, 0.22 + i * 0.09, -6.95 + i * 0.34], [0.07, 0.055, 0.07], 5, 8, [BODY, 0.05, 0, 0]);
  return g.build();
}

// ------------------------------------------------------------------ manta
function mantaGeo() {
  const g = new Geo(), sec: Section[] = [], n = 26;
  for (let i = 0; i <= n; i++) { const x = (i / n) * 2 - 1, a = Math.abs(x), le = -1.02 + 0.16 * a + 1.36 * Math.pow(a, 2.3), te = 0.92 - 0.95 * Math.pow(a, 0.75) + 0.66 * Math.pow(a, 3), th = 0.27 * Math.pow(1 - a, 1.35) + 0.006; sec.push([[x * 2.5, 0.03 * (1 - a), le], [x * 2.5, 0, Math.max(te, le + 0.02)], th]); }
  g.foil(sec, 72, 16, [PEC, 0, 0, 0]);
  for (const s of [-1, 1]) { g.foil([[[s * 0.40, 0.02, -0.98], [s * 0.36, 0.02, -0.72], 0.05], [[s * 0.44, -0.02, -1.20], [s * 0.34, -0.03, -1.05], 0.035], [[s * 0.40, -0.08, -1.42], [s * 0.31, -0.10, -1.33], 0.02], [[s * 0.34, -0.13, -1.50], [s * 0.31, -0.13, -1.47], 0.005]], 12, 7, [DORSAL, 0, 0, s]); g.blob([s * 0.47, 0.03, -0.86], [0.045, 0.055, 0.07], 8, 10, [EYE, 0, 0, s]); }
  g.tube([[0, 0.05, 0.75], [0, 0.04, 1.3], [0, 0.02, 2.0], [0, 0, 2.9]], [0.05, 0.028, 0.016, 0.004], 8, [FLUKE, 0, 0, 0], 8);
  g.foil([[[0, 0.06, 0.70], [0, 0.06, 0.92], 0.03], [[0, 0.14, 0.82], [0, 0.13, 0.94], 0.015], [[0, 0.17, 0.92], [0, 0.17, 0.95], 0.004]], 7, 6, [BODY, 0, 0, 0]);
  return g.build();
}

// ------------------------------------------------------------------ turtle
/** Middles of the shell's plates in shell space, x mirrored: five down the back, four along each side. */
const SCUTES = [[0, -0.76], [0, -0.40], [0, -0.02], [0, 0.36], [0, 0.72], [0.50, -0.58], [0.60, -0.20], [0.57, 0.19], [0.44, 0.56]];
function turtleGeo() {
  const g = new Sculpt(), light = lightFur(), sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  g.blob([0, 0.02, 0.02], [0.40, 0.21, 0.50], light ? 34 : 60, light ? 52 : 104, [DORSAL, 0, 0, 0]);
  /* a real shell: domed plates with sunk seams, a thin flared rim with a toothed tail end, and a flat belly */
  g.warp(0, (x, y, z) => {
    const qx = x / 0.40, qz = (z - 0.02) / 0.50, r = Math.hypot(qx, qz), up = y > 0.02 ? 1 : 0, taper = 1 - 0.24 * sm(0.0, 1.0, qz) - 0.05 * sm(-0.5, -1, qz); let d1 = 9, d2 = 9; for (const [sx, sz] of SCUTES) { const d = Math.hypot(Math.abs(qx) - sx, qz - sz); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } if (Math.abs(qx) < 0.3) for (const [sx, sz] of SCUTES) if (sx) d2 = Math.min(d2, Math.hypot(-Math.abs(qx) - sx, qz - sz));
    const e = Math.min(d2 - d1, Math.abs(r - 0.85) * 1.6), dome = sm(0, 0.16, e) * 0.013 + 0.008 * (1 - Math.min(1, d1 * 3)), a = Math.atan2(qx, -qz);
    const rim = sm(0.80, 1, r), scal = 1 + 0.028 * rim * (Math.abs(Math.sin(a * 12)) - 0.5) * (0.6 + 0.9 * sm(0.1, 0.9, qz)); let h = y - 0.02;
    if (up) { h = h * (0.98 - 0.10 * qz) + dome * (1 - rim) + 0.012 * Math.exp(-((qx / 0.05) ** 2)) * (1 - r); h += 0.020 * rim; } else h = h * 0.52 + 0.012 * rim;
    return [x * taper * scal * (1 + 0.05 * rim), 0.02 + h - 0.025 * rim, 0.02 + (z - 0.02) * scal * (1 + 0.03 * rim)];
  });
  let at = g.n; g.loft([[-0.812, 0.006, 0.006, 0.006, -0.028], [-0.800, 0.026, 0.026, 0.020, -0.022], [-0.765, 0.052, 0.048, 0.040, -0.012], [-0.710, 0.076, 0.066, 0.058, -0.004], [-0.640, 0.087, 0.074, 0.066, 0], [-0.575, 0.080, 0.066, 0.064, -0.006], [-0.500, 0.074, 0.058, 0.064, -0.020], [-0.40, 0.100, 0.064, 0.076, -0.028], [-0.28, 0.13, 0.05, 0.06, -0.03]], light ? 34 : 64, light ? 22 : 36, [BODY, 0, 0, 0]);
  g.push(at, [0.062, 0.040, -0.712], [0.022, 0.014, 0.034], [0.010, 0.008, 0]).push(at, [0.074, 0.014, -0.716], [0.018, 0.016, 0.020], [-0.010, 0, 0]).push(at, [0.070, -0.022, -0.690], [0.022, 0.014, 0.045], [0.009, 0, 0]).push(at, [0, -0.036, -0.806], [0.022, 0.018, 0.016], [0, -0.016, -0.004]).push(at, [0.012, 0.004, -0.795], [0.006, 0.005, 0.006], [-0.003, 0, 0.005]);
  const f: Section[] = [[[0.10, -0.028, -0.34], [0.16, -0.030, -0.06], 0.075], [[0.26, -0.03, -0.415], [0.30, -0.03, -0.15], 0.062], [[0.42, -0.04, -0.478], [0.43, -0.04, -0.235], 0.043], [[0.56, -0.05, -0.462], [0.54, -0.05, -0.220], 0.030], [[0.72, -0.06, -0.345], [0.655, -0.06, -0.140], 0.020], [[0.85, -0.068, -0.170], [0.785, -0.068, -0.035], 0.012], [[0.925, -0.074, -0.010], [0.895, -0.074, 0.030], 0.005]];
  g.foil(f, light ? 24 : 44, light ? 9 : 14, [PEC, 0, 0, 1]).foil(mirror(f), light ? 24 : 44, light ? 9 : 14, [PEC, 0, 0, -1]);
  const b: Section[] = [[[0.17, -0.036, 0.26], [0.08, -0.036, 0.44], 0.050], [[0.25, -0.045, 0.36], [0.16, -0.045, 0.53], 0.034], [[0.345, -0.05, 0.47], [0.245, -0.05, 0.655], 0.020], [[0.385, -0.05, 0.60], [0.32, -0.05, 0.700], 0.010], [[0.375, -0.05, 0.675], [0.35, -0.05, 0.705], 0.004]];
  g.foil(b, 20, 9, [FLUKE, 0, 0, 1]).foil(mirror(b), 20, 9, [FLUKE, 0, 0, -1]); g.tube([[0, -0.04, 0.40], [0, -0.05, 0.54], [0, -0.05, 0.61]], [0.040, 0.020, 0.004], 9, [BODY, 1, 0, 0], 3);
  for (const s of [-1, 1]) g.blob([s * 0.066, 0.016, -0.715], [0.0165, 0.0165, 0.0165], 12, 16, [EYE, 0, 0, s]);
  return g.build();
}

// ------------------------------------------------------------------ reef fish (also the school, at lower detail)
export function fishGeo(hi: boolean) {
  const g = new Geo(), k = hi ? 1 : 0.5, R = (n: number) => Math.max(3, Math.round(n * k));
  const st: Station[] = hi ? [[-0.155, 0.002, 0.004, 0.004, -0.004], [-0.145, 0.009, 0.012, 0.011, -0.004], [-0.118, 0.017, 0.032, 0.026], [-0.080, 0.023, 0.058, 0.048], [-0.035, 0.025, 0.076, 0.066], [0.015, 0.022, 0.074, 0.066], [0.055, 0.014, 0.048, 0.044], [0.085, 0.007, 0.022, 0.021], [0.105, 0.004, 0.018, 0.018]]
    : [[-0.15, 0.003, 0.004, 0.004], [-0.11, 0.015, 0.022, 0.022], [-0.05, 0.021, 0.036, 0.036], [0.02, 0.018, 0.032, 0.031], [0.08, 0.006, 0.012, 0.012], [0.10, 0.003, 0.010, 0.010]];
  g.loft(st, hi ? 34 : 9, hi ? 20 : 7, [BODY, 0, 0, 0]);
  const t = hi ? 1 : 0.8; g.foil([[[0, -0.052 * t, 0.142], [0, -0.054 * t, 0.158], 0.0015], [[0, -0.028 * t, 0.112], [0, -0.030 * t, 0.142], 0.003], [[0, 0, 0.092], [0, 0, 0.128], 0.005], [[0, 0.028 * t, 0.112], [0, 0.030 * t, 0.142], 0.003], [[0, 0.052 * t, 0.142], [0, 0.054 * t, 0.158], 0.0015]], R(16), R(7), [FLUKE, 0, 0, 0]);
  if (hi) {
    g.foil([[[0, 0.060, -0.06], [0, 0.030, 0.075], 0.006], [[0, 0.084, -0.045], [0, 0.066, 0.082], 0.004], [[0, 0.104, -0.01], [0, 0.092, 0.086], 0.002], [[0, 0.108, 0.05], [0, 0.104, 0.088], 0.001]], 10, 6, [DORSAL, 0, 0, 0]);
    g.foil([[[0, -0.055, -0.01], [0, -0.030, 0.075], 0.006], [[0, -0.080, 0.005], [0, -0.062, 0.080], 0.004], [[0, -0.094, 0.04], [0, -0.088, 0.082], 0.0015]], 9, 6, [DORSAL, 0, 0, 0]);
    for (const s of [-1, 1]) { g.foil([[[s * 0.020, -0.012, -0.068], [s * 0.021, -0.022, -0.050], 0.003], [[s * 0.038, -0.014, -0.045], [s * 0.034, -0.032, -0.028], 0.002], [[s * 0.050, -0.018, -0.020], [s * 0.044, -0.030, -0.012], 0.001]], 8, 5, [PEC, 0, 0, s]); g.blob([s * 0.0155, 0.012, -0.112], [0.0035, 0.0085, 0.0085], 7, 10, [EYE, 0, 0, s]); }
  }
  return g.build();
}

// ------------------------------------------------------------------ crab: articulated in the vertex shader about two stored pivots
function crabGeo() {
  const g = new Geo();
  const bump = (x: number, y: number, z: number) => { const front = Math.max(0, -z); return 1 + (y > 0 ? 0.05 * noise3(x * 5, y * 5, z * 5) + 0.03 * noise3(x * 13, y * 13 + 4, z * 13) : 0) + 0.035 * Math.pow(Math.max(0, Math.cos(Math.atan2(x, -z) * 13)), 3) * (1 - Math.abs(y)) * (0.3 + front) - 0.10 * Math.max(0, z) * Math.abs(x); };
  g.blob([0, 0.004, 0], [0.060, 0.026, 0.044], 34, 60, [BODY, 0, 0, 0], bump, 0.86);
  for (const s of [-1, 1]) {
    g.tube([[s * 0.052, 0.004, 0.004], [s * 0.066, 0.0045, 0.0015], [s * 0.0805, 0.006, -0.002]], [0.0088, 0.0046, 0.0005], 9, [BODY, 0.95, 0, s], 4); // the long point that leads through the water
    for (let i = 0; i < 5; i++) { const a = 0.55 + i * 0.27, x = Math.sin(a) * 0.057 * s, z = -Math.cos(a) * 0.041; g.tube([[x * 0.94, 0.004, z * 0.94], [x * 1.08, 0.006, z * 1.12], [x * 1.16, 0.008, z * 1.24]], [0.0042, 0.0026, 0.0004], 6, [BODY, 0.9, 0, s]); } // carapace teeth
    g.tube([[s * 0.0155, 0.012, -0.038], [s * 0.018, 0.022, -0.046], [s * 0.0195, 0.034, -0.049]], [0.0036, 0.0030, 0.0036], 8, [STALK, 0, 0, s], 3); g.blob([s * 0.0197, 0.0385, -0.0495], [0.0058, 0.0068, 0.0058], 10, 12, [EYE, 0, 0, s]);
    g.tube([[s * 0.006, 0.004, -0.043], [s * 0.012, 0.010, -0.062], [s * 0.022, 0.014, -0.078]], [0.0012, 0.0008, 0.0003], 5, [STALK, 0, 0, s], 3);
    { // the fifth pair of legs: short, flat, and made for swimming
      const hip: V3 = [s * 0.040, -0.002, 0.026], kn: V3 = [s * 0.062, 0.010, 0.046]; g.pivots(hip, kn); g.tube([hip, [s * 0.052, 0.006, 0.037], kn], [0.0066, 0.0074, 0.0056], 10, [WEB, 0, 0, s], 4, 0, 0.4); g.tube([kn, [s * 0.069, 0.011, 0.056], [s * 0.074, 0.010, 0.066]], [0.0058, 0.0062, 0.0050], 10, [WEB, 1, 0, s], 4, 0.4, 0.7);
      const at = g.n; g.blob([0, 0, 0], [0.0125, 0.0019, 0.0195], 14, 20, [WEB, 1, 1, s], (_x, _y, z) => 1 - 0.12 * z); const yaw = s * 0.42, c = Math.cos(yaw), n = Math.sin(yaw); for (let i = at; i < g.n; i++) { const x = g.pos[i * 3], z = g.pos[i * 3 + 2]; g.pos[i * 3] = s * 0.0800 + x * c + z * n; g.pos[i * 3 + 1] += 0.0095; g.pos[i * 3 + 2] = 0.0800 - x * n + z * c; }
    }
    for (let i = 0; i < 3; i++) {
      const fan = [-0.38, 0.02, 0.44][i], len = [0.94, 1.05, 0.98][i], hip: V3 = [s * 0.048, -0.004, -0.016 + i * 0.0150], dx = Math.cos(fan) * s, dz = Math.sin(fan), at = (r: number, y: number): V3 => [hip[0] + dx * r * len, y, hip[2] + dz * r * len];
      const knee = at(0.052, 0.030), ank = at(0.082, 0.002), tip = at(0.098, -0.036), ph = i * Math.PI * 0.66 + (s > 0 ? 0 : Math.PI);
      g.pivots(hip, knee); g.tube([hip, at(0.026, 0.016), knee], [0.0062, 0.0082, 0.0056], 9, [LEG, 0, ph, s], 4, 0, 0.45);
      g.tube([knee, at(0.068, 0.020), ank], [0.0060, 0.0062, 0.0044], 9, [LEG, 1, ph, s * 2], 4, 0.45, 0.8); g.tube([ank, at(0.092, -0.018), tip], [0.0045, 0.0030, 0.0005], 8, [LEG, 1, ph, s * 2], 4, 0.8, 1);
    }
    const sh: V3 = [s * 0.040, 0.002, -0.032], big = s > 0 ? 1.16 : 0.92, el: V3 = [s * 0.070, 0.012, -0.060], wr: V3 = [s * 0.052, 0.006, -0.082], K = (x: number, y: number, z: number): V3 => [wr[0] + s * x * big, wr[1] + y * big, wr[2] + z * big];
    g.pivots(sh, el); g.tube([sh, [s * 0.056, 0.012, -0.044], el], [0.0070, 0.0098, 0.0076], 10, [CLAW, 0, 0, s], 4, 0, 0.3); g.tube([el, [s * 0.066, 0.012, -0.076], wr], [0.0078, 0.0092, 0.0064], 10, [CLAW, 0.4, 0, s], 4, 0.3, 0.5);
    g.blob(K(-0.004, 0.001, -0.020), [0.0135 * big, 0.0155 * big, 0.0225 * big], 14, 18, [CLAW, 0.6, 0, s], (x, y, z) => 1 + 0.06 * noise3(x * 6, y * 6, z * 6), 0.92);
    g.tube([K(0.003, -0.004, -0.032), K(0.004, -0.004, -0.052), K(-0.006, -0.002, -0.070)], [0.0098 * big, 0.0066 * big, 0.0008], 10, [CLAW, 0.8, 0, s], 5, 0.7, 1); // fixed finger
    g.pivots(sh, K(-0.010, 0.004, -0.034)); g.tube([K(-0.010, 0.003, -0.032), K(-0.019, 0.003, -0.050), K(-0.010, 0.001, -0.071)], [0.0084 * big, 0.0058 * big, 0.0008], 10, [DACTYL, 0.8, 0, s], 5, 0.7, 1); g.pivots([0, 0, 0], [0, 0, 0]);
  }
  g.blob([0, -0.008, -0.036], [0.018, 0.010, 0.008], 8, 14, [STALK, 0, 0, 0]);
  return g.build(true);
}

// ------------------------------------------------------------------ skins
const SKIN: Record<Exclude<OceanForm, 'custom'>, SkinDef> = { ...WILD_SKIN, ...CEPH_SKIN, ...NEW_SKIN,
  dolphin: { shadow: 0.55,
    local: `${flap('p.y -= s * s * .10 * sin(uSwim.x + 1.2) * uSwim.y * 4. + s * .05 * uSwim.w * aPart.w; p.z += s * .03 * uSwim.w * aPart.w;')} if (aPart.x > 2.5 && aPart.x < 3.5) { float a = -.62 * uSwim.y * 6. * cos(uSwim.x - 5.1) ; a = clamp(a, -.6, .6); float dz = p.z - 1.05; p.y += -dz * sin(a) * .9; p.y -= abs(p.x) * abs(p.x) * .5 * sin(uSwim.x - 6.) * uSwim.y * 4.; n.z += sin(a) * n.y; } ${spine(-1.27, 2.4, 'y', '3.4', '.62')}`,
    frag: `float z = vO.z, y = vO.y, nz = texture(uNoise, vO.zy * .7).r - .5; float cape = smoothstep(-.02, .07, y - (.085 + .05 * sin(z * 3.2 + .6) - .05 * smoothstep(.0, .9, z)) + nz * .03); float belly = smoothstep(.015, -.06, y + .085 + .045 * sin(z * 2.6 + .4) + .055 * smoothstep(.15, .9, z) + nz * .02);
      vec3 dark = vec3(.095, .150, .190), mid = vec3(.26, .36, .41), pale = vec3(.88, .86, .80); alb = mix(mix(mid, dark, cape), pale, belly);
      if (vPart.x < .5) { float ax = abs(vO.x); float eye = length(vec2(z + .815, (y + .010) * 1.5)); alb = mix(alb, dark * .8, smoothstep(.10, .035, eye) * .9 * step(.05, ax)); float mouth = -.058 - .012 * smoothstep(-1.2, -.92, z) + .03 * smoothstep(-.96, -.86, z); alb = mix(alb, vec3(.03), smoothstep(.0065, .0015, abs(y - mouth)) * smoothstep(-.86, -.90, z)); alb = mix(alb, dark, smoothstep(.034, .012, length(vec2(vO.x, z + .72))) * step(.1, y)); alb *= 1. - .12 * smoothstep(.02, .0, abs(y - .02 - z * .06)) * step(-.7, z); }
      else { alb = mix(mid * .72, dark, .7); if (vPart.x > 2.5) alb = mix(dark, alb, .6); }
      gloss = .62; sss = vPart.x > .5 ? .35 : .08; ao = .78 + .22 * smoothstep(-.3, .1, y); if (vPart.x < 3.5) { /* skin like wet rubber: a grey bridle, faint rakes from other teeth, a skin of moving water */ vec4 f1 = texture(uNoise, vO.zy * 2.3 + vO.x * .7), f2 = texture(uNoise, vO.zy * 11. + vO.x * 5.); float rk = rakes(vO.zy * vec2(1.4, 3.4) + vO.x) * (1. - belly * .5); alb = mix(alb, vec3(.46, .52, .55), rk * .30); alb *= .92 + .10 * f1.r + .05 * f2.g; if (vPart.x < .5) alb = mix(alb, dark * .75, smoothstep(.016, .004, abs(y + .010 - (z + .815) * .20)) * smoothstep(-.80, -.83, z) * smoothstep(-1.02, -.94, z) * .55 * step(.04, abs(vO.x))); N = bumpy(N, .0016 * f1.r + .0004 * f2.g - .0006 * rk, .02); alb = mix(alb, vec3(.70, .56, .52), belly * .16 * f1.g); gloss = .50 + .22 * f2.r; }
      { vec2 q = vec2(vO.z - (-.815), vO.y - (-.012)) / .0155; if (vPart.x > 3.5 && vPart.x < 4.5) { ball(q * .92, vec3(.11, .062, .030), .42, .75, alb, gloss, emis); sss = 0.; } else if (vPart.x < .5 && abs(vO.x) > .05) lids(q, dark * .55, vec3(.012, .014, .018), alb, N, ao); }` },
  whale: { shadow: 2.6,
    local: `${flap('float a = .30 * sin(uSwim.x * .5 + 1.) * uSwim.y * 5. + .12 * uSwim.w * aPart.w; p.y += s * s * 2.0 * a; p.z += s * s * .5 * cos(uSwim.x * .5) * uSwim.y * 4.;')} if (aPart.x > 2.5 && aPart.x < 3.5) { float a = clamp(-3. * uSwim.y * cos(uSwim.x - 4.4), -.5, .5); p.y -= (p.z - 6.3) * a * .8; n.z += a * n.y; } ${spine(-7.5, 15, 'y', '2.7', '.5')}`,
    frag: `float y = vO.y, z = vO.z; vec4 n1 = texture(uNoise, vO.zy * .11 + vO.x * .05), n2 = texture(uNoise, vO.zx * .42); vec3 dark = vec3(.078, .100, .122), pale = vec3(.82, .82, .78);
      float belly = smoothstep(.10, -.65, y + .55 + (n1.r - .5) * 1.1 + .25 * smoothstep(1., 5., z)); alb = mix(dark * (.8 + .7 * n2.r), pale, belly * .88);
      float pl = smoothstep(-.12, -.40, y) * smoothstep(1.4, -1., z) * smoothstep(-7.4, -6.9, z); if (vPart.x < .5) { float gr = .5 + .5 * cos(vUv.x * 376.99); alb *= mix(1., .50 + .50 * smoothstep(.05, .5, gr), pl); ao *= mix(1., .7 + .3 * gr, pl); alb = mix(alb, vec3(.42, .43, .40), smoothstep(.80, .92, n2.g) * .5); float m = -.12 + .10 * smoothstep(-7., -5., z) - .35 * smoothstep(-5.2, -4.4, z); alb = mix(alb, dark * .4, smoothstep(.045, .01, abs(y - m)) * smoothstep(-4.4, -4.8, z)); }
      if (vPart.x > .5 && vPart.x < 1.5) { alb = mix(pale, dark, smoothstep(.35, .75, n1.r * .7 + n2.r * .3 + N.y * .30 - .05)); } if (vPart.x > 2.5 && vPart.x < 3.5) alb = mix(alb, pale, smoothstep(.1, -.4, N.y) * smoothstep(.35, .6, n2.r + .15));
      alb += .10 * smoothstep(.72, .80, texture(uNoise, vO.zy * vec2(.9, .22)).g) * dark * 5.; gloss = .34; sss = .05; N = normalize(N + vec3(n2.b - .5, 0., n2.a - .5) * .35); if (vPart.x < 3.5) { /* a map of a long life: barnacles in clusters, round scars where others were, long rakes, knobbled lips */
        vec2 bp = vPart.x < .5 ? vO.zy * 5.5 + vO.x * 1.7 : vO.xz * 5.5; vec4 bc = cells(bp); float where_ = vPart.x < .5 ? smoothstep(-5.6, -7.0, z) * smoothstep(.35, -.25, y) + .5 * smoothstep(5.2, 6.2, z) : smoothstep(.55, .95, vPart.y); float clump = smoothstep(.50, .66, n1.g * .5 + n2.r * .5 + where_ * .16) * where_, r = length(bc.yz); float shell = smoothstep(.36, .28, r) * step(.35, bc.w) * clump, mouth_ = smoothstep(.13, .08, r), scar = smoothstep(.05, .0, abs(r - .27)) * step(.80, bc.w) * smoothstep(.45, .6, n1.r);
        alb = mix(alb, vec3(.64, .61, .53) * (.75 + .25 * sin(atan(bc.z, bc.y + 1e-5) * 9.)), shell); alb = mix(alb, vec3(.06), shell * mouth_); alb = mix(alb, vec3(.50, .52, .51), scar * .45); float rk = rakes(vO.zy * vec2(.20, .7) + vO.x * .1); alb = mix(alb, vec3(.45, .48, .49), rk * .35);
        N = bumpy(N, .030 * shell * (1. - mouth_ * .7) + .010 * n2.g - .006 * rk, .06); if (vPart.z > 2.5) alb = vec3(.62, .59, .50) * (.6 + .5 * n2.g); gloss = mix(.42 + .16 * n2.r, .10, max(shell, step(2.5, vPart.z))); }
      { vec2 q = vec2(vO.z - (-4.55), vO.y - (-.34)) / .088; if (vPart.x > 3.5 && vPart.x < 4.5) { ball(q * .92, vec3(.075, .050, .034), .45, .8, alb, gloss, emis); sss = 0.; } else if (vPart.x < .5 && abs(vO.x) > 1.2) lids(q, dark * .6, vec3(.012), alb, N, ao); }` },
  manta: { shadow: 1.6,
    local: `{ float a = abs(p.x) / 2.5; float ph = uSwim.x * .8 - a * 1.15; float o = sin(ph) * a * a * 1.05 * (.35 + uSwim.y * 3.); p.y += o + .10 * a * a; float sl = sign(p.x) * .8 * a * (sin(ph) - .5 * a * cos(ph)) * (.35 + uSwim.y * 3.); n.x -= sl * n.y; p.x *= 1. - .10 * a * a * abs(sin(ph)); p.y += uSwim.w * p.x * .06 * a; } if (aPart.x > 2.5) { p.y += .12 * aPart.y * sin(uSwim.x - aPart.y * 3.); p.x += .2 * aPart.y * aPart.y * sin(uSwim.x * .5 - aPart.y * 2.); }`,
    frag: `float a = abs(vO.x) / 2.5; vec4 n1 = texture(uNoise, vO.xz * .16); vec3 back = vec3(.055, .095, .120), pale = vec3(.82, .83, .80); float top = smoothstep(-.12, .12, N.y + (vN.y > 0. ? .0 : -.05)); top = smoothstep(-.02, .03, vO.y - .015 * (1. - a) + (gl_FrontFacing ? 0. : 0.));
      vec2 c = vO.xz * 5.2 + 9.; vec2 id = floor(c), f = fract(c) - .5; float r = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5); vec2 o = vec2(r, fract(r * 57.)) * .5 - .25; float sp = smoothstep(.20 * (.4 + r), .20 * (.4 + r) - .07, length(f - o)) * step(.30, r) * smoothstep(1., .78, a);
      vec3 T = mix(back * (.7 + n1.r), vec3(.78, .84, .82), sp * .92); T = mix(T, pale, smoothstep(.24, .10, abs(length(vec2(abs(vO.x) - .50, (vO.z + .30) * .8)) - .26)) * .50 * smoothstep(-.8, -.4, vO.z) * smoothstep(.2, -.1, vO.z));
      vec3 B = mix(pale, back * 2., smoothstep(.70, 1., a + (n1.r - .5) * .3)); float gl = abs(abs(vO.x) - .22); B *= 1. - .6 * smoothstep(.10, .06, gl) * smoothstep(.6, .75, fract(vO.z * 7.)) * smoothstep(-.6, -.5, vO.z) * smoothstep(.1, .0, vO.z);
      alb = mix(B, T, top); if (vPart.x > 1.5) alb = back * 1.2; gloss = .4; sss = .30 * a; { vec4 m2 = texture(uNoise, vO.xz * 2.9); float rk = rakes(vO.zx * vec2(.8, 1.9)); if (vPart.x < 1.5) { float gx = abs(vO.x), gz = vO.z + .52, slit = 0.; for (int i = 0; i < 5; i++) { float d = abs(gz - float(i) * .115 - (gx - .24) * .30); slit = max(slit, smoothstep(.020, .006, d)); } slit *= smoothstep(.12, .15, gx) * smoothstep(.40, .34, gx) * (1. - top); alb = mix(alb, vec3(.05, .055, .06), slit * .85); alb = mix(alb, vec3(.42, .47, .48), rk * .28 * top); alb = mix(alb, vec3(.16, .18, .19), (1. - top) * smoothstep(.60, .85, m2.r) * .30 * step(.2, vO.z + a)); N = bumpy(N, .0035 * m2.g - .010 * slit, .03); } gloss = .34 + .20 * m2.r; }
      { vec2 q = vec2(vO.z + .86, vO.y - .03) / .060; if (vPart.x > 3.5 && vPart.x < 4.5) { ball(q * .92, vec3(.13, .10, .06), .40, .55, alb, gloss, emis); sss = 0.; } }` },
  turtle: { shadow: 0.62,
    local: `${flap('float ph = uSwim.x * .75; float a = sin(ph) * (.45 + uSwim.y * 3.); float d = abs(p.x) - .24; p.y += d * a * 1.05; p.z += d * (.35 * cos(ph) + .10); p.x -= sign(p.x) * d * .22 * abs(a); n.x -= sign(p.x) * a * n.y;')} if (aPart.x > 2.5 && aPart.x < 3.5) { p.y += aPart.y * .05 * sin(uSwim.x * .75 + aPart.w); p.x += aPart.y * .05 * uSwim.z; } if (p.z < -.45) { p.x += uSwim.z * (p.z + .45) * -.35; p.y += .02 * sin(uSwim.x * .4); }`,
    frag: `vec4 n1 = texture(uNoise, vO.xz * 1.1), n3 = texture(uNoise, vO.xz * 6.3 + vO.y * 4.);
      if (vPart.x > 1.5 && vPart.x < 2.5) { /* shell: nine plates a side, a ring of marginals, growth rings and burnt-sugar rays in each */
        vec2 q = vec2(vO.x / (.40 * (1. - .24 * smoothstep(0., 1., (vO.z - .02) / .50))), (vO.z - .02) / .50); float r = length(q); vec2 m = vec2(0.); float d1 = 9., d2 = 9., id = 0.;
        vec2 S[9] = vec2[9](${SCUTES.map(([x, z]) => `vec2(${x.toFixed(3)}, ${z.toFixed(3)})`).join(', ')}); for (int i = 0; i < 9; i++) { vec2 k = vec2(abs(q.x), q.y) - S[i]; float d = length(k); if (d < d1) { d2 = d1; d1 = d; m = k; id = float(i); } else d2 = min(d2, d); if (i > 4) { k.x = -abs(q.x) - S[i].x; d2 = min(d2, length(k)); } }
        float seam = d2 - d1, marg = smoothstep(.845, .855, r + .012 * n1.b), a = atan(q.x, -q.y), mc = abs(fract(a * 3.8197) - .5); seam = mix(min(seam, (.85 - r) * 1.8), min((r - .85) * 1.8, (.5 - mc) * .40), marg); if (marg > .5) { m = vec2((fract(a * 3.8197) - .5) * .3, r - 1.); id = 20. + floor(a * 3.8197); }
        float ang = atan(m.y, m.x + 1e-5), len = length(m), ray = texture(uNoise, vec2(ang * .42 + id * .37, len * .16 + id * .11)).r, rays = smoothstep(.40, .62, ray + .10 * n3.g), rings = sin(seam * 95. + n1.r * 5.);
        vec3 burnt = vec3(.050, .024, .012), amber = vec3(.205, .088, .026), honey = vec3(.36, .185, .058); alb = mix(burnt, mix(amber, honey, n3.r * .6 + .25 * smoothstep(.30, .02, len)), rays) * (.80 + .35 * n1.r); alb *= .93 + .07 * rings; alb = mix(vec3(.155, .115, .066), alb, smoothstep(.006, .026, seam)); alb = mix(alb, vec3(.10, .12, .055), .42 * smoothstep(.50, .74, n1.g + .15 * n3.r));
        N = bumpy(N, .0022 * smoothstep(0., .07, seam) + .00035 * rings + .0010 * n3.g, .010); float under = smoothstep(.012, -.012, vO.y); alb = mix(alb, vec3(.70, .60, .38) * (.85 + .2 * n1.r), under); gloss = mix(.17 + .14 * n3.r, .12, under); ao = .72 + .28 * smoothstep(0., .05, seam); sss = .05; }
      else { /* skin: dark plates with pale seams on head and flippers, soft wrinkled folds on the neck */
        bool head = vPart.x < .5; float neck = head ? smoothstep(-.60, -.53, vO.z) : 0.; vec4 c = cells(head ? vec2(atan(vO.x, vO.y + .03) * 3.6, vO.z * 36.) : vO.xz * 24.);
        float plate = smoothstep(.03, .17, c.x), up = smoothstep(-.35, .25, vTop); vec3 pale = vec3(.56, .50, .33), olive = mix(vec3(.060, .070, .036), vec3(.115, .100, .050), c.w); vec3 skin = mix(pale * .62, olive, .55 + .45 * n1.r); alb = mix(mix(pale * .85, olive, plate), skin, neck); alb = mix(vec3(.66, .59, .42) * (.88 + .12 * plate), alb, up);
        float fold = sin(vO.z * 210. + 5. * n3.r + 2.5 * sin(vO.x * 26.)); N = bumpy(N, mix(.0016 * plate, .0011 * fold + .0008 * n3.g, neck), .008); alb *= mix(1., .86 + .14 * fold, neck); ao = mix(.8 + .2 * plate, .85, neck); gloss = .20 + .10 * plate * (1. - neck); sss = head ? .08 : .30;
        if (head) { float ax = abs(vO.x), beak = smoothstep(-.755, -.785, vO.z); alb = mix(alb, vec3(.30, .24, .13) * (.7 + .5 * n3.r), beak * .85); gloss = mix(gloss, .42, beak); float ml = -.030 - .012 * smoothstep(-.76, -.80, vO.z) + .016 * smoothstep(-.71, -.66, vO.z), mo = smoothstep(.0050, .0012, abs(vO.y - ml)) * smoothstep(-.652, -.675, vO.z); alb = mix(alb, vec3(.020, .015, .010), mo); alb = mix(alb, vec3(.01), smoothstep(.0042, .0022, length(vec2(ax - .013, vO.z + .797))) * step(-.012, vO.y));
          vec2 q = vec2(vO.z + .715, vO.y - .016) / .0165; if (ax > .035) lids(q, vec3(.12, .11, .065), vec3(.020, .018, .012), alb, N, ao); } }
      if (vPart.x > 3.5 && vPart.x < 4.5) { vec2 q = vec2(vO.z + .715, vO.y - .016) / .0165; ball(q * .95, vec3(.10, .062, .028), .40, 1., alb, gloss, emis); sss = 0.; float lid = smoothstep(.38, .48, q.y + .10 * q.x * q.x); alb = mix(alb, vec3(.10, .092, .052), lid); gloss = mix(gloss, .2, lid); emis *= 1. - lid; }` },
  fish: { shadow: 0.09,
    local: `${flap('p.x += aPart.w * s * .010 * sin(uTime * 14.); p.z += s * .008 * cos(uTime * 14.);')} ${spine(-0.155, 0.31, 'x', '4.2', '.9').replace('uSwim.z', '0.')}`,
    frag: `float z = vO.z, y = vO.y; vec3 gold = vec3(.98, .52, .055), ink = vec3(.018, .022, .035); float sc = texture(uNoise, vO.zy * vec2(9., 14.)).g; alb = mix(gold, vec3(.96, .90, .74), smoothstep(-.005, -.06, y) * .75); alb *= .82 + .3 * sc; float b1 = smoothstep(.013, .009, abs(z + .110 + y * .10)), b2 = smoothstep(.016, .011, abs(z - .055 - y * .25)); float w1 = smoothstep(.022, .017, abs(z + .108 + y * .10)), w2 = smoothstep(.024, .019, abs(z - .055 - y * .25)); alb = mix(alb, vec3(.92, .95, .92), max(w1, w2)); alb = mix(alb, ink, max(b1, b2)); alb = mix(alb, SURF * 1.1, smoothstep(.70, .80, texture(uNoise, vec2(y * 7., z * 1.2)).g) * .55 * step(-.09, z));
      if (vPart.x > .5) { sss = .9; float ray = .75 + .25 * sin(vUv.y * 90.); alb *= ray; if (vPart.x > 2.5) alb = mix(gold, vec3(.95, .92, .8), smoothstep(.6, .95, vUv.x)) * ray; } gloss = .5; if (vPart.x < .5) { vec4 c = scallop(vec2(y * 95., z * 85. + 20.)); float hd = smoothstep(-.085, -.092, z); alb *= mix(.84 + .20 * smoothstep(0., .4, c.z), 1., hd); N = bumpy(N, .0006 * c.x * (1. - hd), .004); alb *= 1. - .5 * smoothstep(.0022, .0006, abs(length(vec2(z + .118, y * .8)) - .034)) * step(-.1, z); vec2 q = vec2(z + .112, y - .012) / .0085; lids(q * 1.05, alb, vec3(.03, .02, .015), alb, N, ao); } if (vPart.x > 3.5 && vPart.x < 4.5) { vec2 q = vec2(z + .112, y - .012) / .0085; ball(q * .9, vec3(.62, .36, .08), .46, 1., alb, gloss, emis); sss = 0.; }` },
  crab: { shadow: 0.11, pivots: true, vfn: 'mat2 R2(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }',
    local: `float swim = uDir.z; if (aPart.x > 9.5) { /* oars: a figure of eight, too fast to follow, or folded up over the back */ float k = swim, ph = uSwim.x * 1.0 + (aPart.w > 0. ? 0. : .5); if (aPart.y > .5) { vec3 q = p - aPivB; q.yz = R2(mix(.50, -.15 + .55 * sin(ph - 1.2), k)) * q.yz; float tw = .75 * cos(ph) * k * aPart.w; q.xy = R2(tw * .7) * q.xy; n.yz = R2(mix(.50, 0., k)) * n.yz; p = q + aPivB; } vec3 q = p - aPivA; q.yz = R2(mix(.18, .30 + .62 * sin(ph), k)) * q.yz; q.xz = R2(aPart.w * k * (.20 + .30 * cos(ph))) * q.xz; p = q + aPivA; }
      if (aPart.x > 4.5 && aPart.x < 5.5) { p.y -= swim * .012 * smoothstep(.4, 1., vUv.y); p.x -= swim * sign(aPart.w) * .022 * smoothstep(.3, 1., vUv.y); p.z += swim * .020 * smoothstep(.3, 1., vUv.y); float ph = uSwim.x * (1. - swim) + uTime * 3. * swim + aPart.z, st = uAct.w * (1. - swim * .75); float lift = max(0., cos(ph)) * st, sw = sin(ph) * st; float sd = sign(aPart.w);
        if (aPart.y > .5 || abs(aPart.w) > 1.5) { vec3 q = p - aPivB; float a = lift * .55 * sd; float c = cos(a), s = sin(a); q.xy = mat2(c, s, -s, c) * q.xy; n.xy = mat2(c, s, -s, c) * n.xy; p = q + aPivB; }
        { vec3 q = p - aPivA; float a = lift * .30 * sd; float c = cos(a), s = sin(a); q.xy = mat2(c, s, -s, c) * q.xy; n.xy = mat2(c, s, -s, c) * n.xy; float b = sw * .34 * sd * uDir.y; c = cos(b); s = sin(b); q.xz = mat2(c, s, -s, c) * q.xz; n.xz = mat2(c, s, -s, c) * n.xz; q.x += sw * .017 * uDir.x; p = q + aPivA; } }
      if (aPart.x > 5.5 && aPart.x < 7.5) { if (aPart.x > 6.5) { vec3 q = p - aPivB; float o = (.34 + .10 * sin(uTime * 1.7 + aPart.w)) + uAct.x * .75 - uAct.y * .75; float a = -o * aPart.w; float c = cos(a), s = sin(a); q.xz = mat2(c, s, -s, c) * q.xz; n.xz = mat2(c, s, -s, c) * n.xz; p = q + aPivB; }
        vec3 q = p - aPivA; float a = .10 * sin(uTime * 1.3 + aPart.w * 1.5) + uAct.x * .55; float c = cos(a), s = sin(a); q.yz = mat2(c, -s, s, c) * q.yz; n.yz = mat2(c, -s, s, c) * n.yz; p = q + aPivA; }
      if (aPart.x > 7.5 || (aPart.x > 3.5 && aPart.x < 4.5)) { float k = max(0., p.y - .012); p.x += k * .22 * sin(uTime * .9 + aPart.w); p.z += k * .22 * sin(uTime * 1.3); }
      p.y += .0022 * sin(uTime * 2.1) + .003 * uAct.w * abs(sin(uSwim.x * 2.));`,
    frag: `vec4 n1 = texture(uNoise, vO.xz * 7.), n2 = texture(uNoise, vO.xz * 24. + vO.y * 20.); vec3 olive = vec3(.105, .165, .095), teal = vec3(.050, .165, .185), azure = vec3(.030, .200, .560), sky = vec3(.200, .480, .760), coral = vec3(.860, .190, .070), cream = vec3(.90, .88, .78); alb = mix(olive, teal, clamp(n1.r * 1.5 - .3, 0., 1.)); alb = mix(alb, cream * .55, smoothstep(.66, .82, n2.g) * .22);
      if (vPart.x < .5) { float tipd = smoothstep(.050, .074, abs(vO.x)); alb = mix(alb, olive * .45, smoothstep(.55, .70, n1.g) * .55 * smoothstep(0., .02, vO.y)); alb = mix(alb, azure, tipd * .55); alb = mix(alb, coral, smoothstep(.074, .080, abs(vO.x)) * .8); alb = mix(alb, cream, smoothstep(.004, -.012, vO.y)); N = normalize(N + (vec3(n2.b, .5, n2.a) - .5) * .8 + (vec3(n1.b, .5, n1.a) - .5) * .5); }
      else if (vPart.x < 5.5 && vPart.x > 4.5) { alb = mix(azure, sky, smoothstep(.25, .75, n1.r + .2 * n2.g)); alb = mix(alb, coral, smoothstep(.88, .98, vUv.y) * .85); alb = mix(alb, cream, smoothstep(-.1, -.6, vTop) * .35); }
      else if (vPart.x > 9.5) { alb = mix(azure, sky, vPart.z > .5 ? smoothstep(.2, .8, n1.g) : .35); if (vPart.z > .5) { float fr = length((vO - vec3(sign(vO.x) * .080, .0095, .080)).xz) / .0195; alb = mix(alb, coral, smoothstep(.72, .98, fr) * .75); alb *= .85 + .15 * sin(fr * 40.); sss = .5; } }
      else if (vPart.x < 7.5 && vPart.x > 5.5) { alb = mix(azure, sky, smoothstep(.35, .75, n1.g)); alb = mix(alb, cream, smoothstep(-.15, -.7, vTop) * .8); alb = mix(alb, coral, smoothstep(.80, .93, vUv.y) * step(.69, vUv.y)); N = normalize(N + (vec3(n2.b, .5, n2.a) - .5) * .7); }
      { /* chitin: pits and grains, a waxy shine, pale joints touched with red */ vec4 k = cells(vPart.x < .5 ? vO.xz * 420. : vec2(vUv.x * 9., vUv.y * 30.)); float grain = smoothstep(.45, .12, length(k.yz)) * (.4 + .6 * k.w); alb = mix(alb, cream, grain * step(.80, k.w) * .28); alb *= .84 + .20 * grain; float mid_ = vPart.x < .5 ? smoothstep(.0035, .0008, abs(abs(vO.x) - .017 - .10 * abs(vO.z + .006))) * step(.012, vO.y) : 0.; alb *= 1. - .45 * mid_; N = bumpy(N, .00042 * grain - .0009 * mid_, .0024);
        if (vPart.x > 4.5 && vPart.x < 5.5) { float j = min(abs(vUv.y - .45), abs(vUv.y - .80)); alb = mix(alb, cream * .8, smoothstep(.040, .022, j)); alb = mix(alb, coral * .8, smoothstep(.018, .006, j)); ao *= 1. - .4 * smoothstep(.05, .0, j); } gloss = .36 + .22 * n2.r; }
      sss = .12; ao *= .55 + .45 * smoothstep(-.03, .02, vO.y); if (vPart.x > 3.5 && vPart.x < 4.5) { alb = vec3(.022, .014, .012); gloss = .8; sss = 0.; vec2 q = vec2(vUv.x * 60., vUv.y * 30.); alb *= .7 + .6 * smoothstep(.5, .2, length(fract(q) - .5)); emis += vec3(1., .97, .92) * smoothstep(.55, .95, dot(N, normalize(vec3(.1, .8, .0) + V))) * smoothstep(.90, .97, dot(N, normalize(V + vec3(.2, .7, .1)))) * .6; } emis += SOLAR * uAct.y * .35 * step(5.5, vPart.x) * step(vPart.x, 7.5);` },
};

/** Everything there is a body for: the forms, and the young that some of them start out as. */
export type ModelId = Exclude<OceanForm, 'custom'> | YoungModel;
/** The same body as a grown one, seen a few weeks, or a few years, earlier. */
const tint = (s: SkinDef, frag: string): SkinDef => ({ ...s, frag: `${s.frag} ${frag}` });
const YOUNG: Record<YoungModel, SkinDef> = { ...YOUNG_SKIN,
  hatchling: tint(SKIN.turtle, 'if (vPart.x < 3.5) { float hem = smoothstep(.80, .97, length(vec2(vO.x / .40, (vO.z - .02) / .50))); vec3 slate = vec3(.050, .055, .066) * (.7 + .7 * n1.r); alb = vPart.x > 1.5 && vPart.x < 2.5 ? mix(slate, vec3(.62, .60, .52), hem * .8) : mix(slate * 1.2, vec3(.80, .78, .70), smoothstep(.55, .0, abs(vTop)) * .5); }'),
  'young-turtle': tint(SKIN.turtle, 'if (vPart.x > 1.5 && vPart.x < 2.5) alb = mix(alb, alb * vec3(.9, 1.45, 1.1) + vec3(.02, .03, .01), .7); else if (vPart.x < 3.5) alb = mix(alb, vec3(.72, .70, .60), .22);'),
  'young-crab': tint(SKIN.crab, 'if (vPart.x < 3.5 || vPart.x > 4.5) { alb = mix(alb, vec3(.62, .60, .44) * (.7 + .5 * n1.r), .62); sss = .5; }'),
};
const cache = new Map<ModelId, BufferGeometry>();
const BUILD: Record<Exclude<ModelId, 'hatchling' | 'young-turtle' | 'young-crab'>, () => BufferGeometry> = { ...WILD_GEO, ...CEPH_GEO, ...NEW_GEO, ...YOUNG_GEO, octopus: () => withPapillae(CEPH_GEO.octopus()), dolphin: dolphinGeo, whale: whaleGeo, manta: mantaGeo, turtle: turtleGeo, fish: () => fishGeo(true), crab: crabGeo };
const SAME: Partial<Record<ModelId, 'turtle' | 'crab'>> = { hatchling: 'turtle', 'young-turtle': 'turtle', 'young-crab': 'crab' };
const isYoung = (id: ModelId): id is YoungModel => id in YOUNG;
const geometry = (id: ModelId): BufferGeometry => { const k = SAME[id] ?? id; let g = cache.get(k); if (!g) cache.set(k, (g = BUILD[k as keyof typeof BUILD]())); return g; };
export interface Skin { mesh: Mesh<BufferGeometry, ShaderMaterial>; swim: Vector4; act: Vector4; dir: Vector4; /** Camouflage and mastery sheen, 0..1 each. */ veil: Vector4; shadow: number; /** An octopus's colours: first colour and how far it is worn, second colour and how high the bumps stand, the share of each pattern, and light. */ readonly camo: Vector4[]; /** The clothes this body has worn, by age. */ readonly worn: Map<string, ShaderMaterial> }

function coat(id: ModelId, k: Pick<Skin, 'swim' | 'act' | 'dir' | 'veil' | 'camo'>) {
  const s = isYoung(id) ? YOUNG[id] : SKIN[id], octo = id === 'octopus'; const m = usePart(seaMaterial({ coat: true, side: s.doubleSide ? DoubleSide : undefined, uniforms: { uSwim: { value: k.swim }, uAct: { value: k.act }, uDir: { value: k.dir }, uVeil: { value: k.veil }, uPal: PLUMAGE.uPal, uTail: PLUMAGE.uTail, ...(octo ? { uCamo: { value: k.camo } } : {}) }, vhead: `${HEAD} uniform vec4 uDir; varying float vBend; uniform float uTail; varying float vTop; ${octo ? 'uniform vec4 uCamo[4];' : ''} ${s.pivots || octo ? 'attribute vec3 aPivA, aPivB;' : ''} ${s.vfn ?? ''}`, fhead: VEIL + `uniform vec4 uSwim, uDir; varying float vBend; uniform vec4 uAct; uniform vec3 uPal[7]; uniform float uTail; varying float vTop; ${octo ? 'uniform vec4 uCamo[4];' : ''}` + KIT, local: `vTop = normal.y; vBend = 0.; ${s.local}`, frag: `${s.frag} ${SAME[id] === 'crab' || id === 'crab' || id in CEPH_SKIN ? '' : WET} ${AURA} ${GLOW_SEA}`, transparent: s.clear })); if (s.clear) m.depthWrite = true; return m;
}
/** Change into the body of another age. The mesh stays, so whatever is attached to it does too. */
export function dress(k: Skin, id: ModelId) { let m = k.worn.get(id); if (!m) k.worn.set(id, (m = coat(id, k))); k.mesh.material = m; k.mesh.geometry = geometry(id); k.shadow = (isYoung(id) ? YOUNG[id] : SKIN[id]).shadow; }

export function makeSkin(form: OceanForm): Skin {
  if (form === 'custom') { const M = chimera(SPECIMEN.genome); return { ...beastSkin(M.geo, M.bones, M.unit, M.look, 'sea'), camo: [], worn: new Map() }; }
  const camo = [0, 1, 2, 3].map(() => new Vector4(0, 0, 0, 0)), k = { swim: new Vector4(0, 0.1, 0, 0), act: new Vector4(0, 0, 0, 0), dir: new Vector4(1, 0, 0, 0), veil: new Vector4(0, 0, 0, 0) /* a bare Vector4 has w = 1, which is an aura at full strength */, camo }, m = coat(form, k);
  const mesh = new Mesh(geometry(form), m); mesh.frustumCulled = false; mesh.rotation.order = 'YXZ'; return { mesh, ...k, shadow: SKIN[form].shadow, worn: new Map([[form as string, m]]) };
}
