import { clamp, TAU } from './math';
import { compassOf, REGIONS, type Compass, type SeaId } from './regions';

/** The Earth between the eight seas: real places, real distances, and the lanes of water that join them. */
export interface Geo { lat: number; lon: number }
type Vec = [number, number, number];
const EARTH = 6371, RAD = Math.PI / 180;
const vec = (g: Geo): Vec => { const a = g.lat * RAD, o = g.lon * RAD, c = Math.cos(a); return [c * Math.cos(o), Math.sin(a), c * Math.sin(o)]; };
const geo = (v: Vec): Geo => ({ lat: Math.asin(clamp(v[1], -1, 1)) / RAD, lon: Math.atan2(v[2], v[0]) / RAD });
const angle = (a: Vec, b: Vec) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
/** Kilometres over the curve of the Earth. */ export const kmBetween = (a: Geo, b: Geo) => angle(vec(a), vec(b)) * EARTH;
function along(a: Vec, b: Vec, k: number): Vec { const w = angle(a, b); if (w < 1e-6) return a; const s = Math.sin(w), p = Math.sin((1 - k) * w) / s, q = Math.sin(k * w) / s; return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]; }
/** Which way north, east, south and west lie from one place toward another, radians clockwise from north. */
export function bearingTo(a: Geo, b: Geo) { const p = a.lat * RAD, q = b.lat * RAD, d = (b.lon - a.lon) * RAD; return Math.atan2(Math.sin(d) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d)); }

/** Turning points in open water: capes, straits and the middles of oceans. Everything a swimmer has to go round is gone round. */
const MARKS: Record<string, readonly [lat: number, lon: number]> = {
  hatteras: [35, -72], sargasso: [30, -60], azores: [38, -32], biscay: [45, -18], gibraltar: [35.9, -8], alboran: [36.2, -2], sardinia: [37.6, 6], sicily: [36.8, 12],
  levant: [33, 29], suez: [30.5, 32.4], redsea: [20, 38.6], aden: [12.4, 46], horn: [13.8, 52.5], arabia: [11, 62], ceylon: [4, 80], andaman: [6, 94], malacca: [1.4, 103.6], china: [12, 112], luzon: [20, 121.4],
  iceland: [60, -12], norway: [69, 6], labrador: [54, -44], bahia: [2, -40], brazil: [-9, -30], plate: [-38, -48], drake: [-59, -62], weddell: [-66, -52],
  windward: [14, -76], panama: [9, -79.7], cocos: [5, -92], clipperton: [12, -125], hawaii: [19, -158], wake: [20, 170],
  chile: [-50, -88], southern: [-60, -120], ross: [-60, -170], tasman: [-44, 160], coral: [-22, 158], solomon: [-7, 160], bismarck: [0, 152], torres: [-10.4, 142], york: [-12.5, 146], arafura: [-10.5, 133], timor: [-13, 122], cocosw: [-8, 98], japan: [36, 150], kurils: [50, 165], bering: [60, -178], strait: [66.2, -168.8], chukchi: [72, -172], laptev: [77, 130], kara: [79, 75],
};
const LANES: readonly (readonly [string, string])[] = [
  ['chesapeake', 'hatteras'], ['hatteras', 'sargasso'], ['hatteras', 'caribbean'], ['sargasso', 'caribbean'], ['sargasso', 'azores'], ['hatteras', 'azores'], ['hatteras', 'labrador'], ['labrador', 'iceland'], ['azores', 'gibraltar'], ['azores', 'biscay'], ['biscay', 'gibraltar'], ['biscay', 'iceland'], ['iceland', 'norway'], ['norway', 'arctic'],
  ['gibraltar', 'alboran'], ['alboran', 'sardinia'], ['sardinia', 'sicily'], ['sicily', 'mediterranean'], ['mediterranean', 'levant'], ['levant', 'suez'], ['suez', 'redsea'], ['redsea', 'aden'], ['aden', 'horn'], ['horn', 'arabia'], ['arabia', 'ceylon'], ['ceylon', 'andaman'], ['andaman', 'malacca'], ['malacca', 'china'], ['china', 'luzon'], ['luzon', 'pacific'], ['luzon', 'mariana-trench'], ['ceylon', 'cocosw'], ['cocosw', 'timor'], ['timor', 'arafura'], ['arafura', 'torres'], ['torres', 'york'], ['york', 'great-barrier-reef'],
  ['caribbean', 'bahia'], ['bahia', 'brazil'], ['brazil', 'plate'], ['plate', 'drake'], ['plate', 'weddell'], ['weddell', 'antarctica'], ['drake', 'weddell'], ['bahia', 'azores'], ['brazil', 'azores'],
  ['caribbean', 'windward'], ['windward', 'panama'], ['panama', 'cocos'], ['cocos', 'clipperton'], ['clipperton', 'hawaii'], ['hawaii', 'wake'], ['wake', 'pacific'], ['wake', 'mariana-trench'], ['pacific', 'mariana-trench'], ['cocos', 'chile'], ['chile', 'drake'],
  ['drake', 'southern'], ['chile', 'southern'], ['southern', 'ross'], ['ross', 'tasman'], ['tasman', 'coral'], ['coral', 'great-barrier-reef'], ['coral', 'solomon'], ['solomon', 'bismarck'], ['bismarck', 'mariana-trench'], ['wake', 'solomon'], ['hawaii', 'ross'],
  ['pacific', 'japan'], ['japan', 'kurils'], ['kurils', 'bering'], ['bering', 'strait'], ['strait', 'chukchi'], ['chukchi', 'laptev'], ['laptev', 'kara'], ['kara', 'arctic'], ['mariana-trench', 'japan'], ['wake', 'japan'],
];
const spot = (id: string): Geo => { const m = MARKS[id]; if (m) return { lat: m[0], lon: m[1] }; const r = REGIONS[id as SeaId]; return { lat: r.lat, lon: r.lon }; };

