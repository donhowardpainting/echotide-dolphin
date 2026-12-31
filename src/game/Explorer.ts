import { Vector3, type Scene } from 'three';
import { ACTIVE_FORMS, ACTIVITIES, activitiesOf, FAR, Feats, STILL, type Activity, type Beat, type Sense } from '../core/activities';
import { SITES } from '../core/biomes';
import { Collection, COLLECTIBLES, LANDMARKS, REGION_IDS, REGIONS, type Collectible, type HomeWorld, type Landmark } from '../core/collectibles';
import type { Deed } from '../core/facts';
import { isEraWorld, isInsect, type EraForm, type FormId } from '../core/forms';
import { G } from '../core/globals';
import { clamp, wrapPi } from '../core/math';
import type { Trophies } from '../core/trophies';
import type { Creature } from '../creatures/Creature';
import { isHunter } from '../creatures/Ecosystem';
import type { Moment } from '../creatures/Feel';
import { HOME, type Beast } from '../eras/Beast';
import { CAVE } from '../eras/EraTerrain';
import { ActivityPill, type Way } from '../ui/ActivityPill';
import { CollectionLog } from '../ui/CollectionLog';
import { Marks, type Field } from '../worlds/Activities';
import { Collectibles, spot } from '../worlds/Collectibles';
import { SPARK } from '../worlds/Effects';
import { afar, REEF_R } from '../worlds/Terrain';
import { LOCAL } from '../worlds/Reef';
import type { Game } from './Game';

/** Mastery for a find, a landmark, and each step of a run. */ const XP = { item: 20, place: 30, step: 2 }; /** Seconds a combo waits for its next link. */ const LINK = 11; const UP = new Vector3(0, 1, 0), P = new Vector3();
interface View { items: Collectibles; marks: Marks; field: Field; places: { l: Landmark; at: Vector3 }[] }
/** What a hint may give away. */ const HIDDEN: Record<Collectible['category'], string> = { shell: 'Hidden shell', treasure: 'Hidden treasure', fossil: 'Hidden fossil', feather: 'Hidden feather', creature: 'Glowing creature' };
interface Word { t: string; s: string; kind: 'toast' | 'big' | 'trick'; ttl: number }
const isBeast = (b: Creature | Beast): b is Beast => 'crouch' in b;

/** Version 11: what each animal is good at made into something to do, and a world with things hidden in it. */
export class Explorer {
  readonly log = new Collection(); readonly feats = new Feats(); readonly panel: CollectionLog; readonly pill: ActivityPill; /** Something has been found since the log was last opened. */ fresh = false; sense: Sense = { ...STILL };
  private readonly views = new Map<Scene, View>(); private readonly say: Word[] = []; private readonly picked = new Map<FormId, string>(); private coast = ''; private combo = 0; private link = 0; private hold = 0; private look = 0; private hush = 0; private low = 0; private dug = 0; private grace = 0; private dove = 0; private doveT = 0; private leaps = { tricks: 0, high: 0 }; private bursts = -1; private wasUp = false; private wasMe: object | null = null; private guest: { c: Creature; x: number; z: number; orbit: number; depth: number; t: number } | null = null; private ask = 0;
  constructor(private readonly g: Game, private readonly trophies: Trophies) {
    const root = g.hud.root; this.panel = new CollectionLog(root, this.log, this.feats, () => g.form, (f) => g.nameOf(f)); this.pill = new ActivityPill(root); this.pill.onGesture = this.panel.onGesture = () => g.input.onGesture(); this.pill.onNext = () => this.next(); this.count(); this.view();
    this.feats.onStep = (a) => { this.picked.set(a.form, a.id); this.hold = 5; if (!g.staging) this.pill.nod(); }; this.feats.onDone = (a, first, times) => this.done(a, first, times);
  }
  private count() { const T = this.trophies; T.tally('collectibles', this.log.found); T.tally('landmarks', this.log.reached); T.tally('activities', this.feats.finished); }
  private get world(): HomeWorld | null { const w = this.g.dir.world; return w === 'ocean' || isEraWorld(w) ? w : null; }
  /** The scene you are in, with everything hidden in it set out. Built once for each. */
  private view(): View | null {
    const g = this.g, w = g.dir.world, e = isEraWorld(w) ? g.eras.here : null; if (!e && w !== 'ocean') return null; const W = e ?? g.reef; let v = this.views.get(W.scene); if (v) return v; const R = g.reef;
    const field: Field = e ? { ground: (x, z) => e.ground(x, z), surf: (x, z) => e.surf(x, z), columns: e.thermals?.columns ?? [], inside: (x, z) => Math.hypot(x - HOME.x, z - HOME.z) < HOME.r - 14 && (w !== 'savanna' || Math.hypot(x - CAVE.x, z - CAVE.z) > CAVE.r + 7) } : { ground: (x, z) => R.groundAt(x, z), surf: (x, z) => R.ter.surf(x, z, G.uTime.value), columns: R.thermals.columns, inside: (x, z, winged) => (winged ? Math.hypot(x + 46, z + 22) < 160 : afar(x, z) < REEF_R - 6) };
    const mine = <T extends { region: Collectible['region'] }>(all: readonly T[]) => all.filter((c) => REGIONS[c.region].world === w); v = { items: new Collectibles(W.scene, mine(COLLECTIBLES), field), marks: new Marks(W.scene, field), field, places: mine(LANDMARKS).map((l) => ({ l, at: spot(l, field) })) }; v.marks.onRing = (a, p) => this.ring(a, p); v.marks.onCatch = (a, p) => this.ring(a, p); this.views.set(W.scene, v); return v;
  }

