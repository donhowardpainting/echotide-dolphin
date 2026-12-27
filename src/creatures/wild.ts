import { Color, Vector3, type BufferGeometry } from 'three';
import type { Country } from '../core/countries';
import { Geo, mirror, type Section, type Station, type V3 } from './Geo';
import { BODY, DORSAL, EYE, EYES, flap, FLUKE, PEC, spine, STALK, type SkinDef } from './skinkit';

/** Colours that change with the country. Birds: body, wing, tip, head, beak. Butterflies: deep, bright. */
export const PLUMAGE = { uPal: { value: Array.from({ length: 7 }, () => new Vector3()) }, uTail: { value: 1 } };
export function setPlumage(c: Country) {
  [c.bird.body, c.bird.wing, c.bird.tip, c.bird.head, c.bird.beak, ...c.butterfly].forEach((h, i) => { const k = new Color(h); PLUMAGE.uPal.value[i].set(k.r, k.g, k.b); }); PLUMAGE.uTail.value = c.bird.tail;
}
type Wild = 'orca' | 'shark' | 'bird' | 'butterfly' | 'dragonfly';

// ------------------------------------------------------------------ orca, 6.5 m
function orcaGeo() {
  const g = new Geo(), st: Station[] = [
    [-3.32, 0.10, 0.08, 0.10, -0.12], [-3.26, 0.26, 0.20, 0.22, -0.11], [-3.05, 0.43, 0.36, 0.35, -0.08], [-2.72, 0.60, 0.53, 0.49, -0.05], [-2.25, 0.76, 0.70, 0.66, -0.02], [-1.55, 0.90, 0.84, 0.82, 0], [-0.65, 0.97, 0.91, 0.92, 0],
    [0.25, 0.91, 0.87, 0.86, 0], [1.05, 0.72, 0.73, 0.68, 0.02], [1.75, 0.50, 0.55, 0.48, 0.04], [2.30, 0.30, 0.40, 0.33, 0.05], [2.72, 0.17, 0.27, 0.22, 0.05], [3.00, 0.11, 0.14, 0.12, 0.05], [3.16, 0.03, 0.03, 0.03, 0.05],
  ];
  g.loft(st, 72, 40, [BODY, 0, 0, 0]);
  const pec: Section[] = [[[0.66, -0.42, -1.86], [0.70, -0.46, -1.24], 0.13], [[0.98, -0.58, -1.86], [0.98, -0.60, -1.05], 0.11], [[1.36, -0.77, -1.68], [1.30, -0.76, -0.86], 0.08], [[1.68, -0.92, -1.36], [1.58, -0.88, -0.76], 0.05], [[1.84, -0.99, -1.02], [1.80, -0.97, -0.84], 0.012]];
  g.foil(pec, 20, 9, [PEC, 0, 0, 1]).foil(mirror(pec), 20, 9, [PEC, 0, 0, -1]);
  g.foil([[[0, 0.80, -0.62], [0, 0.72, 0.46], 0.13], [[0, 1.22, -0.33], [0, 1.16, 0.40], 0.10], [[0, 1.68, -0.03], [0, 1.62, 0.40], 0.065], [[0, 2.06, 0.22], [0, 2.02, 0.44], 0.035], [[0, 2.24, 0.42], [0, 2.23, 0.50], 0.008]], 20, 9, [DORSAL, 0, 0, 0]);
  const fl: Section[] = [[[0, 0.05, 2.62], [0, 0.05, 3.26], 0.10], [[0.26, 0.05, 2.76], [0.24, 0.05, 3.44], 0.075], [[0.62, 0.05, 3.02], [0.60, 0.05, 3.52], 0.05], [[0.94, 0.05, 3.34], [0.92, 0.05, 3.62], 0.026], [[1.12, 0.05, 3.60], [1.11, 0.05, 3.68], 0.006]];
  g.foil(fl, 20, 9, [FLUKE, 0, 0, 1]).foil(mirror(fl), 20, 9, [FLUKE, 0, 0, -1]);
  for (const s of [-1, 1]) g.blob([s * 0.585, 0.0, -2.72], [0.035, 0.05, 0.06], 8, 10, [EYE, 0, 0, s]);
  return g.build();
}

