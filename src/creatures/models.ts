import { Mesh, Vector4, type BufferGeometry, type ShaderMaterial } from 'three';
import { noise3 } from '../core/math';
import { seaMaterial, usePart } from '../core/materials';
import type { OceanForm } from '../core/forms';
import { Geo, mirror, type Section, type Station, type V3 } from './Geo';

/** Part ids shared by geometry and shaders. */
const BODY = 0, PEC = 1, DORSAL = 2, FLUKE = 3, EYE = 4, LEG = 5, CLAW = 6, DACTYL = 7, STALK = 8;

// ------------------------------------------------------------------ dolphin
function dolphinGeo() {
  const g = new Geo();
  const st: Station[] = [
    [-1.27, 0.012, 0.010, 0.010, -0.066], [-1.25, 0.032, 0.022, 0.024, -0.066], [-1.17, 0.045, 0.030, 0.034, -0.064], [-1.07, 0.055, 0.036, 0.045, -0.058], [-1.00, 0.068, 0.055, 0.056, -0.052],
    [-0.955, 0.094, 0.112, 0.070, -0.046], [-0.89, 0.126, 0.165, 0.094, -0.038], [-0.78, 0.160, 0.198, 0.132, -0.028], [-0.60, 0.196, 0.222, 0.180, -0.012], [-0.38, 0.220, 0.240, 0.220, 0], [-0.12, 0.226, 0.246, 0.236, 0],
    [0.14, 0.210, 0.236, 0.218, 0], [0.38, 0.172, 0.206, 0.178, 0.004], [0.60, 0.124, 0.164, 0.132, 0.010], [0.79, 0.078, 0.122, 0.096, 0.014], [0.94, 0.046, 0.086, 0.070, 0.016], [1.05, 0.032, 0.054, 0.048, 0.016], [1.13, 0.028, 0.030, 0.030, 0.016], [1.18, 0.010, 0.012, 0.012, 0.016],
  ];
  g.loft(st, 68, 34, [BODY, 0, 0, 0]);
  const pec: Section[] = [[[0.150, -0.105, -0.62], [0.160, -0.115, -0.40], 0.030], [[0.235, -0.165, -0.585], [0.225, -0.160, -0.375], 0.026], [[0.345, -0.235, -0.480], [0.315, -0.215, -0.325], 0.018], [[0.425, -0.290, -0.355], [0.405, -0.275, -0.262], 0.010], [[0.462, -0.316, -0.262], [0.458, -0.313, -0.236], 0.003]];
  g.foil(pec, 16, 9, [PEC, 0, 0, 1]).foil(mirror(pec), 16, 9, [PEC, 0, 0, -1]);
  g.foil([[[0, 0.205, -0.13], [0, 0.190, 0.24], 0.030], [[0, 0.300, -0.030], [0, 0.285, 0.205], 0.024], [[0, 0.395, 0.095], [0, 0.380, 0.225], 0.015], [[0, 0.462, 0.205], [0, 0.452, 0.262], 0.008], [[0, 0.486, 0.285], [0, 0.483, 0.298], 0.002]], 16, 9, [DORSAL, 0, 0, 0]);
  const fl: Section[] = [[[0, 0.016, 0.98], [0, 0.016, 1.205], 0.030], [[0.085, 0.016, 1.035], [0.080, 0.016, 1.262], 0.022], [[0.200, 0.016, 1.135], [0.195, 0.016, 1.290], 0.014], [[0.300, 0.016, 1.240], [0.296, 0.016, 1.325], 0.008], [[0.352, 0.016, 1.325], [0.350, 0.016, 1.348], 0.002]];
  g.foil(fl, 16, 9, [FLUKE, 0, 0, 1]).foil(mirror(fl), 16, 9, [FLUKE, 0, 0, -1]);
  for (const s of [-1, 1]) g.blob([s * 0.146, -0.012, -0.815], [0.012, 0.018, 0.021], 8, 10, [EYE, 0, 0, s]);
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
  for (const s of [-1, 1]) { g.blob([s * 1.44, -0.34, -4.55], [0.055, 0.085, 0.11], 8, 10, [EYE, 0, 0, s]); for (let i = 0; i < 9; i++) g.blob([s * (0.30 + 0.07 * i), 0.20 + 0.035 * i + (i % 2) * 0.05, -7.0 + i * 0.27], [0.065, 0.05, 0.065], 5, 8, [BODY, 0.05, 0, 0]); }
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
function turtleGeo() {
  const g = new Geo();
  g.blob([0, 0.02, 0.02], [0.40, 0.21, 0.50], 26, 40, [DORSAL, 0, 0, 0], (x, y, z) => (y < 0 ? 0.985 : 1 + 0.03 * Math.pow(Math.max(0, 1 - Math.abs(x) * 6), 2)) * (1 - 0.10 * Math.max(0, z)) * (y < 0 ? 1 : 1) * (1 + 0.012 * Math.cos(Math.atan2(x, z) * 22) * (1 - Math.abs(y))), 1);
  g.loft([[-0.80, 0.02, 0.02, 0.02, -0.01], [-0.78, 0.055, 0.050, 0.045, -0.01], [-0.70, 0.085, 0.080, 0.065, 0], [-0.61, 0.088, 0.082, 0.075, 0], [-0.52, 0.075, 0.068, 0.070, -0.02], [-0.40, 0.10, 0.07, 0.08, -0.03], [-0.28, 0.12, 0.05, 0.06, -0.03]], 26, 20, [BODY, 0, 0, 0]);
  const f: Section[] = [[[0.24, -0.03, -0.38], [0.30, -0.03, -0.16], 0.045], [[0.42, -0.04, -0.47], [0.44, -0.04, -0.25], 0.036], [[0.60, -0.05, -0.43], [0.56, -0.05, -0.22], 0.026], [[0.78, -0.06, -0.27], [0.70, -0.06, -0.09], 0.016], [[0.90, -0.07, -0.05], [0.85, -0.07, 0.02], 0.005]];
  g.foil(f, 20, 8, [PEC, 0, 0, 1]).foil(mirror(f), 20, 8, [PEC, 0, 0, -1]);
  const b: Section[] = [[[0.20, -0.04, 0.34], [0.14, -0.04, 0.46], 0.03], [[0.30, -0.05, 0.42], [0.22, -0.05, 0.58], 0.022], [[0.36, -0.05, 0.55], [0.28, -0.05, 0.66], 0.012], [[0.37, -0.05, 0.64], [0.34, -0.05, 0.68], 0.004]];
  g.foil(b, 12, 7, [FLUKE, 0, 0, 1]).foil(mirror(b), 12, 7, [FLUKE, 0, 0, -1]); g.tube([[0, -0.04, 0.46], [0, -0.05, 0.56], [0, -0.05, 0.62]], [0.03, 0.018, 0.004], 7, [BODY, 1, 0, 0]);
  for (const s of [-1, 1]) g.blob([s * 0.078, 0.018, -0.70], [0.014, 0.019, 0.019], 7, 9, [EYE, 0, 0, s]);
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
    for (let i = 0; i < 5; i++) { const a = 0.55 + i * 0.27, x = Math.sin(a) * 0.057 * s, z = -Math.cos(a) * 0.041; g.tube([[x * 0.94, 0.004, z * 0.94], [x * 1.08, 0.006, z * 1.12], [x * 1.16, 0.008, z * 1.24]], [0.0042, 0.0026, 0.0004], 6, [BODY, 0.9, 0, s]); } // carapace teeth
    g.tube([[s * 0.0155, 0.012, -0.038], [s * 0.018, 0.022, -0.046], [s * 0.0195, 0.034, -0.049]], [0.0036, 0.0030, 0.0036], 8, [STALK, 0, 0, s], 3); g.blob([s * 0.0197, 0.0385, -0.0495], [0.0058, 0.0068, 0.0058], 10, 12, [EYE, 0, 0, s]);
    g.tube([[s * 0.006, 0.004, -0.043], [s * 0.012, 0.010, -0.062], [s * 0.022, 0.014, -0.078]], [0.0012, 0.0008, 0.0003], 5, [STALK, 0, 0, s], 3);
    for (let i = 0; i < 4; i++) {
      const fan = [-0.42, -0.06, 0.32, 0.72][i], len = [0.92, 1.05, 1.02, 0.86][i], hip: V3 = [s * 0.048, -0.004, -0.018 + i * 0.0145], dx = Math.cos(fan) * s, dz = Math.sin(fan), at = (r: number, y: number): V3 => [hip[0] + dx * r * len, y, hip[2] + dz * r * len];
      const knee = at(0.052, 0.030), ank = at(0.082, 0.002), tip = at(0.098, -0.036), ph = i * Math.PI * 0.5 + (s > 0 ? 0 : Math.PI);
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
/** Spine wave: amplitude grows tailward, normals follow the slope. AX = axis of the beat. */
const spine = (z0: number, L: number, ax: 'x' | 'y', k: string, amp: string) => `
  { float s = clamp((p.z - ${z0.toFixed(3)}) / ${L.toFixed(3)}, 0., 1.15), A = uSwim.y * ${amp} * ${L.toFixed(3)}, ph = uSwim.x - s * ${k}; float g = .05 + .95 * pow(s, 2.1); float o = A * g * sin(ph) , sl = A * (2. * pow(s, 1.1) * sin(ph) - g * ${k} * cos(ph)) / ${L.toFixed(3)};
    p.${ax} += o; n.z -= sl * n.${ax}; float tb = uSwim.z * s * s * ${(L * 0.16).toFixed(3)}; p.x += tb; n.z -= uSwim.z * s * .32 * n.x; }`;
const HEAD = `uniform vec4 uSwim; uniform vec4 uAct;`; // x phase, y amplitude, z turn flex, w bank ; uAct: x ability 0..1, y extra, z energised, w stride
const flap = (up: string) => `if (aPart.x > .5 && aPart.x < 1.5) { float s = aPart.y; ${up} }`;
const AURA = `emis += mix(BIO, SOLAR, .5 + .5 * sin(vW.y * 9. + uTime * 3.)) * uAct.z * (.10 + 1.1 * pow(1. - max(dot(N, V), 0.), 2.6));`;
const EYES = `if (vPart.x > 3.5 && vPart.x < 4.5) { alb = vec3(.012, .010, .012); gloss = 2.2; sss = 0.; }`;
const SKIN: Record<OceanForm, { local: string; frag: string; shadow: number }> = {
  dolphin: { shadow: 0.55,
    local: `${flap('p.y -= s * s * .10 * sin(uSwim.x + 1.2) * uSwim.y * 4. + s * .05 * uSwim.w * aPart.w; p.z += s * .03 * uSwim.w * aPart.w;')} if (aPart.x > 2.5 && aPart.x < 3.5) { float a = -.62 * uSwim.y * 6. * cos(uSwim.x - 5.1) ; a = clamp(a, -.6, .6); float dz = p.z - 1.05; p.y += -dz * sin(a) * .9; p.y -= abs(p.x) * abs(p.x) * .5 * sin(uSwim.x - 6.) * uSwim.y * 4.; n.z += sin(a) * n.y; } ${spine(-1.27, 2.4, 'y', '3.4', '.62')}`,
    frag: `float z = vO.z, y = vO.y, nz = texture(uNoise, vO.zy * .7).r - .5; float cape = smoothstep(-.02, .07, y - (.085 + .05 * sin(z * 3.2 + .6) - .05 * smoothstep(.0, .9, z)) + nz * .03); float belly = smoothstep(.015, -.06, y + .085 + .045 * sin(z * 2.6 + .4) + .055 * smoothstep(.15, .9, z) + nz * .02);
      vec3 dark = vec3(.095, .150, .190), mid = vec3(.26, .36, .41), pale = vec3(.88, .86, .80); alb = mix(mix(mid, dark, cape), pale, belly);
      if (vPart.x < .5) { float ax = abs(vO.x); float eye = length(vec2(z + .815, (y + .010) * 1.5)); alb = mix(alb, dark * .8, smoothstep(.10, .035, eye) * .9 * step(.05, ax)); float mouth = -.058 - .012 * smoothstep(-1.2, -.92, z) + .03 * smoothstep(-.96, -.86, z); alb = mix(alb, vec3(.03), smoothstep(.0065, .0015, abs(y - mouth)) * smoothstep(-.86, -.90, z)); alb = mix(alb, dark, smoothstep(.034, .012, length(vec2(vO.x, z + .72))) * step(.1, y)); alb *= 1. - .12 * smoothstep(.02, .0, abs(y - .02 - z * .06)) * step(-.7, z); }
      else { alb = mix(mid * .72, dark, .7); if (vPart.x > 2.5) alb = mix(dark, alb, .6); }
      gloss = .62; sss = vPart.x > .5 ? .35 : .08; ao = .78 + .22 * smoothstep(-.3, .1, y); ${EYES}` },
  whale: { shadow: 2.6,
    local: `${flap('float a = .30 * sin(uSwim.x * .5 + 1.) * uSwim.y * 5. + .12 * uSwim.w * aPart.w; p.y += s * s * 2.0 * a; p.z += s * s * .5 * cos(uSwim.x * .5) * uSwim.y * 4.;')} if (aPart.x > 2.5 && aPart.x < 3.5) { float a = clamp(-3. * uSwim.y * cos(uSwim.x - 4.4), -.5, .5); p.y -= (p.z - 6.3) * a * .8; n.z += a * n.y; } ${spine(-7.5, 15, 'y', '2.7', '.5')}`,
    frag: `float y = vO.y, z = vO.z; vec4 n1 = texture(uNoise, vO.zy * .11 + vO.x * .05), n2 = texture(uNoise, vO.zx * .42); vec3 dark = vec3(.078, .100, .122), pale = vec3(.82, .82, .78);
      float belly = smoothstep(.10, -.65, y + .55 + (n1.r - .5) * 1.1 + .25 * smoothstep(1., 5., z)); alb = mix(dark * (.8 + .7 * n2.r), pale, belly * .88);
      float pl = smoothstep(-.12, -.40, y) * smoothstep(1.4, -1., z) * smoothstep(-7.4, -6.9, z); if (vPart.x < .5) { float gr = .5 + .5 * cos(vUv.x * 376.99); alb *= mix(1., .50 + .50 * smoothstep(.05, .5, gr), pl); ao *= mix(1., .7 + .3 * gr, pl); alb = mix(alb, vec3(.42, .43, .40), smoothstep(.80, .92, n2.g) * .5); float m = -.12 + .10 * smoothstep(-7., -5., z) - .35 * smoothstep(-5.2, -4.4, z); alb = mix(alb, dark * .4, smoothstep(.045, .01, abs(y - m)) * smoothstep(-4.4, -4.8, z)); }
      if (vPart.x > .5 && vPart.x < 1.5) { alb = mix(pale, dark, smoothstep(.35, .75, n1.r * .7 + n2.r * .3 + N.y * .30 - .05)); } if (vPart.x > 2.5 && vPart.x < 3.5) alb = mix(alb, pale, smoothstep(.1, -.4, N.y) * smoothstep(.35, .6, n2.r + .15));
      alb += .10 * smoothstep(.72, .80, texture(uNoise, vO.zy * vec2(.9, .22)).g) * dark * 5.; gloss = .34; sss = .05; N = normalize(N + vec3(n2.b - .5, 0., n2.a - .5) * .35); ${EYES}` },
  manta: { shadow: 1.6,
    local: `{ float a = abs(p.x) / 2.5; float ph = uSwim.x * .8 - a * 1.15; float o = sin(ph) * a * a * 1.05 * (.35 + uSwim.y * 3.); p.y += o + .10 * a * a; float sl = sign(p.x) * .8 * a * (sin(ph) - .5 * a * cos(ph)) * (.35 + uSwim.y * 3.); n.x -= sl * n.y; p.x *= 1. - .10 * a * a * abs(sin(ph)); p.y += uSwim.w * p.x * .06 * a; } if (aPart.x > 2.5) { p.y += .12 * aPart.y * sin(uSwim.x - aPart.y * 3.); p.x += .2 * aPart.y * aPart.y * sin(uSwim.x * .5 - aPart.y * 2.); }`,
    frag: `float a = abs(vO.x) / 2.5; vec4 n1 = texture(uNoise, vO.xz * .16); vec3 back = vec3(.055, .095, .120), pale = vec3(.82, .83, .80); float top = smoothstep(-.12, .12, N.y + (vN.y > 0. ? .0 : -.05)); top = smoothstep(-.02, .03, vO.y - .015 * (1. - a) + (gl_FrontFacing ? 0. : 0.));
      vec2 c = vO.xz * 5.2 + 9.; vec2 id = floor(c), f = fract(c) - .5; float r = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5); vec2 o = vec2(r, fract(r * 57.)) * .5 - .25; float sp = smoothstep(.20 * (.4 + r), .20 * (.4 + r) - .07, length(f - o)) * step(.30, r) * smoothstep(1., .78, a);
      vec3 T = mix(back * (.7 + n1.r), vec3(.78, .84, .82), sp * .92); T = mix(T, pale, smoothstep(.24, .10, abs(length(vec2(abs(vO.x) - .50, (vO.z + .30) * .8)) - .26)) * .50 * smoothstep(-.8, -.4, vO.z) * smoothstep(.2, -.1, vO.z));
      vec3 B = mix(pale, back * 2., smoothstep(.70, 1., a + (n1.r - .5) * .3)); float gl = abs(abs(vO.x) - .22); B *= 1. - .6 * smoothstep(.10, .06, gl) * smoothstep(.6, .75, fract(vO.z * 7.)) * smoothstep(-.6, -.5, vO.z) * smoothstep(.1, .0, vO.z);
      alb = mix(B, T, top); if (vPart.x > 1.5) alb = back * 1.2; gloss = .4; sss = .30 * a; ${EYES}` },
  turtle: { shadow: 0.62,
    local: `${flap('float ph = uSwim.x * .75; float a = sin(ph) * (.45 + uSwim.y * 3.); float d = abs(p.x) - .24; p.y += d * a * 1.05; p.z += d * (.35 * cos(ph) + .10); p.x -= sign(p.x) * d * .22 * abs(a); n.x -= sign(p.x) * a * n.y;')} if (aPart.x > 2.5 && aPart.x < 3.5) { p.y += aPart.y * .05 * sin(uSwim.x * .75 + aPart.w); p.x += aPart.y * .05 * uSwim.z; } if (p.z < -.45) { p.x += uSwim.z * (p.z + .45) * -.35; p.y += .02 * sin(uSwim.x * .4); }`,
    frag: `vec4 n1 = texture(uNoise, vO.xz * 1.1); if (vPart.x > 1.5 && vPart.x < 2.5) { vec2 q = vec2(vO.x / .40, vO.z / .50); float row = abs(q.x) < .36 ? 0. : 1.; vec2 c = row < .5 ? vec2(q.x / .72, q.y * 2.4) : vec2((abs(q.x) - .36) / .50 - .5, q.y * 2.0 + .5); float e = row < .5 ? .36 - abs(q.x) - .10 * abs(fract(c.y) - .5) : abs(q.x) - .36 + .10 * abs(fract(q.y * 2.4) - .5); float l = min(abs(fract(c.y) - .5) < .5 ? .5 - abs(fract(c.y) - .5) : 0., e * 2.2); l = min(l, (.90 - length(q)) * 3.); float line = smoothstep(.018, .055, abs(l)); vec2 fc = vec2(c.x, fract(c.y) - .5); float ray = texture(uNoise, vec2(atan(fc.y, fc.x) * .8, length(fc) * .25)).r;
        alb = mix(vec3(.090, .040, .014), vec3(.52, .26, .075), smoothstep(.38, .70, ray)) * (.75 + .5 * n1.r); alb = mix(vec3(.62, .47, .26), alb, line); alb = mix(vec3(.80, .70, .48), alb, smoothstep(-.03, .015, vO.y)); gloss = .42; ao = .75 + .25 * smoothstep(-.1, .1, vO.y); }
      else { vec2 c = vO.xz * (vPart.x < .5 ? 34. : 26.) + n1.ba * 1.5; vec2 id = floor(c); float m = 9.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(i, j); vec2 k = o + fract(sin(vec2(dot(id + o, vec2(127.1, 311.7)), dot(id + o, vec2(269.5, 183.3)))) * 43758.5) - fract(c); m = min(m, dot(k, k)); } float cell = smoothstep(.50, .22, sqrt(m)); alb = mix(vec3(.66, .58, .38), vec3(.155, .165, .070), cell); alb = mix(alb, vec3(.78, .72, .52), smoothstep(.0, -.5, N.y) * .8); gloss = .22; sss = .3; } ${EYES}` },
  fish: { shadow: 0.09,
    local: `${flap('p.x += aPart.w * s * .010 * sin(uTime * 14.); p.z += s * .008 * cos(uTime * 14.);')} ${spine(-0.155, 0.31, 'x', '4.2', '.9').replace('uSwim.z', '0.')}`,
    frag: `float z = vO.z, y = vO.y; vec3 gold = vec3(.98, .52, .055), ink = vec3(.018, .022, .035); float sc = texture(uNoise, vO.zy * vec2(9., 14.)).g; alb = mix(gold, vec3(.96, .90, .74), smoothstep(-.005, -.06, y) * .75); alb *= .82 + .3 * sc; float b1 = smoothstep(.013, .009, abs(z + .110 + y * .10)), b2 = smoothstep(.016, .011, abs(z - .055 - y * .25)); float w1 = smoothstep(.022, .017, abs(z + .108 + y * .10)), w2 = smoothstep(.024, .019, abs(z - .055 - y * .25)); alb = mix(alb, vec3(.92, .95, .92), max(w1, w2)); alb = mix(alb, ink, max(b1, b2)); alb = mix(alb, SURF * 1.1, smoothstep(.70, .80, texture(uNoise, vec2(y * 7., z * 1.2)).g) * .55 * step(-.09, z));
      if (vPart.x > .5) { sss = .9; float ray = .75 + .25 * sin(vUv.y * 90.); alb *= ray; if (vPart.x > 2.5) alb = mix(gold, vec3(.95, .92, .8), smoothstep(.6, .95, vUv.x)) * ray; } gloss = .5; ${EYES}` },
  crab: { shadow: 0.11,
    local: `if (aPart.x > 4.5 && aPart.x < 5.5) { float ph = uSwim.x + aPart.z, st = uAct.w; float lift = max(0., cos(ph)) * st, sw = sin(ph) * st; float sd = sign(aPart.w);
        if (aPart.y > .5 || abs(aPart.w) > 1.5) { vec3 q = p - aPivB; float a = lift * .55 * sd; float c = cos(a), s = sin(a); q.xy = mat2(c, s, -s, c) * q.xy; n.xy = mat2(c, s, -s, c) * n.xy; p = q + aPivB; }
        { vec3 q = p - aPivA; float a = lift * .30 * sd; float c = cos(a), s = sin(a); q.xy = mat2(c, s, -s, c) * q.xy; n.xy = mat2(c, s, -s, c) * n.xy; float b = sw * .34 * sd * uDir.y; c = cos(b); s = sin(b); q.xz = mat2(c, s, -s, c) * q.xz; n.xz = mat2(c, s, -s, c) * n.xz; q.x += sw * .017 * uDir.x; p = q + aPivA; } }
      if (aPart.x > 5.5 && aPart.x < 7.5) { if (aPart.x > 6.5) { vec3 q = p - aPivB; float o = (.34 + .10 * sin(uTime * 1.7 + aPart.w)) + uAct.x * .75 - uAct.y * .75; float a = -o * aPart.w; float c = cos(a), s = sin(a); q.xz = mat2(c, s, -s, c) * q.xz; n.xz = mat2(c, s, -s, c) * n.xz; p = q + aPivB; }
        vec3 q = p - aPivA; float a = .10 * sin(uTime * 1.3 + aPart.w * 1.5) + uAct.x * .55; float c = cos(a), s = sin(a); q.yz = mat2(c, -s, s, c) * q.yz; n.yz = mat2(c, -s, s, c) * n.yz; p = q + aPivA; }
      if (aPart.x > 7.5 || (aPart.x > 3.5 && aPart.x < 4.5)) { float k = max(0., p.y - .012); p.x += k * .22 * sin(uTime * .9 + aPart.w); p.z += k * .22 * sin(uTime * 1.3); }
      p.y += .0022 * sin(uTime * 2.1) + .003 * uAct.w * abs(sin(uSwim.x * 2.));`,
    frag: `vec4 n1 = texture(uNoise, vO.xz * 7.), n2 = texture(uNoise, vO.xz * 24. + vO.y * 20.); vec3 red = vec3(.74, .095, .035), ter = vec3(.93, .30, .13), cream = vec3(.96, .82, .62); alb = mix(red, ter, clamp(n1.r * 1.5 - .3, 0., 1.)); alb = mix(alb, cream, smoothstep(.66, .82, n2.g) * .40);
      if (vPart.x < .5) { alb = mix(alb, red * .42, smoothstep(.55, .70, n1.g) * .55 * smoothstep(0., .02, vO.y)); alb = mix(alb, cream, smoothstep(.004, -.012, vO.y)); N = normalize(N + (vec3(n2.b, .5, n2.a) - .5) * 1.1 + (vec3(n1.b, .5, n1.a) - .5) * .6); }
      else if (vPart.x < 5.5 && vPart.x > 4.5) { float band = smoothstep(.35, .5, sin(vUv.y * 26.) * .5 + .5); alb = mix(alb, cream * .9, band * .38); alb = mix(alb, vec3(.16, .05, .03), smoothstep(.90, .99, vUv.y)); }
      else if (vPart.x < 7.5 && vPart.x > 5.5) { alb = mix(alb, vec3(.95, .88, .76), smoothstep(.78, .97, vUv.y) * step(.69, vUv.y)); alb = mix(alb, red * .7, smoothstep(.6, .75, n1.g) * .4); N = normalize(N + (vec3(n2.b, .5, n2.a) - .5) * .8); }
      gloss = .30; sss = .12; ao = .55 + .45 * smoothstep(-.03, .02, vO.y); ${EYES} emis += SOLAR * uAct.y * .35 * step(5.5, vPart.x) * step(vPart.x, 7.5);` },
};

const cache = new Map<OceanForm, BufferGeometry>();
const BUILD: Record<OceanForm, () => BufferGeometry> = { dolphin: dolphinGeo, whale: whaleGeo, manta: mantaGeo, turtle: turtleGeo, fish: () => fishGeo(true), crab: crabGeo };
export interface Skin { mesh: Mesh<BufferGeometry, ShaderMaterial>; swim: Vector4; act: Vector4; dir: Vector4; shadow: number }

export function makeSkin(form: OceanForm): Skin {
  let g = cache.get(form); if (!g) cache.set(form, (g = BUILD[form]()));
  const swim = new Vector4(0, 0.1, 0, 0), act = new Vector4(), dir = new Vector4(1, 0, 0, 0), s = SKIN[form];
  const m = usePart(seaMaterial({ uniforms: { uSwim: { value: swim }, uAct: { value: act }, uDir: { value: dir } }, vhead: `${HEAD} uniform vec4 uDir; ${form === 'crab' ? 'attribute vec3 aPivA, aPivB;' : ''}`, fhead: 'uniform vec4 uAct;', local: s.local, frag: `${s.frag} ${AURA}`, noShadow: false }));
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.rotation.order = 'YXZ'; return { mesh, swim, act, dir, shadow: s.shadow };
}
