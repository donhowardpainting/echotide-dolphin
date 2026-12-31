import { setFurDetail } from '../creatures/lod';
import { DepthTexture, DoubleSide, Group, Matrix4, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, RedFormat, Scene, ShaderMaterial, UnsignedIntType, Vector3, WebGLRenderTarget, Mesh, type WebGLRenderer } from 'three';
import { Creature, NEWCOMERS, type Env } from '../creatures/Creature';
import { footOf } from '../animals/Locomotion';
import { loosen, stance } from '../animals/Solidity';
import { Ecosystem, type Habitat, type WildHooks } from '../creatures/Ecosystem';
import { Jellies, School } from '../creatures/School';
import { G, setClimate, sunUnder } from '../core/globals';
import { clamp, damp, rng, TAU } from '../core/math';
import { COUNTRIES, FAUNA, type Climate, type Country } from '../core/countries';
import { isInsect, type OceanForm } from '../core/forms';
import { still } from '../core/motion';
import { SPECIMEN } from '../core/genome';
import type { Moment } from '../creatures/Feel';
import { REST } from '../creatures/Octopus';
import { setPlumage } from '../creatures/wild';
import { Particles, Pulses, Rings, Splashes, BUBBLE, LIT, INK, MIST, SAND, SPARK, SPRAY } from './Effects';
import { world } from '../core/WorldState';
import { Biomes } from './Biomes';
import { Drift } from './Drift';
import { Elements } from './Elements';
import { Flora } from './Flora';
import { BALL, Lump, Solids } from './Solids';
import { oceanSkin, skyDome } from './SeaSkin';
import { Island } from './Island';
import { Streaks } from './Streaks';
import { Thermals, type Column } from './Thermals';
import { channelX, REEF_C, Terrain, type Bed, TIDE } from './Terrain';
import type { WorldRegion } from './WorldRegions';
import { OPEN } from '../core/regions';

type Home = [x: number, z: number, orbit: number, depth: number];
/** Where each species lives. Entries past the end wrap around with an offset. Flyers read depth as height above ground. */
const HOMES: Record<OceanForm, Home[]> = {
  dolphin: [[0, 2, 7, -5], [6, -20, 8, -4.6], [-12, -30, 10, -4], [-20, 14, 9, -3.6], [18, 12, 9, -4.4]],
  whale: [[66, -24, 26, -13], [58, -70, 24, -15]], manta: [[9, -26, 9, -5.2], [-16, -46, 11, -5], [30, 14, 12, -6.5], [-6, 10, 10, -4.2], [20, -52, 11, -5]],
  turtle: [[-6, -8, 5.5, -6.6], [12, 6, 6, -6], [-18, -28, 7, -5.4], [-22, 2, 6, -4.6], [4, 22, 6, -5.2], [16, -30, 6, -5.6]],
  fish: [[3, -3, 2.4, -7.6], [-6, -13, 2.4, -7.6], [10, -27, 2.4, -7.6], [16, -12, 2.4, -7.6], [19, 15, 3.2, -6.2]], crab: [],
  orca: [[40, 8, 19, -6.5]], shark: [[34, -14, 11, -8.5], [30, 26, 12, -8], [32, -52, 13, -8.5], [-14, -22, 13, -5.5]],
  bird: [[-52, -8, 24, 11], [-78, -22, 26, 17], [-30, 6, 28, 13], [-90, -30, 22, 22], [-60, 20, 20, 9], [-20, -40, 30, 18]], butterfly: [], dragonfly: [],
  octopus: [[-6.5, -5, 2.6, -9], [12, -11, 2.8, -9], [-15, -22, 2.8, -9]], squid: [[9, -15, 6.5, -4.4], [11.5, -17.5, 6.5, -5], [-13, -4, 7, -4.2]], 'giant-squid': [[64, -34, 19, -33]], custom: [[3, 4, 8, -5]],
  urchin: [[2, 8, 0.5, 0], [-6, -9, 0.5, 0], [9, -14, 0.5, 0], [-12, -20, 0.5, 0]], 'sea-lion': [[-20, 6, 7, -2.6], [-24, -12, 8, -3]], sardine: [[7, -8, 2.2, -4.6], [8.5, -9, 2.4, -5], [6, -10, 2.2, -4.2], [9, -7, 2.4, -4.8], [7.5, -11, 2.6, -5.2], [10, -9, 2.4, -4.4]],
  human: [[8, 5, 6, -1.7]], jellyfish: [[-3, 5, 1.6, -3.4], [5, -3, 1.8, -3.9], [-9, -12, 1.8, -3.2], [14, 9, 1.8, -3.6]], chicken: [], frog: [],
};
/** Pod places relative to the matriarch: right, up, behind. The last body is always her calf, tucked in at her side. */
const POD: [number, number, number][] = [[0, 0, 0], [-5.8, -0.6, 2.4], [3.8, 1.1, -7.6]], CALF: [number, number, number] = [2.5, -0.75, -0.3];
/** Animals that belong to one shore, and stay on it. */
export const LOCAL: ReadonlySet<OceanForm> = new Set<OceanForm>(['crab', 'butterfly', 'dragonfly', 'urchin', 'chicken', 'frog']);
const NONE: readonly Vector3[] = [];
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), UP = V(0, 1, 0), F = V(), A = V(), B = V();

/** Where hot rock comes through when iron is forged or the plates crack: along the sand channel and down the canyon's edge. */
const VENTS: [number, number][] = [[7, 5], [-6, 2], [11, -12], [-13, -16], [4, -31], [20, 2], [-19, 12], [28, -26], [48, -8]];
/** Warm air over the sea and the shore. The last is a small one, for small wings, and is moved to wherever the meadow is. */
const AIR: Column[] = [[-46, 6, 11, 4.6, 0.5, 44], [-76, -34, 13, 5.2, 1, 52], [-14, -34, 10, 4.2, 0.5, 40], [18, 16, 11, 4.4, 0.5, 42], [44, -46, 12, 4.8, 0.5, 48], [-58, 48, 12, 4.6, 0.5, 46], [0, 0, 2.4, 3.6, 0.2, 9]];
/** The hunters at the top, which carbon makes larger. */
const APEX = new Set<OceanForm>(['shark', 'orca', 'giant-squid']);

/** A photograph of the ground from the sun, and where it was taken from. */
interface Shade { rt: WebGLRenderTarget; m: Matrix4 }
/** The ground of another sea and the shadows on it. */
export interface Basin { bed: Bed; shade: Shade }
const sunCam = (d: Vector3) => { const c = new OrthographicCamera(-104, 104, 104, -104, 1, 260); c.position.set(-20, -2, -18).addScaledVector(d, 130); c.lookAt(-20, -2, -18); c.updateMatrixWorld(); return c; };