// ------------------------------------------------------------------ shark, 3 m
function sharkGeo() {
  const g = new Geo(), st: Station[] = [
    [-1.52, 0.012, 0.010, 0.010, 0.012], [-1.47, 0.062, 0.040, 0.036, 0.010], [-1.33, 0.125, 0.085, 0.080, 0.005], [-1.10, 0.188, 0.148, 0.148, 0], [-0.78, 0.240, 0.215, 0.212, 0], [-0.36, 0.268, 0.268, 0.250, 0], [0.06, 0.255, 0.262, 0.240, 0],
    [0.44, 0.200, 0.212, 0.186, 0.004], [0.78, 0.130, 0.146, 0.122, 0.010], [1.04, 0.078, 0.092, 0.074, 0.016], [1.20, 0.058, 0.060, 0.050, 0.020], [1.34, 0.022, 0.034, 0.030, 0.030],
  ];
  g.loft(st, 64, 34, [BODY, 0, 0, 0]);
  const pec: Section[] = [[[0.18, -0.12, -0.60], [0.21, -0.14, -0.20], 0.045], [[0.42, -0.21, -0.42], [0.40, -0.21, -0.10], 0.032], [[0.68, -0.30, -0.15], [0.63, -0.29, 0.04], 0.018], [[0.88, -0.37, 0.12], [0.86, -0.365, 0.16], 0.004]];
  g.foil(pec, 18, 9, [PEC, 0, 0, 1]).foil(mirror(pec), 18, 9, [PEC, 0, 0, -1]);
  const plate = (s: [number, number, number, number][], part: number, y = 1) => g.foil(s.map(([h, a, b, t]) => [[0, h * y, a], [0, (h - 0.02) * y, b], t] as Section), 14, 8, [part, 0, 0, 0]);
  plate([[0.235, -0.24, 0.22], [0.42, -0.05, 0.20], [0.60, 0.13, 0.25], [0.70, 0.27, 0.30]].map(([h, a, b], i) => [h, a, b, [0.036, 0.024, 0.013, 0.003][i]]), DORSAL);
  plate([[0.125, 0.70, 0.86, 0.014], [0.20, 0.80, 0.89, 0.007], [0.225, 0.87, 0.91, 0.002]], BODY); plate([[0.10, 0.74, 0.88, 0.014], [0.17, 0.84, 0.91, 0.007], [0.195, 0.90, 0.93, 0.002]], BODY, -1);
  plate([[0.05, 1.10, 1.36, 0.034], [0.24, 1.26, 1.46, 0.022], [0.46, 1.46, 1.57, 0.012], [0.64, 1.66, 1.70, 0.003]], FLUKE); plate([[0.0, 1.12, 1.34, 0.034], [0.16, 1.24, 1.40, 0.018], [0.32, 1.42, 1.47, 0.003]], FLUKE, -1);
  const pelvic: Section[] = [[[0.10, -0.15, 0.40], [0.10, -0.15, 0.58], 0.02], [[0.22, -0.22, 0.52], [0.20, -0.21, 0.64], 0.01], [[0.27, -0.25, 0.62], [0.26, -0.25, 0.67], 0.002]]; g.foil(pelvic, 8, 6, [BODY, 0, 0, 1]).foil(mirror(pelvic), 8, 6, [BODY, 0, 0, -1]);
  for (const s of [-1, 1]) g.blob([s * 0.168, 0.035, -1.17], [0.012, 0.022, 0.022], 8, 10, [EYE, 0, 0, s]);
  return g.build();
}