/** The shortest way by water. `at` is where to begin when that is out in the middle: a place, and the marks to either side of it. */
function chart(from: string, to: string, at?: { here: Geo; by: readonly string[] }): string[] {
  const d = new Map<string, number>(), prev = new Map<string, string>(), left = new Set<string>(); for (const [a, b] of LANES) { left.add(a); left.add(b); } if (at) for (const n of at.by) d.set(n, kmBetween(at.here, spot(n))); else d.set(from, 0);
  while (left.size) { let u = '', best = Infinity; for (const n of left) { const k = d.get(n) ?? Infinity; if (k < best) { best = k; u = n; } } if (!u || u === to) break; left.delete(u); for (const [a, b] of LANES) { const v = a === u ? b : b === u ? a : ''; if (!v || !left.has(v)) continue; const k = best + kmBetween(spot(u), spot(v)); if (k < (d.get(v) ?? Infinity)) { d.set(v, k); prev.set(v, u); } } }
  const o = [to]; for (let n = prev.get(to); n; n = prev.get(n)) o.unshift(n); return o;
}

/** A line over the globe, measured in kilometres. */
export class Route {
  readonly pts: Geo[]; private readonly v: Vec[]; private readonly sum: number[] = [0]; readonly names: string[];
  constructor(from: SeaId, to: SeaId, at?: { here: Geo; by: readonly string[] }) { this.names = chart(from, to, at); this.pts = this.names.map(spot); if (at) { this.pts.unshift(at.here); this.names.unshift(''); } this.v = this.pts.map(vec); for (let i = 1; i < this.v.length; i++) this.sum.push(this.sum[i - 1] + angle(this.v[i - 1], this.v[i]) * EARTH); }
  get km() { return this.sum[this.sum.length - 1]; }
  private leg(km: number) { let i = 1; while (i < this.sum.length - 1 && km > this.sum[i]) i++; return i; }
  at(km: number): Geo { if (this.v.length < 2) return this.pts[0]; const i = this.leg(km), a = this.sum[i - 1], b = this.sum[i]; return geo(along(this.v[i - 1], this.v[i], clamp((km - a) / Math.max(1e-6, b - a), 0, 1))); }
  /** The marks to either side of a place on the line. */ beside(km: number) { const i = this.leg(km); return [this.names[i - 1], this.names[i]].filter(Boolean); }
  /** Which way the line runs here, radians clockwise from north. */ bearing(km: number) { const e = Math.min(20, this.km / 4), a = Math.max(0, Math.min(this.km - e, km)); return bearingTo(this.at(a), this.at(a + e)); }
}
const lengths = new Map<string, number>();
/** How far it is by water from one sea to another, km. */
export function seaMiles(a: SeaId, b: SeaId) { const k = `${a}|${b}`; let v = lengths.get(k); if (v === undefined) lengths.set(k, (v = new Route(a, b).km)); return v; }

/** What to call the water here. */
export function basin({ lat, lon }: Geo): { name: string; short: string } {
  const n = (name: string, short = name) => ({ name, short }); if (lat < -55) return n('Southern Ocean'); if (lat > 66) return n('High Arctic');
  if (lat > 30 && lat < 45 && lon > -5.6 && lon < 36) return n('Mediterranean Sea', 'Mediterranean'); if (lat > 11.500 && lat < 31 && lon > 32 && lon < 43.500) return n('Red Sea'); if (lat > 9 && lat < 22 && lon > -88 && lon < -61) return n('Caribbean Sea', 'Caribbean'); if (lat > -4 && lat < 22 && lon > 103 && lon < 121) return n('South China Sea', 'China Sea');
  if (lon > 20 && lon < 100 && lat < 30) return n('Indian Ocean'); if (lon >= 100 && lon < 138 && lat < -8) return n('Timor Sea'); const pacific = lon > 100 || lon < -100 || (lat < 9 && lon < -70) || (lat < 15 && lon < -84); return pacific ? n(lat >= 0 ? 'North Pacific' : 'South Pacific') : n(lat >= 0 ? 'North Atlantic' : 'South Atlantic');
}

