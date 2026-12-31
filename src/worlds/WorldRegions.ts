import { DoubleSide, Group, Material, Mesh, Vector3 } from 'three';
import { inRegion } from '../core/discoveries';
import { noise2, rng, smooth, TAU, type Rng } from '../core/math';
import { bare, homeRoof } from '../wonders/ground';
import { CENTRE, type RegionId, type RegionScene } from '../core/regions';
import { Geo } from '../creatures/Geo';
import { sponge, type Arch, type Dome } from './Flora';
import { LAMPS } from './lamps';
import { corals, kelpField, OYSTER, sculpt, type Site } from './landmarks';
import { arch, C, cluster, coralFrag, floePlate, Glints, iceFrag, LodField, mesh, releasing, ribbons, rock, shafts, solid, stoneFrag, strata, type Spot, type Stone, type Tuned } from './regionKit';
import { BALL, floeRim, Lump, rockStar, Slab, Solids, strataStar, type SolidKind, type Star } from './Solids';
import { openSea } from './OpenSea';
import { groundOf, trenchX, type GroundFn } from './regionGround';

export interface Lamp { p: Vector3; reach: number; colour: [number, number, number]; k: number }
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), F = 6;

/** Everything built for one sea, and nothing that belongs to another. */
export class WorldRegion implements RegionScene {
  /** Casts the baked shadow. */ readonly solid = new Group(); /** Light, smoke and sparks. */ readonly glow = new Group();
  /** Everything here that cannot be swum through, in the shape it is drawn. */ readonly solids = new Solids(); /** Stacks and skerries that break the surface, for the chart. */ readonly stacks: Spot[] = [];
  readonly ground: GroundFn | null; readonly arches: Arch[] = []; readonly lamps: Lamp[] = []; /** Ice afloat, for the chart: pack and bergs. */ readonly ice: Spot[] = []; private readonly tuned: Tuned[] = []; private readonly mats = new Map<string, Material>(); private readonly grid = new Map<number, Dome[]>(); private shelf: ((x: number, z: number) => number) | null = null; private motes: Glints | null = null;
  /** What is still to be built; drain it, a step at a time or all at once. */ readonly work: Generator<void>;
  constructor(readonly id: RegionId, seed: number, q: number, height: (x: number, z: number) => number) { this.ground = groundOf(id); this.work = this.raise(id, seed, q, height); }
  private *raise(id: RegionId, seed: number, q: number, height: (x: number, z: number) => number): Generator<void> {
    const R = rng(seed ^ (0x51ed * (id.length + id.charCodeAt(0)))), h = this.ground ? (x: number, z: number) => this.ground!(x, z).y : height;
    for (const d of inRegion(id)) { const s = new Group(), g = new Group(), x = CENTRE.x + d.at[0], z = CENTRE.z + d.at[1]; for (const k of [s, g]) k.position.set(x, -d.depth, z); this.solid.add(s); this.glow.add(g);
      const site: Site = { d, solid: s, glow: g, R, q, g: -d.rise, h: (a, b) => h(x + a, z + b) + d.depth, tuned: [], mat: this.mat, ball: (a, b, c, r) => this.lump(x + a, b - d.depth, z + c, r), post: (p, r, thread) => this.post(p.map(([a, b, c]) => V(x + a, b - d.depth, z + c)), r, thread), lamp: (a, b, c, reach, colour, k) => { this.lamps.push({ p: V(x + a, b - d.depth, z + c), reach, colour, k }); } };
      sculpt(site); yield; for (const t of site.tuned) this.tuned.push({ tune: (a, b) => t.tune(a, b), update: (e, f) => t.update(EYE.set(e.x - x, e.y + d.depth, e.z - z), f), cast: () => t.cast?.() }); }
    if (id !== 'caribbean') this.shelf = (yield* SCENERY[id]({ R, q, h, root: this.solid, glow: this.glow, tuned: this.tuned, mat: this.mat, ball: this.lump, post: this.post, ice: this.ice, stacks: this.stacks, solids: this.solids, seed, motes: (m) => { this.motes = m; this.tuned.push(m); } })) ?? null;
    else this.shelf = (u, v) => homeRoof(CENTRE.x + u, CENTRE.z + v);
    if (id === 'antarctica') this.solids.shelf = (x, z) => shelfTop(x - CENTRE.x, z - CENTRE.z);
    for (const g of [this.solid, this.glow]) { g.updateMatrixWorld(true); g.traverse((o) => { o.matrixAutoUpdate = false; }); }
  }
  private readonly mat = (key: string, make: () => Material) => { let m = this.mats.get(key); if (!m) this.mats.set(key, (m = make())); return m; };
  private readonly dome = (x: number, y: number, z: number, r: number) => { const d = { x, y, z, r }; for (let i = Math.floor((x - r - 2) / F); i <= Math.floor((x + r + 2) / F); i++) for (let j = Math.floor((z - r - 2) / F); j <= Math.floor((z + r + 2) / F); j++) { const k = i * 1000 + j, l = this.grid.get(k); if (l) l.push(d); else this.grid.set(k, [d]); } };
  /** The same, and solid; as a ball, unless its real shape is given. */
  private readonly lump = (x: number, y: number, z: number, r: number, as?: Lump | Slab) => { this.dome(x, y, z, r); this.solids.add(as ?? new Lump(this.id === 'great-barrier-reef' ? 'coral' : 'rock', x, y, z, [r, r, r], BALL)); };
  private readonly post = (pts: Vector3[], r: number, thread = false) => { const m = V(); for (const p of pts) m.addScaledVector(p, 1 / pts.length); this.arches.push({ pts, r, mid: m, dir: V(0, 0, 1), done: thread ? -99 : 1e9 } as Arch); };
  /** Solid lumps near a point. */ near = (x: number, z: number) => this.grid.get(Math.floor(x / F) * 1000 + Math.floor(z / F));
  /** Underside of the ice or rock over a point, or far above. */ roof(x: number, z: number) { return this.shelf ? this.shelf(x - CENTRE.x, z - CENTRE.z) : 1e3; }
  cast() { for (const t of this.tuned) t.cast?.(); }
  tune(density: number, reach: number) { for (const t of this.tuned) t.tune(density, reach); }
  update(eye: Vector3, bio: number, force = false) { for (const t of this.tuned) t.update(eye, force); if (this.motes) this.motes.glow = this.id === 'mariana-trench' ? 0.2 + bio * 3.6 : bio * 4; }
  /** Set the fires of this place alight: the two nearest, each dying down before it is too far off to matter. */
  light(eye: Vector3) { const near = this.lamps.length > 2 ? [...this.lamps].sort((a, b) => a.p.distanceToSquared(eye) - b.p.distanceToSquared(eye)) : this.lamps; for (let i = 0; i < 2; i++) { const l = near[i], p = LAMPS.uLampP.value[i + 1], c = LAMPS.uLampC.value[i + 1]; if (l) { p.set(l.p.x, l.p.y, l.p.z, l.reach); c.set(...l.colour, l.k * smooth(110, 75, l.p.distanceTo(eye))); } else c.w = 0; } }
  dispose() { for (const _ of this.retire()); }
  /** Give it all back, a piece at a time. */ *retire(): Generator<void> { this.work.return(undefined); for (const g of [this.solid, this.glow]) yield* releasing(g); for (const m of this.mats.values()) m.dispose(); this.mats.clear(); this.grid.clear(); this.solids.clear(); this.arches.length = this.ice.length = this.stacks.length = this.tuned.length = this.lamps.length = 0; this.motes = null; }
}
const EYE = V();

