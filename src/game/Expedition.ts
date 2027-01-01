import type { Scene } from 'three';
import { BIOMES, type BiomeId } from '../core/biomes';
import { ERAS, eraOfWorld } from '../core/eras';
import { FORMS } from '../core/forms';
import { clamp } from '../core/math';
import { world } from '../core/WorldState';
import { Trophies, type Cosmetic, type Milestone, type Slot } from '../core/trophies';
import { Crest } from '../ui/Crest';
import { News } from '../ui/News';
import { TryNext } from '../ui/TryNext';
import { WayIn } from '../microbe/WayIn';
import { updates } from '../core/updates';
import { AnimalSwitcher } from '../ui/AnimalSwitcher';
import { PauseHub } from '../ui/PauseHub';
import { SettingsModal } from '../ui/SettingsModal';
import { TrophyPanel } from '../ui/Trophies';
import { Adorn } from '../worlds/Adorn';
import type { TitanId } from '../worlds/Titans';
import type { Game } from './Game';
import { Explorer } from './Explorer';
import { Leviathan, TITANS } from './Leviathan';
import { Photo } from './Photo';
import { magic } from '../ui/Magic';

/** Experience for a Leviathan, for breaking something, and for each light picked up. */
const XP = { slay: 140, crate: 4, orb: 2 }; /** How far each ability breaks things, in metres, before the body's own size. */ const BREAK = [2.4, 6, 10, 1.5]; /** Seconds before a biome is announced again. */ const HUSH = 14;

/** Versions 9 to 12 in one place: the biomes, the Leviathans, what they earn you, what you wear, the camera, and (in Explorer.ts) everything there is to do and find. */
export class Expedition {
  readonly trophies = new Trophies(); readonly hunt: Leviathan; readonly wild: Explorer; readonly photo: Photo; readonly crest: Crest; readonly panel: TrophyPanel; readonly news: News; /** One new thing to try, now and then. */ readonly next: TryNext; /** The glow at an animal's mouth. */ readonly way: WayIn; readonly hub: PauseHub; readonly settings: SettingsModal; /** Every animal there is to be. */ readonly animals: AnimalSwitcher; fresh = false; private readonly told = new Map<BiomeId, number>(); private readonly due: { m: Milestone; opened: { slot: Slot; item: Cosmetic }[] }[] = []; private calm = 0; private age = 0; private silent = false; private readonly wear = new Map<Scene, Adorn>(); private rode = { current: false, vent: false };
  constructor(private readonly g: Game) {
    const root = g.hud.root, T = this.trophies, B = g.reef.biomes; this.hunt = new Leviathan(g); this.wild = new Explorer(g, T); this.photo = new Photo(g); this.crest = new Crest(root); this.panel = new TrophyPanel(root, T); this.news = new News(root); const ask = new URLSearchParams(location.search).get('hints'); this.next = new TryNext(root, g.review, ask); this.way = new WayIn(g, ask); this.news.onTry = this.next.onTry = (id) => g.tryFeature(id); this.next.onGesture = () => g.input.onGesture(); this.hub = new PauseHub(root); this.settings = new SettingsModal(root); this.animals = new AnimalSwitcher(root); this.crest.el.append(g.hud.animals.chip);
    const C = this.crest; C.onGesture = this.panel.onGesture = this.news.onGesture = this.hub.onGesture = this.settings.onGesture = this.animals.onGesture = () => g.input.onGesture(); C.onBiome = () => g.hud.world.toggle(true); C.onLog = () => this.wild.panel.toggle(true); C.onLens = () => g.lens.open(); C.onNews = () => this.news.toggle(true); C.onAim = () => this.hunt.aim();
    const sheet = () => { g.sheeted(); if (this.open) { if (this.panel.open) this.fresh = false; } }; this.panel.onToggle = (on) => { sheet(); if (on) this.panel.el.querySelector<HTMLElement>('[data-nav-first]')?.focus({ preventScroll: true }); else g.focus(); }; this.news.onToggle = (on) => { sheet(); if (on) this.news.el.querySelector<HTMLElement>('.go')!.focus({ preventScroll: true }); else g.focus(); }; this.photo.onToggle = sheet; for (const s of [this.hub, this.settings, this.animals]) s.onToggle = (on) => { sheet(); if (!on) g.focus(); }; const L = this.wild.panel; L.onToggle = (on) => { sheet(); if (on) { this.wild.fresh = false; L.el.querySelector<HTMLElement>('[data-nav-first]')?.focus({ preventScroll: true }); } else g.focus(); };
    this.panel.onWear = (_, ok) => { if (ok) { g.audio.equip(); g.feel('tick'); } else { g.audio.spent(); } g.dirty = 3; }; T.onWear = () => { g.dirty = 3; }; this.photo.onSnap = () => { T.photo(); g.feel('strike', 0.5); }; T.onMilestone = (m, opened) => { if (!this.silent && !g.staging) this.due.push({ m, opened }); this.panel.refresh(); };
    B.onEnter = (b) => this.enter(b); B.onBreak = (k) => { if (g.staging) return; g.audio.shatter(k === 'crystal'); g.feel('smash', 0.7); g.kits.earn(XP.crate); g.journal.add(15); }; B.onOrb = () => { if (g.staging) return; g.audio.orb(); g.kits.earn(XP.orb); g.journal.add(5); }; this.hunt.onSlain = (id) => this.slain(id);
  }
  /** One of its full-screen pieces is up, and the sea is waiting. */
  get open() { return this.photo.open || this.panel.open || this.news.open || this.wild.panel.open || this.hub.open || this.settings.open || this.animals.open; } /** The sheet a controller walks about in, if any. */ get sheet() { return this.settings.open ? this.settings.el : this.animals.open ? this.animals.el : this.hub.open ? this.hub.el : this.panel.open ? this.panel.el : this.news.open ? this.news.el : this.wild.panel.open ? this.wild.panel.el : null; }
  close() { this.hub.toggle(false); this.settings.toggle(false); this.animals.toggle(false); this.photo.toggle(false); this.panel.toggle(false); this.news.toggle(false); this.wild.panel.toggle(false); }
  /** A line for the corner of a photograph. */
  get caption() { const g = this.g, w = g.dir.world, e = eraOfWorld(w); return [g.nameOf(g.form), w === 'ocean' ? BIOMES[g.reef.biomes.here].name : ERAS[e].name, this.trophies.item('title').name].join('  ·  '); }
  /** The look the last pass should use. */ get look() { return this.photo.open ? this.photo.filter : 0; }

