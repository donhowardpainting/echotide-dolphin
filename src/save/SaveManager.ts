import { ERAS, eraOfWorld } from '../core/eras';
import { FORMS, isEraWorld, type OceanForm } from '../core/forms';
import { isMicro } from '../micro/microCodex';
import { HOME_REGION } from '../core/regions';
import { settings } from '../core/Settings';
import { updates, UPDATES_KEY } from '../core/updates';
import { MICROBE_KEY } from '../microbe/MicrobeLog';
import type { Game } from '../game/Game';
import { EXPOSURE } from '../game/Game';
import { lifeStages } from '../survival/lifeStage';
import { decode, encode, VERSION, type Parsed, type SaveData } from './codec';

/** `auto` is written by itself; `last` is where you were before the last load, or when you last left. */
export type SlotId = 'auto' | 'last' | '1' | '2' | '3';
export const MANUAL = ['1', '2', '3'] as const; export const SLOTS: readonly SlotId[] = ['auto', 'last', ...MANUAL];
export const KEY = (s: SlotId) => `echotide.save.${s}`;
/** Seconds between autosaves, before the first one of a visit, and from something worth saving to its being saved. */ const EVERY = 30, FIRST = 20, SOON = 1.2;
export type Result = { ok: true } | { ok: false; error: string };

/** Everything about where you are and what you have done, in one piece: to a slot in this browser, or to a line of text that goes anywhere. */
export class SaveManager {
  /** Something in the list has changed. */ onChange = () => {}; onLoad = (_: SaveData) => {}; /** The game has written a slot, or emptied it. Not called for one that came from the cloud. */ onWrite = (_: SlotId) => {}; autosaves = 0;
  private t = EVERY; private age = 0; private due = 0; private key = ''; private wrote = false;
  constructor(private readonly g: Game) { addEventListener('pagehide', () => { if (this.wrote || this.age > FIRST) this.auto(); }); }
  private get found() { const g = this.g, L = g.quest.wild.log; return g.earth.log.count + L.found + L.reached; }
  /** Not between two places, and not once it is over. */ get able() { const g = this.g; return !g.busy && !g.staging && !g.earth.crossing.active && !g.survival.death; }