export interface Land { R: Rng; q: number; h: (x: number, z: number) => number; root: Group; glow: Group; tuned: Tuned[]; mat: Site['mat']; ball(x: number, y: number, z: number, r: number, as?: Lump | Slab): void; solids: Solids; stacks: Spot[]; seed: number; post(p: Vector3[], r: number, thread?: boolean): void; ice: Spot[]; motes(g: Glints): void }
type Pick2 = (u: number, v: number, y: number) => boolean;
/** Places to put things: `n` spots in a disc, on the ground, wherever `ok` allows. The order is random, so any first part of the list is spread evenly. */
function spread(l: Land, id: RegionId, n: number, far: number, ok: Pick2, size: () => [number, number, number], cols?: string[], sink = 0.1, lean = 0): Spot[] {
  const o: Spot[] = [], pads = inRegion(id), c = cols?.map(C), want = Math.round(n * (0.4 + 0.6 * l.q)); for (let i = 0; i < want * 14 && o.length < want; i++) { const a = l.R() * TAU, r = Math.sqrt(l.R()) * far, u = Math.cos(a) * r, v = Math.sin(a) * r; if (bare(id, u, v) || pads.some((p) => p.pad && Math.hypot(u - p.at[0], v - p.at[1]) < p.pad * 0.8)) continue; const x = CENTRE.x + u, z = CENTRE.z + v, y = l.h(x, z); if (!ok(u, v, y)) continue; const s = size(); o.push({ x, y: y - s[1] * sink, z, s, yaw: l.R() * TAU, lean: lean ? [(l.R() - 0.5) * lean, (l.R() - 0.5) * lean] : undefined, col: c?.[Math.floor(l.R() * c.length)] }); } return o;
}
const even = (R: Rng, a: number, b: number, flat = 1, p = 2): (() => [number, number, number]) => () => { const s = a + (b - a) * R() ** p; return [s * (0.8 + R() * 0.4), s * flat * (0.8 + R() * 0.4), s * (0.8 + R() * 0.4)]; };
/** Boulders: solid enough to bump into once they are bigger than a dolphin. */
function boulders(l: Land, key: string, o: Stone, at: Spot[], seed = 5, shape = [rock(3, 0.26, seed), rock(1, 0.26, seed)], star: Star = rockStar(0.26, seed), kind: SolidKind = 'rock') {
  const firm = at.filter((p) => p.s[0] > 1.4), f = new LodField(l.root, shape[0], shape[1], l.mat(key, () => solid({ frag: stoneFrag(o) })), [...firm, ...at.filter((p) => p.s[0] <= 1.4)], { near: 34, far: 130 }); f.firm = firm.length; l.tuned.push(f);
  for (const p of firm) l.ball(p.x, p.y, p.z, Math.min(p.s[0], p.s[1]) * 0.95, new Lump(kind, p.x, p.y, p.z, p.s, star, p.yaw));
}
const WEED = (a: string, b: string, lit = '') => `alb = mix(${a}, ${b}, vUv.y * .7 + .4 * texture(uNoise, vUv * vec2(1., 2.) + vPart.z).g); sss = 1.2; gloss = .2; ao = .4 + .6 * vUv.y; ${lit}`;
const SWAYS = '{ float h = p.y; vec3 o = (M * vec4(0., 0., 0., 1.)).xyz; float k = length(vec3(M[1])), a = uTime * .9 + o.x * .35 + o.z * .27; w.x += h * h * k * (.16 * sin(a) + .06 * sin(a * 2.3 + h * 3.)); w.z += h * h * k * .12 * cos(a * .8 + 1.); }';
function weeds(l: Land, at: Spot[], frag: string, n = 16, width = 0.045) { l.tuned.push(new LodField(l.root, ribbons(l.R, n, 5, width, 0.42), ribbons(l.R, Math.round(n * 0.45), 2, width * 1.8, 0.42), solid({ side: DoubleSide, noShadow: true, world: SWAYS, frag }), at, { near: 20, far: 62 })); }
/** One rock arch, standing in the world. */
function gate(l: Land, m: Material, u: number, v: number, span: number, tall: number, thick: number, yaw: number, seed: number, det = 14) {
  const x = CENTRE.x + u, z = CENTRE.z + v, e = span * 0.5, y = Math.min(l.h(x + Math.cos(yaw) * e, z - Math.sin(yaw) * e), l.h(x - Math.cos(yaw) * e, z + Math.sin(yaw) * e)) + 0.4; l.root.add(mesh(arch(span, tall, thick, seed, det, 5).build(), m, x, y, z, yaw)); const p: Vector3[] = []; for (let k = 0; k <= 8; k++) { const t = (k / 8) * Math.PI, a = -Math.cos(t) * span * 0.5; p.push(V(x + a * Math.cos(yaw), y + Math.sin(t) ** 0.72 * tall - 1.2, z - a * Math.sin(yaw))); } l.post(p.slice(0, 5), thick * 1.1, true); l.post(p.slice(4), thick * 1.1);
}
const clearOf = (u: number, v: number, r = 12) => Math.hypot(u - 4, v - 42) > r;
/** Floating ice: most of it below the water, a white crown above. */
function bergs(l: Land, at: Spot[]) { l.ice.push(...at); const m = solid({ frag: iceFrag(0.62) + 'if (vW.y > -.3) { alb = mix(vec3(.60, .76, .88), vec3(.95, .97, 1.), smoothstep(-.1, .55, N.y)); emis *= .25; } ', world: 'w.y += .22 * sin(uTime * .5 + M[3].x); w.x += .5 * sin(uTime * .11 + M[3].z);' }); const f = new LodField(l.root, rock(4, 0.3, 17), rock(2, 0.3, 17), m, at, { near: 46, far: 230 }); f.firm = at.length; l.tuned.push(f); const star = rockStar(0.3, 17); for (const p of at) l.ball(p.x, p.y, p.z, Math.min(p.s[0], p.s[1]) * 0.92, new Lump('iceberg', p.x, p.y, p.z, p.s, star, p.yaw, true)); }
/** Pack ice: plates that jostle on the swell, low enough to haul out on. */
function floes(l: Land, at: Spot[]) {
  l.ice.push(...at); const f = new LodField(l.root, floePlate(22), floePlate(9), solid({ world: 'w.y += .16 * sin(uTime * .8 + M[3].x * .2);', frag: iceFrag(0.75) + 'if (vPart.x > .5 || vW.y > .35) { alb = mix(vec3(.80, .87, .93), vec3(.97), b.g); emis = vec3(0.); }' }), at, { near: 40, far: 170 }); f.firm = at.length; l.tuned.push(f);
  for (const p of at) l.solids.add(new Slab('floe', p.x, p.y, p.z, p.s, { rim: floeRim, up: 1, down: 1.5 }, p.yaw, true));
}
/** Where there is open water for something `r` across: clear of the way in, of what is already there, and of every landmark and the place it is looked at from. */
function berths(l: Land, id: RegionId, R: Rng, n: number, size: () => number, room: number, ok: (u: number, v: number, r: number) => boolean = () => true): [number, number, number][] {
  const o: [number, number, number][] = [], there = [...l.ice, ...l.stacks], finds = inRegion(id).map((d) => ({ a: d.at, b: [d.at[0] + Math.sin(d.view[0]) * d.view[1], d.at[1] - Math.cos(d.view[0]) * d.view[1]] as const })); for (let i = 0; i < n * 60 && o.length < n; i++) {
    const a = R() * TAU, far = Math.sqrt(R()) * 96, u = Math.cos(a) * far, v = Math.sin(a) * far, r = size(); if (!clearOf(u, v, 14 + r) || !ok(u, v, r) || there.some((p) => Math.hypot(p.x - CENTRE.x - u, p.z - CENTRE.z - v) < Math.max(p.s[0], p.s[2]) + r + room) || o.some(([x, z, k]) => Math.hypot(x - u, z - v) < k + r + room)) continue;
    if (finds.some(({ a: p, b: q }) => { const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((u - p[0]) * dx + (v - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(u - p[0] - dx * t, v - p[1] - dz * t) < r + 7; })) continue; o.push([u, v, r]);
  } return o;
}
/** Icebergs of every size, two in five of them low enough for a dolphin to clear. */
function flotilla(l: Land, id: RegionId, R: Rng, n: number, ok?: (u: number, v: number, r: number) => boolean): Spot[] { let k = 0; return berths(l, id, R, n, () => (++k % 5 < 2 ? 2.6 + R() * 1.2 : 3.8 + R() ** 1.6 * 6.5), 4, ok).map(([u, v, r]) => ({ x: CENTRE.x + u, y: -r * 0.62, z: CENTRE.z + v, s: [r, r * (r < 3.9 ? 0.95 : 0.95 + R() * 0.45), r * (0.75 + R() * 0.4)], yaw: R() * 6 })); }
/** Sea stacks: layered rock from the seabed up into the air. Every third is a skerry, barely awash. */
function stacks(l: Land, id: RegionId, key: string, S: Stone, n: number, tall: number, ok?: (u: number, v: number, r: number) => boolean) {
  const R = rng(l.seed ^ 0x57ac ^ id.length * 977), at: Spot[] = berths(l, id, R, n, () => 2.6 + R() * 2.4, 6, ok).map(([u, v, r], i) => { const x = CENTRE.x + u, z = CENTRE.z + v, low = l.h(x, z) - 2, top = i % 3 === 1 ? 0.7 + R() * 0.7 : tall * (0.55 + R() * 0.6), h = (top - low) / 2; return { x, y: low + h, z, s: [r, h, r * (0.8 + R() * 0.35)], yaw: R() * 6 }; }); l.stacks.push(...at);
  const f = new LodField(l.root, strata(30, 34, 9), strata(12, 14, 9), l.mat(`${key} stack`, () => solid({ /* drawn out so tall, a stone's normals would all point up */ local: 'n /= vec3(dot(M[0].xyz, M[0].xyz), dot(M[1].xyz, M[1].xyz), dot(M[2].xyz, M[2].xyz));', frag: stoneFrag(S) })), at, { near: 44, far: 190 }), star = strataStar(9); f.firm = at.length; l.tuned.push(f); for (const p of at) l.solids.add(new Lump('sea-stack', p.x, p.y, p.z, p.s, star, p.yaw));
}
/** How far in under the Antarctic shelf a place is, and the snow on top of it. */
const shelfOver = (u: number, v: number) => { const e = 6 * noise2(u * 0.05, v * 0.05) + 2.5 * noise2(u * 0.16 + 4, v * 0.16), north = -20 - v + e, west = Math.min(-15 - u + e, 54 - v + e); return Math.max(north, west); };
const shelfTop = (u: number, v: number) => { const o = shelfOver(u, v), e = smooth(0, 5, o); return o < 0.4 ? -1e9 : 1 + e * (2.2 + 0.8 * noise2(u * 0.09, v * 0.09)); };
/** Fallen shafts of light through cracks, at the given places. */
const beams = (l: Land, at: [number, number, number][], tall: number, c: string, k: number, y = -0.5) => { l.glow.add(shafts(at.map(([u, v, r]) => ({ p: V(CENTRE.x + u, y, CENTRE.z + v), r, tall })), c, k)); };
const DUST = 'mix(vec3(.12, .85, 1.), mix(vec3(.25, 1., .55), vec3(.95, .25, .9), step(.5, fract(s.x * 7.))), step(.45, s.z))';

const SCENERY: Record<Exclude<RegionId, 'caribbean'>, (l: Land) => Generator<void, ((u: number, v: number) => number) | void>> = {
  'open-ocean': openSea,
  *chesapeake(l) {
    const { R } = l, id = 'chesapeake'; l.tuned.push(new LodField(l.root, cluster(R, 26, 7, 1, 0.42, 0.2, false), cluster(R, 9, 4, 1, 0.45, 0.34, false), l.mat('oyster', () => solid({ noShadow: true, frag: OYSTER })), spread(l, id, 560, 96, (u, v, y) => y > -17.4 && y < -9 && noise2(u * 0.045 + 8, v * 0.06) > -0.02, even(R, 0.7, 2.1, 0.9), ['#a59c88', '#8b8574', '#bfb59d', '#77705f'], 0.05), { near: 22, far: 80 }));
    yield;
    const cliff: Stone = { dark: '#7a6c4e', pale: '#d8c9a0', grow: 0.28, k: 0.16, more: 'float ly = fract(vW.y * .62 + a.r * .35); alb *= mix(.72, 1.12, smoothstep(.1, .5, ly)) * mix(1., .7, smoothstep(.86, .96, ly)); float sh = smoothstep(.76, .84, b.g) * step(.4, ly); alb = mix(alb, vec3(.86, .82, .72), sh * .7);' };
    yield;
    const face: Spot[] = []; for (let i = 0; i < 26; i++) { const u = -84 + i * 6.8 + R() * 3, v = -64 - 5 * -noise2(u * 0.05, 2) - R() * 7, x = CENTRE.x + u, z = CENTRE.z + v, s = 4 + R() * 4; face.push({ x, y: l.h(x, z) + 0.6, z, s: [s * 1.2, s * (0.75 + R() * 0.4), s * 0.8], yaw: (R() - 0.5) * 0.7 }); } boulders(l, 'cliff', cliff, face, 8, [strata(26, 34, 3), strata(9, 14, 3)], strataStar(3)); boulders(l, 'cliff', cliff, spread(l, id, 46, 90, (u, v) => clearOf(u, v), even(R, 0.5, 2.6, 0.7)), 8);
    yield;
    weeds(l, spread(l, id, 620, 90, (u, v, y) => y > -17.8 && noise2(u * 0.05, v * 0.05 + 30) > -0.05, () => { const s = 1.1 + R() * 1.5; return [s, s * 1.15, s]; }), WEED('vec3(.045, .10, .025)', 'vec3(.36, .50, .13)'), 18, 0.022);
  },
  *mediterranean(l) {
    const { R } = l, id = 'mediterranean', S: Stone = { dark: '#5f5a4c', pale: '#dccfae', grow: 0.4, moss: '#34472a', crust: '#b0705a' }, m = l.mat('limestone', () => solid({ frag: stoneFrag(S) })); gate(l, m, 14, 22, 17, 13, 1.9, 0.12, 3); gate(l, m, -16, 6, 13, 10, 1.6, 0.9, 6); gate(l, m, 30, -22, 19, 15, 2.3, -0.5, 11); gate(l, m, -52, 24, 15, 12, 1.8, 1.4, 15);
    yield;
    boulders(l, 'limestone', S, spread(l, id, 120, 104, (u, v) => clearOf(u, v), even(R, 0.6, 5.2, 0.8, 3))); stacks(l, id, 'limestone', S, 6, 8);
    yield;
    weeds(l, spread(l, id, 640, 92, (u, v) => noise2(u * 0.04 + 12, v * 0.04) > -0.02, () => { const s = 1 + R() * 1.4; return [s, s, s]; }), WEED('vec3(.03, .09, .03)', 'vec3(.30, .52, .12)'), 18, 0.026);
    yield;
    const drums = new Geo(); drums.tube([[0, -0.5, 0], [0, 0.5, 0]], [0.55, 0.53], 16, [0, 0, 0, 0]); const dg = drums.build(); l.tuned.push(new LodField(l.root, dg, dg, l.mat('marble', () => solid({ frag: stoneFrag({ dark: '#8a8576', pale: '#f0eadb', grow: 0.34, moss: '#3a4d2a', crust: '#b08a5a', k: 0.3 }), side: DoubleSide })), spread(l, id, 54, 84, (u, v) => Math.hypot(u + 34, v + 26) < 56, () => { const s = 0.8 + R() * 0.8; return [s, s * (0.8 + R() * 1.6), s]; }, undefined, -0.24, 5), { near: 40, far: 100 }));
    yield;
    l.tuned.push(...corals(l.root, R, spread(l, id, 130, 90, (_, __, y) => y > -30, () => [1, 1, 1]).map((s) => V(s.x, s.y + 0.1, s.z)), [0.5, 1.3], 0.05, l.q, ['#E2566B', '#F2A03D', '#E8D9B8', '#C04A58'])); beams(l, [[8, 28, 2.4], [-8, 20, 1.6], [20, 12, 2]], 26, '#BFE4FF', 0.08);
  },
  *pacific(l) {
    const { R } = l, id = 'pacific', S: Stone = { dark: '#23272c', pale: '#6d7478', grow: 0.7, moss: '#1d4a34', crust: '#7c3d62' }; boulders(l, 'basalt', S, spread(l, id, 130, 106, (u, v) => clearOf(u, v), even(R, 0.7, 6, 1, 3)), 21); stacks(l, id, 'basalt', S, 8, 10);
    yield;
    const kelp = spread(l, id, 150, 96, (u, v, y) => y > -44 && u < 44 && Math.abs(u - 6 - 9 * Math.sin(v * 0.045)) > 10 && noise2(u * 0.04 + 3, v * 0.04 + 9) > -0.12 && clearOf(u, v, 15) && Math.hypot(u + 22, v + 34) > 29 && Math.hypot(u + 11, v + 13) > 13 && Math.hypot(u - 6, v - 30) > 26, () => [1.7, 30, 1.7], undefined, 0.004); for (const k of kelp) { const s = 1.3 + R() * 0.7; k.s = [s, Math.min(-k.y - 0.6, 24 + R() * 14), s]; } l.tuned.push(kelpField({ solid: l.root, R, mat: l.mat }, kelp));
    yield;
    l.tuned.push(...corals(l.root, R, spread(l, id, 240, 92, (u, _, y) => y > -46 && u < 60, () => [1, 1, 1]).map((s) => V(s.x, s.y + 0.1, s.z)), [0.7, 2], 0.08, l.q)); weeds(l, spread(l, id, 260, 90, (u) => u < 50, () => { const s = 1.2 + R() * 2; return [s, s, s]; }), WEED('vec3(.10, .035, .05)', 'vec3(.52, .16, .20)'), 12, 0.06);
    yield;
    beams(l, [[2, 14, 2.6], [10, -4, 2], [-4, -14, 2.4], [16, 48, 1.8]], 34, '#D6F2FF', 0.085); l.motes(new Glints(l.glow, R, 900, { mode: 'float', box: 46, size: 0.075, colour: DUST }));
  },
  *antarctica(l) {
    const { R } = l, id = 'antarctica', S: Stone = { dark: '#252b34', pale: '#77828e', grow: 0.22, moss: '#24413f', crust: '#8b5f6c', frost: 0.75 }; boulders(l, 'antrock', S, spread(l, id, 120, 104, (u, v) => clearOf(u, v), even(R, 0.6, 4.6, 0.8, 3)), 31);
    yield;
    /* the shelf: a snowfield above, and below it a ceiling of old ice split by glowing cracks */ const over = shelfOver, under = (u: number, v: number) => { const k = smooth(0, 5, over(u, v)); return 1 - k * (5.6 + 1.7 * noise2(u * 0.07, v * 0.07 + 2) + 0.7 * noise2(u * 0.23, v * 0.23)); };
    yield;
    const g = new Geo(), n = Math.round(56 + 44 * l.q), W = 216, st = W / n, id2 = new Int32Array((n + 1) * (n + 1) * 2).fill(-1); const at = (i: number, j: number, top: number) => { const k = (j * (n + 1) + i) * 2 + top; if (id2[k] >= 0) return id2[k]; const u = -W / 2 + i * st, v = -W / 2 + j * st, e = smooth(0, 5, over(u, v)); return (id2[k] = g.v(CENTRE.x + u, top ? 1 + e * (2.2 + 0.8 * noise2(u * 0.09, v * 0.09)) : under(u, v), CENTRE.z + v, u, v, [top, e, 0, 0])); };
    yield;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = -W / 2 + (i + 0.5) * st, v = -W / 2 + (j + 0.5) * st; if (over(u, v) < -st * 0.7) continue; for (const t of [0, 1]) { const a = at(i, j, t), b = at(i + 1, j, t), c = at(i, j + 1, t), d = at(i + 1, j + 1, t); if (t) g.idx.push(a, c, b, b, c, d); else g.idx.push(a, b, c, b, d, c); } }
    yield;
    const roof = new Mesh(g.build(), solid({ frag: iceFrag(0.8) + 'if (vPart.x < .5) { float wd = texture(uNoise, vW.xz * .021).r, r1 = abs(texture(uNoise, vW.xz * .017 + wd * .25).r - .5), r2 = abs(texture(uNoise, vW.zx * .041 + wd * .2).r - .5), cr = smoothstep(.020, .002, r1) + .6 * smoothstep(.012, .0, r2); emis += mix(vec3(.10, .75, 1.), vec3(.32, .30, 1.), smoothstep(.42, .6, wd)) * cr * 1.5 + vec3(.02, .16, .26) * (.4 + a.g); } else { alb = mix(vec3(.80, .87, .94), vec3(.97, .98, 1.), b.g); emis = vec3(0.); gloss = .1; }' })); l.root.add(roof);
    yield;
    beams(l, [[-24, 14, 2.2], [-34, 34, 3], [-46, 8, 2.6], [-26, -22, 2], [22, -40, 2.8], [34, -56, 2.2], [-40, -30, 3], [4, -76, 2.6], [-58, 30, 2.2], [40, -34, 1.6]], 32, '#38C8FF', 0.24, -5); beams(l, [[-30, 0, 1.8], [12, -60, 2.2], [-62, -14, 2.4], [-18, 44, 1.7]], 34, '#6A6CFF', 0.24, -5);
    yield;
    const fl: Spot[] = []; for (const [u, v, r] of [[26, 20, 8], [44, -4, 10], [22, 52, 6.5], [58, 34, 12], [-4, 66, 9], [78, 4, 13], [66, 70, 14], [-34, 78, 10], [16, 84, 9], [92, -34, 14], [12, 4, 4.2], [32, 36, 4.8], [48, 58, 7]]) fl.push({ x: CENTRE.x + u, y: -r * 0.62, z: CENTRE.z + v, s: [r, r * (0.95 + R() * 0.25), r * (0.75 + R() * 0.4)], yaw: R() * 6 }); { const Q = rng(l.seed ^ 0xbe26), open = (u: number, v: number, r: number) => [0, 1, 2, 3, 4, 5].every((k) => over(u + Math.cos(k * 1.05) * (r + 4), v + Math.sin(k * 1.05) * (r + 4)) < -1); l.ice.push(...fl); stacks(l, id, 'antrock', S, 5, 9, open); yield; const more = flotilla(l, id, Q, 20, open); l.ice.length -= fl.length; bergs(l, [...fl, ...more]); yield; floes(l, berths(l, id, Q, 34, () => 2.4 + Q() ** 2 * 4.6, 1.5, open).map(([u, v, k]) => ({ x: CENTRE.x + u, y: 0.1, z: CENTRE.z + v, s: [k, 0.5 + Q() * 0.45, k * (0.8 + Q() * 0.3)], yaw: Q() * 6 }))); }
    yield;
    l.tuned.push(...corals(l.root, R, spread(l, id, 130, 88, (_, __, y) => y > -50, () => [1, 1, 1]).map((s) => V(s.x, s.y + 0.1, s.z)), [0.5, 1.4], 0.16, l.q, ['#FF9F7A', '#F4E3C8', '#FFD27A', '#E88FB8'])); l.tuned.push(new LodField(l.root, sponge(R), sponge(R), solid({ noShadow: true, frag: coralFrag(0.1) }), spread(l, id, 90, 86, (_, __, y) => y > -50, () => { const s = 1 + R() * 2.2; return [s, s, s]; }, ['#F4D58A', '#E9E2D0', '#D98F6A']), { near: 24, far: 70 }));
    yield;
    l.motes(new Glints(l.glow, R, 800, { mode: 'float', box: 44, size: 0.07, colour: DUST })); return (u, v) => (over(u, v) > 0.6 ? under(u, v) : 1e3);
  },
  *arctic(l) {
    const { R } = l, id = 'arctic', S: Stone = { dark: '#14181f', pale: '#515b68', grow: 0.35, moss: '#2c4a30', crust: '#7d4a58', frost: 0.5 }; boulders(l, 'slate2', S, spread(l, id, 130, 104, (u, v) => clearOf(u, v), even(R, 0.6, 4.4, 0.7, 3)), 41);
    yield;
    const ice = l.mat('crystal', () => solid({ frag: iceFrag(1.15) })); gate(l, ice, 8, 16, 15, 17, 1.7, 0.1, 2, 9); gate(l, ice, -8, -14, 18, 19, 2, -0.35, 7, 9); gate(l, ice, 30, -6, 14, 15, 1.6, 0.9, 12, 9); gate(l, ice, 20, -44, 20, 21, 2.2, 0.2, 19, 9);
    yield;
    const fl: Spot[] = [], put: [number, number, number][] = []; for (let i = 0; i < 700 && fl.length < 92; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 118, u = Math.cos(a) * r, v = Math.sin(a) * r, k = 3 + R() ** 2 * 8; if (!clearOf(u, v, 13 + k) || put.some(([x, z, s]) => Math.hypot(x - u, z - v) < (s + k) * 0.97)) continue; put.push([u, v, k]); fl.push({ x: CENTRE.x + u, y: 0.1, z: CENTRE.z + v, s: [k, 0.55 + R() * 0.5, k * (0.8 + R() * 0.3)], yaw: R() * 6 }); }
    yield; /* bergs and stacks stand among it, and the plates that were in their way have moved off */ const Q = rng(l.seed ^ 0xa5c7), gates = [[8, 16], [-8, -14], [30, -6], [20, -44]], open = (u: number, v: number, r: number) => gates.every(([x, z]) => Math.hypot(u - x, v - z) > r + 13); const big = flotilla(l, id, Q, 22, open); bergs(l, big); yield; stacks(l, id, 'slate2', S, 6, 10, open); yield; const clear = fl.filter((p) => [...big, ...l.stacks].every((b) => Math.hypot(b.x - p.x, b.z - p.z) > Math.max(b.s[0], b.s[2]) + p.s[0] * 0.9 + 1)); fl.length = 0; fl.push(...clear);
    floes(l, fl);
    yield;
    weeds(l, spread(l, id, 330, 88, (_, __, y) => y > -40, () => { const s = 1.4 + R() * 2.2; return [s, s * 1.2, s]; }), WEED('vec3(.05, .06, .02)', 'vec3(.36, .30, .09)'), 12, 0.06); l.tuned.push(...corals(l.root, R, spread(l, id, 130, 84, (_, __, y) => y > -44, () => [1, 1, 1]).map((s) => V(s.x, s.y + 0.1, s.z)), [0.5, 1.4], 0.14, l.q, ['#FF8A9E', '#F6E6D8', '#FFB26B', '#C99BFF']));
    yield;
    beams(l, [[4, 26, 2.2], [-14, 10, 1.8], [18, 2, 2.4], [-24, -10, 2], [8, -30, 2.6], [34, 14, 1.8], [-40, 20, 2.2]], 30, '#6CFFC8', 0.15); l.motes(new Glints(l.glow, R, 700, { mode: 'float', box: 44, size: 0.07, colour: DUST }));
  },
  *'great-barrier-reef'(l) {
    const { R } = l, id = 'great-barrier-reef', S: Stone = { dark: '#5a4148', pale: '#c79f92', grow: 0.9, moss: '#5f3f7b', crust: '#e08a6a', k: 0.24 }, m = l.mat('bommie', () => solid({ frag: stoneFrag(S) })); gate(l, m, 6, 12, 14, 10.5, 1.7, 0.1, 4); gate(l, m, 26, -8, 12, 9.5, 1.5, 0.8, 9); gate(l, m, -30, 8, 13, 10, 1.6, -0.6, 14);
    yield;
    const heads = spread(l, id, 84, 92, (u, v, y) => clearOf(u, v) && y > -24, even(R, 1.2, 4.2, 1.15, 1.6), undefined, 0.25); for (const h of heads) h.s[1] = Math.min(h.s[1], -h.y - 3); boulders(l, 'bommie', S, heads, 51, undefined, undefined, 'coral'); stacks(l, id, 'bommie', S, 6, 2.2); const on = [...spread(l, id, 760, 90, (u, v, y) => y > -23 && noise2(u * 0.05 + 11, v * 0.05 + 2) > -0.18, () => [1, 1, 1]).map((s) => V(s.x, s.y + 0.1, s.z))]; for (const h of heads) for (let i = 0; i < 5; i++) { const a = R() * TAU, e = 0.5 + R() * 1; on.push(V(h.x + Math.cos(a) * Math.cos(e) * h.s[0] * 0.95, h.y + Math.sin(e) * h.s[1] * 0.95, h.z + Math.sin(a) * Math.cos(e) * h.s[2] * 0.95)); }
    yield;
    for (let i = on.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [on[i], on[j]] = [on[j], on[i]]; } l.tuned.push(...corals(l.root, R, on, [0.9, 2.4], 0.14, l.q));
    yield;
    const table = new Geo(); table.tube([[0, -0.1, 0], [0.03, 0.3, 0], [0, 0.55, 0.02]], [0.13, 0.09, 0.2], 9, [0, 0, 0, 0], 2); table.blob([0, 0.62, 0], [1, 0.07, 1], 8, 28, [1, 0, 0, 0], (x, _, z) => 1 + 0.12 * noise2(x * 5, z * 5)); const tg = table.build(), tm = new Geo(); tm.blob([0, 0.6, 0], [1, 0.08, 1], 4, 10, [1, 0, 0, 0]); l.tuned.push(new LodField(l.root, tg, tm.build(), solid({ noShadow: true, frag: 'vec4 a = texture(uNoise, vO.xz * 2.4 + vO.y), b = texture(uNoise, vO.xz * 7.); float e = smoothstep(.72, 1., length(vO.xz)); alb = mix(vTint * .5, vTint, a.g * .5 + b.g * .6); alb = mix(alb, FOAM, e * .55); N = normalize(N + vec3(b.b - .5, 0., b.a - .5) * 1.3); sss = .3; ao = .6 + .4 * b.g;' }), spread(l, id, 150, 88, (_, __, y) => y > -23, () => { const s = 0.8 + R() * 1.7; return [s, s, s]; }, ['#B98AD9', '#E8B06A', '#6FC9B8', '#E58AA8']), { near: 24, far: 80 }));
    yield;
    l.tuned.push(new LodField(l.root, sponge(R), sponge(R), solid({ noShadow: true, frag: coralFrag(0.06) }), spread(l, id, 130, 86, (_, __, y) => y > -24, () => { const s = 0.9 + R() * 1.4; return [s, s, s]; }, ['#FFB13D', '#D96C8A', '#9F7BFF', '#8FD694']), { near: 22, far: 70 })); beams(l, [[4, 26, 2.2], [-6, 4, 2], [16, -12, 2.4]], 20, '#EFFFE0', 0.085);
  },
  *'mariana-trench'(l) {
    const { R } = l, id = 'mariana-trench', S: Stone = { dark: '#0e0d11', pale: '#46414a', grow: 0.16, moss: '#17343a', crust: '#5a2a3c', k: 0.15, more: 'emis = vec3(1.5, .34, .05) * smoothstep(.016, .0, abs(m.r - .5)) * smoothstep(-128., -152., vW.y) * .9;' };
    yield;
    boulders(l, 'lava', S, spread(l, id, 210, 104, () => true, even(R, 0.8, 7.5, 1.1, 2.6)), 61); /* columns of basalt on the walls */ const col: Spot[] = spread(l, id, 90, 86, (u, v, y) => y < -46 && y > -140 && Math.abs(u - trenchX(v)) > 18, () => { const s = 1.2 + R() * 1.6; return [s, s * (3 + R() * 4), s]; }, undefined, 0.35, 0.2), hex = (n: number) => { const g = new Geo(); for (let k = 0; k < n; k++) { const a = k * 2.4, r = k ? 0.95 : 0, t = 1 - 0.09 * k; g.tube([[Math.cos(a) * r, -0.3, Math.sin(a) * r], [Math.cos(a) * r, t, Math.sin(a) * r]], [0.56, 0.52], 6, [0, 0, k, 0]); } return g.build(); }; l.tuned.push(new LodField(l.root, hex(7), hex(3), l.mat('lava', () => solid({ frag: stoneFrag(S) })), col, { near: 40, far: 110 })); (l.tuned[l.tuned.length - 1] as LodField).firm = col.length; for (const p of col) l.solids.add(new Slab('rock', p.x, p.y, p.z, p.s, { rim: () => 1.38, up: 0.8, down: 0.3 }, p.yaw));
    yield;
    const NEON = ['#2BF0FF', '#7C5CFF', '#38FFB0', '#FF4FC0'], low = (_: number, __: number, y: number) => y < -40; weeds(l, spread(l, id, 620, 90, low, () => { const s = 1.2 + R() * 2.4; return [s, s * 1.3, s]; }, NEON), WEED('vTint * .03', 'vTint * .16', 'emis = vTint * (smoothstep(.55, 1., vUv.y) * 1.1 + .05) * (.65 + .35 * sin(uTime * 1.4 - vUv.y * 5. + vW.x));'), 11, 0.03);
    yield;
    const bulb = new Geo(); bulb.tube([[0, -0.1, 0], [0.05, 0.6, 0], [0, 1.1, 0.04]], [0.05, 0.035, 0.03], 6, [0, 0, 0, 0], 3); bulb.blob([0, 1.25, 0.04], [0.2, 0.24, 0.2], 8, 12, [1, 0, 0, 0]); for (let i = 0; i < 4; i++) bulb.blob([Math.cos(i * 1.6) * 0.3, 0.12, Math.sin(i * 1.6) * 0.3], [0.13, 0.17, 0.13], 5, 8, [1, 0, i, 0]); const bl = new Geo(); bl.blob([0, 1.2, 0], [0.22, 0.26, 0.22], 3, 6, [1, 0, 0, 0]); l.tuned.push(new LodField(l.root, bulb.build(), bl.build(), solid({ noShadow: true, world: SWAYS, frag: 'float f = pow(max(1. - abs(dot(N, V)), 1e-4), 1.6); alb = vTint * .1; emis = vPart.x > .5 ? vTint * (.35 + 1.5 * f) * (.7 + .3 * sin(uTime * 1.2 + vW.x * 2. + vPart.z)) : vTint * .06; gloss = .5;' }), spread(l, id, 260, 88, low, even(R, 0.7, 2.6, 1.1), NEON), { near: 26, far: 90 }));
    yield;
    l.motes(new Glints(l.glow, R, 1500, { mode: 'float', box: 50, size: 0.095, colour: DUST })); const cracks: Vector3[] = []; for (let v = -86; v < 90; v += 19) { if (Math.abs(v + 34) < 28) continue; const x = CENTRE.x + trenchX(v) + (R() - 0.5) * 10, z = CENTRE.z + v; cracks.push(V(x, l.h(x, z), z)); } l.tuned.push(new Glints(l.glow, R, 260, { mode: 'rise', from: cracks, tall: 22, spread: 1.6, size: 0.12, colour: 'mix(vec3(2., .7, .12), vec3(1.4, .25, .05), s.z)' }));
  },
};
