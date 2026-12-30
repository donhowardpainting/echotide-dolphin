import { Vector3 } from 'three';
import { depthOf, moodAt, zoneAt, DEEPEST } from '../core/depthZones';
import { Discoveries, DISCOVERIES, discovery, inRegion, type Discovery } from '../core/discoveries';
import { HOLLOW } from '../fungi/fungi';
import { isInsect } from '../core/forms';
import { G, setClimate } from '../core/globals';
import { clamp, damp, lerp, smooth } from '../core/math';
import { bearing, BORDER, CENTRE, compassOf, HOME_REGION, REGION_IDS, REGIONS, RegionStreamer, WorldSave, type Compass, type Quality, type RegionId } from '../core/regions';
import { settings } from '../core/Settings';
import { world } from '../core/WorldState';
import { ExplorationHUD } from '../ui/ExplorationHUD';
import { Minimap, type Giant, type MiniModel } from '../ui/Minimap';
import { WorldMapModal, type MapTab } from '../ui/WorldMapModal';
import { ahead, drawChart, EDGE_HOME, type Chart } from '../worlds/chart';
import { LAMPS } from '../worlds/lamps';
import { SonarBeacon } from '../worlds/SonarBeacon';
import { afar } from '../worlds/Terrain';
import { WorldRegion } from '../worlds/WorldRegions';
import type { Game } from './Game';

/** What each setting asks for: most pixels per point, share of the scenery, and how far it is drawn. Auto walks down STEPS. */
interface Detail { cap: number; density: number; reach: number }
const STEPS: readonly Detail[] = [{ cap: 9, density: 1, reach: 1.1 }, { cap: 1.25, density: 0.62, reach: 0.9 }, { cap: 1, density: 0.42, reach: 0.75 }, { cap: 0.85, density: 0.28, reach: 0.62 }], FIXED: Record<Exclude<Quality, 'auto'>, Detail> = { high: STEPS[0], medium: STEPS[1], low: STEPS[3] };
/** The living-light sheen a body can wear, by its number in the skins. */ const GLOW = 3;
const SLOW = 45, FINE = 57, UP = new Vector3(0, 1, 0), F = new Vector3(), A = new Vector3(), OPPOSITE: Record<Compass, [number, number]> = { N: [0, 1], S: [0, -1], E: [-1, 0], W: [1, 0] };
export interface Ping { id: string; name: string; distance: number; bearing: string; found: boolean }
export interface WorldStats { region: RegionId; regionName: string; visitedRegions: RegionId[]; depth: number; depthZone: string; depthZoneName: string; discoveredCount: number; totalDiscoveries: number; discoveredIds: string[]; loadedRegions: RegionId[]; drawCalls: number; triangles: number; geometries: number; textures: number; qualityTier: Quality; detail: Detail; fps: number; light: { night: number; bio: number; lamp: number; beams: number } }

/** Everything beyond the home reef: which sea is loaded, how the light goes as you sink, what there is to find, and the map of it all. */
export class WorldExplorer {
  readonly save = new WorldSave(); readonly log = new Discoveries(this.save); readonly hud: ExplorationHUD; readonly map: WorldMapModal; readonly mini: Minimap; readonly seas: RegionStreamer<WorldRegion>;
  private readonly beacon: SonarBeacon; private readonly veil = document.createElement('div'); private pinged: Discovery | null = null; private hush = 0; private going = 0; private moving = false;
  private readonly from = Array.from({ length: 11 }, () => new Vector3()); private fade = 1; private lent = false; private bioK = 0; private beamK = 1; private lampK = 0; private step_ = 99; private slow = 0; private fine = 0; private rises = 0; private tally = { calls: 0, triangles: 0 }; private calm = 0;
  constructor(private readonly g: Game) {
    const root = g.hud.root, R = g.reef; this.hud = new ExplorationHUD(root); this.map = new WorldMapModal(root, this.log, this.save.regions); this.mini = new Minimap(root); this.beacon = new SonarBeacon(R.scene); this.veil.className = 'warp'; root.prepend(this.veil); this.seas = new RegionStreamer((id) => new WorldRegion(id, g.seed, clamp(R.flora ? g.detail : 1, 0.35, 1), (x, z) => R.ter.height(x, z)));
    R.onHome = () => this.home(); this.hud.onMap = () => { g.input.onGesture(); this.open(true, 'map'); }; this.mini.onOpen = this.hud.onMap; this.mini.onZoom = () => g.input.onGesture(); this.mini.onThumb = (e) => g.input.through(e, () => { /* the button's own click opens it */ }); this.hud.onSonar = () => { g.input.onGesture(); this.sound(); }; const M = this.map; M.onGesture = () => g.input.onGesture();
    M.onToggle = (on) => { if (on) g.quest.close(); g.sheeted(); if (!on) g.focus(); }; M.onTravel = (id) => { M.toggle(false); this.travel(id); }; M.onSwim = (id) => { M.toggle(false); this.swim(id); }; M.onQuality = (q) => this.setQuality(q); addEventListener('keydown', (e) => this.key(e), true); this.load(HOME_REGION);
  }
  get region() { return REGIONS[this.here]; } get here(): RegionId { return this.seas.active ?? HOME_REGION; } get abroad() { return this.here !== HOME_REGION; }
  /** What to call where you are: the home reef takes the name of whichever coast it lies off. */
  get place() { const c = this.g.country; return this.abroad || c.id === 'bahamas' ? this.region.name : c.name; }
  private get sea() { return this.g.dir.world === 'ocean'; }