// ------------------------------------------------------------------ seabird, 1.6 m across; palette and tail length come from the country
function birdGeo() {
  const g = new Geo(), st: Station[] = [
    [-0.345, 0.014, 0.014, 0.012, 0.045], [-0.325, 0.038, 0.038, 0.034, 0.046], [-0.285, 0.055, 0.056, 0.050, 0.044], [-0.225, 0.054, 0.054, 0.056, 0.032], [-0.150, 0.074, 0.068, 0.082, 0.012], [-0.035, 0.098, 0.084, 0.104, 0], [0.085, 0.090, 0.074, 0.090, 0], [0.200, 0.055, 0.046, 0.052, 0.006], [0.310, 0.016, 0.014, 0.016, 0.012],
  ];
  g.loft(st, 44, 24, [BODY, 0, 0, 0]); g.tube([[0, 0.044, -0.335], [0, 0.042, -0.395], [0, 0.016, -0.440]], [0.021, 0.015, 0.003], 9, [STALK, 0, 0, 0], 5);
  const w: Section[] = [[[0.04, 0.045, -0.115], [0.04, 0.036, 0.135], 0.030], [[0.20, 0.058, -0.165], [0.20, 0.046, 0.105], 0.022], [[0.38, 0.062, -0.180], [0.38, 0.052, 0.075], 0.015], [[0.54, 0.054, -0.125], [0.54, 0.046, 0.085], 0.009], [[0.66, 0.046, -0.050], [0.65, 0.040, 0.100], 0.005], [[0.72, 0.042, 0.020], [0.71, 0.040, 0.105], 0.002]];
  g.foil(w, 26, 9, [PEC, 0, 0, 1]).foil(mirror(w), 26, 9, [PEC, 0, 0, -1]);
  for (let i = 0; i < 6; i++) { // primaries: the open fingers at the wing tip
    const a = 0.10 + i * 0.21, x = 0.60 + 0.018 * i, z = -0.085 + i * 0.030, L = 0.26 - i * 0.022, c = Math.cos(a), s = Math.sin(a), f = (t: number, wd: number, th: number): Section => [[x + c * L * t + s * wd * 0.35, 0.046 + 0.002 * i, z + s * L * t - c * wd * 0.35], [x + c * L * t - s * wd * 0.65, 0.044 + 0.002 * i, z + s * L * t + c * wd * 0.65], th];
    const q = [f(0, 0.040, 0.004), f(0.5, 0.036, 0.003), f(0.86, 0.026, 0.002), f(1, 0.006, 0.001)]; g.foil(q, 7, 4, [PEC, 1, 0, 1]).foil(mirror(q), 7, 4, [PEC, 1, 0, -1]);
  }
  for (let i = -3; i <= 3; i++) { const a = i * 0.13, L = 0.235 - Math.abs(i) * 0.012, f = (t: number, wd: number): Section => [[Math.sin(a) * L * t - wd, 0.012 - Math.abs(i) * 0.002, 0.245 + Math.cos(a) * L * t], [Math.sin(a) * L * t + wd, 0.012 - Math.abs(i) * 0.002, 0.246 + Math.cos(a) * L * t], 0.004 * (1.1 - t)]; g.foil([f(0, 0.014), f(0.5, 0.022), f(0.9, 0.020), f(1, 0.004)], 7, 4, [FLUKE, 0, 0, i]); }
  for (const s of [-1, 1]) g.blob([s * 0.0475, 0.060, -0.305], [0.006, 0.0085, 0.0085], 6, 8, [EYE, 0, 0, s]);
  return g.build();
}