  // ------------------------------------------------------------ what a save is
  capture(): SaveData {
    const g = this.g, w = g.dir.world, m = g.eras.here ? g.me : g.body, J = g.journal, custom = g.reef.creatures.some((c) => c.form === 'custom') || g.eras.all.some((e) => e.hasCustom), stage = lifeStages.current, r3 = (n: number) => +n.toFixed(3);
    const d: SaveData = { v: VERSION, at: Date.now(), label: { name: g.nameOf(g.form, FORMS[g.form].world === 'ocean' ? g.body : null), place: w === 'ocean' ? g.earth.place : isEraWorld(w) ? ERAS[eraOfWorld(w)].name : FORMS[g.form].name, found: this.found, score: J.score }, form: g.form, world: w, body: g.body.form, at3: !g.eras.here && g.earth.sailing ? g.earth.berth : [r3(m.pos.x), r3(m.pos.y), r3(m.pos.z)], yaw: +m.yaw.toFixed(4), pitch: +m.pitch.toFixed(4), country: g.country.id, region: g.earth.port, lab: g.released && custom ? { genome: structuredClone(g.released.genome), biome: eraOfWorld(FORMS.custom.world) } : null, mode: settings.gameMode, difficulty: settings.difficulty, survival: g.survival.death || !g.survival.run.time ? null : g.survival.state, settings: settings.data, progress: { world: g.earth.save.data, journal: J.data, notes: g.notes.data, mastery: g.kits.mastery.data, collection: g.quest.wild.log.data, feats: g.quest.wild.feats.data, trophies: g.quest.trophies.data, micro: g.lens.log.data, levels: g.progress.levels.data, quests: g.progress.store.data, den: g.progress.den.data, creatures: g.creatures.data, microbe: g.microbe.log.data, updates: updates.data } };
    if (stage) d.lifeStage = { ...stage }; return d;
  }
  /** Be exactly there again. What has been found and earned is added to what is here, never taken from it. */
  private apply(d: SaveData) {
    const g = this.g, staged = g.staging; g.staging = true; try {
      g.hold = false; g.checkpoint = ''; g.pod.stop(true); g.quest.hunt.dismiss(); g.tutorial.on && g.tutorial.end(false); g.settle(); g.earth.still(); const P = d.progress; g.earth.save.absorb(P.world); g.notes.absorb(P.notes); g.kits.mastery.absorb(P.mastery); g.quest.wild.log.absorb(P.collection); g.quest.wild.feats.absorb(P.feats); g.quest.trophies.absorb(P.trophies); g.lens.log.absorb(P.micro); g.progress.levels.absorb(P.levels); g.progress.store.absorb(P.quests); g.progress.den.absorb(P.den); g.creatures.absorb(P.creatures); g.microbe.log.absorb(P.microbe); updates.absorb(P.updates);
      if (g.country.id !== d.country) { g.enter(d.country); g.planet.faceHome(); } if (g.earth.here !== d.region && d.region === HOME_REGION) g.earth.home(); if (d.lab) { g.release(d.lab.genome, d.lab.biome); if (P.notes) g.notes.absorb(P.notes); }
      const sea: OceanForm = d.world === 'ocean' ? (d.form as OceanForm) : d.body; if (g.dir.world !== 'ocean') g.jump('ocean', g.body.form); if (g.body.form !== sea) { if (sea === 'custom') g.revive(); g.possess(g.reef.find(sea, g.body.pos, g.body)); } g.settle(); if (d.region !== HOME_REGION && g.earth.here !== d.region) g.earth.arrive(d.region);
      const [x, y, z] = d.at3, b = g.body; if (isEraWorld(d.world)) { g.arrive(d.world, d.form); const e = g.eras.world(d.world); e.body.place(x, y, z, d.yaw, e); e.body.pitch = d.pitch; e.snap(); } else {
        const floor = b.form === 'crab' ? -1e3 : g.reef.groundAt(x, z) + (b.flyer || b.form === 'octopus' ? 0.05 : 0.2 * b.m.clear * b.scale), h = Math.max(floor, b.flyer || b.form === 'crab' ? y : Math.min(y, -0.4 - b.m.radius * b.scale * 0.5)); b.place(x, h, z, d.yaw); b.pitch = b.flyer || b.form === 'crab' ? 0 : d.pitch; b.pose(0.016); g.snapCam(); g.jump(d.world, d.form); }
      g.exposure = EXPOSURE[d.world]; g.journal.absorb(P.journal); lifeStages.restore(d.lifeStage ?? null); settings.set({ ...d.settings, gameMode: d.mode, difficulty: d.difficulty }); g.survival.restore(d.survival); g.hud.country(g.country.id); g.target = g.findTarget(); g.hud.clearToast(); g.hud.clearTrick(); g.dirty = 3; g.clock.reset();
    } finally { g.staging = staged; } this.key = this.where; this.due = 0; this.t = EVERY; this.onLoad(d);
  }

