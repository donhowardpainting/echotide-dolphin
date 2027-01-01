import { updates } from '../core/updates';
import { Vector3 } from 'three';
import { isInsect } from '../core/forms';
import { depthOf, moodAt, zoneAt, DEEPEST } from '../core/depthZones';
import { Discoveries, DISCOVERIES, discovery, inRegion, type Discovery } from '../core/discoveries';
import { HOLLOW } from '../fungi/fungi';
import { LOCAL } from '../worlds/Reef';
import { G, setClimate, turnSun } from '../core/globals';
import { clamp, damp, lerp, rng, smooth, wrapPi } from '../core/math';
import { still } from '../core/motion';
import { basin, DIR, PASSAGE, seaMiles, setOff, Voyage, type Geo } from '../core/voyage';
import { bearing, CENTRE, HOME_REGION, OPEN, REGION_IDS, REGIONS, RegionStreamer, WorldSave, type Compass, type Quality, type RegionId, type SeaId } from '../core/regions';
import { settings } from '../core/Settings';
import { world } from '../core/WorldState';
import { ExplorationHUD } from '../ui/ExplorationHUD';
import { Minimap, type Giant, type MiniModel } from '../ui/Minimap';
import { WorldMapModal, type MapTab } from '../ui/WorldMapModal';
import { ahead, drawChart, EDGE_HOME, type Chart } from '../worlds/chart';
import { LAMPS } from '../worlds/lamps';
import { SonarBeacon } from '../worlds/SonarBeacon';
import { haven, REEF_R } from '../worlds/Terrain';
import { WorldRegion } from '../worlds/WorldRegions';
import { isWonder } from '../wonders/wondersData';
import { WondersManager } from '../wonders/WondersManager';
import type { Solid, Touch } from '../worlds/Solids';
import { full } from '../core/boot';
import { Crossing, RISE } from './Crossing';
import type { Game } from './Game';

/** What each setting asks for: most pixels per point, share of the scenery, how far it is drawn, and how rich the light is (0 plain, 1 full, 2 everything). Auto walks down STEPS. */
interface Detail { cap: number; density: number; reach: number; fx: number }
const INTO: Touch = { d: 0, n: new Vector3(), solid: null as unknown as Solid };
const STEPS: readonly Detail[] = [{ cap: 9, density: 1, reach: 1.1, fx: 2 }, { cap: 1.25, density: 0.62, reach: 0.9, fx: 1 }, { cap: 1, density: 0.42, reach: 0.75, fx: 0 }, { cap: 0.85, density: 0.28, reach: 0.62, fx: 0 }], FIXED: Record<Exclude<Quality, 'auto'>, Detail> = { high: STEPS[0], medium: STEPS[1], low: STEPS[3] };
/** The same for a phone. Resolution is Scaler's business there, so Auto gives up scenery only when that has nothing left to give; Smooth is light on the battery without being a blur. */
const PHONE: readonly Detail[] = [{ cap: 2, density: 1, reach: 1.1, fx: 1 }, { cap: 2, density: 0.7, reach: 0.95, fx: 1 }, { cap: 2, density: 0.5, reach: 0.8, fx: 0 }], PHONE_FIXED: Record<Exclude<Quality, 'auto'>, Detail> = { high: { cap: 2.5, density: 1, reach: 1.1, fx: 1 }, medium: PHONE[1], low: { cap: 1.25, density: 0.5, reach: 0.8, fx: 0 } };
/** Seconds a phone does without the rich light before it is offered again, doubled each time it proves too much, up to the second. */ const REST = 40, RESTS = 320;
/** How far from an edge the sea beyond it is begun on, metres. */ const AHEAD = 58;
/** The living-light sheen a body can wear, by its number in the skins. */ const GLOW = 3;
/** Metres past the edge before it counts as crossed, and seconds after a crossing before there can be another. */ const PAST = 6, COOL = 3; /** How long the way ahead has to have been on the screen before it is taken, seconds. */ const TOLD = 0.7; /** Seconds without a hand on anything after which nobody is steering, and after which the body picks its own way. */ const LET_GO = 0.6, ROAM = 5;
/** How many colours and numbers make up the light of a sea. */ const LIGHT = 15;
const SLOW = 45, FINE = 57, UP = new Vector3(0, 1, 0), F = new Vector3(), A = new Vector3(), OPPOSITE: Record<Compass, [number, number]> = { N: [0, 1], S: [0, -1], E: [-1, 0], W: [1, 0] };
/** Where the player is bound, near an edge: on into another sea, back into this one because nobody is steering, or up against water too wide or too deep for so small a body. */
export interface Heading { kind: 'on' | 'back' | 'wide' | 'deep'; to: SeaId; metres: number; /** Across the open sea, kilometres. */ km?: number }
export interface Ping { id: string; name: string; distance: number; bearing: string; found: boolean }
export interface WorldStats { region: RegionId; regionName: string; visitedRegions: RegionId[]; depth: number; depthZone: string; depthZoneName: string; discoveredCount: number; totalDiscoveries: number; discoveredIds: string[]; loadedRegions: RegionId[]; /** What is being got ready or given back, and how far a crossing has gone. */ crossing: Crossing['state']; /** Where a crossing of the open sea has got to. */ voyage: Voyage['state'] | null; /** What the player is being told about the edge ahead. */ heading: Heading | null; drawCalls: number; triangles: number; geometries: number; textures: number; qualityTier: Quality; detail: Detail; fps: number; light: { night: number; bio: number; lamp: number; beams: number; /** The colour of the open water as it is just now, linear. */ water: number[] } }