export const DIR: Record<Compass, readonly [x: number, z: number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
export const BACK: Record<Compass, Compass> = { N: 'S', E: 'W', S: 'N', W: 'E' };
/** Which way to set out for a sea, by the true compass. */
export function setOff(from: Geo, to: SeaId): Compass { const b = bearingTo(from, { lat: REGIONS[to].lat, lon: REGIONS[to].lon }); return compassOf(Math.sin(b), -Math.cos(b)); }

/** Slowest anybody is carried along, m/s. */ const CARRY = 9;
/** Turned aside for this long, seconds, and it is another sea that is meant. */ const ASIDE = 2.4;
/** The current builds slowly, runs hard in mid-ocean and dies away again near land. */ const swell = (x: number) => x - (0.86 * Math.sin(TAU * x)) / TAU;

/**
 * One crossing. The body swims a few hundred metres of open sea at its own pace; the great current under it covers the real distance, thousands
 * of kilometres of it, along a lane that keeps to water. Which way you face is all the steering there is: on, back, or away to a third sea.
 */
export class Voyage {
  route: Route; /** Metres to be swum in all, and swum so far. */ span: number; u = 0; /** 1 for the far end, -1 on the way back. */ sense: 1 | -1 = 1; /** The near end is a sea, and not just where the course was changed. */ port = true; private aside = 0; /** Seconds since the course was set or changed. */ age = 0;
  constructor(public from: SeaId, public to: SeaId, public way: Compass, at?: { here: Geo; by: readonly string[] }) { this.route = new Route(from, to, at); this.port = !at; this.span = Voyage.metres(this.route.km); }
  static metres(km: number) { return clamp(14 * Math.sqrt(km), 380, 1700); }
  get km() { return this.route.km * swell(clamp(this.u / this.span, 0, 1)); } get share() { return this.route.km ? this.km / this.route.km : 0; }
  get here(): Geo { return this.route.at(this.km); } /** The sea made for, and the way it lies. */ get bound(): SeaId { return this.sense > 0 || !this.port ? this.to : this.from; } get heading(): Compass { return this.sense > 0 ? this.way : BACK[this.way]; }
  /** Metres still to swim, and kilometres still to go. */ get left() { return this.sense > 0 ? this.span - this.u : this.u; } get far() { return this.sense > 0 ? this.route.km - this.km : this.km; }
  /** The nearer end. */ get near(): SeaId { return this.share < 0.5 ? this.from : this.to; }
  /** True bearing of travel, radians clockwise from north. */ get bearing() { return this.route.bearing(this.km) + (this.sense > 0 ? 0 : Math.PI); }
  /** How much of a stroke goes the way the lane runs, -1..1. */ facing(x: number, z: number) { const l = Math.hypot(x, z), d = DIR[this.way]; return l < 0.2 ? 0 : (x * d[0] + z * d[1]) / l; }
  /** Swim on for a moment. `steered`: by somebody. @returns whether the course has changed. */
  step(x: number, z: number, dt: number, steered: boolean): boolean {
    this.age += dt; const c = this.facing(x, z), v = Math.hypot(x, z), was = this.sense; if (Math.abs(c) > 0.25) this.u = clamp(this.u + Math.max(v, CARRY) * c * dt, 0, this.span); if (c > 0.4) this.sense = 1; else if (c < -0.4) this.sense = -1;
    /* turned round in mid-ocean, after a change of course: there is no port behind, so make for the nearer of the two known ones */ if (this.sense < 0 && !this.port && this.u < this.span * 0.02) { this.steer(this.near === this.to ? this.from : this.near, BACK[this.way]); return true; }
    this.aside = steered && Math.abs(c) < 0.5 && v > 0.5 ? this.aside + dt : 0; if (this.aside > ASIDE) { this.aside = 0; const w = compassOf(x, z); this.steer(REGIONS[this.near].next[w], w); return true; }
    if (was !== this.sense) this.age = 0; return was !== this.sense;
  }
  /** Make for another sea from here, setting off this way. */
  steer(to: SeaId, way: Compass) { const at = { here: this.here, by: this.route.beside(this.km) }, near = this.near; this.from = near === to ? (this.from === to ? this.to : this.from) : near; this.to = to; this.way = way; this.route = new Route(this.from, to, at); this.span = Voyage.metres(this.route.km); this.port = false; this.sense = 1; this.u = 0; this.age = 0; }
  get state() { const g = this.here; return { from: this.from, to: this.to, bound: this.bound, way: this.heading, km: Math.round(this.km), left: Math.round(this.far), total: Math.round(this.route.km), metres: Math.round(this.left), lat: +g.lat.toFixed(2), lon: +g.lon.toFixed(2), water: basin(g).name }; }
}
/** The crossing under way, for whatever floats on it. */
export const PASSAGE = { lat: 0 };