// ------------------------------------------------------------------ butterfly, 15 cm across
function butterflyGeo() {
  const g = new Geo(); g.tube([[0, 0, -0.017], [0, 0.001, -0.006], [0, 0, 0.006], [0, -0.003, 0.034]], [0.0028, 0.0050, 0.0040, 0.0012], 9, [BODY, 0, 0, 0], 5); g.blob([0, 0.001, -0.020], [0.0034, 0.0034, 0.0036], 8, 10, [BODY, 0, 0, 0]);
  for (const s of [-1, 1]) { g.blob([s * 0.0028, 0.0018, -0.0215], [0.0018, 0.0020, 0.0020], 6, 8, [EYE, 0, 0, s]); g.tube([[s * 0.001, 0.003, -0.022], [s * 0.007, 0.010, -0.034], [s * 0.014, 0.013, -0.043]], [0.0005, 0.0004, 0.0012], 5, [BODY, 0, 0, 0], 4); }
  const fore: Section[] = [[[0.003, 0.002, -0.012], [0.003, 0.002, 0.004], 0.0009], [[0.022, 0.002, -0.031], [0.024, 0.002, 0.006], 0.0007], [[0.044, 0.002, -0.046], [0.044, 0.002, 0.004], 0.0006], [[0.063, 0.002, -0.051], [0.060, 0.002, -0.006], 0.0005], [[0.075, 0.002, -0.043], [0.071, 0.002, -0.020], 0.0003], [[0.079, 0.002, -0.034], [0.077, 0.002, -0.029], 0.0002]];
  const hind: Section[] = [[[0.003, 0.001, 0.001], [0.003, 0.001, 0.020], 0.0008], [[0.020, 0.001, 0.002], [0.016, 0.001, 0.042], 0.0007], [[0.040, 0.001, 0.003], [0.032, 0.001, 0.054], 0.0006], [[0.055, 0.001, 0.010], [0.047, 0.001, 0.049], 0.0004], [[0.062, 0.001, 0.022], [0.060, 0.001, 0.034], 0.0002]];
  g.foil(fore, 18, 9, [PEC, 0, 0, 1]).foil(mirror(fore), 18, 9, [PEC, 0, 0, -1]).foil(hind, 16, 9, [DORSAL, 0, 0, 1]).foil(mirror(hind), 16, 9, [DORSAL, 0, 0, -1]); return g.build();
}

// ------------------------------------------------------------------ dragonfly, 11 cm
function dragonflyGeo() {
  const g = new Geo(); g.tube([[0, 0.001, 0.004], [0, 0.002, 0.020], [0, 0.001, 0.045], [0, 0, 0.074]], [0.0042, 0.0026, 0.0022, 0.0014], 9, [BODY, 0, 0, 0], 6); g.blob([0, 0.002, -0.008], [0.0062, 0.0072, 0.0125], 12, 12, [BODY, 0, 0, 0]); g.blob([0, 0.0015, -0.0235], [0.0045, 0.0040, 0.0040], 8, 10, [BODY, 0, 0, 0]);
  for (const s of [-1, 1]) { g.blob([s * 0.0040, 0.0036, -0.0250], [0.0040, 0.0042, 0.0044], 9, 10, [EYE, 0, 0, s]); for (let i = 0; i < 3; i++) { const z = -0.014 + i * 0.005; g.tube([[s * 0.003, -0.004, z] as V3, [s * 0.010, -0.007, z - 0.003], [s * 0.012, -0.014, z - 0.001]], [0.0006, 0.0005, 0.0003], 4, [BODY, 0, 0, 0], 2); } }
  const w = (z: number, L: number, c: number, sw: number): Section[] => [0, 0.2, 0.5, 0.8, 0.94, 1].map((t, i) => { const k = [0.35, 0.72, 1, 0.92, 0.6, 0.12][i] * c; return [[0.003 + L * t, 0.006, z + sw * t - k * 0.35], [0.003 + L * t, 0.006, z + sw * t + k * 0.65], 0.0004]; });
  for (const [z, L, c, sw, d] of [[-0.010, 0.060, 0.0135, -0.010, PEC], [0.001, 0.056, 0.0170, 0.006, DORSAL]] as const) g.foil(w(z, L, c, sw), 16, 6, [d, 0, 0, 1]).foil(mirror(w(z, L, c, sw)), 16, 6, [d, 0, 0, -1]);
  return g.build();
}