/** Everything beyond the home reef: which sea is loaded, how the light goes as you sink, what there is to find, and the map of it all. */
export class WorldExplorer {
  readonly save = new WorldSave(); readonly log = new Discoveries(this.save); readonly hud: ExplorationHUD; readonly map: WorldMapModal; readonly mini: Minimap; readonly seas: RegionStreamer<WorldRegion>; /** What is alive at the world's natural wonders, while you are near one. */ readonly wonders: WondersManager;
  private readonly beacon: SonarBeacon; /** Building the next sea, and the haze between two. */ readonly crossing: Crossing; /** What hides the way in and out of the Hollow, the timer behind it, and what to do once it lifts. */ private readonly veil = document.createElement('div'); private going = 0; private lifted: (() => void) | null = null; private pinged: Discovery | null = null; private hush = 0;
  private readonly from = Array.from({ length: LIGHT }, () => new Vector3()); /** The light as last set, before the depths took their share, and as it will be over the border. */ private readonly now = Array.from({ length: LIGHT }, () => new Vector3()); private readonly next = Array.from({ length: LIGHT }, () => new Vector3()); private readonly from2 = Array.from({ length: LIGHT }, () => new Vector3()); private nextOf: RegionId | null = null; /** How much of the deep, the aurora and the ice there was in the last sea, and is now. */ private readonly was = { k: 0, aurora: 0, ice: 0 }; private readonly is = { k: 0, aurora: 0, ice: 0 }; private fade = 1; private lent = false; private bioK = 0; private beamK = 1; private lampK = 0; private step_ = 99; private slow = 0; private fine = 0; private rises = 0; private tally = { calls: 0, triangles: 0 }; private calm = 0;
  constructor(private readonly g: Game) {
    const root = g.hud.root, R = g.reef; this.hud = new ExplorationHUD(root); this.map = new WorldMapModal(root, this.log, this.save.regions, g.lens.log); this.mini = new Minimap(root); this.beacon = new SonarBeacon(R.scene); this.veil.className = 'warp'; root.prepend(this.veil); this.seas = new RegionStreamer(); this.crossing = new Crossing(g, () => this.here, () => this.detail); this.wonders = new WondersManager(g, () => this.here);
    R.onHome = () => this.home(); this.hud.onMap = () => { g.input.onGesture(); this.open(true, 'map'); }; this.mini.onOpen = this.hud.onMap; this.mini.onZoom = () => g.input.onGesture(); this.mini.onThumb = (e) => g.input.through(e, () => { /* the button's own click opens it */ }); this.hud.onSonar = () => { g.input.onGesture(); this.sound(); }; const M = this.map; M.onGesture = () => g.input.onGesture();
    M.onToggle = (on) => { if (on) { updates.try('travel'); g.quest.close(); } g.sheeted(); if (!on) g.focus(); }; M.onTravel = (id) => { M.toggle(false); this.travel(id); }; M.onVoyage = (id) => { M.toggle(false); this.voyage(id); }; M.onSwim = (id) => { M.toggle(false); this.swim(id); }; M.onQuality = (q) => this.setQuality(q); M.onLens = (id) => { M.toggle(false); g.lens.visit(id); }; addEventListener('keydown', (e) => this.key(e), true); this.load(HOME_REGION);
  }
  get region() { return REGIONS[this.here]; } get here(): RegionId { return this.seas.active ?? HOME_REGION; } get abroad() { return this.here !== HOME_REGION; } /** The sea being crossed into, or this one. */ get bound() { return this.crossing.to ?? this.here; }
  // ------------------------------------------------------------ the open sea
  /** The crossing under way, or the one about to begin. */ private lane: Voyage | null = null; private water = '';
  /** Out between the seas. */ get sailing() { return this.here === OPEN; }
  /** The nearest sea with a name, for a save and for anything else that needs to begin somewhere. */ get port(): SeaId { const h = this.here; return h === OPEN ? this.lane?.near ?? HOME_REGION : h; }
  /** Where a save made out here begins again. */ get berth(): [number, number, number] { const [x, y, z] = REGIONS[this.port].arrive; return [CENTRE.x + x, y, CENTRE.z + z]; }
  /** Everybody on one lane shares its water. */ get lanes() { const L = this.lane; return L ? [L.from, L.to].sort().join('-') : 'drift'; }
  /** Where on Earth you are. */ get at(): Geo { return this.sailing && this.lane ? this.lane.here : { lat: this.region.lat, lon: this.region.lon }; }
  /** Swim the whole way to a sea, from wherever you are: out into open water at once, facing it. @returns false for a body that could never do it. */
  voyage(id: SeaId): boolean {
    const g = this.g, f = g.body.form; if (this.port === id && !this.sailing) return false; if (f === 'crab' || isInsect(f) || LOCAL.has(f)) { g.hud.toast('Too far for so small a body', 'Become a dolphin, a whale or a bird, and set out again'); return false; }
    this.afloat(() => { const L = this.lane; if (this.sailing && L) { this.head(id); return; } const from = this.port, way = setOff(REGIONS[from], id); g.audio.shift(true, 1.6); this.crossing.begin(OPEN, false, () => { this.lane = new Voyage(from, id, way); this.enter(OPEN); const b = g.body; this.put(CENTRE.x, b.flyer ? 9 : -6, CENTRE.z, Math.atan2(-DIR[way][0], -DIR[way][1])); this.arrived(); g.snapCam(); g.giveWay(null); this.announce(); }); }); return true;
  }
  /** Out at sea already: make for another place, the way the body happens to be facing. */
  private head(id: SeaId) { const L = this.lane!, b = this.g.body, x = -Math.sin(b.yaw), z = -Math.cos(b.yaw); if (L.bound === id) { L.age = 0; return; } L.steer(id, Math.abs(x) > Math.abs(z) ? (x > 0 ? 'E' : 'W') : z > 0 ? 'S' : 'N'); this.turned(); }
  /** Bound somewhere else: the light eases over to it from whatever it is now, and what was being got ready is put away. */ private turned() { this.snap(); this.skyKey = null; this.crossing.forget(); }
  /** Be this far along, 0..1: for tests and for photographs. */ skip(k: number) { if (this.sailing && this.lane) { this.lane.u = this.lane.span * clamp(k, 0, 1); PASSAGE.lat = this.lane.here.lat; this.g.dirty = 3; } }
  /** Watch the way: get the far sea ready in good time, change course with whoever is steering, and go in when it is close. Nothing is loaded that is not near. */
  private sail(dt: number) {
    const g = this.g, C = this.crossing, V = this.lane; this.course = null; this.told = 0; if (!V || g.busy || g.staging || g.hold || this.going) return; const w = g.body.vel;
    if (C.rising) { if (!C.border) return; if (V.facing(w.x, w.z) * V.sense < -0.2) C.cancel(); else this.course = { kind: 'on', to: V.bound, metres: 0, km: V.far }; return; }
    if (V.step(w.x, w.z, dt, this.alone < LET_GO)) this.turned(); const here = V.here, to = V.bound; PASSAGE.lat = here.lat; this.course = { kind: 'on', to, metres: V.left, km: V.far };
    const b = basin(here).name; if (b !== this.water) { if (this.water && V.age > 1) this.hud.banner(b, this.region.color); this.water = b; }
    if (V.left > 420) C.forget(); else if (V.left < 300 && this.hush <= 0) C.prepare(to); if (V.left < 2 && this.hush <= 0 && V.facing(w.x, w.z) * V.sense > 0.25) this.cross(V.heading, to); this.company(dt);
  }
  private gather = 0;
  /** An ocean is mostly empty, and yet nobody crosses it alone: whoever has been left far behind is met again up ahead, just out of sight. */
  private company(dt: number) {
    if ((this.gather -= dt) > 0) return; this.gather = 0.4; const g = this.g, R = g.reef, b = g.body, p = b.pos, go = Math.atan2(b.vel.x, b.vel.z), D = this.dice;
    if (Math.hypot(R.school.centre.x - p.x, R.school.centre.z - p.z) > 96) { const a = go + (D() - 0.5) * 1.1; R.school.shift(p.x + Math.sin(a) * 78, p.z + Math.cos(a) * 78); }
    for (const c of R.creatures) { if (c === b || c.player || c.away > 0 || c.follow === b || c.pod) continue; const lim = c.flyer ? 210 : 112; if (Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < lim) continue; const a = go + (D() - 0.5) * 2.3, r = lim * 0.88, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = c.flyer ? 8 + 8 * D() : clamp(-3 - 16 * D() ** 2 - c.size * 0.4, R.ter.height(x, z) + c.m.clear * c.scale + 2, -1.5);
      c.mind.rest(); c.place(x, y, z, D() * Math.PI * 2); c.anchor.set(p.x + Math.sin(a) * r * 0.72, 0, p.z + Math.cos(a) * r * 0.72); if (!c.flyer) c.depth = y; for (const o of R.creatures) if (o.pod === c) { o.anchor.copy(c.anchor); R.fallIn(o); } }
  }
  /** What to call where you are: the home reef takes the name of whichever coast it lies off. */
  get place() { if (this.sailing) return basin(this.at).name; const c = this.g.country; return this.abroad || c.id === 'bahamas' ? this.region.name : c.name; }
  private get sea() { return this.g.dir.world === 'ocean'; }