  // ------------------------------------------------------------ slots
  private put(s: SlotId, code: string): Result { try { localStorage.setItem(KEY(s), code); this.onChange(); this.onWrite(s); return { ok: true }; } catch { return { ok: false, error: 'This browser has no room to save, or will not let the game save' }; } }
  private get(s: SlotId) { try { return localStorage.getItem(KEY(s)); } catch { return null; } }
  /** What is in a slot: null if nothing is. */ read(s: SlotId): Parsed | null { const c = this.get(s); return c === null ? null : decode(c); }
  /** Exactly what is kept in a slot. */ code(s: SlotId) { return this.get(s); }
  /** Empty a slot. */ remove(s: SlotId) { try { localStorage.removeItem(KEY(s)); } catch { return; } this.onChange(); this.onWrite(s); }
  /** Put a save from the cloud in a slot. @returns false if there is no room. */
  receive(s: SlotId, code: string) { try { localStorage.setItem(KEY(s), code); } catch { return false; } /* as at the start of a visit, the next autosave keeps this one before writing over it */ if (s === 'auto') this.wrote = false; return true; }
  /** Progress from the cloud, by its key in this browser. It is added to what the running game knows, which would otherwise write over it with less. */
  absorb(of: (key: string) => unknown) {
    const g = this.g, W = g.quest.wild, staged = g.staging, J = of('echotide.v1'), micro = of('echotide.micro.v1'); g.staging = true; try {
      g.earth.save.absorb(of('echotide.world.v1')); g.notes.absorb(of('echotide.notes')); g.kits.mastery.absorb(of('echotide.mastery')); W.log.absorb(of('echotide.collection')); W.feats.absorb(of('echotide.activities')); g.quest.trophies.absorb(of('echotide.trophies')); if (Array.isArray(micro)) for (const id of micro) if (typeof id === 'string' && isMicro(id)) g.lens.log.find(id);
      if (J && typeof J === 'object') { const r = J as Record<string, unknown>; /* the records, and this session as it stands */ g.journal.absorb({ ...g.journal.data, best: r.best, chain: r.chain, leap: r.leap, everForms: r.forms }); }
      g.microbe.log.absorb(of(MICROBE_KEY)); updates.absorb(of(UPDATES_KEY));
    } finally { g.staging = staged; } g.dirty = 3; this.key = '';
  }
  /** Save by hand. */
  save(s: SlotId): Result { if (this.g.survival.death) return { ok: false, error: 'That life is over. Load a save, or start again' }; if (!this.able) return { ok: false, error: 'Wait until you have arrived' }; return this.put(s, encode(this.capture())); }
  load(s: SlotId): Result { const p = this.read(s); return p ? this.enter(p) : { ok: false, error: 'There is nothing in that slot' }; }
  /** The one way in for every save. Where you were is kept first, so a load can always be taken back. */
  private enter(p: Parsed): Result {
    if (!p.ok) return p; const alive = !this.g.survival.death, back = alive && !this.g.staging ? encode(this.capture()) : null; try { this.apply(p.data); } catch (e) { console.warn('Echotide: a save would not load', e); if (back) { const b = decode(back); if (b.ok) try { this.apply(b.data); } catch { /* where it stands is where it stays */ } } return { ok: false, error: 'That save could not be loaded' }; }
    if (back) this.put('last', back); this.wrote = true; return { ok: true };
  }
  export() { return encode(this.capture()); }
  import(code: unknown): Result { return this.enter(decode(code)); }

  // ------------------------------------------------------------ by itself
  private get where() { const g = this.g; return `${g.form} ${g.dir.world} ${g.country.id} ${g.earth.here} ${this.found}`; }
  /** @returns whether it was written. */
  auto() {
    if (!this.able || this.g.hold) return false; if (!this.wrote) { /* the first of this visit: the last one of the visit before is worth keeping */ const was = this.get('auto'); if (was) this.put('last', was); } if (!this.put('auto', encode(this.capture())).ok) return false; this.wrote = true; this.autosaves++; this.t = EVERY; this.due = 0; return true;
  }
  /** Every half minute, and soon after becoming something else, arriving somewhere or finding something. */
  frame(dt: number) {
    const g = this.g; if (g.hold || g.sheet) return; if (!g.frozen) { this.age += dt; this.t -= dt; } const k = this.where; if (!this.key) this.key = k; else if (k !== this.key) { this.key = k; this.due = SOON; } if (this.due > 0 && (this.due -= dt) <= 0 && !this.auto()) this.due = SOON; if (this.t <= (this.wrote ? 0 : EVERY - FIRST)) { if (!this.auto()) this.t = 2; }
  }
}