  // ------------------------------------------------------------ places
  private enter(b: BiomeId) {
    const g = this.g; if (g.staging) return; const now = this.age, first = this.trophies.biome(b), last = this.told.get(b) ?? -99; if (!first && now - last < HUSH) return; this.told.set(b, now); g.hud.toast(BIOMES[b].name, first ? `Biome discovered. ${BIOMES[b].blurb}` : BIOMES[b].blurb); if (g.dir.world === 'ocean') g.audio.arrive(b); g.feel('pulse'); if (first) { g.journal.add(150); g.kits.earn(12); }
  }
  /** Swim to a biome at once from wherever you are. `now` skips the fade and any journey back to the sea; review tools use it. */
  warp(id: BiomeId, now = false): boolean {
    const g = this.g, go = () => { const b = g.body, [x, y, z, yaw] = BIOMES[id].warp; this.hunt.dismiss(); g.hold = false; b.place(x, b.flyer ? Math.max(6, g.reef.groundAt(x, z) + 6) : y, z, yaw); g.snapCam(); g.target = g.findTarget(); this.told.delete(id); g.reef.biomes.arrive(b.pos); g.dirty = 3; };
    if (now) { g.settle(); if (g.dir.world !== 'ocean') g.jump('ocean', g.body.form); const hold = g.hold; go(); g.hold = hold; return true; }
    if (g.busy) { g.queue(() => this.warp(id)); return true; } if (g.dir.world !== 'ocean') { if (g.eras.here) g.goEra('modern-ocean'); else g.goForm(g.body.form); g.queue(() => this.warp(id)); return true; }
    g.earth.drift(null, go); return true;
  }

  // ------------------------------------------------------------ deeds
  /** An ability has gone off. `hits` is how many animals it reached. */
  landed(slot: number, hits: number) {
    const g = this.g; if (g.staging) return; this.wild.landed(slot); let n = hits; if (g.dir.world === 'ocean') { n += this.hunt.hit(slot); n += this.smash(slot); } if (n > 0) this.trophies.ability();
  }
  /** Break what is near enough: 0 to 2 for the abilities, 3 for a bite. */
  smash(slot: number) { const b = this.g.body; return b.air ? 0 : this.g.reef.biomes.strike(b.pos, BREAK[slot] + b.size * 0.5); }
  bite() { this.hunt.hit(3); this.smash(3); }
  private slain(id: TitanId) {
    const g = this.g, n = this.trophies.slay(id); g.kits.earn(XP.slay); g.journal.add(1000); g.body.vigor = 1; g.body.glow = 1; g.audio.triumph(); g.hud.trick('Leviathan down', `${n} defeated`); g.hud.toast(`${TITANS[id].name} defeated`, `+${XP.slay} mastery for your ${g.nameOf(g.form).toLowerCase()}. Gather the light it left`, true); this.calm = 3.8;
  }
  /** Call one up by hand. */
  summon(id?: TitanId) { const g = this.g; if (this.hunt.active && !id) { g.hud.toast(`${this.hunt.def!.name} is already here`, 'Hit its weak points as they light up'); return false; } if (this.hunt.spawn(id)) { if (g.hud.rail.compact && g.hud.feed.zoom === 'stream') g.hud.feed.set('whisper'); return true; } g.hud.toast('No sea for a Leviathan here', 'Go back to the modern ocean first'); return false; }