  // ------------------------------------------------------------ keys
  /** `M` opens the map, `P` is the sonar, and `;` and `'` zoom the minimap out and in. The first two are heard before the game's older use of them, unless that key has been given to something else or is needed for something urgent. */
  private key(e: KeyboardEvent) {
    const g = this.g, c = e.code, t = e.target; if ((c !== 'KeyM' && c !== 'KeyP' && c !== 'Digit0' && c !== 'Digit9' && c !== 'Semicolon' && c !== 'Quote') || e.repeat || e.metaKey || e.ctrlKey || e.altKey || settings.action(c)) return; if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || g.lab.open || g.quest.photo.open) return; const take = () => { e.preventDefault(); e.stopImmediatePropagation(); g.input.pad.typed(); g.input.onGesture(); };
    if (c === 'Digit0') { take(); g.input.onMute(); return; } if (c === 'KeyM') { take(); if (this.map.open) this.map.toggle(false); else { g.shut(); this.open(true); } return; } if (g.sheet) return; if (c === 'Semicolon' || c === 'Quote') { if (this.mini.shown) { take(); this.mini.zoomBy(c === 'Quote' ? 1 : -1); } return; } if (c === 'Digit9') { take(); g.quest.photo.toggle(true); return; } if (g.sandbox.combat.openingFor || !this.sea) return; take(); this.sound();
  }
  open(on: boolean, tab?: MapTab) { this.map.state(this.here, this.save.quality, this.note); this.map.toggle(on, tab); }

  // ------------------------------------------------------------ places
  /** Put a sea in place of this one, now: the one that was got ready, or one built on the spot. The old one is given back at once, or bit by bit if this is a crossing. */
  private load(id: RegionId) {
    const R = this.g.reef, r = REGIONS[id]; if (this.seas.active === id) return; this.beacon.clear(); this.pinged = null; this.step_ = 99; R.rings.clear(); R.pulses.clear(); this.wonders.clear(); const C = this.crossing, { region, basin } = C.take(id), old = this.seas.swap(region), spent = R.wander(region, r.climate, r.absent, basin); C.retire(old, spent, !C.swapping); if (id !== OPEN) this.lane = null; this.apply(); this.g.hud.root.classList.toggle('abroad', this.abroad); this.g.dirty = 3;
  }
  private enter(id: RegionId) {
    const g = this.g, b = g.body, was = this.here; if (id === was) return; this.snap(); g.quest.hunt.dismiss(); if (id !== HOME_REGION) { g.quest.wild.reset(); g.quest.wild['views'].get(g.reef.scene)?.items.step(0, 0, b.pos, () => true, false); if (LOCAL.has(b.form) || b.afoot) { const d = g.reef.find('dolphin', b.pos); g.prev = g.prevForm = null; g.inhabit(d); g.form = 'dolphin'; g.reef.eco.handover(b, d); } } g.target = null; this.load(id); this.hush = 3; this.visit(id);
  }
  private visit(id: RegionId) { if (id !== OPEN && this.save.visit(id) && !this.g.staging && id !== HOME_REGION) this.g.journal.add(200); }
  /** Back to the home reef at once, wherever you were. */
  home() { this.unveil(); this.g.fungi?.quit(); this.crossing.cancel(true); if (!this.abroad) return; this.enter(HOME_REGION); this.fade = 1; const g = this.g; g.spawn(g.body); g.snapCam(); }
  /** Forget what is under way, for a fresh start. The save is kept. */ reset() { this.still(); this.home(); this.beacon.clear(); this.pinged = null; this.hud.clear(); this.hush = 0; }
  /** Call off any crossing and whatever was being got ready for one, at once. */ still() { this.crossing.cancel(true); this.crossing.forget(); this.g.body.roam = null; }
  /** Out of sight for a moment, while something is changed: for the way in and out of the Hollow, which is no sea to drift into. */
  behind(color: string, f: () => void, done?: () => void) { const g = this.g; this.unveil(); this.crossing.cancel(); this.lifted = done ?? null; this.veil.style.setProperty('--wc', color); this.veil.classList.add('on'); this.going = window.setTimeout(() => { this.going = 0; try { if (this.sea && !g.busy) f(); } finally { const d = this.lifted; this.lifted = null; d?.(); g.clock.reset(); g.dirty = 3; requestAnimationFrame(() => requestAnimationFrame(() => { if (!this.going) this.veil.classList.remove('on'); })); } }, 220); }
  /** Whatever was about to happen behind the veil will not: something else has been asked for. */
  private unveil() { if (!this.going) return; clearTimeout(this.going); this.going = 0; this.veil.classList.remove('on'); const d = this.lifted; this.lifted = null; d?.(); }
  /** Do this in the sea, going there first if need be. */
  afloat(f: () => void) { const g = this.g; this.unveil(); g.fungi.quit(); g.hold = false; if (g.busy) { g.queue(() => this.afloat(f)); return; } if (!this.sea) { if (g.eras.here) g.goEra('modern-ocean'); else g.goForm(g.body.form); g.queue(() => this.afloat(f)); return; } f(); }
  /** Fast travel: you swim on into haze, and out of it in the place that sea is best seen from. */
  travel(id: RegionId) { this.drift(id, () => this.arrive(id)); }
  /** Let the water close in, change something out of sight, and let it clear: to another sea, or (null) elsewhere in this one. */
  drift(id: RegionId | null, f: () => void) { /* out of the Hollow first, and then away */ if (this.g.fungi.inside) { this.g.fungi.leave(() => this.drift(id, f)); return; } this.afloat(() => { this.g.audio.shift(true, 1.6); this.crossing.begin(id ?? this.here, false, f); }); }
  /** The same without the journey. */
  arrive(id: RegionId) {
    if (id === OPEN) id = this.port;
    const g = this.g, b = g.body; if (id === HOME_REGION && g.country.id !== 'bahamas') g.enter('bahamas'); this.enter(id); if (!this.crossing.swapping) this.fade = 1; if (id === HOME_REGION) g.spawn(b); else { const [x, y, z, yaw] = REGIONS[id].arrive; this.put(CENTRE.x + x, b.flyer ? 8 : y, CENTRE.z + z, yaw); } this.arrived(); g.snapCam(); g.giveWay(null); this.settle(); this.announce();
  }
  private put(x: number, y: number, z: number, yaw: number) { const b = this.g.body, R = this.g.reef, low = R.groundAt(x, z) + b.m.clear * b.scale + 1; b.place(x, b.flyer ? Math.max(y, low) : Math.min(Math.max(y, low), this.roof(x, z), -1.2), z, yaw); if (!b.flyer) R.solids.free(b.pos, b.m.radius * b.scale + b.size * 0.4 + 0.3); for (const o of R.creatures) if (o.pod === b) R.fallIn(o); }
  private roof(x: number, z: number) { const b = this.g.body, y = this.seas.scene?.roof(x, z) ?? 1e3; return y > 100 ? y : y - 0.5 - b.m.radius * b.scale; }
  private announce() { this.hud.banner(this.place, this.region.color); if (!this.g.staging) this.g.audio.arrive(this.here === 'mariana-trench' ? 'abyss' : 'shallows'); }
  private arrived() { const g = this.g; g.body.speed = Math.max(g.body.speed, g.body.m.cruise); this.hush = 3; g.target = g.findTarget(); g.dirty = 3; }
  /** Over an edge: into whatever sea lies that way, on the side of it you would come in by, without missing a stroke. Everyone close by comes too. */
  private cross(d: Compass, id: RegionId, toward?: SeaId) {
    const [ex, ez] = OPPOSITE[d]; if (id === OPEN) { this.lane = new Voyage(this.port, toward!, d); this.skyKey = null; this.water = ''; } this.crossing.begin(id, true, () => {
      const g = this.g, R = g.reef, b = g.body, at = b.pos.clone(), yaw = b.yaw, u = at.x - CENTRE.x, v = at.z - CENTRE.z, with_ = R.creatures.filter((c) => c === b || c.pod === b || c.pos.distanceTo(at) < 24).map((c) => ({ c, p: c.pos.clone() })); this.enter(id);
      /* as near the same depth as this side allows: straight across, or a little along the edge */ let x: number = CENTRE.x, z: number = CENTRE.z, best = 1e9; const need = b.m.clear * b.scale + 1.5, arm = g.chase.offset, /* with room for the lens behind as well: were the ground there to lift it, the picture would jump */ floor = (px: number, pz: number) => Math.max(R.groundAt(px, pz) + need, b.air ? -1e3 : R.groundAt(px + arm.x, pz + arm.z) + 0.7 - arm.y); if (id !== OPEN) for (let far = 98; far >= 58; far -= 5) for (const s of [0, 9, -9, 18, -18, 30, -30, 44, -44]) { const px = CENTRE.x + (ex ? ex * far : clamp(u, -55, 55) + s), pz = CENTRE.z + (ez ? ez * far : clamp(v, -55, 55) + s), low = floor(px, pz), k = Math.max(0, low - at.y, low + 5) * 40 + Math.max(0, at.y - this.roof(px, pz)) * 40 + (98 - far) + Math.abs(s) * 0.5 + /* never in a corner, already over the next edge */ Math.max(0, Math.hypot(px - CENTRE.x, pz - CENTRE.z) - 100) * 4 + /* nor inside the ice */ (R.solids.touch(px, clamp(at.y, low, 40), pz, b.size * 0.5 + 1, INTO) ? 600 : 0); if (k < best) { best = k; x = px; z = pz; } }
      if (g.body !== b) this.put(x, Math.min(at.y, -3), z, yaw); else {
        const low = floor(x, z), y = b.air ? at.y : b.flyer ? Math.max(at.y, low) : Math.min(Math.max(at.y, low), this.roof(x, z), Math.max(at.y, -1.2)); A.set(x, y, z).sub(at); const by = A.clone(); for (const { c, p } of with_) { if (!R.creatures.includes(c)) continue; c.pos.copy(p).add(by); if (c !== b && !c.air) c.pos.y = Math.max(c.pos.y, R.ter.height(c.pos.x, c.pos.z) + c.m.clear * c.scale + 0.3); } R.fx.carry(by); R.streaks.carry(by);
      } this.shut = Math.exp(Math.min(0, at.y - b.pos.y) * 0.045); /* the same stroke, at the same speed */ const pace = b.speed; this.arrived(); b.speed = pace; this.hush = COOL; this.course = null; this.told = 0; g.poseOcean(); this.announce(); });
  }
  /** Seconds since the player last steered, and what the body is up to meanwhile. */ private alone = 0; private bent = 0; private inward = false; private readonly mid = { x: 0, z: 0 };
  /** Left alone, a body never leaves its sea: it turns well before the edge, and otherwise wanders where it likes. A crossing already begun is seen through. */
  private wander(dt: number) {
    const g = this.g, b = g.body, c = g.told; if (Math.hypot(c.x, c.y) > 0.1 || Math.abs(c.lift ?? 0) > 0.1 || c.boost || (!!c.aim && !g.input.led)) this.alone = 0; else this.alone += dt;
    if (this.alone < LET_GO || g.staging || g.hold || g.busy || b.air || (this.crossing.rising && this.crossing.border)) { b.roam = null; this.inward = false; return; }
    if (this.sailing && this.lane) { /* let go of everything, and the current takes you the rest of the way */ if (this.alone < ROAM) { b.roam = null; return; } const d = DIR[this.lane.heading], y = Math.atan2(-d[0], -d[1]) + 0.16 * Math.sin(G.uTime.value * 0.11 + b.id); b.roam = wrapPi(b.yaw + clamp(wrapPi(y - b.yaw), -0.24, 0.24)); return; }
    const p = b.pos, left = haven(p.x, p.z, this.mid), t = G.uTime.value; this.inward = this.inward ? left < 46 : left < 26; if (!this.inward && (this.alone < ROAM || c.aim)) { b.roam = null; return; } if (b.roam === null) this.bent = b.yaw;
    /* never straight for the middle, or it would swim the same line for ever */ if (this.inward) this.bent = Math.atan2(p.x - this.mid.x, p.z - this.mid.z) + 0.6 * Math.sin(t * 0.045 + b.id); else this.bent = b.yaw + clamp(wrapPi(this.bent + (0.10 * Math.sin(t * 0.19 + b.id) + 0.07 * Math.sin(t * 0.43 + 2)) * dt - b.yaw), -0.5, 0.5); /* a wide, easy turn: letting go near an edge should feel like a current and not a wall */ b.roam = wrapPi(this.inward ? b.yaw + clamp(wrapPi(this.bent - b.yaw), -0.24, 0.24) : this.bent);
  }
  /** The way being made for, while an edge is near: what the hint says, and which way the current is seen to run. */ course: Heading | null = null; private told = 0; private mist = 0; private readonly aside = { x: 0, z: 0 }; private readonly dice = rng(77);
  /** Metres to go before the edge of this sea; negative beyond it. The kelp, the abyss and the wreck are inside the home reef's. */
  private within(x: number, z: number) { return haven(x, z, this.aside) + (this.abroad ? 0 : EDGE_HOME - REEF_R); }
  /** Watch the edges: say what lies ahead and get it ready on the way there, and cross when it is close. Turning back calls it off. Nothing here ever stops or turns whoever is steering. */
  private edge(dt: number) {
    if (this.sailing) { this.sail(dt); return; }
    const g = this.g, C = this.crossing, told = this.told; this.course = null; this.told = 0; if (g.busy || g.staging || g.hold || this.going) return; const b = g.body, p = b.pos, w = b.vel, left = this.within(p.x, p.z), out = (left - this.within(p.x + w.x * 0.5, p.z + w.z * 0.5)) * 2, tiny = b.form === 'crab' || isInsect(b.form);
    if (C.rising) { if (!C.border) return; if (out < -0.5) C.cancel(); else this.course = { kind: 'on', to: C.to === OPEN ? this.lane!.to : (C.to as SeaId), metres: Math.max(0, left) }; return; }
    if (b.form === 'crab' && g.reef.ter.height(p.x, p.z) < -18.5) { this.course = { kind: 'deep', to: this.port, metres: 0 }; return; }
    if (left > 90) { C.forget(); return; } if (b.roam !== null) { if (this.inward && left < 34) this.course = { kind: 'back', to: this.port, metres: Math.max(0, left) }; return; }
    if (this.alone > LET_GO || left > AHEAD || out < Math.max(0.3, Math.hypot(w.x, w.z) * 0.2)) return; if (tiny) { if (left < 24) this.course = { kind: 'wide', to: this.port, metres: Math.max(0, left) }; return; }
    const on = ahead(this.here, p.x, p.z, Math.atan2(-w.x, -w.z)); if (on.metres > 75) return; this.told = told + dt; this.course = { kind: 'on', to: on.to, metres: on.metres }; this.course.km = seaMiles(this.port, on.to); C.prepare(OPEN); if (this.hush <= 0 && this.told > TOLD && left < clamp(out * RISE, 0, 24) - PAST) this.cross(on.way, OPEN, on.to);
  }
  /** The current itself, seen before it is felt: faint lines in the water, running the way the body is being taken. */
  private flow(dt: number) {
    const W = this.course; if (!W || W.kind === 'deep') return; const g = this.g, b = g.body, on = W.kind === 'on', x = on ? b.vel.x : this.aside.x - b.pos.x, z = on ? b.vel.z : this.aside.z - b.pos.z, l = Math.hypot(x, z); if (l < 0.1) return; g.reef.streaks.current(b.pos, { x: x / l, z: z / l }, g.chase.offset.length() * 1.5, (on ? (this.sailing ? 0.34 : smooth(62, 14, W.metres)) : 0.6) * (still() ? 0.3 : 1), dt, this.dice);
  }
  private title(id: RegionId) { const c = this.g.country, r = REGIONS[id], small = this.g.hud.root.classList.contains('compact'); return id === HOME_REGION && c.id !== 'bahamas' ? c.name : small ? r.short : r.name; }
  /** Put the way ahead into words, and thicken the water a little toward it. */
  private say(dt: number) {
    const g = this.g, C = this.crossing, V = this.sailing ? this.lane : null; let W = this.sea && !g.fungi.inside ? this.course : null; /* out at sea the little chart says it all the way; words are for setting out, a change of course and the far shore */ if (W && V && !C.rising && this.mini.shown && V.age > 7 && V.left > 260) W = null; if (!W) this.hud.heading(null); else {
      const on = W.kind === 'on', who = g.nameOf(g.body.form, g.body).toLowerCase(), tail = on ? (C.rising ? 'in the current' : W.km && (V || W.metres > 1) ? `${Math.max(1, Math.round(W.km)).toLocaleString('en')} km` : W.metres < 1 ? 'strong current' : `${Math.max(5, Math.round(W.metres / 5) * 5)} m`) : W.kind === 'back' ? 'steer to go on' : `too ${W.kind} for a ${who}`;
      this.hud.heading({ lead: on ? 'Heading to' : W.kind === 'back' ? 'Drifting back into' : W.kind === 'deep' ? 'Deep water ahead' : 'Open sea ahead', name: on || W.kind === 'back' ? this.title(W.to) : '', tail, color: REGIONS[W.to].color, urgent: on });
    }
    const was = this.mist; this.mist = damp(was, W?.kind === 'on' && (C.pending || C.active) ? 0.3 * smooth(58, 10, W.metres) : 0, 1.6, Math.min(dt, 0.1)); if (this.mist < 0.004 && was > 0) { this.mist = 0; if (!C.active && !C.pending) g.post.dropHaze(); }
  }
  /** Swim to a landmark from the codex: to where it is best seen. */
  swim(id: string) { if (id === HOLLOW.id || discovery(id)?.hollow) { this.g.fungi.visit(id); return; } const d = discovery(id); if (d) this.drift(d.region, () => { this.face(d, d.view[1]); this.announce(); }); }
  /** Stand this far off a landmark, looking at it. */
  face(d: Discovery, metres: number) {
    const [x, y, z] = this.heart(d), a = d.view[0]; if (this.here !== d.region) { if (d.region === HOME_REGION && this.g.country.id !== 'bahamas') this.g.enter('bahamas'); this.enter(d.region); } if (!this.crossing.swapping) this.fade = 1; const px = x + Math.sin(a) * metres, pz = z - Math.cos(a) * metres; this.put(px, y + (d.view[2] ?? 0.6), pz, Math.atan2(Math.sin(a), -Math.cos(a))); const b = this.g.body; b.pitch = clamp(Math.atan2(y - b.pos.y, metres), -0.5, 0.5); this.arrived(); b.speed = 0; this.g.snapCam(); this.settle();
  }
  /** Put down somewhere at once: what lives there is there too. In the haze between two places there is time to do it gently. */ private settle() { if (!this.crossing.swapping) this.wonders.rush(); }
  private heart(d: Discovery): [number, number, number] { return [CENTRE.x + d.at[0], -d.depth, CENTRE.z + d.at[1]]; }
  private range(d: Discovery) { const p = this.g.body.pos, [x, y, z] = this.heart(d); return Math.hypot(p.x - x, p.y - y, p.z - z); }
  /** Be at a depth, over the nearest ground that is deep enough. @returns the depth reached. */
  diveTo(depth: number) {
    const g = this.g, p = g.body.pos, want = clamp(depth, 1, DEEPEST), need = -(want + 3.5); let best = 1e9, bx = p.x, bz = p.z, low = 1e9, lx = p.x, lz = p.z; for (let u = -96; u <= 96; u += 4) for (let v = -96; v <= 96; v += 4) { if (Math.hypot(u, v) > 98) continue; const x = CENTRE.x + u, z = CENTRE.z + v, h = g.reef.groundAt(x, z), d = Math.hypot(x - p.x, z - p.z); if (h < low) { low = h; lx = x; lz = z; } if (h < need && d < best && this.roof(x, z) > -want) { best = d; bx = x; bz = z; } }
    if (g.reef.groundAt(p.x, p.z) < need && this.roof(p.x, p.z) > -want) { bx = p.x; bz = p.z; } else if (best > 1e8) { bx = lx; bz = lz; } let yaw = g.body.yaw; const near = inRegion(this.here).map((d) => ({ d, m: Math.hypot(this.heart(d)[0] - bx, this.heart(d)[2] - bz) })).filter((o) => o.m > 6 && o.m < 90 && Math.abs(o.d.depth - want) < 30).sort((a, b) => a.m - b.m)[0]; if (near) { const [x, , z] = this.heart(near.d); yaw = Math.atan2(-(x - bx), -(z - bz)); } this.put(bx, -want, bz, yaw); this.arrived(); g.body.speed = 0; g.snapCam(); this.settle(); return depthOf(g.body.pos.y);
  }

  // ------------------------------------------------------------ finding things
  private look() { if (!this.sea || this.g.staging) return; for (const d of inRegion(this.here)) if (!this.log.has(d.id) && this.range(d) < d.r) this.discover(d); }
  discover(d: Discovery) {
    if (!this.log.find(d.id)) return false; const g = this.g, n = this.log.count; this.hud.found(d, n, this.log.total); g.audio.fanfare(d.category === 'wonder' ? 1 : 0); g.audio.orb(); g.feel('wonder'); g.journal.add(250); g.kits.earn(10); const [x, y, z] = this.heart(d); /* a ripple of gold over the ground it stands on: a shell at its heart looks like a glass ball hung there */ g.reef.rings.fire(0, A.set(x, y - d.rise + 0.5, z), UP, 0, 6, 24, 2.4, '#FFD27A', 0, 0.45, 0.14); g.reef.pulses.fire(A.set(x, y, z), 16, 40, '#FFD27A', 1.1); if (this.pinged === d) { this.beacon.clear(); this.pinged = null; this.hud.hush(); } this.map.state(this.here, this.save.quality, this.note + ' '); return true;
  }
  /** Sound the sonar by hand. As a dolphin it is your own voice, and does everything that does. */
  sound() { const g = this.g; if (!this.sea || g.busy) return null; if (g.form === 'dolphin' && !g.body.air && g.cooling <= 0) { g.useAbility(); return this.last; } g.audio.ability('dolphin'); return this.ping(false); }
  private last: Ping | null = null;
  /** Listen for the nearest thing here that has not been found; once everything has, for the nearest of those. */
  ping(own: boolean): Ping | null {
    const g = this.g, p = g.body.pos, near = (l: Discovery[]) => l.sort((a, b) => this.range(a) - this.range(b))[0] as Discovery | undefined, all = inRegion(this.here), d = near(all.filter((k) => !this.log.has(k.id))) ?? near(all) ?? null; for (let i = 0; i < 3; i++) g.reef.rings.fire(1, p, UP, 0, 1, 44, 2.3, i % 2 ? '#BFF6FF' : '#6CF6FF', i * 0.28, 0.4); if (!own) g.reef.pulses.fire(p, 30, 90, '#6CF6FF', 1.3); this.step_ = 0; this.pinged = d; this.beacon.fire(p, d ? A.set(...this.heart(d)) : null); g.dirty = 3; if (!d) { this.last = null; this.hud.sonar('Sonar: open water'); return null; }
    this.last = { id: d.id, name: d.short, distance: Math.round(this.range(d)), bearing: this.way(d), found: this.log.has(d.id) }; this.hud.sonar(this.readout(d), 9); return this.last;
  }
  private way(d: Discovery) { const [x, , z] = this.heart(d), p = this.g.body.pos; return bearing(x - p.x, z - p.z); }
  private readout(d: Discovery) { return `Sonar: ${d.short} · ${Math.round(this.range(d))}m ${this.way(d)}`; }

  // ------------------------------------------------------------ time
  step(dt: number) {
    const g = this.g, b = g.body; this.step_ += dt; this.beacon.step(dt); if (!this.sea) return; this.hush = Math.max(0, this.hush - dt); if (this.save.regions.size === 0 && !g.staging) this.visit(this.here); this.wander(dt); this.edge(dt); this.flow(dt); this.wonders.step(dt); if ((this.calm -= dt) < 0) { this.calm = 0.12; this.look(); }
    const s = this.seas.scene; if (!s || (s.id !== 'antarctica' && this.abroad)) return; for (const c of g.reef.creatures) { if (c.flyer || c.away > 0) continue; const y = s.roof(c.pos.x, c.pos.z); if (y > 100) continue; if (c.air) { /* a leap that meets the ice cliff, or the rim of the cenote, falls back the way it came */ c.pos.x -= c.vel.x * dt * 1.6; c.pos.z -= c.vel.z * dt * 1.6; if (s.roof(c.pos.x, c.pos.z) > 100) { c.vel.x *= -0.35; c.vel.z *= -0.35; } continue; } const top = y - 0.4 - c.m.radius * c.scale; if (c.pos.y > top) { c.pos.y = Math.max(top, damp(c.pos.y, top, 14, dt)); if (c.vel.y > 0) c.vel.y = 0; if (c === b) { c.breachT = 0; c.pitch = Math.min(c.pitch, 0.1); } } }
  }
  /** Once a frame, by the clock on the wall. */
  frame(dt: number) {
    const g = this.g, C = this.crossing; if ((!this.sea || g.fungi.inside) && C.active) C.cancel(true); C.frame(dt, g.sheet || g.busy); this.say(dt); this.wonders.frame(dt, this.sea && !g.fungi.inside && !g.busy); if (g.quest.settings.open) this.tell(); const n = this.log.of(this.here), V = this.sailing ? this.lane : null; this.pace(dt); if (this.pinged && this.hud.hearing) this.hud.sonar(this.readout(this.pinged), 0); this.map.state(this.here, this.save.quality, this.note); this.map.passage(V && this.map.open ? { at: V.here, line: V.route.pts, to: V.bound } : null);
    this.hud.frame({ on: this.sea && !g.busy, name: this.place, short: V ? basin(V.here).short : this.abroad || g.country.id === 'bahamas' ? this.region.short : g.country.name, color: this.region.color, found: n.total || V ? this.log.count : 0, total: this.log.total, depth: depthOf(g.body.pos.y), paused: g.sheet, ...g.fungi.label });
    this.mini.show(settings.minimap && this.sea && !g.busy && !g.fungi.inside && !g.quest.photo.open); if (g.sheet || !this.mini.shown) return; if (V) { this.mini.sail(dt, () => ({ at: V.here, line: V.route.pts, km: V.km / Math.max(1, V.route.km), to: V.bound, far: V.far, course: V.bearing - this.off(V), from: V.from })); return; } if (this.survey(Math.max(5, Math.min(60, dt * 250)))) this.mini.frame(dt, () => this.model()); else this.mini.blank();
  }

  // ------------------------------------------------------------ the minimap
  private chart_: Chart | null = null; private chartOf = ''; /** The very sea it was read from: one crossed back into is built anew. */ private chartIn: WorldRegion | null = null; private surveying: Generator<void, Chart> | null = null;
  /** Draw the ground here the first time it is wanted, and again only when the sea or its coast has changed, a few milliseconds of each frame until it is done. @returns whether it is. */
  private survey(ms: number) {
    const key = this.abroad ? this.here : `${this.here}|${this.g.country.id}`; const sea = this.g.reef.region; if (key !== this.chartOf || (this.surveying && sea !== this.chartIn)) { this.chartOf = key; this.chartIn = sea; this.chart_ = null; this.surveying = drawChart(this.here, this.g.reef); }
    const end = performance.now() + ms; while (this.surveying) { const r = this.surveying.next(); if (r.done) { this.chart_ = r.value; this.surveying = null; } else if (performance.now() > end) break; } return !!this.chart_;
  }
  /** How far the body is turned from the way the lane runs, radians, left positive. */ private off(V: Voyage) { const d = DIR[V.heading]; return wrapPi(this.g.body.yaw - Math.atan2(-d[0], -d[1])); }
  private model(): MiniModel {
    const g = this.g, b = g.body, p = b.pos, P = g.pod, L = g.quest.hunt, giants: Giant[] = [], orcas: [ArrayLike<number>, ArrayLike<number>, number][] = [];
    if (P.core && P.target === 'blue-whale') giants.push({ x: P.whale.pos.x, z: P.whale.pos.z, yaw: P.whale.yaw, long: P.whale.half * 2, color: '#7FD4FF' }); if (L.active) giants.push({ x: L.pos.x, z: L.pos.z, yaw: L.yaw, long: 18, color: '#FF6A4A' });
    if (P.core || g.reef.eco.ring.active) { const wild = g.reef.creatures.filter((c) => c.form === 'orca' && c !== b && c.away <= 0); orcas.push([wild.map((c) => c.pos.x), wild.map((c) => c.pos.z), wild.length]); if (P.core && P.swarm) orcas.push([P.swarm.x, P.swarm.z, P.swarm.count]); }
    return { chart: this.chart_!, x: p.x, z: p.z, yaw: b.yaw, finds: inRegion(this.here).map((d) => ({ d, x: CENTRE.x + d.at[0], z: CENTRE.z + d.at[1], found: this.log.has(d.id), wonder: isWonder(d.id) })), orcas, giants, ahead: () => ahead(this.here, p.x, p.z, b.yaw) };
  }
  /** For tests: what the minimap is showing, and a point on it beside the real ground. */
  get miniStats() { const M = this.mini, C = this.chart_; return { on: M.shown, zoom: M.zoom, region: C?.region ?? null, shallow: C?.shallow ?? 0, deep: C?.deep ?? 0, contour: C?.step ?? 0, chartMs: +(C?.took ?? 0).toFixed(1), drawMs: +M.drawMs.toFixed(2), drawn: M.drawn, wonders: M.wonders, orcas: M.orcas }; }
  chartAt(x: number, z: number) { this.survey(1e4); const C = this.chart_!, px = C.canvas.getContext('2d')!.getImageData(Math.round((x - C.x) / C.m), Math.round((z - C.z) / C.m), 1, 1).data; return { y: this.g.reef.groundAt(x, z), rgb: [px[0], px[1], px[2]] }; }

  // ------------------------------------------------------------ light
  private read(o: Vector3[]) { const W = G.uWater.value, S = G.uSky.value, m = G.uMood.value; W.forEach((v, i) => o[i].copy(v)); S.forEach((v, i) => o[3 + i].copy(v)); G.uLand.value.forEach((v, i) => o[12 + i].copy(v)); o[11].copy(G.uSun.value); o[7].copy(G.uAbsorb.value); o[8].copy(G.uBeam.value); o[9].set(m.x, m.y, m.z); o[10].set(m.w, G.uCloud.value, 0); }
  private snap() { this.now.forEach((v, i) => this.from[i].copy(v)); Object.assign(this.was, this.is); this.fade = 0; this.shut = 1; }
  /** Ease every part of the light toward these from what is set: 0 leaves it, 1 is all theirs. */
  private blend(o: Vector3[], k: number) {
    const m = G.uMood.value; G.uWater.value.forEach((v, i) => v.lerp(o[i], k)); G.uSky.value.forEach((v, i) => v.lerp(o[3 + i], k)); G.uLand.value.forEach((v, i) => v.lerp(o[12 + i], k)); G.uAbsorb.value.lerp(o[7], k); G.uBeam.value.lerp(o[8], k); m.set(lerp(m.x, o[9].x, k), lerp(m.y, o[9].y, k), lerp(m.z, o[9].z, k), lerp(m.w, o[10].x, k)); G.uCloud.value = lerp(G.uCloud.value, o[10].y, k); turnSun(A.copy(G.uSun.value).lerp(o[11], k)); this.lent = true;
  }
  private readonly skies = [0, 1, 2].map(() => Array.from({ length: LIGHT }, () => new Vector3())); private skyKey: Voyage | null = null;
  /** The light of a sea; and between two of them, theirs, one giving way to the other so slowly that nobody could say when, with the deep blue of mid-ocean in the middle. */
  private sky(id: RegionId) {
    const V = this.lane, own = (k: RegionId) => setClimate(REGIONS[k].climate ?? this.g.country); if (id !== OPEN || !V) { own(id); return; } const [a, b, o] = this.skies; if (this.skyKey !== V) { this.skyKey = V; [V.from, V.to, OPEN].forEach((k, i) => { own(k as RegionId); this.read(this.skies[i]); }); }
    const k = V.share; if (V.port) this.blend(a, 1); else this.blend(o, 1); this.blend(b, smooth(V.port ? 0.12 : 0.3, 0.92, k)); this.blend(o, 0.62 * smooth(0, 0.16, k) * smooth(1, 0.80, k));
  }
  /** Set the light for a lens here: this sea's own, halfway to the next one's by the time the border is reached, eased in from the last one after it, then taken down through the depths. In place of the biomes' own lighting call. */
  light(eye: Vector3) {
    const B = this.g.reef.biomes, away = this.abroad, r = this.region; if (away) { this.sky(this.here); this.lent = true; } else { if (this.lent) { this.lent = false; setClimate(this.g.country); } B.light(this.g.country, eye); }
    const W = G.uWater.value, M = G.uMood.value, w = G.uWild.value; if (this.fade < 1) { this.fade = Math.min(1, this.fade + Math.min(0.1, this.dt) / 2.4); const k = smooth(0, 1, this.fade); this.blend(this.from, 1 - k); }
    const C = this.crossing, to = C.to; if (to && to !== this.here && C.haze > 0) { if (this.nextOf !== to) { this.nextOf = to; this.read(this.from2); this.sky(to); this.read(this.next); if (away) this.sky(this.here); else setClimate(this.g.country); this.blend(this.from2, 1); } this.blend(this.next, 0.5 * smooth(0, 1, C.haze)); } else this.nextOf = null; this.read(this.now); if (!away) B.wild(eye);
    const T = this.tone(eye), ease = smooth(0, 1, this.fade), k = lerp(this.was.k, T.k, ease), m = T.m, dye = m.dye * k; if (k > 0) { W.forEach((v, i) => v.lerp(A.set(...m.water[i]), dye)); M.x *= lerp(1, m.beams, k); M.y *= lerp(1, m.beams, k); M.z += m.bio * k * 1.2; M.w *= lerp(1, m.clarity, k); w[0].x = Math.max(w[0].x, m.bio * k); w[0].y = Math.max(w[0].y, m.night * k); } const I = this.is, cold = this.sailing && this.lane ? this.lane.here.lat : 0; I.k = k; I.aurora = lerp(this.was.aurora, this.sailing ? 0.42 * smooth(63, 78, cold) : r.aurora ?? 0, ease); I.ice = lerp(this.was.ice, this.sailing ? 0.3 * smooth(58, 72, Math.abs(cold)) : r.ice ?? 0, ease); if (I.aurora + I.ice > 0) { w[1].w = Math.max(w[1].w, I.aurora * (1 - m.night)); w[1].y = Math.max(w[1].y, I.ice * (1 - m.night)); }
    /* and what a wonder does to the water around it */ const X = this.wonders.mood(eye), x = X ? X.k * ease : 0; w[2].w = X?.m.bio ? smooth(0, 0.25, x) : 0; if (X && x > 0) { W.forEach((v, i) => v.lerp(A.set(...X.m.water[i]), X.m.dye * x)); const b = lerp(1, X.m.beams, x); M.x *= b; M.y *= Math.min(1, b); M.z *= lerp(1, 0.5, X.m.night * x); w[0].x = Math.max(w[0].x, X.m.bio * x); w[0].y = Math.max(w[0].y, X.m.night * x); }
    this.bioK = m.bio * k; this.beamK = lerp(1, m.beams, k) * (X ? lerp(1, X.m.beams, x) : 1); this.lampK = m.lamp * k; this.shine(eye); this.dt = 0;
  }
  /** Coming up out of the deep into a shallow sea, the eye takes a moment to get used to it: how far open it is, 0..1. */ get adapt() { return Math.pow(this.shut, 1 - smooth(0, 1, this.fade)); } private shut = 1;
  /** What the depth of the lens does to the light, and how much of that belongs here. */ private tone(eye: Vector3) { const d = depthOf(eye.y); return { m: moodAt(d), k: this.abroad ? 1 : smooth(20, 34, d) * this.g.reef.biomes['at'].shallows }; }
  private dt = 0; /** How much of the sunbeams reach here. */ get beams() { return (this.abroad ? 1 : this.g.reef.biomes.beams) * this.beamK; }
  private shine(eye: Vector3) {
    const b = this.g.body, L = LAMPS, f = b.forward(F), k = this.lampK; L.uLampP.value[0].set(b.pos.x + f.x * b.size * 0.3, b.pos.y + 0.5 + f.y * b.size * 0.3, b.pos.z + f.z * b.size * 0.3, 44); L.uLampC.value[0].set(0.62, 0.9, 1, 2.6 * k); L.uLampD.value.copy(f); const g = this.region.ground, s = this.seas.scene; L.uGround.value.set(...g as [number, number, number, number]); if (!this.abroad) L.uGround.value.w = 0; s?.light(eye);
    /* and the body itself carries a little light of its own, unless something finer is already worn */ const V = b.skin.veil; if (k > 0.02 && !V.z) { V.z = GLOW; V.w = 0.5 * k; }
    /* in the dark a ping paints everything it touches */ if (k > 0.15 && this.step_ < 6 && !world.abyss) { G.uSonar.value.set(b.pos.x, b.pos.y, b.pos.z, this.step_ * 30); G.uSonarK.value = 0.85 * k * smooth(6, 2.5, this.step_); } s?.update(eye, this.bioK); this.wonders.update(eye);
  }
  /** Something other than this sea is about to be drawn. */ dim() { for (const c of LAMPS.uLampC.value) c.w = 0; if (this.lent) { this.lent = false; setClimate(this.g.country); } this.g.reef.biomes.leave(this.g.country); }
  /** Count what the sea itself cost, before the passes laid over it. */ count() { const i = this.g.r.info.render; this.tally = { calls: i.calls, triangles: i.triangles }; const C = this.crossing; if (C.active || this.mist > 0.004) this.g.post.haze(Math.max(smooth(0, 1, C.haze), this.mist), Math.max(13, this.g.chase.offset.length() * 2.4), smooth(0, 1, C.old), 1 / this.adapt, this.g.reef.cam); }

  // ------------------------------------------------------------ how good it looks
  private auto = 0; private get phone() { return this.g.tier === 'mobile'; } private get steps() { return this.phone ? PHONE : STEPS; } private get detail() { const q = this.save.quality; return q === 'auto' ? this.steps[this.auto] : (this.phone ? PHONE_FIXED : FIXED)[q]; } /** A sea is being built or swapped, and frames say nothing about the picture. */ get unsettled() { return this.crossing.active || !!this.crossing.busy; } /** Most pixels to a point. */ get cap() { return this.detail.cap; }
  private get note() { return this.again ? 'Full detail comes back the next time you open the game' : this.save.quality === 'auto' ? (this.auto ? `Eased down to keep ${Math.round(this.g.fps)} fps smooth` : 'Adjusts itself to stay smooth') : ''; }
  /** Say so in the settings. */ tell() { this.g.quest.settings.graphics(this.save.quality, this.again || this.auto ? this.note : ''); }
  setQuality(q: Quality) { this.save.quality = q; this.save.write(); this.auto = this.slow = this.fine = this.rises = this.lag = this.dark = 0; this.rest = REST; this.plain = false; if (q !== 'low' && full()) this.again = this.g.tier === 'lite'; this.g.tune(q === 'high'); this.apply(); this.g.resize(); this.map.state(this.here, q, this.note); return q; }
  /** Full graphics were asked for on a visit that started without them. */ private again = false;
  /** A phone has the rich light from the start. If it cannot keep up even with fewer pixels, the light goes plain for a while, and is then offered again: never taken away for good. */
  private plain = false; private lag = 0; private dark = 0; private rest = REST; private get rich() { const T = this.g.tier, most = T === 'high' ? 2 : T === 'medium' || T === 'mobile' ? 1 : 0; return Math.min(most, this.phone && this.plain ? 0 : this.detail.fx); }
  private apply() { const d = this.detail; G.uFx.value.x = this.rich; G.uFx.value.y = still() ? 0.15 : 1; this.seas.scene?.tune(d.density, d.reach); this.wonders.tune(d.density, d.reach); this.g.dirty = 3; }
  private pace(dt: number) {
    this.dt += dt; const g = this.g; const own = this.save.quality === 'auto', phone = g.tier === 'mobile'; if (!(own || phone) || g.review || g.sheet || g.busy || this.crossing.active || this.crossing.busy || document.hidden || g.frames < 90 || dt > 0.24) return; const f = g.fps; this.slow = f < SLOW ? this.slow + dt : Math.max(0, this.slow - dt); this.fine = f > FINE ? this.fine + dt : 0;
    if (phone) {
      /* fewer pixels first: nothing else is given up until that has been tried */ const S = g.scaler; if (this.plain) { this.dark = f > SLOW ? this.dark + dt : 0; if (this.dark > this.rest) { this.plain = false; this.dark = this.lag = 0; this.rest = Math.min(RESTS, this.rest * 2); this.apply(); } } else if (this.detail.fx > 0) { this.lag = S.strained ? this.lag + dt : 0; if (this.lag > 2) { this.plain = true; this.lag = this.dark = this.slow = 0; this.apply(); return; } }
      if (!own) return; if (!S.strained || (!this.plain && this.detail.fx > 0)) this.slow = 0;
    }
    if (this.slow > 2.5 && this.auto < this.steps.length - 1) { this.auto++; this.slow = this.fine = 0; this.apply(); g.resize(); } else if (this.fine > 20 && this.auto > 0 && this.rises < 2) { this.auto--; this.rises++; this.fine = 0; this.apply(); g.resize(); }
  }

  stats(): WorldStats {
    const g = this.g, m = g.r.info.memory, depth = this.sea ? depthOf(g.body.pos.y) : 0, z = zoneAt(depth), t = this.tone(this.g.reef.cam.position), of = (v: number) => +(v * t.k).toFixed(3); return { region: this.here, regionName: this.region.name, visitedRegions: REGION_IDS.filter((r) => this.save.regions.has(r)), depth: +depth.toFixed(2), depthZone: z.id, depthZoneName: z.name, discoveredCount: this.log.count, totalDiscoveries: DISCOVERIES.length, discoveredIds: this.log.ids, loadedRegions: this.seas.loaded, crossing: this.crossing.state, voyage: this.sailing && this.lane ? this.lane.state : null, heading: this.course && { ...this.course, metres: Math.round(this.course.metres) }, drawCalls: this.tally.calls, triangles: this.tally.triangles, geometries: m.geometries, textures: m.textures, qualityTier: this.save.quality, detail: { ...this.detail }, fps: Math.round(g.fps), light: { night: of(t.m.night), bio: of(t.m.bio), lamp: of(t.m.lamp), beams: +lerp(1, t.m.beams, t.k).toFixed(3), water: this.now[1].toArray().map((c) => +c.toFixed(4)) } };
  }
}
