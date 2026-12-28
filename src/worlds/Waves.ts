import { G } from '../core/globals';
import { smooth } from '../core/math';

/** One wave table drives both the GLSL surface and the physics that breaches through it. */
const TABLE: [number, number, number, number][] = [ // direction x, z, wavelength m, amplitude m
  [0.86, 0.51, 37, 0.40], [0.42, 0.91, 21, 0.25], [-0.58, 0.81, 12.5, 0.15], [0.97, -0.24, 7.3, 0.085], [-0.2, -0.98, 4.4, 0.05], [0.71, -0.70, 2.9, 0.026], [-0.90, 0.43, 1.9, 0.015],
];
const W = TABLE.map(([x, z, L, a]) => { const k = (Math.PI * 2) / L; return { x, z, k, a, w: Math.sqrt(9.8 * k) * 0.8, q: 0.62 }; });

/** How much of a rising swell each wave takes up: the long ones grow, the chop hardly does. */
const SHARE = [1, 1, 0.6, 0.3, 0.12, 0, 0];
/** The swell as the tide and the weather have it. Physics and shader read the same numbers. At 1 the sea is exactly as it always was. */
export const SWELL = { k: 1, q: 1, set(k: number) { this.k = k; this.q = 1 / (1 + (k - 1) * 0.3); G.uSwell.value.set(k, this.q, 0, 0); } };

export function waveHeight(x: number, z: number, t: number) {
  let ox = 0, oz = 0, y = 0; const up = SWELL.k - 1, n = up > 0.01 ? 4 : 2;
  for (let it = 0; it < n; it++) { let dx = 0, dz = 0; y = 0; for (let i = 0; i < W.length; i++) { const w = W[i], a = w.a * (1 + up * SHARE[i]), p = w.k * (w.x * (x - ox) + w.z * (z - oz)) - w.w * t, c = Math.cos(p) * a * w.q * SWELL.q; dx += w.x * c; dz += w.z * c; y += a * Math.sin(p); } ox = dx; oz = dz; }
  return y;
}
/** Waves flatten as they run up the shallows. Must match SHOAL_GLSL in grid.ts. */
export const shoal = (depth: number) => 0.22 + 0.78 * smooth(0.2, 5, depth);
const f = (n: number) => n.toFixed(5);
export const WAVE_GLSL = `
#ifndef HAS_SEA
uniform vec4 uSwell;
#endif
vec3 gerstner(vec2 q, float t, float k, out vec3 n, out float crest){
  vec3 d = vec3(0.); n = vec3(0., 1., 0.); crest = 0.;
${W.map((w, i) => `  { float p = ${f(w.k)} * dot(vec2(${f(w.x)}, ${f(w.z)}), q) - ${f(w.w)} * t, s = sin(p), c = cos(p), a = ${f(w.a)} * k * (1. + (uSwell.x - 1.) * ${f(SHARE[i])}); d += vec3(${f(w.x * w.q)} * c * uSwell.y, s, ${f(w.z * w.q)} * c * uSwell.y) * a; n.xz -= vec2(${f(w.x)}, ${f(w.z)}) * ${f(w.k)} * a * c; n.y -= ${f(w.q * w.k)} * uSwell.y * a * s; crest += ${f(w.a / 0.97)} * s; }`).join('\n')}
  n = normalize(n); return d;
}
`;
