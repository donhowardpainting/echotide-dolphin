import { lerp, noise2, smooth, wrapPi } from '../core/math';
import type { RegionId } from '../core/regions';

interface Ground { y: number; rock: number }
/** The three on the home reef, in world metres. `way` is where the opening of each lies: an angle from +x towards +z. */
export const BAY = { x: -46, z: 46, r: 21.5, way: -0.593 } as const, HOLE = { x: 2, z: -94, r: 13.4, floor: -49 } as const, CENOTE = { x: -44, z: -92, r: 14.4, floor: -21, way: 1.0215 } as const;
/** The cenote's back door: a cleft running due west through its rim, so that whoever crosses the pool for the Pacific is not met by a wall. `v` is how far south of the middle it lies, `half` half its width. */
export const CLEFT = { v: -5, half: 3.9, roof: -3 } as const;
/** How far into the cleft a place is, 0 outside it .. 1 well inside, from the middle of the cenote. */
export const cleft = (dx: number, dz: number) => (dx < -8 ? smooth(CLEFT.half + 0.9, CLEFT.half - 0.6, Math.abs(dz - CLEFT.v)) : 0);
/** The sandbank of the Maldives, from the middle of its sea. */
export const CAY = { u: -58, v: 20 } as const;
/** Middle of the rift valley. */
export const riftU = (v: number) => 45 + 4 * Math.sin(v * 0.075);
/** Drowned volcanoes on either side of it: where, how near the surface, and how wide. */
export const SEAMOUNTS: readonly [u: number, v: number, top: number, r: number][] = [[24, -68, -12, 25], [66, -58, -9, 25], [27, -95, -22, 21], [66, -88, -17, 22], [62, -31, -24, 15]];

/** Ground on the home reef that has been dug or piled up for a wonder, where nothing older may stand. */
export const wonderDug = (x: number, z: number) => Math.hypot(x - BAY.x, z - BAY.z) < 28 || Math.hypot(x - HOLE.x, z - HOLE.z) < 24 || Math.hypot(x - CENOTE.x, z - CENOTE.z) < 31;

/** Shape the home reef's finished seabed. @returns whether anything was changed. */
export function shapeHome(x: number, z: number, o: Ground): boolean {
  if (!wonderDug(x, z)) return false; const n = noise2(x * 0.11 + 5, z * 0.11), f = noise2(x * 0.31, z * 0.31 + 8);
  { /* a shallow lagoon, and round it a bar of sand and roots with one way in */ const dx = x - BAY.x, dz = z - BAY.z, d = Math.hypot(dx, dz) + 1.6 * n; if (d < 30) { const gap = smooth(0.62, 0.3, Math.abs(wrapPi(Math.atan2(dz, dx) - BAY.way))), bar = Math.exp(-(((d - BAY.r) / 3.4) ** 2)) * (1 - gap); o.y = lerp(o.y, -6.4 + 0.5 * f, smooth(25, 17, d)); o.y = lerp(o.y, 0.75 + 0.5 * f, bar); o.rock *= smooth(21, 28, d); } }
  { const d = Math.hypot(x - HOLE.x, z - HOLE.z), e = d + 0.7 * f; if (d < 26) { const k = smooth(25, 19, d); o.y = lerp(o.y, -7.7 + 0.45 * n + 0.2 * f, k); o.y += 1.3 * Math.exp(-(((e - 16) / 1.5) ** 2)); o.rock = lerp(o.rock, 0.08, k); o.rock = Math.max(o.rock, smooth(18.2, 16.6, e)); const pit = smooth(HOLE.r + 1.9, HOLE.r + 0.3, d); o.y = lerp(o.y, HOLE.floor + 1.2 * n, pit); if (d < 11) o.rock = 0.15; } }
  { const dx = x - CENOTE.x, dz = z - CENOTE.z, d = Math.hypot(dx, dz), e = d + 0.8 * f; if (d < 31) { const k = smooth(28.5, 19.5, e), c = Math.cos(CENOTE.way), s = Math.sin(CENOTE.way), t = dx * c + dz * s, q = Math.abs(-dx * s + dz * c) + 0.5 * f; o.y = lerp(o.y, 1.9 + 0.5 * n + 0.3 * f, k); o.rock = Math.max(o.rock * (1 - k), smooth(0.1, 0.6, k)); /* the pool, with the fallen roof heaped in the middle of it */ o.y = lerp(o.y, CENOTE.floor + 3 * Math.exp(-((d / 4.4) ** 2)) + 0.4 * f, smooth(CENOTE.r + 2, CENOTE.r + 0.2, d)); if (d < 13) o.rock = 0.35;
    /* and the way in from the reef */ if (t > 0) { const w = smooth(5.6, 4, q) * smooth(33, 29, t); o.y = Math.min(o.y, lerp(o.y, lerp(-18, -11, smooth(11, 30, t)), w)); }
    /* and out of it again by the back */ const b = cleft(dx, dz + 0.4 * f) * smooth(33, 29, -dx); if (b > 0) o.y = Math.min(o.y, lerp(o.y, lerp(-17, -10, smooth(12, 27, -dx)), b)); } }
  return true;
}
/** Shape the seabed of another sea: u east and v south of its middle. */
export function shapeAway(id: RegionId, u: number, v: number, o: Ground) {
  if (id === 'great-barrier-reef') { const du = u - CAY.u, dv = v - CAY.v, d = Math.hypot(du, dv) * (1 + 0.16 * noise2(du * 0.07 + 3, dv * 0.07)); if (d < 40) { const e = Math.max(0, d - 5), y = 0.95 - 0.36 * e - 0.0125 * e * e + 0.12 * noise2(u * 0.3, v * 0.3); if (y > o.y) { o.y = y; o.rock = 0; } } return; }
  if (id !== 'arctic' || v > -16 || u < -6) return; const n = noise2(u * 0.09, v * 0.09 + 4), f = noise2(u * 0.23 + 2, v * 0.23);
  for (const [a, b, top, r] of SEAMOUNTS) { const du = u - a, dv = v - b, d = Math.hypot(du, dv) / r + 0.13 * n + 0.05 * f, k = 1 - smooth(0.06, 1, d); if (k > 0) { /* ribs run down from the summit */ const rib = 0.09 * Math.sin(Math.atan2(dv, du) * 7 + a) * 4 * k * (1 - k); o.y = lerp(o.y, top, Math.min(1, Math.max(0, k + rib))) + 1.2 * f * k; o.rock = Math.max(o.rock, smooth(0.02, 0.2, k)); } }
  const w = Math.abs(u - riftU(v)) + 2.2 * n, k = smooth(16, 8.5, w) * smooth(-20, -34, v); if (k > 0) { o.y = lerp(o.y, -57 + 0.8 * n + 0.3 * f, k); o.rock = Math.max(o.rock, smooth(0, 0.12, k)); }
}