export const WILD_GEO: Record<Wild, () => BufferGeometry> = { orca: orcaGeo, shark: sharkGeo, bird: birdGeo, butterfly: butterflyGeo, dragonfly: dragonflyGeo };

/** Swing a wing about the body's long axis: `th` radians up, hinge at `r0`. */
const wing = (r0: string, th: string) => `float sd = sign(p.x), d = max(abs(p.x) - ${r0}, 0.), th = ${th}, ct = cos(th), st = sin(th); float h = p.y; p.x = sd * (${r0} + d * ct - (h - .0) * st * step(.0001, d)); p.y = h * ct + d * st; float nx = n.x * sd; n = vec3(sd * (nx * ct - n.y * st), nx * st + n.y * ct, n.z);`;

export const WILD_SKIN: Record<Wild, SkinDef> = {
  orca: { shadow: 1.35,
    local: `{ /* a calf is not a small adult: big round head, plump middle, short soft fin */ float cf = uDir.z; if (aPart.x < .5 || aPart.x > 3.5) { p.xy *= 1. + cf * (.17 * smoothstep(-1.0, -2.6, p.z) + .07 * exp(-p.z * p.z * .5)); p.z *= 1. - .05 * cf * smoothstep(-1., -3., p.z); } else if (aPart.x > 1.5 && aPart.x < 2.5) { p.y = mix(p.y, .84 + (p.y - .84) * .58, cf); p.z += cf * .22 * aPart.y; }
      /* jaw */ if (aPart.x < .5) { float j = uAct.y * smoothstep(-2.30, -3.15, p.z), low = smoothstep(-.05, -.17, p.y); p.y += j * mix(.12, -.46, low); p.z += j * low * .12; } }
      ${flap('p.y -= s * s * .34 * sin(uSwim.x + 1.2) * uSwim.y * 4. + s * .16 * uSwim.w * aPart.w; p.z += s * .10 * uSwim.w * aPart.w;')} if (aPart.x > 1.5 && aPart.x < 2.5) p.x += aPart.y * aPart.y * (.10 * sin(uSwim.x * .5) + .22 * uSwim.z);
      if (aPart.x > 2.5 && aPart.x < 3.5) { float a = clamp(-3.6 * uSwim.y * cos(uSwim.x - 5.1), -.6, .6), dz = p.z - 2.8; p.y -= dz * sin(a) * .9; p.y -= abs(p.x) * abs(p.x) * .18 * sin(uSwim.x - 6.) * uSwim.y * 4.; n.z += sin(a) * n.y; } ${spine(-3.3, 6.5, 'y', '3.2', '.6')}`,
    frag: `float z = vO.z, y = vO.y, ax = abs(vO.x), wv = (texture(uNoise, vO.zy * .35).r - .5) * .05; vec3 ink = vec3(.0085, .0100, .0130), wht = mix(vec3(.88, .90, .89), vec3(.93, .69, .46), uDir.z * .72); alb = ink;
      if (vPart.x < .5) {
        float line = -.40 + .26 * smoothstep(-2.5, -3.3, z) - .30 * exp(-pow(max(abs((z + 1.45) / .42), 1e-5), 2.)) - .10 * exp(-pow(max(abs((z + .2) / .8), 1e-5), 2.)) + .62 * exp(-pow(max(abs((z - 1.16 - (y + .3) * .55) / .40), 1e-5), 2.)) - .75 * smoothstep(1.75, 2.35, z);
        alb = mix(ink, wht, smoothstep(.022, -.022, y - line + wv));
        vec2 e = vec2(z + 2.13, y - .235); e = mat2(.978, .208, -.208, .978) * e; float patch_ = length(e / vec2(.40, .150 + .03 * smoothstep(.2, -.3, e.x))); alb = mix(alb, wht, smoothstep(1.06, .95, patch_) * step(.15, ax));
        float sad = length(vec2((z - .92 - .35 * (.8 - y)) / .66, (y - .74) / .30)); alb = mix(alb, vec3(.36, .39, .42), smoothstep(1.05, .74, sad + wv * 4.) * .82);
        float mouth = -.115 - .06 * smoothstep(-3.3, -2.8, z) + .05 * smoothstep(-2.75, -2.5, z); alb = mix(alb, ink, smoothstep(.020, .008, abs(y - mouth)) * smoothstep(-2.55, -2.70, z)); float gape = uAct.y * smoothstep(-2.45, -2.75, z), my = abs(y - mouth); alb = mix(alb, vec3(.42, .085, .085), gape * smoothstep(.085, .055, my)); alb = mix(alb, vec3(.95, .93, .86), gape * smoothstep(.095, .080, my) * smoothstep(.052, .064, my) * step(.45, fract(z * 11.))); alb = mix(alb, vec3(.002), smoothstep(.10, .05, length(vec2(vO.x, z + 2.15))) * step(.4, y)); }
      else if (vPart.x > 2.5) alb = mix(ink, wht, smoothstep(.12, -.20, vTop) * smoothstep(.98, .82, vPart.y) * smoothstep(.02, .10, vUv.x));
      gloss = .98; sss = .02; ao = .8 + .2 * smoothstep(-.9, .4, y); ${EYES}` },
  shark: { shadow: 0.62,
    local: `if (aPart.x < .5) { float j = uAct.y * smoothstep(-1.02, -1.28, p.z), low = smoothstep(-.030, -.075, p.y); p.y += j * mix(.035, -.115, low); p.z += j * low * .03; } ${flap('p.y += s * s * .05 * sin(uSwim.x * .5) + s * .10 * uSwim.w * aPart.w;')} ${spine(-1.5, 2.9, 'x', '3.7', '.80')}`,
    frag: `float z = vO.z, y = vO.y, ax = abs(vO.x), nz = texture(uNoise, vO.zy * .9).r - .5; vec3 back = mix(vec3(.105, .135, .158), vec3(.235, .275, .300), texture(uNoise, vO.zx * .8).g), pale = vec3(.86, .86, .82);
      float line = -.035 + .030 * sin(z * 3.1 + .5) + .05 * smoothstep(-1.0, -1.5, z) + nz * .035; alb = mix(back, pale, smoothstep(.016, -.016, y - line)); alb *= .92 + .16 * texture(uNoise, vO.zy * 7.).g;
      if (vPart.x < .5) { float g = 0.; for (int i = 0; i < 5; i++) { float gz = z + .76 - float(i) * .055 + (y - .02) * .22; g = max(g, smoothstep(.0085, .003, abs(gz)) * smoothstep(.115 - .008 * float(i), .085, abs(y - .015))); } alb = mix(alb, vec3(.025, .03, .035), g * .88 * step(.10, ax)); float m = -.055 - .32 * max(z + 1.32, 0.) ; alb = mix(alb, vec3(.05, .02, .02), smoothstep(.008, .003, abs(y - m)) * smoothstep(-1.10, -1.14, z) * smoothstep(-1.40, -1.34, z)); float gape = uAct.y * smoothstep(-1.08, -1.16, z), my = abs(y - m); alb = mix(alb, vec3(.40, .07, .075), gape * smoothstep(.026, .016, my)); alb = mix(alb, vec3(.96, .95, .90), gape * smoothstep(.031, .025, my) * smoothstep(.013, .018, my) * step(.4, fract(z * 34.))); alb = mix(alb, vec3(.03), smoothstep(.014, .007, length(vec2(z + 1.37, ax - .075))) * step(y, .02)); }
      else { alb = mix(back, pale, vPart.x < 1.5 ? smoothstep(.1, -.3, vTop) : 0.); alb = mix(alb, vec3(.022, .026, .032), smoothstep(.70, .90, vPart.y) * .9); sss = .2; }
      gloss = .5; ao = .8 + .2 * smoothstep(-.25, .1, y); ${EYES}` },
  bird: { shadow: 0.4,
    local: `if (aPart.x > .5 && aPart.x < 1.5) { float s0 = clamp((abs(p.x) - .04) / .74, 0., 1.2), tk = uAct.y; p.z += tk * s0 * .40; p.x *= 1. - .42 * tk * s0; ${wing('.04', 'uSwim.y * sin(uSwim.x - s0 * 1.15) * (.72 + .50 * s0) + .13 - .16 * s0 * s0 - uSwim.w * sd * .05')} }
      if (aPart.x > 2.5 && aPart.x < 3.5) { float t = max(p.z - .245, 0.); p.z += t * (uTail - 1.); p.y += t * (.10 * uSwim.y * sin(uSwim.x + 1.)); float r = uSwim.z * .5; p.y += p.x * r; p.x *= mix(1.25, .8, clamp(uTail - 1., 0., 1.)); }
      p.y -= .035 * uSwim.y * sin(uSwim.x);`,
    frag: `float z = vO.z, y = vO.y, ax = abs(vO.x); float barb = .88 + .20 * sin(dot(vO.xz, vec2(150., 40.))) * exp(-distance(vW, cameraPosition) * .12); vec3 bodyc = uPal[0]; float fl = texture(uNoise, vO.xz * 5. + vO.y * 3.).g;
      if (vPart.x < .5) { alb = mix(bodyc, uPal[3], smoothstep(-.185, -.215, z + y * .3)); alb = mix(alb, uPal[1], smoothstep(.02, .055, y) * smoothstep(-.17, -.08, z)); alb *= .80 + .34 * fl; }
      else if (vPart.x < 1.5) { float span = (ax - .04) / .74; vec3 up = mix(uPal[1] * 1.12, uPal[1] * .82, smoothstep(.35, .75, vUv.x)); up = mix(up, uPal[2], smoothstep(.70, .86, span + vUv.x * .12)); if (vPart.y > .99) up = uPal[2]; float quill = smoothstep(.40, .50, vUv.x) * (.5 + .5 * sin(vO.x * 118.)); up *= 1. - .30 * quill * step(vPart.y, .99); vec3 dn = mix(mix(bodyc, uPal[1], .35), uPal[2], smoothstep(.76, .92, span)); alb = mix(dn, up, smoothstep(-.1, .1, vTop)) * barb; sss = .5; }
      else if (vPart.x < 3.5) { alb = mix(mix(bodyc, uPal[1], .25), uPal[1], step(1.5, uTail)) * barb; alb = mix(alb, uPal[2], smoothstep(.80, .92, vPart.y) * .6); sss = .45; } else if (vPart.x > 7.5) { alb = uPal[4]; gloss = .5; }
      if (vPart.x < 3.5) gloss = .10; ${EYES}` },
  butterfly: { shadow: 0.05,
    local: `if (aPart.x > .5 && aPart.x < 2.5) { float lag = aPart.x > 1.5 ? .35 : 0.; ${wing('.003', 'mix(.36 + uSwim.y * sin(uSwim.x - lag - abs(p.x) * 5.), 1.36 + .06 * sin(uTime * 1.3), uAct.y)')} } p.y -= .010 * uSwim.y * sin(uSwim.x) * (1. - uAct.y);`,
    frag: `if (vPart.x > .5 && vPart.x < 2.5) { float span = vPart.y, ch = vUv.x, fore = step(vPart.x, 1.5); float f = max(dot(N, V), 0.), n1 = texture(uNoise, vO.xz * 26.).g; float rim = max(smoothstep(.70, .84, span + (n1 - .5) * .10), smoothstep(.74, .90, ch + (n1 - .5) * .08) * smoothstep(.08, .3, span)); rim = max(rim, fore * smoothstep(.07, .02, ch));
        float vein = smoothstep(.10, .03, abs(fract((ch - .5) * (5. - 2. * span) + .5) - .5)) * smoothstep(.12, .35, span) * (1. - rim); float shim = .5 + .5 * sin(f * 9. + vO.z * 60. + n1 * 2.); vec3 blue = mix(uPal[5], uPal[6], clamp(f * .55 + shim * .50, 0., 1.)); blue = mix(blue, uPal[6] * vec3(.75, 1.1, 1.05), pow(max(abs(1. - f), 1e-5), 2.) * .55); vec3 ink = vec3(.010, .010, .018);
        alb = mix(blue * blue * (.95 + .5 * n1) + blue * .12, ink, max(rim, vein * .7)); vec2 q = vec2(span * 9., ch * 9.); float dots = smoothstep(.20, .12, length(fract(q) - .5)) * smoothstep(.80, .86, max(span, ch)) * step(max(span, ch), .97); alb = mix(alb, vec3(.95, .97, 1.), dots * .9); emis = blue * (1. - rim) * (1. - vein * .6) * (.07 + .26 * shim * f) * smoothstep(-.2, .2, vTop);
        if (vTop < 0.) { vec3 un = mix(vec3(.25, .15, .085), vec3(.44, .31, .19), n1); float r = length(vec2((span - .58) * 1.1, ch - .55)); un = mix(un, vec3(.93, .72, .28), smoothstep(.17, .15, r)); un = mix(un, ink, smoothstep(.13, .11, r)); un = mix(un, uPal[6], smoothstep(.05, .03, r)); alb = un; } gloss = .55; sss = .8; }
      else { alb = vec3(.030, .024, .026); gloss = .07; } ${EYES}` },
  dragonfly: { shadow: 0.05, clear: true,
    local: `if (aPart.x > .5 && aPart.x < 2.5) { float k = aPart.x > 1.5 ? 2.2 : 0.; ${wing('.003', '.10 + uSwim.y * sin(uSwim.x + k)')} } p.y += smoothstep(.01, .08, p.z) * .004 * sin(uTime * 3.);`,
    frag: `if (vPart.x > .5 && vPart.x < 2.5) { float span = vPart.y, ch = vUv.x, f = 1. - max(dot(N, V), 0.); float cell = max(smoothstep(.12, .04, abs(fract(span * 17.) - .5) * 1.0), smoothstep(.14, .04, abs(fract(ch * 5. + span) - .5))); float edge = smoothstep(.10, .03, ch); alb = mix(vec3(.80, .90, .95), vec3(.05, .05, .06), max(cell * .6, edge)); alb = mix(alb, vec3(.5, .10, .04), smoothstep(.06, .03, length(vec2((span - .86) * 1.2, ch - .08)))); alpha = .16 + .38 * max(cell, edge) + .30 * f; gloss = 1.4; emis = mix(vec3(.10, .5, .55), vec3(.6, .2, .6), fract(span * 3. + f)) * .10 * f; }
      else { float seg = .5 + .5 * sin(vO.z * 620.); vec3 jewel = mix(vec3(.02, .42, .36), vec3(.05, .16, .70), smoothstep(-.01, .06, vO.z)); alb = jewel * (.45 + .75 * smoothstep(.1, .5, seg)); alb = mix(alb, vec3(.01), step(vO.z, .004) * smoothstep(.55, .75, texture(uNoise, vO.xz * 60.).g)); gloss = 1.3; emis = jewel * .16 * pow(max(abs(1. - max(dot(N, V), 0.)), 1e-5), 2.); if (vPart.x > 3.5) { alb = vec3(.30, .05, .02); gloss = 2.; emis = vec3(.10, .35, .25) * pow(max(dot(N, V), 1e-5), 3.) * .5; } }` },
};