/** The living reef. It never unloads and never pauses while you are in it: every body you leave keeps swimming. */
export class Reef implements Habitat {
  readonly scene = new Scene(); readonly cam = new PerspectiveCamera(60, 1, 0.05, 2600); /** Everybody alive in the current country. */ creatures: Creature[] = []; private readonly pool: Creature[] = []; country: Country; readonly island: Island;
  readonly ter = new Terrain(); readonly flora: Flora; readonly school: School; readonly jellies: Jellies; readonly fx: Particles; readonly rings: Rings; readonly pulses = new Pulses(); readonly streaks: Streaks; readonly splashes = new Splashes(); readonly thermals: Thermals;
  readonly env: Env; readonly eco: Ecosystem; readonly elements: Elements; /** Kelp canyon, glowing abyss and shipwreck trench, beyond the edges of the reef. */ readonly biomes: Biomes; private readonly root = new Group(); private statics = new Group(); private bg: Mesh; private drift: Drift; private readonly homeShade: Shade; private shade: Shade; private basin: Basin | null = null; /** The home reef's shadows were lost while you were away. */ private faded = false; private readonly dark = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false }); above = 0; t = 0; private rnd; /** The dice of the animals that came later, so that theirs never move anybody else's. */ private late = rng(1); energyT = 0;

  constructor(private r: WebGLRenderer, readonly seed: number, country: Country, q: { detail: number; shadow: number }, on: Pick<Env, 'landed' | 'thread' | 'trick'> & { splash(c: Creature, v: number, out: boolean): void; dashed(c: Creature): void; moment(c: Creature, k: Moment, power: number): void; wild: WildHooks }) {
    setFurDetail(q.detail); this.country = country; const s = this.scene, root = this.root; s.add(this.statics, root); this.statics.add(this.ter.mesh); this.flora = new Flora(root, this.statics, this.ter, seed, q.detail); this.ter.dig(); this.rnd = rng(seed); this.late = rng(seed ^ 0xa417); this.island = new Island(root, this.statics, this.ter, this.flora, seed, q.detail);
    this.fx = new Particles(s); this.rings = new Rings(s); this.streaks = new Streaks(s); this.school = new School(s, 280, seed); this.jellies = new Jellies(s, 11, seed); this.thermals = new Thermals(s, AIR.map((c) => [...c] as Column));
    this.env = { t: 0, view: { yaw: 0, pitch: 0 }, dashed: (c) => { this.dashed(c); on.dashed(c); }, ter: this.ter, flora: this.flora, rnd: () => this.rnd(), landed: on.landed, thread: on.thread, trick: (c, id) => { this.fling(c, 48); on.trick(c, id); }, surf: (x, z) => this.ter.surf(x, z, this.t), ground: (x, z, feet) => this.groundAt(x, z, feet), solids: () => this.solids, perches: () => (this.abroad ? NONE : this.island.perches), splash: (c, v, out) => { this.splash(c, v, out); on.splash(c, v, out); }, lift: (p) => this.thermals.lift(p), wake: (c) => this.bow(c), moment: (c, k, p) => { this.moment(c, k, p); on.moment(c, k, p); } };
    const most = (f: OceanForm) => Math.max(FAUNA[f], ...Object.values(COUNTRIES).map((c) => c.fauna[f] ?? 0));
    for (const f of Object.keys(FAUNA) as OceanForm[]) for (let i = 0; i < most(f); i++) { const c = new Creature(f, this.pool.length, f in NEWCOMERS ? this.late : this.env.rnd); this.pool.push(c); s.add(c.skin.mesh); }

    s.add(oceanSkin(), (this.bg = skyDome()));
    this.drift = new Drift(s, this.rnd); this.elements = new Elements(s, { height: (x, z) => this.ter.height(x, z), surf: (x, z) => this.ter.surf(x, z, this.t), fx: this.fx, rings: this.rings, pulses: this.pulses }, seed, VENTS, q.detail); this.biomes = new Biomes(s, this.ter, this, seed, q.detail);

    this.eco = new Ecosystem(this, seed, on.wild);
    /* only its depth is ever read, so the colour it must have is the smallest there is */ this.shade = this.homeShade = this.newShade(q.shadow); this.settle(this.country);
  }
  /** The sun only moves when you change country, so static shadows are photographed once per coast. */
  bakeShadow() {
    this.region?.cast();
    const c = sunCam(G.uSunW.value), s = new Scene(); s.overrideMaterial = this.dark; s.add(this.statics); this.faded = this.abroad;
    G.uShadow.value = null; this.r.setRenderTarget(this.shade.rt); this.r.clear(); this.r.render(s, c); this.r.setRenderTarget(null); this.scene.add(this.statics); this.shade.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.shadeIn(); G.host = this;
  }
  private newShade(n: number): Shade { return { rt: new WebGLRenderTarget(n, n, { format: RedFormat, depthTexture: new DepthTexture(n, n, UnsignedIntType) }), m: new Matrix4() }; }
  private shadeIn() { G.uShadow.value = this.shade.rt.depthTexture; G.uShadowM.value.copy(this.shade.m); }
  /** Take back the shared light, ground and shadow uniforms after another era has been drawn. */
  bind() { if (G.host === this) return; G.host = this; setClimate(this.country); G.uHeight.value = this.ter.tex; this.shadeIn(); G.uDusk.value = 0; G.uEchoK.value = 0; }
  /** Become a different coast: light, water, land, plants and wildlife, then start everyone at home. */
  settle(c: Country) {
    if (this.abroad) this.onHome(); this.country = c; setClimate(c); setPlumage(c); this.ter.sculpt(c); this.island.show(c); this.pave(); this.elements.place(); { const a = this.thermals.columns, k = a[a.length - 1], m = this.island.meadow, y = this.ter.height(m.x + 3.5, m.z - 3); k[0] = m.x + 3.5; k[1] = m.z - 3; k[4] = y + 0.2; k[5] = y + 8; this.thermals.place(); } this.bakeShadow(); const n: Partial<Record<OceanForm, number>> = {};
    for (const k of this.pool) { const i = n[k.form] ?? 0; n[k.form] = i + 1; k.active = k.form === 'custom' || i < (c.fauna[k.form] ?? FAUNA[k.form]); k.skin.mesh.visible = k.active; } this.creatures = this.pool.filter((k) => k.active); this.reset();
  }
  /** What is solid on the home reef: coral heads, this coast's boulders, and the ship in the trench. */ private readonly own = new Solids();
  private pave() { const S = this.own, d = this.flora.domes; S.clear(); S.paved = true; for (const kind of ['coral', 'rock'] as const) for (const k of d[kind]) S.add(new Lump(kind, k.x, k.y, k.z, [k.r, k.r * 0.86, k.r], BALL)); this.biomes.solids(S); }
  /** Everything here that cannot be swum through. */ get solids(): Solids { return this.abroad ? this.region!.solids : this.own; }
  // ------------------------------------------------------------ other seas
  /** What has been built over this ground from elsewhere, or on the home reef the landmarks added to it. */ region: WorldRegion | null = null; /** Somebody needs the home reef back at once. */ onHome = () => {};
  /** In a sea that is not the home reef. */ get abroad() { return !!this.region?.ground; }
  /** Work out a region's ground and photograph its shadows, a little at a time, while this sea goes on as it is. */
  *survey(p: WorldRegion, sky: Climate): Generator<'gpu' | void, Basin> {
    const r = this.r, s = new Scene(), bed = yield* this.ter.dredge(p.ground!), shade = this.newShade(this.homeShade.rt.width), c = sunCam(sunUnder(sky)), land = new Mesh(bed.g), all: Mesh[] = [], n = bed.g.index!.count, part = Math.ceil(n / 18) * 3; let done = false; shade.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); land.frustumCulled = false; s.overrideMaterial = this.dark; s.add(land);
    const shoot = (clear = false) => { const was = r.getRenderTarget(), ac = r.autoClear; r.setRenderTarget(shade.rt); r.autoClear = false; if (clear) r.clear(); r.render(s, c); r.autoClear = ac; r.setRenderTarget(was); };
    try {
      r.initTexture(bed.tex); yield 'gpu'; if (p.id === OPEN) { /* too deep and too wide for a photograph: everything out there stands in the light */ land.visible = false; shoot(true); done = true; return { bed, shade }; } for (let i = 0; i < n; i += part) { bed.g.setDrawRange(i, part); shoot(i === 0); yield 'gpu'; } bed.g.setDrawRange(0, Infinity); land.visible = false;
      p.cast(); yield; s.add(p.solid); p.solid.traverse((o) => { if ((o as Mesh).isMesh && o.visible) all.push(o as Mesh); }); for (const m of all) m.visible = false; for (const m of all) { m.visible = true; shoot(); m.visible = false; yield 'gpu'; } done = true; return { bed, shade };
    } finally { for (const m of all) m.visible = true; p.solid.removeFromParent(); if (!done) for (const _ of this.drain({ bed, shade })); }
  }
  /** Give another sea's ground and shadows back. */ *drain(b: Basin): Generator<void> { Terrain.fill(b.bed); yield; b.shade.rt.depthTexture?.dispose(); b.shade.rt.dispose(); }
  /**
   * Put a region's ground, scenery, colliders and wildlife in place of what is here. The home reef is only hidden, so coming back costs nothing.
   * @param basin what `survey` made of it; the home reef has its own. @returns the basin that was in use, to be given back.
   */
  wander(p: WorldRegion, sky: Climate | null, absent: readonly OceanForm[] = [], basin: Basin | null = null): Basin | null {
    const was = this.abroad, old = this.region; if (old) { old.solid.removeFromParent(); old.glow.removeFromParent(); } this.region = p; const away = (TIDE.abroad = this.abroad); TIDE.free = p.id === OPEN; this.ter.mesh.visible = !TIDE.free; if (!TIDE.free) this.school.settle(); setClimate(sky ?? this.country); const spent = this.basin; this.basin = basin; if (away || was) { this.ter.lay(basin?.bed ?? null); this.shade = basin?.shade ?? this.homeShade; this.shadeIn(); }
    for (const o of [this.root, ...this.statics.children, ...Object.values(this.biomes['groups'])]) { if (o === this.ter.mesh) continue; if (away) { o.userData.home ??= o.visible; o.visible = false; } else if ('home' in o.userData) { o.visible = o.userData.home as boolean; delete o.userData.home; } }
    if (p) { this.statics.add(p.solid); this.scene.add(p.glow); } this.env.flora = p ? Object.create(this.flora, { near: { value: away ? p.near : (x: number, z: number) => { const a = this.flora.near(x, z), b = p.near(x, z); return a && b ? [...a, ...b] : a ?? b; } }, arches: { value: away ? p.arches : [...this.flora.arches, ...p.arches] } }) as Flora : this.flora;
    if (away || was) { this.elements.place(); this.creatures = this.pool.filter((k) => k.active && (k.player || !away || !(LOCAL.has(k.form) || absent.includes(k.form)))); for (const k of this.pool) { k.skin.mesh.visible = this.creatures.includes(k); if (!k.active) continue; k.mind.rest(); k.perch = null; if (k.form === 'octopus' || !k.flyer) k.pos.y = Math.max(k.pos.y, this.ter.height(k.pos.x, k.pos.z) + k.m.clear * k.scale + 0.3); if (away) this.solids.free(k.pos, k.m.radius * k.scale + 0.2); loosen(k); } this.biomes.here = 'shallows'; } if (!away && (!was || this.faded)) this.bakeShadow(); return spent;
  }
  /** Highest walkable surface: sand, boulders and coral heads. */
  groundAt(x: number, z: number, feet?: number) { let y = this.ter.height(x, z); if (this.abroad) return feet === undefined ? y : Math.max(y, this.solids.deck(x, z, feet)); const n = this.flora.near(x, z); if (n) for (const d of n) { const q = d.r * d.r - (x - d.x) ** 2 - (z - d.z) ** 2; if (q > 0) y = Math.max(y, d.y + Math.sqrt(q) * 0.86); } return y; }

  reset() {
    this.rnd = rng(this.seed); this.late = rng(this.seed ^ 0xa417); this.t = 0; this.env.t = 0; for (const a of this.flora.arches) a.done = -99; this.fx.clear(); this.rings.clear(); this.streaks.clear(); this.pulses.clear(); this.splashes.clear(); this.school.reset(); G.uEnergy.value = 0; this.energyT = 0; this.elements.reset(); this.biomes.reset(); const k: Partial<Record<OceanForm, number>> = {};
    for (const c of this.creatures) this.apart(c, () => {
      if (c.stage) c.age(null); const i = (k[c.form] = (k[c.form] ?? -1) + 1); c.player = c.yours = c.isCalf = false; c.follow = c.pod = c.podId = null; c.scale = c.form === 'custom' ? SPECIMEN.genome.size : 1; c.vigor = 1; c.away = 0; c.glow = c.inking = 0; c.leapT = 7 + this.rnd() * 14; c.phase = this.rnd() * 6;
      if (c.form === 'crab') this.homeCrab(c, i); else if (c.form === 'chicken' || c.form === 'frog') { const m = this.island.meadow, s = this.strand(c.form === 'frog' ? 0.12 : 0.5, A); if (c.form === 'frog') c.anchor.set(s.x + (i - 1) * 0.5, 0, s.z + (i - 1) * 1.3); else c.anchor.set(m.x + (s.x - m.x) * (0.35 + 0.25 * i), 0, m.z + (s.z - m.z) * (0.35 + 0.25 * i) + (i - 1) * 1.6); c.orbit = c.form === 'frog' ? 0.8 : 1.8; c.depth = 0; } else if (isInsect(c.form)) { const m = this.island.meadow; c.anchor.set(m.x + (this.rnd() - 0.5) * 7, 0, m.z + (this.rnd() - 0.5) * 7); c.orbit = 1.6 + this.rnd() * 2.6; c.depth = 0.7 + this.rnd() * 0.7; c.perchT = 1 + this.rnd() * 9; }
      else { const H = HOMES[c.form], h = H[i % H.length], o = Math.floor(i / H.length) * 7; c.anchor.set(h[0] + o, 0, h[1] + o); c.orbit = h[2]; c.depth = h[3]; if (c.form === 'orca' && this.country.id === 'norway') { c.anchor.set(14, 0, -10); c.orbit = 17; c.depth = -5; } if (c.form === 'custom' && c.flyer) { c.anchor.set(-30, 0, 4); c.orbit = 20; c.depth = 10; } }
      const a = this.rnd() * TAU, r = c.form === 'crab' ? this.rnd() * 0.6 : c.orbit, x = c.anchor.x + Math.cos(a) * r, z = c.anchor.z + Math.sin(a) * r, dir = c.id % 2 ? 1 : -1, g = this.groundAt(x, z);
      const y = c.form === 'crab' ? g + 0.034 : c.form === 'octopus' ? g + REST : this.stands(c) ? g + this.stands(c) : c.flyer ? Math.max(g, 0) + c.depth : Math.max(c.depth, this.ter.height(x, z) + c.m.clear + 0.6); c.place(x, y, z, Math.atan2(Math.sin(a) * dir, -Math.cos(a) * dir)); c.pose(0.016);
    });
    this.formPod(); this.eco.reset(); this.env.t = 0;
  }
  /** Do this with the dice that belong to this body. */
  private apart(c: Creature, f: () => void) { if (!(c.form in NEWCOMERS)) { f(); return; } const was = this.rnd; this.rnd = this.late; try { f(); } finally { this.rnd = was; } }
  /** How high the middle of a body is when it stands on the ground, or 0 for those that never do. */
  private stands(c: Creature) { return c.gait === 'foot' || c.form === 'frog' ? footOf(c)!.h * c.unitScale : 0; }
  /** Walk from the meadow toward the open sea until the ground is this low. */
  strand(low: number, o = V()) { const m = this.island.meadow, dx = REEF_C.x - m.x, dz = REEF_C.z - m.z, l = Math.hypot(dx, dz) || 1; for (let d = 0; d < l; d += 0.4) { o.set(m.x + (dx / l) * d, 0, m.z + (dz / l) * d); if (this.ter.height(o.x, o.z) <= low) break; } o.y = this.groundAt(o.x, o.z); return o; }
  /** Set a crab down where a crab would live. */
  homestead(c: Creature) { this.homeCrab(c, 0); c.place(c.anchor.x, this.groundAt(c.anchor.x, c.anchor.z) + 0.034 * c.unitScale, c.anchor.z, 0.4); }
  /** Let the Lab's current design loose here. There is only ever one of it. */
  adopt(): Creature {
    this.dismiss(); const c = new Creature('custom', this.pool.reduce((m, k) => Math.max(m, k.id), 0) + 1, this.env.rnd); c.scale = SPECIMEN.genome.size; c.anchor.set(3, 0, 4); c.orbit = 8; c.depth = c.flyer ? 10 : -5; this.pool.push(c); this.creatures.push(c); this.scene.add(c.skin.mesh); return c;
  }
  dismiss() { const i = this.pool.findIndex((k) => k.form === 'custom'); if (i < 0) return; const c = this.pool[i]; this.pool.splice(i, 1); this.creatures = this.creatures.filter((k) => k !== c); this.scene.remove(c.skin.mesh); c.skin.mesh.geometry.dispose(); for (const k of this.creatures) { if (k.follow === c) k.follow = null; if (k.mind.foe === c) k.mind.rest(); } }
  private homeCrab(c: Creature, i: number) {
    const b = this.island.beach, spot = i === 0 ? V(channelX(4) + 0.4, 0, 4) : i === 1 ? V(channelX(-6) - 1.4, 0, -6) : i >= 12 ? V(b.x + (i % 2 ? -1.6 : 0.4), 0, b.z + (i - 13.5) * 2.2) : this.flora.crabSpots[i % this.flora.crabSpots.length]; c.anchor.copy(spot); c.orbit = 1.3; c.depth = 0;
  }
  private formPod() {
    const pod = this.creatures.filter((c) => c.form === 'orca'), lead = pod[0]; if (!lead) return;
    pod.forEach((c, i) => { const calf = i === pod.length - 1 && i > 0; c.podId = `${this.country.id}-pod`; c.isCalf = calf; if (i) { c.pod = lead; c.slot.set(...(calf ? CALF : POD[i])); c.scale = calf ? 0.48 : 0.9; c.anchor.copy(lead.anchor); c.orbit = lead.orbit; c.depth = lead.depth; this.fallIn(c); c.leapT += 6; } });
  }
  /** Put a follower exactly in its place. */
  fallIn(c: Creature) { const L = c.pod; if (!L) return; const s = Math.sin(L.yaw), k = Math.cos(L.yaw), S = c.slot, x = L.pos.x + k * S.x + s * S.z, z = L.pos.z - s * S.x + k * S.z; c.place(x, Math.max(L.pos.y + S.y, this.ter.height(x, z) + c.m.clear * c.scale), z, L.yaw); c.pose(0.016); }
  find(f: OceanForm, near: Vector3, not?: Creature | null): Creature { let b: Creature | null = null, d = 1e9; for (const c of this.creatures) if (c.form === f && c !== not) { const q = c.pos.distanceToSquared(near) * (c.yours ? 0.15 : 1) + (c.away > 0 ? 1e6 : 0) + (c.isCalf ? 1e4 : 0); if (q < d) { d = q; b = c; } } if (!b && this.abroad) { const v = this.visitor(f, near); if (v) return v; this.onHome(); return this.find(f, near, not); } if (b?.away) this.eco.comeBack(b); return b!; }

  /** Where there is ice to stand on, somebody small from the shore can be brought to stand on it. */
  private visitor(f: OceanForm, near: Vector3): Creature | null {
    if (f !== 'crab' && f !== 'chicken' && f !== 'frog') return null; const c = this.pool.find((k) => k.form === f && k.active && !k.player), s = this.solids.rests.filter((r) => r.kind === 'floe').sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z))[0]; if (!c || !s) return null;
    if (c.stage) c.age(null); c.away = 0; c.mind.rest(); c.place(s.x, s.top(s.x, s.z) + stance(c), s.z, 0); c.anchor.set(s.x, 0, s.z); c.deck = s; c.skin.mesh.visible = true; if (!this.creatures.includes(c)) this.creatures.push(c); return c;
  }
  private splash(c: Creature, v: number, out: boolean) {
    if (!out && c.flyer && !isInsect(c.form)) { this.crown(c); return; }
    const p = c.pos, tiny = isInsect(c.form) ? 0.12 : 1; if (c.gait === 'crab' || c.afoot) { this.sand(p, c.gait === 'crab' ? 7 : 4, 0.10); return; }
    const k = c.size / 2.5, s = clamp(v / 10, 0.3, 1.5), n = Math.round(clamp(300 * s * Math.sqrt(k), 14, 540)); if (v > 2.4) { const w = clamp(s * Math.sqrt(k) * 0.9, 0.4, 3); this.splashes.fire(p.x, p.z, w); if (!out && v > 6) this.splashes.fire(p.x + c.vel.x * 0.12, p.z + c.vel.z * 0.12, w * 0.55); } const y = this.ter.surf(p.x, p.z, this.t), R = this.env.rnd;
    for (let i = 0; i < n; i++) { const a = R() * 6.28, u = R(), o = (0.7 + u) * s * 2.1 * Math.sqrt(k), r = R() * 0.5 * k; this.fx.emit(SPRAY, p.x + Math.cos(a) * r, y + 0.1, p.z + Math.sin(a) * r, Math.cos(a) * o + c.vel.x * 0.28, (1.6 + R() * 6.4) * s * Math.sqrt(k), Math.sin(a) * o + c.vel.z * 0.28, (0.018 + Math.pow(R(), 5) * 0.15) * Math.sqrt(k), 0.8 + R() * 1.1); }
    for (let i = 0; i < n * 0.17; i++) { const a = R() * 6.28, u = R(); this.fx.emit(MIST, p.x + Math.cos(a) * 0.4 * k, y + 0.2, p.z + Math.sin(a) * 0.4 * k, Math.cos(a) * 1.6 * u + c.vel.x * 0.2, (1.5 + 4 * R()) * s, Math.sin(a) * 1.6 * u + c.vel.z * 0.2, (0.5 + R() * 0.8) * Math.sqrt(k), 0.9 + R() * 0.8); }
    if (out) for (let i = 0; i < n * 0.8; i++) { const u = R(), a = R() * 6.28, g = c.size * 0.12 * (1.3 - u); this.fx.emit(SPRAY, p.x + Math.cos(a) * g, y + 0.1, p.z + Math.sin(a) * g, c.vel.x * u * 0.8 + Math.cos(a) * 0.7, c.vel.y * u * 0.92, c.vel.z * u * 0.8 + Math.sin(a) * 0.7, (0.018 + Math.pow(R(), 4) * 0.11) * Math.sqrt(k), 1 + R() * 0.7); }
    for (let i = 0; i < n * (out ? 0.3 : 0.62); i++) { const a = R() * 6.28, r = R() * k; this.fx.emit(BUBBLE, p.x + Math.cos(a) * r, y - 0.4 * tiny - R() * 1.6 * k, p.z + Math.sin(a) * r, Math.cos(a) * 1.2 * tiny, -1.5 * R() * tiny, Math.sin(a) * 1.2 * tiny, (0.015 + Math.pow(R(), 3) * 0.09) * tiny, 1 + R() * 2); }
  }
  /** A diving bird goes in like a dart: a thin crown of drops round the hole it makes and a little air behind it, with no mist or wide foam to hide it. */
  private crown(c: Creature) {
    const p = c.pos, R = this.env.rnd, z = c.size, k = Math.sqrt(z / 1.5), y = this.ter.surf(p.x, p.z, this.t); this.splashes.fire(p.x, p.z, clamp(0.09 * k, 0.05, 0.2));
    for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU + R() * 0.1, u = R(), o = (1.3 + 0.9 * u) * k, r = z * (0.2 + 0.06 * R()); this.fx.emit(SPRAY, p.x + Math.cos(a) * r, y + 0.05, p.z + Math.sin(a) * r, Math.cos(a) * o + c.vel.x * 0.06, (1.8 + 3.4 * u) * k, Math.sin(a) * o + c.vel.z * 0.06, (0.035 + Math.pow(R(), 3) * 0.06) * k, 0.7 + R() * 0.5); }
    for (let i = 0; i < 26; i++) { const a = R() * TAU, r = z * (0.2 + 0.25 * R()); this.fx.emit(BUBBLE, p.x + Math.cos(a) * r, y - 0.1 - R() * 0.5, p.z + Math.sin(a) * r, Math.cos(a) * 0.5, -0.8 * R(), Math.sin(a) * 0.5, (0.015 + Math.pow(R(), 3) * 0.035) * k, 0.6 + R() * 0.8); }
  }
  /** Water thrown off a turning body, along the direction each part of it is moving. */
  private fling(c: Creature, n: number) {
    const R = this.env.rnd, q = c.skin.mesh.quaternion, w = 5.2 / Math.sqrt(c.m.flip), k = Math.sqrt(c.size / 2.5);
    for (let i = 0; i < n; i++) { const u = (R() - 0.5) * c.size * 0.9, a = R() * TAU, g = c.size * 0.11; A.set(Math.cos(a) * g, Math.sin(a) * g, u).applyQuaternion(q); B.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.1).addScaledVector(A, w * 0.42); this.fx.emit(SPRAY, c.pos.x + A.x, c.pos.y + A.y, c.pos.z + A.z, c.vel.x * 0.82 + B.x, c.vel.y * 0.8 + B.y + 0.6, c.vel.z * 0.82 + B.z, (0.012 + Math.pow(R(), 3) * 0.06) * k, 0.9 + R() * 0.8, R()); }
  }
  sand(p: Vector3, n: number, sp: number) { const R = this.env.rnd; for (let i = 0; i < n; i++) { const a = R() * 6.28, u = R(); this.fx.emit(SAND, p.x + Math.cos(a) * 0.05, p.y - 0.02, p.z + Math.sin(a) * 0.05, Math.cos(a) * sp * (0.4 + u) * 3, sp * (0.6 + R() * 2.6), Math.sin(a) * sp * (0.4 + u) * 3, 0.03 + R() * 0.08, 0.9 + R() * 1.1); } }

  /** The kick at the start of a dash: a ring of pushed water, then bubbles, or sand if there is ground to kick. */
  private dashed(c: Creature) {
    const p = c.pos, f = c.vel.length() > 0.3 ? F.copy(c.vel).normalize().clone() : c.forward(F).clone(), R = this.env.rnd, z = c.size; if (c !== this.star && p.distanceToSquared(this.cam.position) > 2500) return;
    if (c.afoot) { this.sand(p, c.form === 'crab' ? 18 : 9, 0.13); return; } this.rings.fire(0, A.copy(p).addScaledVector(f, -z * 0.2), f, -z * 0.9, z * 0.10, z * 0.62, 0.55, c.burst.def.tint, 0, 0.7); if (c.flyer || p.y > 0) return;
    const n = Math.round(26 + 6 * Math.sqrt(z)); for (let i = 0; i < n; i++) { const a = R() * TAU, r = z * 0.13 * Math.sqrt(R()), u = R() * z * 0.45; this.fx.emit(BUBBLE, p.x - f.x * u + Math.cos(a) * r, p.y - f.y * u + Math.sin(a) * r, p.z - f.z * u + Math.cos(a + 2) * r, -f.x * R() * z * 0.6, -f.y * R() * z * 0.6, -f.z * R() * z * 0.6, (0.008 + Math.pow(R(), 3) * 0.04) * Math.sqrt(z / 2.5), 0.7 + R() * 0.9); }
    if (c.form !== 'octopus' && c.form !== 'squid') return; /* the mantle slams shut: one hard column of water, straight back out of the siphon */ for (let i = 0; i < 3; i++) this.rings.fire(0, A.copy(p).addScaledVector(f, -z * 0.35), f, -z * (2.2 + i * 1.3), z * 0.05, z * (0.26 + i * 0.06), 0.6, c.burst.def.tint, i * 0.05, 0.7);
    for (let i = 0; i < 34; i++) { const v = z * (2 + 4 * R()), a = R() * TAU, r = z * 0.05; this.fx.emit(BUBBLE, p.x - f.x * z * 0.3 + Math.cos(a) * r, p.y - f.y * z * 0.3 + Math.sin(a) * r, p.z - f.z * z * 0.3 + Math.cos(a + 2) * r, -f.x * v, -f.y * v, -f.z * v, 0.006 + Math.pow(R(), 3) * 0.03, 0.6 + R() * 0.8); } if (c === this.star) this.env.moment(c, 'jet', 1);
  }
  /** The water a whale is already pushing: strongest at its shoulders and just behind, and only while it is under way. */
  private bow(c: Creature) {
    let k = 0; for (const o of this.creatures) { if (o === c || o.away > 0 || o.air || o.size < 9 || o.size < c.size * 2 || o.speed < 1.5) continue; const dx = c.pos.x - o.pos.x, dy = c.pos.y - o.pos.y, dz = c.pos.z - o.pos.z, L = o.size, d2 = dx * dx + dy * dy + dz * dz; if (d2 > L * L * 1.7) continue; const along = -(dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw)) / L, same = Math.cos(c.yaw - o.yaw); k = Math.max(k, clamp((1.3 - Math.sqrt(d2) / L) * 2.2, 0, 1) * clamp(1.4 - Math.abs(along + 0.15), 0, 1) * clamp((same - 0.3) * 2.5, 0, 1)); } return k;
  }
  /** What the sea and the sand show when a body does the thing it is best at. */
  private moment(c: Creature, k: Moment, power: number) {
    const p = c.pos, R = this.env.rnd, z = c.size, f = c.forward(F), fx = this.fx, y = this.ter.surf(p.x, p.z, this.t); switch (k) {
      case 'coast': this.rings.fire(0, p, f, -z * 0.5, z * 0.16, z * 0.5, 0.9, c.burst.def.tint, 0, 0.35); break;
      case 'ride': for (let i = 0; i < 18; i++) fx.emit(SPARK, p.x + (R() - 0.5) * z, p.y + (R() - 0.3) * 0.6, p.z + (R() - 0.5) * z, c.vel.x * 0.5 + (R() - 0.5) * 2, 0.6 + R() * 1.4, c.vel.z * 0.5 + (R() - 0.5) * 2, 0.02 + R() * 0.03, 0.8 + R() * 0.8, R() * 0.4); break;
      case 'vanish': this.rings.fire(1, p, UP, 0, z * 0.2, z * 0.75, 1.1, '#9FF0E0', 0, 0.35); for (let i = 0; i < 16; i++) { const a = R() * TAU, u = z * (0.25 + 0.3 * R()); fx.emit(SPARK, p.x + Math.cos(a) * u, p.y - 0.05 + R() * 0.2, p.z + Math.sin(a) * u, -Math.cos(a) * 0.2, 0.05, -Math.sin(a) * 0.2, 0.012 + R() * 0.012, 1.1 + R() * 0.7, 0.1); } break;
      case 'breath': c.mouth(A); for (let i = 0; i < 46; i++) { const a = R() * TAU, u = R() * 0.16; fx.emit(BUBBLE, A.x + Math.cos(a) * u, Math.min(A.y, y - 0.06) - R() * 0.5, A.z + Math.sin(a) * u, Math.cos(a) * 0.35, 0.3 + R() * 0.7, Math.sin(a) * 0.35, 0.008 + Math.pow(R(), 3) * 0.05, 1 + R() * 1.6); } for (let i = 0; i < 16; i++) fx.emit(MIST, A.x, y + 0.08, A.z, (R() - 0.5) * 0.5 + c.vel.x * 0.3, 0.7 + R() * 0.9, (R() - 0.5) * 0.5 + c.vel.z * 0.3, 0.10 + R() * 0.14, 0.7 + R() * 0.5); this.rings.fire(0, A.set(p.x, y - 0.05, p.z), UP, 0, 0.2, 1.8, 1.4, '#BFF6FF', 0, 0.5); break;
      case 'burrow': this.sand(p, 42, 0.15); break;
      case 'ambush': this.sand(p, Math.round(36 * power), 0.22); this.rings.fire(0, p, UP, 0, 0.04, 0.55 * power, 0.5, '#F2DFB6', 0, 0.7); break;
      case 'plunge': if (z > 0.5) { /* the drops are the crown's; this is the ring round it, and a blink of light that falls on things and never in front of them */ this.rings.fire(0, A.set(p.x, y + 0.04, p.z), UP, 0, z * 0.2, z * 0.7, 0.5, '#DDF6F4', 0, 0.3); this.pulses.fire(A, 16, 5, '#E6FBFF', 0.6); } else this.rings.fire(0, A.set(p.x, y + 0.01, p.z), UP, 0, z * 0.3, z * 4, 1.1, '#BFF6FF', 0, 0.45); break;
      case 'haul-out': case 'launch': this.sand(p, Math.round(10 + 20 * Math.min(1, z)), 0.10); for (let i = 0; i < 40 * Math.sqrt(z); i++) { const a = R() * TAU; fx.emit(SPRAY, p.x + Math.cos(a) * z * 0.3, y + 0.04, p.z + Math.sin(a) * z * 0.3, Math.cos(a) * z * 0.7, (0.4 + R() * 1.6) * Math.sqrt(z), Math.sin(a) * z * 0.7, (0.008 + R() * 0.02) * Math.sqrt(z), 0.6 + R() * 0.5); } break;
      case 'paddle': this.sand(p, 16, 0.10); for (let i = 0; i < 22; i++) fx.emit(BUBBLE, p.x + (R() - 0.5) * 0.2, p.y, p.z + (R() - 0.5) * 0.2, (R() - 0.5) * 0.4, 0.3 * R(), (R() - 0.5) * 0.4, 0.003 + R() * 0.007, 0.9 + R()); break;
      case 'settle': this.sand(p, 10, 0.08); break;
      case 'low-breath': c.mouth(A); for (let i = 0; i < 24; i++) fx.emit(BUBBLE, A.x + (R() - 0.5) * 0.1, A.y + R() * 0.2, A.z + (R() - 0.5) * 0.1, (R() - 0.5) * 0.3, 0.6 + R() * 0.5, (R() - 0.5) * 0.3, 0.006 + R() * 0.02, 1.5 + R()); break;
      case 'air': this.rings.fire(0, A.set(p.x, y + 0.02, p.z), UP, 0, 0.2, 1.5, 1.2, '#BFF6FF', 0, 0.5); for (let i = 0; i < 10; i++) fx.emit(MIST, p.x, y + 0.15, p.z, (R() - 0.5) * 0.4, 0.4 + R() * 0.4, (R() - 0.5) * 0.4, 0.06 + R() * 0.08, 0.6); break;
      case 'free': this.rings.fire(0, A.set(p.x, y + 0.01, p.z), UP, 0, z * 0.4, z * 6, 1.3, '#FFE2A8', 0, 0.6); for (let i = 0; i < 26; i++) { const a = R() * TAU, u = z * (0.2 + 0.5 * R()); fx.emit(SPARK, p.x + Math.cos(a) * u, y + 0.01, p.z + Math.sin(a) * u, Math.cos(a) * 0.12, 0.15 + R() * 0.4, Math.sin(a) * 0.12, 0.005 + R() * 0.008, 0.9 + R() * 0.8, 0.3 + R() * 0.6); } break;
      case 'jet': case 'leap': case 'splashdown': case 'soar': case 'dive': break;
    }
  }
  /** One puff of ink, pushed out of the siphon and partly carried along, so the cloud hangs where its maker can see it. */
  private ink(c: Creature, force: number) {
    const p = c.pos, R = this.env.rnd, a = R() * TAU, u = Math.pow(R(), 0.7), h = (R() - 0.35) * 1.2, v = (0.4 + 1.1 * u) * force, carry = 0.35 + 0.3 * R(); c.forward(B);
    this.fx.emit(INK, p.x - B.x * 0.3 + Math.cos(a) * 0.12, p.y + 0.05 + h * 0.12, p.z - B.z * 0.3 + Math.sin(a) * 0.12, Math.cos(a) * v + c.vel.x * carry, h * 0.9 * force + c.vel.y * carry, Math.sin(a) * v + c.vel.z * carry, 0.22 + R() * 0.30, 5.5 + R() * 4.5, R(), !c.player && !c.yours);
  }
  // ------------------------------------------------------------ marks the wildlife leaves
  /** Water punched aside: a white ring along the blow, a burst of bubbles, and a glitter of scales if a fish was caught. */
  impact(at: Vector3, dir: Vector3, size: number, scales: boolean) {
    const R = this.env.rnd; if (at.distanceToSquared(this.cam.position) > 4900) return; this.rings.fire(0, at, dir, 2.5, size * 0.2, size * 1.0, 0.42, '#F7FBF9', 0, 0.42); this.rings.fire(0, at, dir, 1, size * 0.1, size * 0.6, 0.5, '#BFF6FF', 0.06, 0.3); this.pulses.fire(at, 13, 5 + size * 2, '#BFF6FF', 0.4);
    for (let i = 0; i < 46; i++) { const a = R() * TAU, b = (R() - 0.5) * 2, s = (0.6 + R() * 2.6) * Math.sqrt(size); this.fx.emit(BUBBLE, at.x + (R() - 0.5) * size * 0.4, at.y + (R() - 0.5) * size * 0.4, at.z + (R() - 0.5) * size * 0.4, Math.cos(a) * s + dir.x * 2.4, b * s, Math.sin(a) * s + dir.z * 2.4, (0.012 + Math.pow(R(), 3) * 0.06) * Math.sqrt(size), 0.8 + R() * 1.2); }
    if (scales) for (let i = 0; i < 22; i++) this.fx.emit(SPARK, at.x, at.y, at.z, (R() - 0.5) * 2.4 + dir.x, (R() - 0.5) * 2.4, (R() - 0.5) * 2.4 + dir.z, 0.012 + R() * 0.022, 0.7 + R() * 0.9, 0.75 + R() * 0.25);
  }
  inkCloud(c: Creature) { c.inking = 0.7; for (let i = 0; i < (c.form === 'giant-squid' ? 60 : 30); i++) this.ink(c, c.form === 'giant-squid' ? 3 : 1); }
  /** The alarm call, seen as well as heard: a warm front that crosses the reef. */
  alarmRing(at: Vector3, first: boolean) { this.pulses.fire(at, 34, 90, '#FFB84D', first ? 1.5 : 0.7); if (!first) return; for (let i = 0; i < 2; i++) this.rings.fire(1, at, UP, 0, 0.8, 13, 1.5, '#FFB84D', i * 0.3, 0.2); }
  /** The body the player is in; its effects are never culled. */
  private star: Creature | null = null;

  /** Everything Space can do in the sea. Returns how many living things it touched. */
  ability(c: Creature): number {
    const p = c.pos, f = c.forward(F).clone(), sc = this.school, R = this.env.rnd; c.act = 1; let hits = 0; const count = (r: number) => { for (const o of this.creatures) if (o !== c && o.pos.distanceTo(p) < r) { hits++; } hits += sc.within(p, r) > 20 ? 1 : 0; };
    if (c.stage?.body || c.form in NEWCOMERS) { if (this.small(c, f, count)) return hits; }
    if (c.form === 'dolphin') { const o = p.clone().addScaledVector(f, 1.35); for (let i = 0; i < 5; i++) this.rings.fire(0, o, f, 15, 0.12, 2.9, 1.5, '#6CF6FF', i * 0.13, 1.5 - i * 0.14); const far = 30 * world.sonar; this.pulses.fire(o, 24, 52 * world.sonar, '#6CF6FF', 1.35); count(far); for (const o2 of this.creatures) if (o2 !== c && o2.pos.distanceTo(p) < far) o2.glow = Math.max(o2.glow, 0.24); }
    else if (c.form === 'whale') { const o = p.clone().addScaledVector(f, 6); for (let i = 0; i < 4; i++) { this.rings.fire(1, o, UP, 0, 1.5, 34, 3.2, i % 2 ? '#1FB6C1' : '#6CF6FF', i * 0.42, 0.34); this.rings.fire(0, o, f, 13, 1.6, 12, 2.7, '#6CF6FF', i * 0.3, 1); } this.pulses.fire(o, 24, 120, '#6CF6FF', 1.6); this.pulses.fire(o, 15, 90, '#1FB6C1', 1.5); this.energyT = Math.max(this.energyT, 7); sc.herd = { c: p.clone().addScaledVector(f, 17).add(V(0, 1.5, 0)), t: 11, r: 6.5, dir: f.clone().multiplyScalar(3.4) }; count(70); }
    else if (c.form === 'crab') { c.snapK = 1; const o = p.clone().addScaledVector(f, 0.13).add(V(0, 0.03, 0)), d = f.clone().multiplyScalar(0.5).add(UP).normalize(); for (let i = 0; i < 3; i++) this.rings.fire(2, o, d, 0.85 - i * 0.12, 0.025, 0.17 + i * 0.05, 2.3, '#F7FBF9', i * 0.16, 0.8); this.pulses.fire(o, 3.2, 6, '#FFB84D', 1.2); this.sand(o, 26, 0.16); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.28; A.set(1, 0, 0).cross(d).normalize(); B.crossVectors(d, A); A.multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); this.fx.emit(BUBBLE, o.x + A.x * 0.03, o.y, o.z + A.z * 0.03, A.x * 0.10 + d.x * 0.6, d.y * 0.7 + R() * 0.2, A.z * 0.10 + d.z * 0.6, 0.003 + R() * 0.007, 1.8 + R() * 1.6); } count(7); }
    else if (c.form === 'orca') { const o = p.clone().addScaledVector(f, 3.4); for (let i = 0; i < 5; i++) this.rings.fire(0, o, f, 17, 0.3, 6.5, 2, i % 2 ? '#F7FBF9' : '#6CF6FF', i * 0.16, 1.1); this.rings.fire(1, o, UP, 0, 0.8, 17, 2.4, '#6CF6FF', 0.1, 0.3); this.pulses.fire(o, 30, 80, '#6CF6FF', 1.3); count(45); for (const m of this.creatures) if (m.form === 'orca' && m !== c && m.pos.distanceTo(p) < 90) { m.glow = Math.max(m.glow, 0.34); m.act = 1; if (!m.pod) { m.follow = c; } else m.pod = c; } }
    else if (c.form === 'shark') { c.dash = 1.25; sc.burst = p.distanceTo(sc.centre) < 14 ? 0.8 : sc.burst; for (let i = 0; i < 3; i++) this.rings.fire(0, p, f, -3, 0.5, 1.7, 0.8, '#F7FBF9', i * 0.07, 0.8); for (let i = 0; i < 40; i++) { const a = R() * TAU; this.fx.emit(BUBBLE, p.x + Math.cos(a) * 0.25 - f.x * R(), p.y + Math.sin(a) * 0.25, p.z - f.z * R(), c.vel.x * 0.2 + R() - 0.5, R() - 0.5, c.vel.z * 0.2 + R() - 0.5, 0.012 + R() * 0.03, 0.8 + R()); } count(14); }
    else if (c.form === 'bird') { c.dash = 1; c.pitch = Math.max(c.pitch, 0.22); for (let i = 0; i < 2; i++) this.rings.fire(0, p, f, -4, 0.4, 1.5, 0.7, '#F7FBF9', i * 0.1, 0.5); for (let i = 0; i < 8; i++) this.fx.emit(MIST, p.x + (R() - 0.5) * 1.2, p.y - 0.1, p.z + (R() - 0.5) * 1.2, c.vel.x * 0.2, -0.6, c.vel.z * 0.2, 0.25, 0.5); count(30); }
    else if (isInsect(c.form)) { c.dash = c.form === 'dragonfly' ? 1.3 : 0.5; this.pulses.fire(p, 2.4, 5, c.form === 'butterfly' ? '#6CF6FF' : '#FFB84D', 1.1); for (let i = 0; i < 46; i++) this.fx.emit(SPARK, p.x + (R() - 0.5) * 0.08, p.y, p.z + (R() - 0.5) * 0.08, (R() - 0.5) * 0.9, (R() - 0.3) * 0.7, (R() - 0.5) * 0.9, 0.006 + R() * 0.012, 0.8 + R() * 0.9, R() * 0.7); count(4); }
    else if (c.form === 'manta') { c.barrel = Math.PI * 2 * (c.turnV < 0 ? 1 : -1); c.dash = 0.8; for (let i = 0; i < 4; i++) this.rings.fire(0, p, f, -1.5, 1.2, 3.6, 1.3, '#F2DFB6', i * 0.18, 0.8); this.pulses.fire(p, 12, 22, '#F2DFB6', 1); count(16); }
    else if (c.form === 'turtle') { c.dash = 1.5; for (let i = 0; i < 4; i++) this.rings.fire(0, p, f, -2.4, 0.5, 1.7, 1.1, '#1FB6C1', i * 0.1, 1.2); this.pulses.fire(p, 9, 14, '#1FB6C1', 1); count(12); }
    else if (c.form === 'octopus') { // a cloud left hanging where the body was, thick at the heart and ragged at the edge
      c.inking = 0.55; for (let i = 0; i < 34; i++) this.ink(c, 1);
      this.pulses.fire(p, 6, 9, '#0B4B64', 0.6); if (p.distanceTo(sc.centre) < 12) sc.burst = 0.9; count(9); }
    else if (c.form === 'squid') { c.dash = 0.55; this.pulses.fire(p, 14, 20, '#FF7FC8', 1.3); this.pulses.fire(p, 9, 16, '#6CF6FF', 1.2); for (let i = 0; i < 3; i++) this.rings.fire(0, p, f, -2, 0.2, 1.1, 0.9, i % 2 ? '#6CF6FF' : '#FF8FCB', i * 0.09, 0.8); for (let i = 0; i < 26; i++) this.fx.emit(SPARK, p.x + (R() - 0.5) * 0.5, p.y + (R() - 0.5) * 0.3, p.z + (R() - 0.5) * 0.5, (R() - 0.5) * 1.6, (R() - 0.5) * 1.2, (R() - 0.5) * 1.6, 0.02 + R() * 0.03, 0.8 + R() * 0.7, R() * 0.3); for (const o of this.creatures) if (o.form === 'squid' && o !== c && o.pos.distanceTo(p) < 25) o.act = 1; count(14); }
    else if (c.form === 'giant-squid') { // everything in the mantle at once
      c.dash = 1.5; const o = p.clone().addScaledVector(f, -2); for (let i = 0; i < 5; i++) this.rings.fire(0, o, f, -4 - i, 0.5, 2.9, 1.2, i % 2 ? '#BFF6FF' : '#6CF6FF', i * 0.09, 0.42); this.pulses.fire(p, 26, 60, '#6CF6FF', 1.5); if (p.distanceTo(sc.centre) < 24) sc.burst = 1;
      for (let i = 0; i < 150; i++) { const a = R() * TAU, r = 0.7 * Math.sqrt(R()), u = R(); this.fx.emit(BUBBLE, o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, o.z + Math.cos(a + 2) * r, -f.x * 9 * u + (R() - 0.5) * 3, -f.y * 9 * u + (R() - 0.5) * 3, -f.z * 9 * u + (R() - 0.5) * 3, 0.03 + Math.pow(R(), 3) * 0.13, 1.2 + R() * 1.6); } for (let i = 0; i < 40; i++) this.fx.emit(SPARK, o.x + (R() - 0.5) * 2, o.y + (R() - 0.5) * 2, o.z + (R() - 0.5) * 2, -f.x * 4 * R(), (R() - 0.5) * 2, -f.z * 4 * R(), 0.08 + R() * 0.08, 1.4 + R(), 0.05); count(40); }
    else if (c.form === 'custom') hits = this.engineered(c, f);
    else { sc.burst = 1; c.dash = 1.2; this.pulses.fire(p, 10, 14, '#FFB84D', 1.2); for (let i = 0; i < 24; i++) this.fx.emit(SPARK, p.x, p.y, p.z, (R() - 0.5) * 3, (R() - 0.5) * 3, (R() - 0.5) * 3, 0.05, 0.9, R()); count(10); }
    return hits;
  }

  /** The signature of the newer animals, and of anyone who is not grown up yet. @returns true if that was all of it. */
  private small(c: Creature, f: Vector3, count: (r: number) => void): boolean {
    const p = c.pos, sc = this.school, R = this.env.rnd, z = c.size, spark = (n: number, w: number, v: number, s: number, hue = () => R()) => { for (let i = 0; i < n; i++) this.fx.emit(SPARK, p.x + (R() - 0.5) * w, p.y + (R() - 0.3) * w, p.z + (R() - 0.5) * w, (R() - 0.5) * v, (R() - 0.3) * v, (R() - 0.5) * v, s * (0.5 + R()), 0.7 + R() * 0.9, hue()); };
    const id = c.stage?.body?.model ?? c.form; switch (id) {
      case 'urchin': c.guard = 2.6; c.speed = 0; this.rings.fire(1, p, UP, 0, 0.03, 0.42, 0.9, '#B78CFF', 0, 0.7); this.rings.fire(1, p, UP, 0, 0.03, 0.62, 1.3, '#FF9FD8', 0.12, 0.4); this.sand(p, 8, 0.05); for (const o of this.creatures) if (o !== c && !o.player && o.pos.distanceTo(p) < 1.6) { if (o.mind.foe === c) o.mind.rest(); o.vel.addScaledVector(A.copy(o.pos).sub(p).normalize(), 1.2); } count(3); break;
      case 'sea-lion': { c.bark = 1.0; const o = c.mouth(new Vector3()); for (let i = 0; i < 3; i++) this.rings.fire(0, o, f, 9, 0.12, 1.9, 1.1, i % 2 ? '#F2DFB6' : '#FFB84D', i * 0.17, 0.9); this.pulses.fire(p, 20, 34, '#FFB84D', 1); if (!c.ashore) { c.barrel = TAU * (c.turnV < 0 ? 1 : -1); c.dash = 1; for (let i = 0; i < 40; i++) { const a = R() * TAU; this.fx.emit(BUBBLE, p.x + Math.cos(a) * 0.4 - f.x * R(), p.y + Math.sin(a) * 0.4, p.z - f.z * R(), c.vel.x * 0.2 + R() - 0.5, R() - 0.3, c.vel.z * 0.2 + R() - 0.5, 0.01 + R() * 0.03, 0.9 + R()); } } for (const k of this.creatures) if (k.form === 'sea-lion' && k !== c && k.pos.distanceTo(p) < 40) { k.bark = 1; k.act = 1; } count(24); break; }
      case 'sardine': sc.herd = { c: p.clone().addScaledVector(f, 1.6), t: 9, r: 2.4, dir: f.clone().multiplyScalar(0.8) }; for (let i = 0; i < 4; i++) this.rings.fire(1, A.copy(p).setY(p.y - 0.9 + i * 0.6), UP, 0, 0.3, 2.9, 1.8, i % 2 ? '#F7FBF9' : '#BFE6FF', i * 0.13, 0.5); this.pulses.fire(p, 9, 22, '#BFE6FF', 1); spark(30, 1.4, 1.6, 0.02, () => 0.8 + R() * 0.2); for (const k of this.creatures) if (k !== c && k.form === 'sardine' && k.pos.distanceTo(p) < 40) { k.follow = c; k.orbit = 1.1; k.glow = Math.max(k.glow, 0.2); } count(12); break;
      case 'chicken': if (c.held <= 0 && c.flutter <= 0) { c.flutter = 1.15; c.vy = 1.75; c.grounded = false; c.pos.y += 0.02; c.aloft = 0; } for (let i = 0; i < 12; i++) this.fx.emit(MIST, p.x + (R() - 0.5) * 0.4, p.y, p.z + (R() - 0.5) * 0.4, (R() - 0.5) * 0.5, 0.2 * R(), (R() - 0.5) * 0.5, 0.03 + R() * 0.03, 0.5); this.sand(p, 6, 0.06); count(6); break;
      case 'human': c.glideT = 3; c.dash = 1; for (let i = 0; i < 3; i++) this.rings.fire(0, p, f, -1.6, 0.3, 1.2, 1, '#6CF6FF', i * 0.12, 0.8); for (let i = 0; i < 18; i++) this.fx.emit(BUBBLE, p.x - f.x * z * 0.5 + (R() - 0.5) * 0.3, p.y + (R() - 0.5) * 0.3, p.z - f.z * z * 0.5 + (R() - 0.5) * 0.3, 0, R() * 0.4, 0, 0.006 + R() * 0.015, 1 + R()); count(12); break;
      case 'jellyfish': c.glow = 1; for (let i = 0; i < 4; i++) this.rings.fire(1, p, UP, 0, 0.12, 2.4, 1.9, ['#6CF6FF', '#B78CFF', '#FF9FD8', '#6CF6FF'][i], i * 0.2, 0.6); this.pulses.fire(p, 7, 16, '#6CF6FF', 1.3); spark(46, 0.4, 0.7, 0.02, () => R() * 0.25); for (const k of this.creatures) if (k !== c && k.pos.distanceTo(p) < 3.4) { if (k.mind.foe === c) k.mind.rest(); if (k.size < 4) k.stun = Math.max(k.stun, 0.7); } count(8); break;
      case 'frog': case 'froglet': c.bite = 1; c.held = Math.max(c.held, 0.12); this.rings.fire(0, c.mouth(new Vector3()), f, 1.5, 0.004, 0.05 * (z / 0.1), 0.35, '#FF9FD8', 0, 0.8); spark(10, 0.05, 0.3, 0.006, () => 0.3); count(1.5); break;
      case 'tadpole': case 'zoea': c.dash = 0.6; for (let i = 0; i < 16; i++) this.fx.emit(BUBBLE, p.x + (R() - 0.5) * z, p.y, p.z + (R() - 0.5) * z, (R() - 0.5) * 0.1, 0.1 * R(), (R() - 0.5) * 0.1, 0.0015 + R() * 0.003, 0.8 + R()); spark(12, z * 1.4, 0.12, 0.004, () => 0.15); this.pulses.fire(p, 1, 2, '#BFF6FF', 0.6); count(1); break;
      case 'caterpillar': c.held = 0.4; spark(12, 0.08, 0.2, 0.006, () => 0.4); count(1); break;
      case 'chrysalis': c.glow = 1; for (let i = 0; i < 3; i++) this.rings.fire(1, p, UP, 0, 0.02, 0.35, 1.3, i % 2 ? '#FFB84D' : '#9BE86C', i * 0.16, 0.8); this.pulses.fire(p, 2, 4, '#FFB84D', 1.2); spark(36, 0.1, 0.35, 0.008, () => 0.6 + R() * 0.3); count(2); break;
      case 'hatchling': case 'young-turtle': c.dash = 1; if (c.afoot) this.sand(p, 14, 0.08); else this.rings.fire(0, p, f, -1.4, z * 0.3, z * 1.3, 0.9, '#1FB6C1', 0, 1); this.pulses.fire(p, 4, 6, '#1FB6C1', 0.8); count(5); break;
      default: return false;
    } return true;
  }

  /** Whatever sense or weapon the Lab gave it, tried out in water. */
  private engineered(c: Creature, f: Vector3) {
    const p = c.pos, R = this.env.rnd, L = c.size, near = (r: number) => this.creatures.filter((o) => o !== c && o.away <= 0 && o.pos.distanceTo(p) < r); let n = 0; switch (SPECIMEN.genome.ability) {
      case 'echolocation': { const o = c.mouth(new Vector3()); for (let i = 0; i < 5; i++) this.rings.fire(0, o, f, 15, 0.12, 1.4 + L * 0.7, 1.5, i % 2 ? '#B78CFF' : '#6CF6FF', i * 0.13, 1.4); this.pulses.fire(o, 24, 56, '#6CF6FF', 1.4); for (const k of near(34)) { k.glow = Math.max(k.glow, 0.4); n++; } break; }
      case 'electroreception': for (let i = 0; i < 3; i++) this.rings.fire(1, p, UP, 0, 0.4, 22, 2, '#FFE76C', i * 0.25, 0.3); this.pulses.fire(p, 20, 60, '#FFE76C', 1.2); for (const k of near(48)) { k.glow = Math.max(k.glow, 0.7); n++; } break;
      case 'ink': for (let i = 0; i < 40; i++) this.ink(c, 1.6); c.inking = 0.5; for (const k of near(40)) if (k.mind.foe === c) { k.mind.rest(); n++; } break;
      case 'roar': for (let i = 0; i < 4; i++) this.rings.fire(1, p, UP, 0, 0.6, 12 + L * 2, 1.7, '#FFB84D', i * 0.2, 0.3); this.pulses.fire(p, 32, 80, '#FFB84D', 1.4); n = this.eco.startle(c, 45); break;
      case 'venom': c.lunge(this.eco.aim(c)); for (let i = 0; i < 26; i++) this.fx.emit(SPARK, p.x + (R() - 0.5) * L * 0.4, p.y + (R() - 0.5) * 0.5, p.z + (R() - 0.5) * L * 0.4, (R() - 0.5) * 2, (R() - 0.5) * 2, (R() - 0.5) * 2, 0.04, 1, 0); n = near(8).length; break;
      default: c.burst.wait = 0; c.burst.ask(); c.dash = 1.3; for (let i = 0; i < 4; i++) this.rings.fire(0, p, f, -5, L * 0.1, L * 0.7, 0.9, '#6CF6FF', i * 0.08, 0.9); n = near(16).length;
    } return n;
  }

  step(dt: number, player: Creature | null, ctl: Parameters<Creature['step']>[1]) {
    this.star = player; this.t = this.env.t = G.uTime.value; const R = this.env.rnd; this.energyT = Math.max(0, this.energyT - dt); G.uEnergy.value = damp(G.uEnergy.value, this.energyT > 0 ? 1 : 0, 1.2, dt);
    this.eco.step(dt, player); this.elements.step(dt, this.cam.position); this.empower(dt, player);
    for (const c of this.creatures) this.apart(c, () => {
      if (c.away > 0) return; c.step(dt, c === player ? ctl : null, this.env); if (c.air && c.tricks.cur && R() < dt * 60) this.fling(c, 1 + Math.round(7 * c.tricks.whirl)); if (c.air && c.airT < 1.1 && c.pos.distanceToSquared(this.cam.position) < 900) for (let i = 0; i < 3; i++) if (R() < dt * 55) { const f = c.forward(F), u = (R() - 0.35) * c.size * 0.8, g = c.size * 0.09; this.fx.emit(SPRAY, c.pos.x - f.x * u + (R() - 0.5) * g, c.pos.y - f.y * u - g, c.pos.z - f.z * u + (R() - 0.5) * g, c.vel.x * 0.55 + R() - 0.5, c.vel.y * 0.45, c.vel.z * 0.55 + R() - 0.5, 0.02 + R() * 0.05, 0.9 + R() * 0.5); }
      if (c.inking > 0) { c.inking -= dt; this.ink(c, 0.5); if (R() < 0.4) this.ink(c, 0.5); }
      if ((c.burst.active || c.stoop > 0.4 || (c === player && c.coast > 0 && c.speed > c.m.boost * 0.8)) && !c.air && (c === player || c.pos.distanceToSquared(this.cam.position) < 900)) this.streaks.trail(c, dt, R);
      if (c.ride > 0.3 && R() < dt * 42 * c.ride) { const f = c.forward(F), u = (R() - 0.6) * c.size; this.fx.emit(R() < 0.5 ? SPARK : BUBBLE, c.pos.x + f.x * u + (R() - 0.5) * 0.7, c.pos.y + 0.1 + (R() - 0.5) * 0.5, c.pos.z + f.z * u + (R() - 0.5) * 0.7, c.vel.x * 0.3, 0.5 + R() * 0.8, c.vel.z * 0.3, 0.012 + R() * 0.02, 0.7 + R() * 0.7, 0.1 + R() * 0.3); }
      if (c.flyer) { this.wake(c, dt); return; }
      if (c.gripping) { if (c === player && c.speed > 0.7 && c.exhale(dt, 7)) this.sand(A.copy(c.pos).setY(c.pos.y - REST), 1, 0.05); if (c.glow > 0.3 && R() < dt * 8) this.fx.emit(SPARK, c.pos.x + (R() - 0.5) * 0.6, c.pos.y, c.pos.z + (R() - 0.5) * 0.6, 0, 0.2, 0, 0.03, 1.2, R()); return; }
      if (c.air || c.afoot) { if (c.afoot && c === player && c.grounded && c.speed > 0.4 && c.size > 0.05 && c.exhale(dt, 9)) this.sand(c.pos, 1, 0.05 * Math.min(1, c.size / 0.2)); return; }
      if (c.paddling || c.gait === 'drift') { if (c === player && c.speed > 0.15 && c.exhale(dt, c.paddling ? 26 : 5)) this.fx.emit(BUBBLE, c.pos.x + (R() - 0.5) * c.size, c.pos.y, c.pos.z + (R() - 0.5) * c.size, -c.vel.x * 0.1, 0.05, -c.vel.z * 0.1, 0.002 + R() * 0.004, 0.6 + R() * 0.6); if (c.glow > 0.3 && R() < dt * 12) this.fx.emit(SPARK, c.pos.x + (R() - 0.5) * c.size, c.pos.y + (R() - 0.5) * c.size, c.pos.z + (R() - 0.5) * c.size, 0, 0.1, 0, 0.012, 1.4, R() * 0.3); return; }
      const fast = c.speed / c.m.cruise; if ((c === player || fast > 1.5) && c.form !== 'fish' && c.form !== 'sardine' && c.exhale(dt, (fast > 1.4 ? 90 : 12) * (c.form === 'dolphin' ? 1 : 0.5))) { const f = c.forward(F), k = c.size * 0.5, sd = R() < 0.5 ? -1 : 1, w = c.size * 0.11; this.fx.emit(BUBBLE, c.pos.x - f.x * k + Math.cos(c.yaw) * w * sd, c.pos.y - f.y * k, c.pos.z - f.z * k - Math.sin(c.yaw) * w * sd, c.vel.x * 0.12, c.vel.y * 0.12, c.vel.z * 0.12, (0.008 + Math.pow(R(), 3) * 0.035) * Math.sqrt(c.size / 2.5), 0.8 + R() * 1.3); }
      if (c.glow > 0.3 && R() < dt * 14) this.fx.emit(SPARK, c.pos.x + (R() - 0.5) * c.size * 0.5, c.pos.y + (R() - 0.5) * c.size * 0.2, c.pos.z + (R() - 0.5) * c.size * 0.5, 0, 0.3, 0, 0.03 * Math.sqrt(c.size), 1.4, R());
    });
    this.school.leader = player?.form === 'fish' || player?.form === 'sardine' ? player.pos : null; const th = this.creatures.filter((c) => c.size > 1.2 && !c.air && !c.flyer && !c.away).map((c) => ({ p: c.pos, r: c.form === 'whale' ? 8.5 : 1.9 + c.speed * 0.13 })); this.school.step(dt, this.ter, th, this.solids);
    this.fx.step(dt, this.t); this.rings.step(dt); this.streaks.step(dt); this.thermals.step(dt, !!player?.flyer); this.pulses.step(dt); this.splashes.step(dt); if (!this.abroad) this.biomes.step(dt, player, this.cam.position, false);
    const eye = this.cam.position, near = this.creatures.filter((c) => !c.air && !c.away && ((c.form !== 'fish' && c.size > 0.05) || c === player)).sort((a, b) => (a === player ? -1 : b === player ? 1 : a.pos.distanceToSquared(eye) / a.size - b.pos.distanceToSquared(eye) / b.size)), blobs = G.uBlob.value;
    blobs.forEach((b, i) => { const c = near[i]; if (c) b.set(c.pos.x, c.pos.y, c.pos.z, c.skin.shadow * c.scale); else b.w = -1; });
  }
  /** What the other scales lend to bodies here: size to the hunters, speed and breath to everyone, and warm water to ride above a vent. */
  private empower(dt: number, player: Creature | null) {
    const g = world.grow, fast = world.speed - 1, rest = world.recharge - 1, heat = player && !player.air && !player.flyer && !player.afoot ? (this.warm = this.elements.heat(player.pos)) : (this.warm = 0);
    for (const c of this.creatures) { if (APEX.has(c.form) && !c.isCalf) c.grown = g; if (c.away > 0) continue; if (rest > 0) c.burst.wait -= dt * (c === player ? rest : Math.min(rest, 0.6)); if (fast > 0 && !c.air && !c.afoot) c.pos.addScaledVector(c.vel, dt * (c === player ? fast : Math.min(fast, 0.14))); }
    if (heat > 0 && player) { player.burst.wait -= dt * 2.4 * heat; const top = this.ter.surf(player.pos.x, player.pos.z, this.t) - 1.2; if (player.pos.y < top) player.pos.y = Math.min(top, player.pos.y + 4.2 * heat * dt); }
  }
  /** How strongly a vent is lifting the player, 0..1. */ warm = 0;
  /** A bird skimming the swell leaves a line of spray. */
  private wake(c: Creature, dt: number) {
    const p = c.pos, R = this.env.rnd; if (c.sub) { this.trail(c, dt); return; } if (c.form === 'bird' && c.speed > 9 && p.y < 1.8 && this.ter.height(p.x, p.z) < -0.4 && R() < dt * 50) for (let i = 0; i < 3; i++) this.fx.emit(SPRAY, p.x + (R() - 0.5) * 0.8, this.ter.surf(p.x, p.z, this.t) + 0.05, p.z + (R() - 0.5) * 0.8, c.vel.x * 0.35 + R() - 0.5, 0.8 + R() * 1.6, c.vel.z * 0.35 + R() - 0.5, 0.015 + R() * 0.035, 0.6 + R() * 0.4);
    if (isInsect(c.form) && c.player && R() < dt * 5) this.fx.emit(SPARK, p.x, p.y, p.z, (R() - 0.5) * 0.1, -0.05, (R() - 0.5) * 0.1, 0.004 + R() * 0.005, 0.9, 0.2);
  }
  /** The air a pair of wings takes down with it, let go a little at a time: thick just after the plunge, then a thread. */
  private trail(c: Creature, dt: number) {
    const p = c.pos, R = this.env.rnd, bug = isInsect(c.form), z = c.size; if (!c.player && p.distanceToSquared(this.cam.position) > 900) return; const n = dt * ((bug ? 9 : 44) + (bug ? 14 : 40) * Math.exp(-2.2 * c.subT) + (bug ? 10 : 4) * Math.min(1, c.speed / c.m.cruise)) * (still() ? 0.4 : 1), f = c.forward(F);
    for (let i = Math.floor(n) + Number(R() < n % 1); i > 0; i--) {
      if (bug) { const u = z * (0.1 + 0.4 * R()); this.fx.emit(BUBBLE, p.x - f.x * u + (R() - 0.5) * z * 0.4, p.y - f.y * u + (R() - 0.5) * z * 0.15, p.z - f.z * u + (R() - 0.5) * z * 0.4, c.vel.x * 0.12, c.vel.y * 0.12, c.vel.z * 0.12, 0.004 + Math.pow(R(), 3) * 0.008, 1 + R() * 1.4); continue; }
      /* lit, and in three threads: one off the tail and one off each wingtip, which run back past the lens on either side and leave the bird in the clear. They are drawn along with it at first, or it would outrun them before they were seen */
      const arm = Math.floor(R() * 3) - 1, u = z * (arm ? 0.1 + 0.2 * R() : 0.4 + 0.2 * R()), w = z * 0.1, o = arm * z * 0.4, h = Math.hypot(f.x, f.z) || 1; this.fx.emit(BUBBLE, p.x - f.x * u - (f.z / h) * o + (R() - 0.5) * w, p.y - f.y * u + (R() - 0.5) * w, p.z - f.z * u + (f.x / h) * o + (R() - 0.5) * w, c.vel.x * 0.9, c.vel.y * 0.9, c.vel.z * 0.9, 0.04 + Math.pow(R(), 3) * 0.07, 0.9 + R() * 1.1, LIT);
    }
  }
  /** Call after posing the camera. */
  prepare() {
    const c = this.cam.position; this.above = c.y > this.ter.surf(c.x, c.z, G.uTime.value) ? 1 : 0; (this.bg.material as ShaderMaterial).uniforms.uAbove.value = this.above; this.elements.prepare(); if (!this.abroad) this.biomes.prepare(c); this.drift.prepare(!this.above, Math.max(0.6, c.y - this.ter.height(c.x, c.z)), -c.y); this.school.draw();
    for (const k of this.creatures) k.skin.mesh.visible = !(k.away > 0) && (k.player || k.pos.distanceTo(c) < k.size * 260);
  }
}