/** The rock roof over the cenote, turned round the middle of it: how far out, and how high above the sea. From the foot of the wall inward along the underside, up through the mouth, and out over the top. */
export const VAULT: readonly [r: number, y: number][] = [[16.6, -7.6], [15, -6.2], [13, -4.6], [10.5, -3.3], [8, -2.3], [6.2, -1.5], [5.3, -0.5], [5.2, 0.7], [5.9, 1.8], [8, 2.5], [12, 2.7], [16, 2.4], [18.6, 1.4], [20, 0.2]];
/** Underside of the rock overhead on the home reef, or far above. */
export function homeRoof(x: number, z: number) { const d = Math.hypot(x - CENOTE.x, z - CENOTE.z); if (d < 5.5 || d > 15.6) return 1e3; const up = cleft(x - CENOTE.x, z - CENOTE.z); for (let i = 0; i < 6; i++) { const [a, p] = VAULT[i], [b, q] = VAULT[i + 1]; if (d >= b) { const y = lerp(p, q, (a - d) / (a - b)); return lerp(y, Math.max(y, CLEFT.roof), up) - 0.35; } } return 1e3; }
/** Sheer walls: the seabed is too coarse to hold anybody off one. How far from the middle of a pit a body this wide may be. Null where there is no wall. */
export function walls(x: number, y: number, z: number, wide: number): { x: number; z: number; most: number } | null {
  let dx = x - HOLE.x, dz = z - HOLE.z, d = Math.hypot(dx, dz); if (d < HOLE.r + 2.5) return y < -9.6 ? { x: HOLE.x, z: HOLE.z, most: HOLE.r - wide - 0.3 - ledge(y - 0.8 * wide) - ledge(y + 1.4 + wide) * 0.5 } : null;
  dx = x - CENOTE.x; dz = z - CENOTE.z; d = Math.hypot(dx, dz); if (d > CENOTE.r + 2.5 || y > -2) return null; const c = Math.cos(CENOTE.way), s = Math.sin(CENOTE.way); return (dx * c + dz * s > 0 && Math.abs(dz * c - dx * s) < 4.6) || (dx < 0 && Math.abs(dz - CLEFT.v) < CLEFT.half - 0.2) ? null : { x: CENOTE.x, z: CENOTE.z, most: CENOTE.r - wide - 0.4 };
}
/** How far the old cave floors stand out from the wall of the hole, metres. */
export const ledge = (y: number) => 2.3 * Math.exp(-(((y + 20) / 1.1) ** 2)) + 1.8 * Math.exp(-(((y + 31.5) / 1) ** 2)) + 1.1 * Math.exp(-(((y + 41) / 1.3) ** 2));
/** Bare ground abroad, where nothing is to be planted: the sand of the cay, and rock too new for anything to live on. */
export const bare = (id: RegionId, u: number, v: number) => (id === 'great-barrier-reef' ? Math.hypot(u - CAY.u, v - CAY.v) < 23 : id === 'arctic' && v < -26 && Math.abs(u - riftU(v)) < 18);