  // ------------------------------------------------------------ time
  reset() { this.hunt.reset(); this.wild.reset(); this.told.clear(); this.told.set('shallows', 0); this.age = 0; this.due.length = 0; this.calm = 0; for (const a of this.wear.values()) { a.clear(); a.bare(); } this.close(); this.rode = { current: false, vent: false }; }
  step(dt: number) {
    const g = this.g, B = g.reef.biomes, sea = g.dir.world === 'ocean'; this.age += dt; if (!g.staging && !this.trophies.biomes.length && sea) { this.silent = true; this.trophies.biome('shallows'); this.silent = false; } this.hunt.step(dt, g.review || g.staging);
    if (sea && B.riding) { const r = B.riding; if (r === 'vent') g.kits.refresh(dt * 3); if (!this.rode[r] && !g.staging) { this.rode[r] = true; if (r === 'vent') g.hud.toast('Riding a thermal vent', 'It lifts you, and brings back strength and abilities'); else g.hud.toast('In the fast current', 'Let it carry you down the canyon'); g.audio.tide(1); g.feel('tide'); } }
    const a = this.dress(); if (a) a.step(dt, g.me, g.progress.trail);
  }
  /** What is worn follows you from scene to scene. */
  private dress() { const g = this.g, e = g.eras.here; if (!e && g.dir.world !== 'ocean') return null; const s = (e ?? g.reef).scene; let a = this.wear.get(s); if (!a) this.wear.set(s, (a = new Adorn(s))); return a; }
  /** Just before drawing, once every body has been posed. */
  prepare() { const a = this.dress(), W = this.trophies.worn; for (const o of this.wear.values()) if (o !== a) o.bare(); a?.wear(this.g.me, W.aura, W.crown, this.g.progress.skin); }
  /** Once a frame, by the clock on the wall. */
  frame(dt: number) {
    const g = this.g, w = g.dir.world, sea = w === 'ocean', living = sea || !!g.eras.here; this.crest.frame({ living, here: sea ? g.reef.biomes.here : null, found: this.wild.fresh, boss: this.hunt.model }); g.hud.world.biome(sea ? g.reef.biomes.here : null); g.hud.title(this.trophies.item('title').name); g.hud.fresh(this.fresh || updates.any); this.way.frame(dt); this.next.frame(dt, sea && !g.sheet && !g.busy && !g.menu && !g.hud.speaking && !g.tutorial.on && !this.hunt.active && !g.survival.threat && !g.frozen); this.settings.device(g.input.pad.device, g.input.pad.name); this.hub.frame({ who: g.nameOf(g.form), where: sea ? g.country.name : ERAS[eraOfWorld(w)].name, score: g.journal.score, pct: this.wild.panel.pct, muted: g.audio.muted, god: world.god, dark: world.abyss, ready: g.progress.waiting }); if (this.open) return;
    if (this.calm > 0) this.calm -= dt; else if (this.due.length && !g.hud.speaking) { const { m, opened } = this.due.shift()!, got = opened.map((o) => o.item.name); this.calm = 2.8; this.fresh = this.fresh || got.length > 0; g.hud.toast(`Trophy: ${m.name}`, got.length ? `${got.slice(0, 2).join(' and ')} unlocked${got.length > 2 ? `, and ${got.length - 2} more` : ''}` : m.does); g.audio.fanfare(got.length); g.feel('rank'); magic.burst('badge', g.hud.said); }
  }
  /** The lowest line of anything new at the top of the screen, so the reticle can keep below it. */
  get floor() { return this.hunt.model ? (this.g.hud.rail.compact ? 236 : 186) : 0; }
  get pace() { return this.g.dir.world === 'ocean' ? clamp(this.g.reef.biomes.pace, 0, 1) : 0; }
  get state() { const a = this.dress(); return { ...this.trophies.state, title: this.trophies.item('title').name, open: this.panel.open, crown: a?.crown ?? 'none', motes: a?.motes ?? 0, aura: this.g.me.skin.veil.z % 10, form: FORMS[this.g.form].name }; }
}