  // ------------------------------------------------------------ rewards
  /** A shower of light, in whichever scene you are in. */
  private burst(p: Vector3, color: string, n: number, size: number) { const g = this.g, F = g.eras.here ?? g.reef, R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.283, y = R() * 2 - 1, r = Math.sqrt(1 - y * y), v = size * (0.8 + R() * 2.2); F.fx.emit(SPARK, p.x, p.y, p.z, Math.cos(a) * r * v, y * v, Math.sin(a) * r * v, size * (0.02 + R() * 0.04), 0.7 + R() * 0.9, R()); } F.rings.fire(1, p, UP, 0, size * 0.2, size * 1.8, 0.9, color, 0, 0.4); }
  /** One more ring, fish, pearl or moth. */
  private ring(a: Activity, p: Vector3) {
    const g = this.g, z = clamp(g.me.size, 0.12, 5); this.combo = this.link > 0 ? this.combo + 1 : 1; this.link = LINK; const n = this.combo; this.burst(p, '#FFD98A', 22, z); g.audio.chime(1 + (n % 9)); g.feel('pulse', 0.6); g.kits.earn(XP.step + Math.min(4, n - 1)); g.journal.add(10 + 5 * Math.min(8, n)); if (n > 1 && !g.hud.speaking) this.word(`Combo ×${n}`, a.name, 'trick', 0.8);
    if (a.play.kind === 'rings' && a.play.push) g.me.dash = Math.max(g.me.dash, 0.8); this.feats.add(a);
  }
  private done(a: Activity, first: boolean, times: number) {
    const g = this.g, xp = first ? a.xp : Math.round(a.xp / 2); for (const v of this.views.values()) v.marks.finish(a); this.hold = 4; if (this.picked.get(a.form) === a.id) { const next = activitiesOf(a.form).find((k) => !this.feats.done(k)); if (next) this.picked.set(a.form, next.id); } this.trophies.tally('activities', this.feats.finished); this.panel.refresh(); g.dirty = 3; if (g.staging) return; this.pill.cheer();
    this.fresh ||= first; g.kits.earn(xp); g.journal.add(first ? 200 : 80); this.burst(g.me.pos, '#6CF6FF', 40, clamp(g.me.size, 0.2, 6)); g.audio.fanfare(first ? 1 : 0); g.feel('rank', 0.7); g.sandbox.savour(0.36); this.word(a.name, first ? `Activity complete. +${xp} mastery` : `Done again, ${times} times. +${xp} mastery`, 'toast', 8);
  }
  /** Pick something up. */
  private find(c: Collectible, at: Vector3) { const g = this.g; if (!this.log.find(c.id)) return; this.fresh = true; this.seek = 0; this.pill.cheer(); g.kits.earn(XP.item); g.journal.add(150); g.audio.orb(); g.audio.fanfare(1); g.feel('eat', 0.7); this.burst(at, c.color, 60, 1.6); this.word(`Found: ${c.name}`, `${this.log.found} of ${COLLECTIBLES.length}${g.hud.rail.compact ? '' : `. ${c.about}`}`, 'toast', 12); this.trophies.tally('collectibles', this.log.found); this.panel.refresh(); }
  private reach(l: Landmark) {
    const g = this.g, C = (g.eras.here ?? g).chase; if (!this.log.reach(l.id)) return; this.fresh = true; this.seek = 0; this.pill.cheer(); g.kits.earn(XP.place); g.journal.add(300); g.audio.cue('swell', 1.3); g.audio.fanfare(2); g.feel('song'); C.shake = Math.max(C.shake, 0.35); g.sandbox.savour(0.4); const F = g.eras.here ?? g.reef; for (let i = 0; i < 3; i++) F.rings.fire(1, g.me.pos, UP, 0, 1, 10 + i * 5, 2.2, REGIONS[l.region].color, i * 0.25, 0.3); F.pulses.fire(g.me.pos, 20, 60, REGIONS[l.region].color, 1.1);
    this.word(l.name, `Landmark discovered${g.hud.rail.compact ? '' : `. ${l.about}`}`, 'big', 12); this.trophies.tally('landmarks', this.log.reached); this.panel.refresh();
  }
  /** Words wait their turn, so nothing worth reading is cut short. */
  private word(t: string, s: string, kind: Word['kind'], ttl: number) { if (!this.g.staging) this.say.push({ t, s, kind, ttl }); }

  // ------------------------------------------------------------ what the body is doing
  /** Something from outside: a moment, a deed, an ability. */
  beat(b: Beat) { if (!this.g.staging && this.world) this.feats.beat(this.g.form, b, this.sense); }
  moment(k: Moment) { if (k === 'coast' || k === 'breath' || k === 'plunge' || k === 'dive') this.beat(k); else if (k === 'ambush') { this.sense.buried = this.dug; this.beat('ambush'); this.dug = 0; } }
  deed(d: Deed) { if (d === 'ability') { this.view()?.marks.call(this.g.me.pos); this.beat('ability'); } else if (d === 'strike' || d === 'feed' || d === 'dive') this.beat(d); else if (d === 'echo-catch') { this.beat('moth'); } }
  landed(slot: number) { if (slot === 1) this.beat('tactical'); else if (slot === 2) this.beat('ultimate'); }
  splash(tricks: number, high: number) { this.leaps = { tricks, high }; this.sense.tricks = tricks; this.sense.leap = high; this.beat('splash'); }
  private feel(dt: number, v: View) {
    const g = this.g, b = g.me, S = this.sense, p = b.pos, W = isBeast(b) ? null : b, B = isBeast(b) ? b : null, ground = v.field.ground(p.x, p.z), surf = v.field.surf(p.x, p.z), top = W ? W.m.boost : B!.m.run; if (this.wasMe !== b) { this.wasMe = b; this.bursts = b.burst.count; this.low = this.dug = this.dove = this.combo = 0; this.wasUp = false; this.look = 0; }
    S.pace = b.speed / top; S.lengths = b.speed / Math.max(0.1, b.size); S.boost = b.boostK; S.air = b.air; S.down = W ? W.gripping || W.grounded : B!.grounded; S.deep = b.flyer || (B && B.m.gait !== 'swim') || b.air ? 0 : Math.max(0, surf - p.y); S.high = p.y - ground; S.up = p.y - Math.max(ground, surf); S.ashore = ground > Math.max(surf, -50) + 0.05; S.biome = g.dir.world === 'ocean' ? g.reef.biomes.here : null; S.ride = W?.ride ?? 0; S.gliding = b.boostK < 0.3; S.soar = b.soar; S.stoop = b.stoop; S.hush = W?.hush ?? 0;
    /* a crouch or a burrow still counts for the moment it takes to spring out of it */ const lying = B ? B.crouch > 0.5 : W!.buried > 0.7; if (lying) { this.grace = 0.8; if (B) this.low += dt; else this.dug += dt; } else if ((this.grace -= dt) < 0) this.low = this.dug = 0; S.low = this.low; S.buried = this.dug;
    if (S.deep >= this.dove) { this.dove = S.deep; this.doveT = 12; } else if ((this.doveT -= dt) < 0) this.dove = S.deep; S.dove = this.dove; S.tricks = this.leaps.tricks; S.leap = this.leaps.high; if ((this.look -= dt) < 0) { this.look = 0.12; this.neighbours(b, S); }
    if (b.burst.count > this.bursts && this.bursts >= 0) this.beat('dash'); this.bursts = b.burst.count; if (B) { const up = B.leaping > 0 || (B.m.hop > 0 && !B.grounded); if (up && !this.wasUp && b.speed > 1.5) this.beat('hop'); this.wasUp = up; if (B.m.gait === 'swim' && S.deep < 2.6 && this.dove > 9 && S.pace > 0.55) { this.beat('rise'); this.dove = 0; } }
  }
  private neighbours(b: Creature | Beast, S: Sense) {
    const g = this.g; S.hunter = S.kin = S.any = S.school = FAR; S.chased = false; const see = (o: Creature | Beast, prey: unknown, hunts: boolean) => { if (o === b || o.away > 0) return; const d = o.pos.distanceTo(b.pos); S.any = Math.min(S.any, d); if (o.form && o.form === b.form) S.kin = Math.min(S.kin, d); else if (hunts) S.hunter = Math.min(S.hunter, d); if (prey === b) S.chased = true; };
    const e = g.eras.here; if (e) for (const o of e.beasts) see(o, o.wits.prey, false); else { for (const o of g.reef.creatures) see(o, o.mind.prey, isHunter(o.form)); S.school = g.reef.school.centre.distanceTo(b.pos); }
  }
  /** Hide well and something comes to look. It goes home afterwards. */
  private invite(dt: number, on: boolean) {
    const g = this.g, p = g.me.pos, k = this.guest; if (k) { k.t -= dt; if (on) k.t = Math.max(k.t, 6); if (k.t < 0 || g.dir.world !== 'ocean') { if (!k.c.player) { k.c.anchor.set(k.x, 0, k.z); k.c.orbit = k.orbit; k.c.depth = k.depth; } this.guest = null; } return; } if (!on || this.sense.hunter < 34 || (this.ask -= dt) > 0) return; this.ask = 2; let c: Creature | null = null, d = 1e9;
    for (const o of g.reef.creatures) if (o.form === 'shark' && !o.player && o.away <= 0 && o.mind.state === 'cruising') { const q = o.pos.distanceTo(p); if (q < d) { d = q; c = o; } } if (c) { this.guest = { c, x: c.anchor.x, z: c.anchor.z, orbit: c.orbit, depth: c.depth, t: 40 }; c.anchor.set(p.x + 3, 0, p.z); c.orbit = 10; c.depth = Math.min(-2, p.y + 3); }
  }

  // ------------------------------------------------------------ time
  reset() { this.feats.rest(); this.say.length = 0; this.combo = this.link = this.hold = this.low = this.dug = this.dove = 0; this.guest = null; this.wasMe = null; for (const v of this.views.values()) v.marks.clear(3); }
  step(dt: number) {
    const g = this.g, v = this.view(); if (!v) return; if (g.dir.world === 'ocean' && this.coast !== g.country.id) { this.coast = g.country.id; v.items.place(); v.marks.clear(1); for (const p of v.places) spot(p.l, v.field, p.at); }
    const b = g.me, t = G.uTime.value, live = !g.staging, list = live && !g.busy ? this.list(g.form) : []; if ((this.link -= dt) < 0) this.combo = 0; this.hold -= dt; if (live) { this.feel(dt, v); if (!g.busy) this.feats.step(dt, g.form, this.sense); }
    v.items.step(dt, t, b.pos, (id) => this.log.has(id), live); v.marks.step(dt, t, b, list, (a) => this.heading(a), (a) => this.feats.progress(a)); if (!live || g.busy) return; this.invite(dt, g.form === 'octopus' && this.sense.hush > 0.5);
    const n = v.items.near; if (n) { this.hush -= dt; if (v.items.gap < 1.3 + b.size * 0.5) this.find(n.c, n.at); else if (v.items.gap < 15 && this.hush < 0) { this.hush = 3.5 + v.items.gap * 0.2; g.audio.cue('shimmer', clamp(1.6 - v.items.gap / 13, 0.4, 1.5)); } }
    for (const { l, at } of v.places) if (Math.hypot(b.pos.x - at.x, b.pos.z - at.z) < l.r && (l.tall || Math.abs(b.pos.y - at.y) < Math.max(9, l.r))) { /* been there before: still worth a visit today */ g.progress.note('landmark', 1, l.id); if (this.log.has(l.id)) continue; this.reach(l); break; }
  }
  /** Filtering makes a new list, so each one is kept. */ private readonly lists = new Map<FormId, readonly Activity[]>(); private list(f: FormId) { let l = this.lists.get(f); if (!l) this.lists.set(f, (l = activitiesOf(f))); return l; }
  /** Which way a run should lead: a migration makes for the next biome, anything else goes the way you are going. */
  private heading(a: Activity) { const b = this.g.me; if (a.play.kind !== 'rings' || a.play.shape !== 'current') return b.flyer || b.speed < 0.3 ? b.yaw : b.course; const here = this.sense.biome; let x = 4, z = 8, d = here === 'shallows' ? 1e9 : Math.hypot(4 - b.pos.x, 8 - b.pos.z); for (const s of SITES) { const q = Math.hypot(s.x - b.pos.x, s.z - b.pos.z); if (s.id !== here && q < d) { d = q; x = s.x; z = s.z; } } return Math.atan2(b.pos.x - x, b.pos.z - z); }
  /** What the pill is showing: whatever moved last, or was picked, or has not been done yet. */
  get tracked(): Activity | null { const f = this.g.form, l = this.list(f); if (!this.world || !l.length) return null; const id = this.picked.get(f); return l.find((a) => a.id === id) ?? l.find((a) => !this.feats.done(a)) ?? l[0]; }
  /** The nearest thing here that has not been found. Looked for a few times a second, so it does not dither between two; the arrow itself turns with you. */
  private goal: { at: Vector3; what: string } | null = null; private seek = 0; private seen: View | null = null;
  private way(dt: number): Way | null {
    const v = this.view(), g = this.g, p = g.me.pos; if (!v) return null; if ((this.seek -= dt) < 0 || this.seen !== v) {
      this.seek = 0.3; const was = this.seen === v ? this.goal : null; this.seen = v; this.goal = null; let best = 1e9; const see = (at: Vector3, what: string) => { const d = at.distanceTo(p) - (was?.at === at ? 4 : 0); if (d < best) { best = d; this.goal = { at, what }; } };
      for (const k of v.items.pieces) if (!this.log.has(k.c.id)) see(k.at, HIDDEN[k.c.category]); for (const l of v.places) if (!this.log.has(l.l.id)) see(l.at, 'Secret landmark');
    }
    const q = this.goal; if (!q) return null; const C = (g.eras.here ?? g).chase; return { what: q.what, metres: q.at.distanceTo(p), rise: q.at.y - p.y, turn: -wrapPi(Math.atan2(p.x - q.at.x, p.z - q.at.z) - C.yaw.x - C.cine) };
  }
  get compass() { const w = this.world ? this.way(0) : null; return w && { ...w }; }
  private next() { const a = this.tracked; if (!a) return; const l = this.list(a.form); this.picked.set(a.form, l[(l.indexOf(a) + 1) % l.length].id); this.g.audio.tick(); }
  /** Once a frame, by the clock on the wall. */
  frame(dt: number) {
    const g = this.g, a = g.staging ? null : this.tracked; this.pill.frame(a && { a, at: this.feats.progress(a), done: this.feats.done(a), combo: this.combo }, a && this.way(dt)); if (g.quest.open) return; for (const w of this.say) w.ttl -= dt; while (this.say.length && this.say[0].ttl < 0) this.say.shift(); if (!this.say.length || g.hud.speaking || g.busy) return;
    const w = this.say.shift()!; if (w.kind === 'trick') g.hud.trick(w.t, w.s); else g.hud.toast(w.t, w.s, w.kind === 'big');
  }

  // ------------------------------------------------------------ for tests and review
  get summary() {
    const L = this.log, F = this.feats; return { found: L.found, total: COLLECTIBLES.length, pct: this.panel.pct, landmarksFound: L.reached, landmarksTotal: LANDMARKS.length, activitiesDone: F.finished, activitiesTotal: ACTIVITIES.length, byBiome: Object.fromEntries(REGION_IDS.map((r) => [r, L.region(r)])), byAnimal: Object.fromEntries(ACTIVE_FORMS.map((f) => [f, F.of(f)])), open: this.panel.open, tracked: this.tracked?.id ?? null, compass: this.compass, combo: this.combo };
  }
  /** Where a hidden thing is; eras nobody has built yet are built to find out. */
  private where(c: Collectible | Landmark) { const w = REGIONS[c.region].world, e = w === 'ocean' ? null : this.g.eras.world(w), R = this.g.reef; return spot(c, e ? { ground: (x, z) => e.ground(x, z), surf: (x, z) => e.surf(x, z) } : { ground: (x, z) => R.groundAt(x, z), surf: () => 0 }); }
  get items() { return COLLECTIBLES.map((c) => { const p = this.where(c); return { id: c.id, name: c.name, category: c.category, biome: c.region, world: REGIONS[c.region].world, x: p.x, y: p.y, z: p.z, found: this.log.has(c.id) }; }); }
  get places() { return LANDMARKS.map((c) => { const p = this.where(c); return { id: c.id, name: c.name, biome: c.region, world: REGIONS[c.region].world, x: p.x, y: p.y, z: p.z, found: this.log.has(c.id) }; }); }
  deeds(f: FormId = this.g.form) { const F = this.feats; return activitiesOf(f).map((a) => ({ id: a.id, name: a.name, progress: F.done(a) && !F.progress(a) ? a.goal : F.progress(a), goal: a.goal, done: F.done(a), times: F.runs(a) })); }
  get marks() { return this.view()?.marks.state2 ?? null; }
  /** Be somewhere at once, in a body that can be there. */
  goto(id: string) {
    const c = [...COLLECTIBLES, ...LANDMARKS].find((k) => k.id === id), g = this.g; if (!c) return false; g.settle(); const w = REGIONS[c.region].world, p = P.copy(this.where(c)), sky = c.rest === 'sky' || id === 'caldera-ridge';
    if (w === 'ocean') { if (g.dir.world !== 'ocean') g.jump('ocean', g.body.form); const b = g.body, f = sky ? (b.flyer && !isInsect(b.form) ? b.form : 'bird') : b.flyer || b.afoot || LOCAL.has(b.form) ? 'dolphin' : b.form; if (f !== b.form) g.possess(g.reef.find(f, b.pos, b)); g.settle(); g.body.place(p.x, p.y, p.z, g.body.yaw); g.snapCam(); g.reef.biomes.arrive(g.body.pos); }
    else { const b = g.dir.world === w ? g.eras.world(w).body : null, gait = sky ? 'air' : c.rest === 'water' ? 'swim' : null, f = (b && b.form && (!gait || b.m.gait === gait) && (gait === 'swim' || b.m.gait !== 'swim') ? b.form : w === 'savanna' ? 'lion' : gait === 'air' ? 'pteranodon' : gait === 'swim' ? 'mosasaurus' : 'velociraptor') as EraForm | 'custom'; g.arrive(w, f); const e = g.eras.world(w); e.body.place(p.x, p.y, p.z, e.body.yaw, e); e.snap(); }
    g.target = g.findTarget(); g.dirty = 3; return true;
  }
  push(id: string, n = 1) { const a = ACTIVITIES.find((k) => k.id === id) ?? activitiesOf(this.g.form).find((k) => k.id.endsWith(`-${id}`)); if (!a) return null; this.feats.add(a, n); this.g.dirty = 3; return this.deeds(a.form).find((k) => k.id === a.id)!; }
}
