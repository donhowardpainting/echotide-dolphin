export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const wrapPi = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

/** mulberry32: every layout in the game comes from one of these, so a seed is a world. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export type Rng = () => number;

const h2 = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const grad = (ix: number, iy: number, x: number, y: number) => { const a = h2(ix, iy) * TAU; return Math.cos(a) * x + Math.sin(a) * y; };
/** Gradient noise, roughly -0.7..0.7. */
export function noise2(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return lerp(lerp(grad(ix, iy, fx, fy), grad(ix + 1, iy, fx - 1, fy), u), lerp(grad(ix, iy + 1, fx, fy - 1), grad(ix + 1, iy + 1, fx - 1, fy - 1), u), v);
}
export const fbm2 = (x: number, y: number, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; } return s; };
/** Cheap 3D noise built from three planes; only used to roughen sculpted geometry. */
export const noise3 = (x: number, y: number, z: number) => (noise2(x + z * 0.31, y - z * 0.17) + noise2(y + 31.4, z + 7.7 + x * 0.23) + noise2(z - 12.9, x + 41.2)) * 0.6;
