import { OBS_DIM, OBS_RANGE, type AIAgentInput, type AIAlly, type Vec3Like } from './types';

/*
 * The local frame. Level with the horizon and turned with the animal: +x is its right, +y is up, +z is straight ahead. Pitch is left out,
 * so "above" always means nearer the surface. The game itself faces -z at yaw 0 with left positive; this file is the only place the two meet.
 */
const unit = (v: number) => (v < -1 ? -1 : v > 1 ? 1 : v === v ? v : 0);
const share = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v === v ? v : 0);

export function emptyInput(): AIAgentInput {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, maxSpeed: 1, stamina: 1, skill: 0.5, role: 0, target: null, threat: null, ally1: null, ally2: null, centroid: null, rays: new Float32Array(6).fill(1) };
}

/** Offset to a point, then its distance. Nobody there reads as nothing, as far off as can be told. */
function place(out: Float32Array, o: number, a: AIAgentInput, q: Vec3Like | null, s: number, c: number) {
  if (!q) { out[o] = out[o + 1] = out[o + 2] = 0; out[o + 3] = 1; return; }
  const x = q.x - a.x, y = q.y - a.y, z = q.z - a.z;
  out[o] = unit((x * c - z * s) / OBS_RANGE); out[o + 1] = unit(y / OBS_RANGE); out[o + 2] = unit((-x * s - z * c) / OBS_RANGE); out[o + 3] = share(Math.sqrt(x * x + y * y + z * z) / OBS_RANGE);
}
/** Offset to a companion, then how fast the gap is closing. */
function company(out: Float32Array, o: number, a: AIAgentInput, q: AIAlly | null, s: number, c: number, top: number) {
  if (!q) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; return; }
  const x = q.x - a.x, y = q.y - a.y, z = q.z - a.z, d = Math.sqrt(x * x + y * y + z * z) + 1e-6;
  out[o] = unit((x * c - z * s) / OBS_RANGE); out[o + 1] = unit(y / OBS_RANGE); out[o + 2] = unit((-x * s - z * c) / OBS_RANGE);
  out[o + 3] = unit(-(x * (q.vx - a.vx) + y * (q.vy - a.vy) + z * (q.vz - a.vz)) / d / top);
}

/** Write one animal's 32 numbers at `at`. Allocates nothing, and never writes a NaN. */
export function buildObservation(out: Float32Array, at: number, a: AIAgentInput) {
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw), top = Math.max(0.01, a.maxSpeed);
  out[at] = unit((a.vx * c - a.vz * s) / top); out[at + 1] = unit(a.vy / top); out[at + 2] = unit((-a.vx * s - a.vz * c) / top);
  out[at + 3] = unit(a.y / OBS_RANGE); out[at + 4] = share(a.stamina); out[at + 5] = share(Math.sqrt(a.vx * a.vx + a.vy * a.vy + a.vz * a.vz) / top); out[at + 6] = share(a.skill); out[at + 7] = unit(a.role);
  place(out, at + 8, a, a.target, s, c); place(out, at + 12, a, a.threat, s, c);
  company(out, at + 16, a, a.ally1, s, c, top); company(out, at + 20, a, a.ally2, s, c, top);
  const m = a.centroid; if (a.own) { out[at + 24] = share(a.own[0]); out[at + 25] = share(a.own[1]); } else if (m) { const x = m.x - a.x, z = m.z - a.z; out[at + 24] = unit((x * c - z * s) / OBS_RANGE); out[at + 25] = unit((-x * s - z * c) / OBS_RANGE); } else out[at + 24] = out[at + 25] = 0;
  for (let i = 0; i < 6; i++) out[at + 26 + i] = share(a.rays[i]);
  return at + OBS_DIM;
}

/** Heights of the seabed and of the water's surface. */
export interface Soundings { ground(x: number, z: number): number; surf(x: number, z: number): number }
/** How far a clearance ray looks, metres, and in how many steps. The trainer uses the same reach. */ const REACH = 20, STEPS = 4;

function level(a: AIAgentInput, sea: Soundings, dx: number, dz: number) {
  for (let i = 1; i <= STEPS; i++) { const d = (REACH * i) / STEPS; if (sea.ground(a.x + dx * d, a.z + dz * d) > a.y) return (i - 1) / STEPS; }
  return 1;
}
/** Fill an animal's six rays: rock ahead, to the left, to the right and behind, the surface or open sky above, and whatever is below. */
export function castRays(a: AIAgentInput, sea: Soundings, flies: boolean) {
  const r = a.rays, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), ground = sea.ground(a.x, a.z), surf = sea.surf(a.x, a.z);
  r[0] = level(a, sea, fx, fz); r[1] = level(a, sea, fz, -fx); r[2] = level(a, sea, -fz, fx);
  r[3] = flies ? 1 : share((surf - a.y) / REACH); r[4] = share((a.y - (flies ? Math.max(ground, surf) : ground)) / REACH); r[5] = level(a, sea, -fx, -fz);
}