  // ------------------------------------------------------------ keys
  /** `M` opens the map, `P` is the sonar, and `;` and `'` zoom the minimap out and in. The first two are heard before the game's older use of them, unless that key has been given to something else or is needed for something urgent. */
  private key(e: KeyboardEvent) {
    const g = this.g, c = e.code, t = e.target; if ((c !== 'KeyM' && c !== 'KeyP' && c !== 'Digit0' && c !== 'Digit9' && c !== 'Semicolon' && c !== 'Quote') || e.repeat || e.metaKey || e.ctrlKey || e.altKey || settings.action(c)) return; if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || g.lab.open || g.quest.photo.open) return; const take = () => { e.preventDefault(); e.stopImmediatePropagation(); g.input.pad.typed(); g.input.onGesture(); };
    if (c === 'Digit0') { take(); g.input.onMute(); return; } if (c === 'KeyM') { take(); if (this.map.open) this.map.toggle(false); else { g.shut(); this.open(true); } return; } if (g.sheet) return; if (c === 'Semicolon' || c === 'Quote') { if (this.mini.shown) { take(); this.mini.zoomBy(c === 'Quote' ? 1 : -1); } return; } if (c === 'Digit9') { take(); g.quest.photo.toggle(true); return; } if (g.sandbox.combat.openingFor || !this.sea) return; take(); this.sound();
  }
  open(on: boolean, tab?: MapTab) { this.map.state(this.here, this.save.quality, this.note); this.map.toggle(on, tab); }

  // ------------------------------------------------------------ places
  /** Put a sea in place of this one, now. The old one is given back first, so there is only ever one. */
  private load(id: RegionId) {
    const R = this.g.reef, r = REGIONS[id]; if (this.seas.active === id) return; this.beacon.clear(); this.pinged = null; this.step_ = 99; R.rings.clear(); R.pulses.clear(); if (this.seas.scene) R.wander(null, null); const s = this.seas.load(id); R.wander(s, r.climate, r.absent); this.apply(); this.g.hud.root.classList.toggle('abroad', this.abroad); this.g.dirty = 3;
  }
  private enter(id: RegionId) {
    const g = this.g, b = g.body, was = this.here; if (id === was) return; this.snap(); g.quest.hunt.dismiss(); if (id !== HOME_REGION) { g.quest.wild.reset(); g.quest.wild['views'].get(g.reef.scene)?.items.step(0, 0, b.pos, () => true, false); if (b.form === 'crab' || isInsect(b.form)) { const d = g.reef.find('dolphin', b.pos); g.prev = g.prevForm = null; g.inhabit(d); g.form = 'dolphin'; g.reef.eco.handover(b, d); } } g.target = null; this.load(id); this.hush = 3; this.visit(id);
  }
  private visit(id: RegionId) { if (this.save.visit(id) && !this.g.staging && id !== HOME_REGION) this.g.journal.add(200); }
  /** Back to the home reef at once, wherever you were. */
  home() { this.g.fungi?.quit(); if (!this.abroad) return; this.enter(HOME_REGION); this.fade = 1; const g = this.g; g.spawn(g.body); g.snapCam(); }
  /** Forget what is under way, for a fresh start. The save is kept. */ reset() { clearTimeout(this.going); this.moving = false; this.veil.classList.remove('on'); this.home(); this.beacon.clear(); this.pinged = null; this.hud.clear(); this.hush = 0; }
  /** Out of sight for a moment, while something is changed. */
  behind(color: string, f: () => void, done?: () => void) { const g = this.g; this.moving = true; this.veil.style.setProperty('--wc', color); this.veil.classList.add('on'); clearTimeout(this.going); this.going = window.setTimeout(() => { try { if (this.sea && !g.busy) f(); } finally { this.moving = false; done?.(); g.clock.reset(); g.dirty = 3; requestAnimationFrame(() => requestAnimationFrame(() => this.veil.classList.remove('on'))); } }, 220); }
  /** Do this in the sea, going there first if need be. */
  afloat(f: () => void) { const g = this.g; g.fungi.quit(); g.hold = false; if (g.busy) { g.queue(() => this.afloat(f)); return; } if (!this.sea) { if (g.eras.here) g.goEra('modern-ocean'); else g.goForm(g.body.form); g.queue(() => this.afloat(f)); return; } f(); }
  /** Fast travel: behind a wash of that sea's colour, to the place it is best seen from. */
  travel(id: RegionId) { this.afloat(() => { this.g.audio.shift(true, 0.8); this.behind(REGIONS[id].color, () => this.arrive(id)); }); }
  /** The same without the journey. */
  arrive(id: RegionId) {
    const g = this.g, b = g.body; if (id === HOME_REGION && g.country.id !== 'bahamas') g.enter('bahamas'); this.enter(id); this.fade = 1; if (id === HOME_REGION) g.spawn(b); else { const [x, y, z, yaw] = REGIONS[id].arrive; this.put(CENTRE.x + x, b.flyer ? 8 : y, CENTRE.z + z, yaw); } this.arrived(); g.snapCam(); this.announce();
  }
  private put(x: number, y: number, z: number, yaw: number) { const b = this.g.body, R = this.g.reef, low = R.groundAt(x, z) + b.m.clear * b.scale + 1; b.place(x, b.flyer ? Math.max(y, low) : Math.min(Math.max(y, low), this.roof(x, z), -1.2), z, yaw); for (const o of R.creatures) if (o.pod === b) R.fallIn(o); }
  private roof(x: number, z: number) { const b = this.g.body, y = this.seas.scene?.roof(x, z) ?? 1e3; return y > 100 ? y : y - 0.5 - b.m.radius * b.scale; }
  private announce() { this.hud.banner(this.place, this.region.color); if (!this.g.staging) this.g.audio.arrive(this.here === 'mariana-trench' ? 'abyss' : 'shallows'); }
  private arrived() { const g = this.g; g.body.speed = Math.max(g.body.speed, g.body.m.cruise); this.hush = 3; g.target = g.findTarget(); g.dirty = 3; }
  /** Over an edge: into whatever sea lies that way, on the side of it you would come in by, still swimming the way you were. */
  private cross(d: Compass) {
    const g = this.g, id = this.region.next[d], b = g.body, u = b.pos.x - CENTRE.x, v = b.pos.z - CENTRE.z, y = b.pos.y, yaw = b.yaw, [ex, ez] = OPPOSITE[d]; this.behind(REGIONS[id].climate?.water.pelagic ?? '#0b4b64', () => {
      this.enter(id); let x = 0, z = 0; for (let far = 98; far > 0; far -= 5) { x = CENTRE.x + (ex ? ex * far : clamp(u, -55, 55)); z = CENTRE.z + (ez ? ez * far : clamp(v, -55, 55)); if (g.reef.groundAt(x, z) < -7) break; } this.put(x, y, z, yaw); this.arrived(); g.snapCam(); this.announce(); });
  }
  private edge() { if (this.hush > 0 || this.moving || this.g.busy || this.g.staging || this.g.hold) return; const p = this.g.body.pos, u = p.x - CENTRE.x, v = p.z - CENTRE.z; if (this.abroad ? Math.hypot(u, v) > BORDER : afar(p.x, p.z) > EDGE_HOME) this.cross(compassOf(u, v)); }
  /** Swim to a landmark from the codex: to where it is best seen. */
  swim(id: string) { if (id === HOLLOW.id || discovery(id)?.hollow) { this.g.fungi.visit(id); return; } const d = discovery(id); if (d) this.afloat(() => { this.g.audio.shift(true, 0.8); this.behind(REGIONS[d.region].color, () => { this.face(d, d.view[1]); this.announce(); }); }); }
  /** Stand this far off a landmark, looking at it. */
  face(d: Discovery, metres: number) {
    const [x, y, z] = this.heart(d), a = d.view[0]; if (this.here !== d.region) { if (d.region === HOME_REGION && this.g.country.id !== 'bahamas') this.g.enter('bahamas'); this.enter(d.region); } this.fade = 1; const px = x + Math.sin(a) * metres, pz = z - Math.cos(a) * metres; this.put(px, y + (d.view[2] ?? 0.6), pz, Math.atan2(Math.sin(a), -Math.cos(a))); const b = this.g.body; b.pitch = clamp(Math.atan2(y - b.pos.y, metres), -0.5, 0.5); this.arrived(); b.speed = 0; this.g.snapCam();
  }
  private heart(d: Discovery): [number, number, number] { return [CENTRE.x + d.at[0], -d.depth, CENTRE.z + d.at[1]]; }
  private range(d: Discovery) { const p = this.g.body.pos, [x, y, z] = this.heart(d); return Math.hypot(p.x - x, p.y - y, p.z - z); }
  /** Be at a depth, over the nearest ground that is deep enough. @returns the depth reached. */
  diveTo(depth: number) {
    const g = this.g, p = g.body.pos, want = clamp(depth, 1, DEEPEST), need = -(want + 3.5); let best = 1e9, bx = p.x, bz = p.z, low = 1e9, lx = p.x, lz = p.z; for (let u = -96; u <= 96; u += 4) for (let v = -96; v <= 96; v += 4) { if (Math.hypot(u, v) > 98) continue; const x = CENTRE.x + u, z = CENTRE.z + v, h = g.reef.groundAt(x, z), d = Math.hypot(x - p.x, z - p.z); if (h < low) { low = h; lx = x; lz = z; } if (h < need && d < best && this.roof(x, z) > -want) { best = d; bx = x; bz = z; } }
    if (g.reef.groundAt(p.x, p.z) < need && this.roof(p.x, p.z) > -want) { bx = p.x; bz = p.z; } else if (best > 1e8) { bx = lx; bz = lz; } let yaw = g.body.yaw; const near = inRegion(this.here).map((d) => ({ d, m: Math.hypot(this.heart(d)[0] - bx, this.heart(d)[2] - bz) })).filter((o) => o.m > 6 && o.m < 90 && Math.abs(o.d.depth - want) < 30).sort((a, b) => a.m - b.m)[0]; if (near) { const [x, , z] = this.heart(near.d); yaw = Math.atan2(-(x - bx), -(z - bz)); } this.put(bx, -want, bz, yaw); this.arrived(); g.body.speed = 0; g.snapCam(); return depthOf(g.body.pos.y);
  }

  // ------------------------------------------------------------ finding things
  private look() { if (!this.sea || this.g.staging) return; for (const d of inRegion(this.here)) if (!this.log.has(d.id) && this.range(d) < d.r) this.discover(d); }
  discover(d: Discovery) {
    if (!this.log.find(d.id)) return false; const g = this.g, n = this.log.count; this.hud.found(d, n, this.log.total); g.audio.fanfare(d.category === 'wonder' ? 1 : 0); g.audio.orb(); g.feel('rank', 0.7); g.journal.add(250); g.kits.earn(10); const [x, y, z] = this.heart(d); /* a ripple of gold over the ground it stands on: a shell at its heart looks like a glass ball hung there */ g.reef.rings.fire(0, A.set(x, y - d.rise + 0.5, z), UP, 0, 6, 24, 2.4, '#FFD27A', 0, 0.45); g.reef.pulses.fire(A.set(x, y, z), 16, 40, '#FFD27A', 1.1); if (this.pinged === d) { this.beacon.clear(); this.pinged = null; this.hud.hush(); } this.map.state(this.here, this.save.quality, this.note + ' '); return true;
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
    const g = this.g, b = g.body; this.step_ += dt; this.beacon.step(dt); if (!this.sea) return; this.hush = Math.max(0, this.hush - dt); if (this.save.regions.size === 0 && !g.staging) this.visit(this.here); this.edge(); if ((this.calm -= dt) < 0) { this.calm = 0.12; this.look(); }
    const s = this.seas.scene; if (!s || s.id !== 'antarctica') return; for (const c of g.reef.creatures) { if (c.flyer || c.away > 0) continue; const y = s.roof(c.pos.x, c.pos.z); if (y > 100) continue; if (c.air) { /* a leap that meets the ice cliff falls back the way it came */ c.pos.x -= c.vel.x * dt * 1.6; c.pos.z -= c.vel.z * dt * 1.6; if (s.roof(c.pos.x, c.pos.z) > 100) { c.vel.x *= -0.35; c.vel.z *= -0.35; } continue; } const top = y - 0.4 - c.m.radius * c.scale; if (c.pos.y > top) { c.pos.y = Math.max(top, damp(c.pos.y, top, 14, dt)); if (c.vel.y > 0) c.vel.y = 0; if (c === b) { c.breachT = 0; c.pitch = Math.min(c.pitch, 0.1); } } }
  }
  /** Once a frame, by the clock on the wall. */
  frame(dt: number) {
    const g = this.g, n = this.log.of(this.here); this.pace(dt); if (this.pinged && this.hud.hearing) this.hud.sonar(this.readout(this.pinged), 0); this.map.state(this.here, this.save.quality, this.note);
    this.hud.frame({ on: this.sea && !g.busy, name: this.place, short: this.abroad || g.country.id === 'bahamas' ? this.region.short : g.country.name, color: this.region.color, found: n.total ? this.log.count : 0, total: this.log.total, depth: depthOf(g.body.pos.y), paused: g.sheet, ...g.fungi.label });
    this.mini.show(settings.minimap && this.sea && !g.busy && !g.fungi.inside && !g.quest.photo.open); if (g.sheet || !this.mini.shown) return; if (this.survey(Math.max(5, Math.min(60, dt * 250)))) this.mini.frame(dt, () => this.model()); else this.mini.blank();
  }

  // ------------------------------------------------------------ the minimap
  private chart_: Chart | null = null; private chartOf = ''; private surveying: Generator<void, Chart> | null = null;
  /** Draw the ground here the first time it is wanted, and again only when the sea or its coast has changed, a few milliseconds of each frame until it is done. @returns whether it is. */
  private survey(ms: number) {
    const key = this.abroad ? this.here : `${this.here}|${this.g.country.id}`; if (key !== this.chartOf) { this.chartOf = key; this.chart_ = null; this.surveying = drawChart(this.here, this.g.reef); }
    const end = performance.now() + ms; while (this.surveying) { const r = this.surveying.next(); if (r.done) { this.chart_ = r.value; this.surveying = null; } else if (performance.now() > end) break; } return !!this.chart_;
  }
  private model(): MiniModel {
    const g = this.g, b = g.body, p = b.pos, P = g.pod, L = g.quest.hunt, giants: Giant[] = [], orcas: [ArrayLike<number>, ArrayLike<number>, number][] = [];
    if (P.core && P.target === 'blue-whale') giants.push({ x: P.whale.pos.x, z: P.whale.pos.z, yaw: P.whale.yaw, long: P.whale.half * 2, color: '#7FD4FF' }); if (L.active) giants.push({ x: L.pos.x, z: L.pos.z, yaw: L.yaw, long: 18, color: '#FF6A4A' });
    if (P.core || g.reef.eco.ring.active) { const wild = g.reef.creatures.filter((c) => c.form === 'orca' && c !== b && c.away <= 0); orcas.push([wild.map((c) => c.pos.x), wild.map((c) => c.pos.z), wild.length]); if (P.core && P.swarm) orcas.push([P.swarm.x, P.swarm.z, P.swarm.count]); }
    return { chart: this.chart_!, x: p.x, z: p.z, yaw: b.yaw, finds: inRegion(this.here).map((d) => ({ d, x: CENTRE.x + d.at[0], z: CENTRE.z + d.at[1], found: this.log.has(d.id) })), orcas, giants, ahead: () => ahead(this.here, p.x, p.z, b.yaw) };
  }
  /** For tests: what the minimap is showing, and a point on it beside the real ground. */
  get miniStats() { const M = this.mini, C = this.chart_; return { on: M.shown, zoom: M.zoom, region: C?.region ?? null, shallow: C?.shallow ?? 0, deep: C?.deep ?? 0, contour: C?.step ?? 0, chartMs: +(C?.took ?? 0).toFixed(1), drawMs: +M.drawMs.toFixed(2), drawn: M.drawn, orcas: M.orcas }; }
  chartAt(x: number, z: number) { this.survey(1e4); const C = this.chart_!, px = C.canvas.getContext('2d')!.getImageData(Math.round((x - C.x) / C.m), Math.round((z - C.z) / C.m), 1, 1).data; return { y: this.g.reef.groundAt(x, z), rgb: [px[0], px[1], px[2]] }; }

  // ------------------------------------------------------------ light
  private read(o: Vector3[]) { const W = G.uWater.value, S = G.uSky.value, m = G.uMood.value; W.forEach((v, i) => o[i].copy(v)); S.forEach((v, i) => o[3 + i].copy(v)); o[7].copy(G.uAbsorb.value); o[8].copy(G.uBeam.value); o[9].set(m.x, m.y, m.z); o[10].set(m.w, G.uCloud.value, 0); }
  private snap() { this.read(this.from); this.fade = 0; }
  /** Set the light for a lens here: this sea's own, eased in from the last one, then taken down through the depths. In place of the biomes' own lighting call. */
  light(eye: Vector3) {
    const B = this.g.reef.biomes, away = this.abroad, r = this.region; if (away) { setClimate(r.climate!); this.lent = true; } else { if (this.lent) { this.lent = false; setClimate(this.g.country); } B.light(this.g.country, eye); }
    const W = G.uWater.value, S = G.uSky.value, M = G.uMood.value, w = G.uWild.value; if (this.fade < 1) { this.fade = Math.min(1, this.fade + Math.min(0.1, this.dt) / 2.4); const k = smooth(0, 1, this.fade), f = this.from, mix = (v: Vector3, a: Vector3) => v.lerpVectors(a, A.copy(v), k); W.forEach((v, i) => mix(v, f[i])); S.forEach((v, i) => mix(v, f[3 + i])); mix(G.uAbsorb.value, f[7]); mix(G.uBeam.value, f[8]); M.set(lerp(f[9].x, M.x, k), lerp(f[9].y, M.y, k), lerp(f[9].z, M.z, k), lerp(f[10].x, M.w, k)); G.uCloud.value = lerp(f[10].y, G.uCloud.value, k); } if (!away) B.wild(eye);
    const { m, k } = this.tone(eye), dye = m.dye * k; if (k > 0) { W.forEach((v, i) => v.lerp(A.set(...m.water[i]), dye)); M.x *= lerp(1, m.beams, k); M.y *= lerp(1, m.beams, k); M.z += m.bio * k * 1.2; M.w *= lerp(1, m.clarity, k); w[0].x = Math.max(w[0].x, m.bio * k); w[0].y = Math.max(w[0].y, m.night * k); } if (away && this.fade > 0) { const q = this.fade; w[1].w = Math.max(w[1].w, (r.aurora ?? 0) * q * (1 - m.night)); w[1].y = Math.max(w[1].y, (r.ice ?? 0) * q * (1 - m.night)); }
    this.bioK = m.bio * k; this.beamK = lerp(1, m.beams, k); this.lampK = m.lamp * k; this.shine(eye); this.dt = 0;
  }
  /** What the depth of the lens does to the light, and how much of that belongs here. */ private tone(eye: Vector3) { const d = depthOf(eye.y); return { m: moodAt(d), k: this.abroad ? 1 : smooth(20, 34, d) * this.g.reef.biomes['at'].shallows }; }
  private dt = 0; /** How much of the sunbeams reach here. */ get beams() { return (this.abroad ? 1 : this.g.reef.biomes.beams) * this.beamK; }
  private shine(eye: Vector3) {
    const b = this.g.body, L = LAMPS, f = b.forward(F), k = this.lampK; L.uLampP.value[0].set(b.pos.x + f.x * b.size * 0.3, b.pos.y + 0.5 + f.y * b.size * 0.3, b.pos.z + f.z * b.size * 0.3, 44); L.uLampC.value[0].set(0.62, 0.9, 1, 2.6 * k); L.uLampD.value.copy(f); const g = this.region.ground, s = this.seas.scene; L.uGround.value.set(...g as [number, number, number, number]); if (!this.abroad) L.uGround.value.w = 0; s?.light();
    /* and the body itself carries a little light of its own, unless something finer is already worn */ const V = b.skin.veil; if (k > 0.02 && !V.z) { V.z = GLOW; V.w = 0.5 * k; }
    /* in the dark a ping paints everything it touches */ if (k > 0.15 && this.step_ < 6 && !world.abyss) { G.uSonar.value.set(b.pos.x, b.pos.y, b.pos.z, this.step_ * 30); G.uSonarK.value = 0.85 * k * smooth(6, 2.5, this.step_); } s?.update(eye, this.bioK);
  }
  /** Something other than this sea is about to be drawn. */ dim() { for (const c of LAMPS.uLampC.value) c.w = 0; if (this.lent) { this.lent = false; setClimate(this.g.country); } this.g.reef.biomes.leave(this.g.country); }
  /** Count what the sea itself cost, before the passes laid over it. */ count() { const i = this.g.r.info.render; this.tally = { calls: i.calls, triangles: i.triangles }; }

  // ------------------------------------------------------------ how good it looks
  private auto = 0; private get detail() { return this.save.quality === 'auto' ? STEPS[this.auto] : FIXED[this.save.quality]; } /** Most pixels to a point. */ get cap() { return this.detail.cap; }
  private get note() { return this.save.quality === 'auto' ? (this.auto ? `Eased down to keep ${Math.round(this.g.fps)} fps smooth` : 'Adjusts itself to stay smooth') : ''; }
  setQuality(q: Quality) { this.save.quality = q; this.save.write(); this.auto = this.slow = this.fine = this.rises = 0; this.apply(); this.g.resize(); this.map.state(this.here, q, this.note); return q; }
  private apply() { const d = this.detail; this.seas.scene?.tune(d.density, d.reach); this.g.dirty = 3; }
  private pace(dt: number) {
    this.dt += dt; const g = this.g; if (this.save.quality !== 'auto' || g.review || g.sheet || g.busy || this.moving || document.hidden || g.frames < 90 || dt > 0.24) return; const f = g.fps; this.slow = f < SLOW ? this.slow + dt : Math.max(0, this.slow - dt); this.fine = f > FINE ? this.fine + dt : 0;
    if (this.slow > 2.5 && this.auto < STEPS.length - 1) { this.auto++; this.slow = this.fine = 0; this.apply(); g.resize(); } else if (this.fine > 20 && this.auto > 0 && this.rises < 2) { this.auto--; this.rises++; this.fine = 0; this.apply(); g.resize(); }
  }

  stats(): WorldStats {
    const g = this.g, m = g.r.info.memory, depth = this.sea ? depthOf(g.body.pos.y) : 0, z = zoneAt(depth), t = this.tone(this.g.reef.cam.position), of = (v: number) => +(v * t.k).toFixed(3); return { region: this.here, regionName: this.region.name, visitedRegions: REGION_IDS.filter((r) => this.save.regions.has(r)), depth: +depth.toFixed(2), depthZone: z.id, depthZoneName: z.name, discoveredCount: this.log.count, totalDiscoveries: DISCOVERIES.length, discoveredIds: this.log.ids, loadedRegions: this.seas.loaded, drawCalls: this.tally.calls, triangles: this.tally.triangles, geometries: m.geometries, textures: m.textures, qualityTier: this.save.quality, detail: { ...this.detail }, fps: Math.round(g.fps), light: { night: of(t.m.night), bio: of(t.m.bio), lamp: of(t.m.lamp), beams: +lerp(1, t.m.beams, t.k).toFixed(3) } };
  }
}
