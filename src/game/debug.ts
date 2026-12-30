import { isBiome } from '../core/biomes';
import { COLLECTIBLES, LANDMARKS } from '../core/collectibles';
import { COSMETICS, SLOTS } from '../core/trophies';
import { isCountry, type CountryId } from '../core/countries';
import { ALL_FORMS, FORMS, isEraWorld, type FormId, type OceanForm } from '../core/forms';
import { G } from '../core/globals';
import { settings, type ActionId, type Bindings, type SettingsData } from '../core/Settings';
import type { Ctl } from '../core/Input';
import { Vector3 } from 'three';
import { eraOfWorld, ERAS, isEra } from '../core/eras';
import type { GenomeInput } from '../core/genome';
import type { Species } from '../eras/Beast';
import type { TrickId } from '../creatures/Tricks';
import { MUTATIONS, world, type Element, type Mutation } from '../core/WorldState';
import { INK } from '../worlds/Effects';
import type { Zoom } from '../ui/Feed';
import { waveHeight } from '../worlds/Waves';
import { discovery } from '../core/discoveries';
import { isRegion, QUALITIES, type Quality } from '../core/regions';
import type { MapTab } from '../ui/WorldMapModal';
import { isTitan } from './Leviathan';
import { isCommand, simulateHuntFight, simulateHuntMatrix, type AttackKind, type FightSetup, type HuntTarget } from './OrcaCombat';
import { SCALE_TABLE } from '../creatures/ScaleTable';
import { FILTERS } from './Photo';
import { seek } from './checkpoints';
import { EXPOSURE, type Game } from './Game';
import { GOD, type GodAct } from './Sandbox';

/** Friendly aliases so a reviewer can ask for what they see. */
const ALIAS: Record<string, FormId> = { insect: 'butterfly', killerwhale: 'orca', seabird: 'bird', giantSquid: 'giant-squid', giantsquid: 'giant-squid', kraken: 'giant-squid', seaTurtle: 'turtle', humpback: 'whale', plankton: 'micro', tyrannosaurus: 'trex', 't-rex': 'trex', tRex: 'trex', raptor: 'velociraptor', pterodactyl: 'pteranodon', mosasaur: 'mosasaurus', lab: 'custom' };

/** The player's settings, to read or to assign to one at a time; `set`, `bind`, `resetBindings` and `reset` do what the sheet does. */
const SET = Object.defineProperties({} as SettingsData, {
  ...Object.fromEntries((Object.keys(settings.data) as (keyof SettingsData)[]).map((k) => [k, { enumerable: true, get: () => settings.data[k], set: (v: unknown) => { settings.set({ [k]: v }); } }])),
  get: { value: () => settings.data }, set: { value: (p: Partial<Omit<SettingsData, 'bindings'>> & { bindings?: Partial<Bindings> }) => settings.set(p) }, bind: { value: (a: ActionId, code: string) => settings.bind(a, code) }, resetBindings: { value: () => settings.resetBindings() }, reset: { value: () => settings.reset() },
});

/** Live state as getters, plus helpers that put the game somewhere exactly. */
export function expose(g: Game) {
  const sea = () => g.dir.world === 'ocean', land = () => g.eras.here, eco = () => land()?.eco ?? g.reef.eco, eye = () => land()?.chase ?? g.chase;
  const afloat = () => { g.settle(); if (!sea()) g.jump('ocean', g.body.form); };
  const census = () => { const o: Record<string, { count: number; nearest: number }> = {}; for (const c of g.reef.creatures) { const e = (o[c.form] ??= { count: 0, nearest: 1e9 }); e.count++; if (c !== g.body) e.nearest = Math.min(e.nearest, +c.pos.distanceTo(g.body.pos).toFixed(2)); } return o; };
  const d = {
    get form() { return g.form; }, get formName() { return g.nameOf(g.form, FORMS[g.form].world === 'ocean' ? g.me : null); }, get scaleId() { return FORMS[g.form].rung; }, get scaleMeters() { return FORMS[g.form].metres; }, get logMeters() { return g.dir.log; }, get world() { return g.dir.world; },
    get country() { return g.country.id; }, get countryName() { return g.country.name; }, get landmark() { return g.country.landmark; },
    get depth() { return sea() || land() ? -g.me.pos.y : 0; }, get position() { return g.me.pos.toArray(); }, get speed() { return g.me.speed; }, get heading() { return g.me.yaw; }, /** Direction of travel, and of the camera; both use heading's convention (0 faces -z, left is positive). */ get course() { return g.me.course; }, get cameraYaw() { return eye().yaw.x + eye().cine; }, get cameraPitch() { return eye().aim; }, get velocity() { return g.me.vel.toArray(); }, get pitch() { return g.me.pitch; },
    get dashing() { return (sea() || !!land()) && g.me.burst.active; }, get dashReady() { return g.me.burst.ready; }, /** Seconds until the next dash. */ get dashCooldown() { return g.me.burst.wait; }, get dashes() { return g.me.burst.count; }, get ability() { return FORMS[g.form].ability; }, /** Octopus: arms on the ground. */ get crawling() { return sea() && g.body.gripping; }, /** Ink puffs still hanging in the water. */ get ink() { return g.reef.fx.count(INK); }, get hinting() { return g.hintT > 0; }, get groundHeight() { const e = land(); if (e) return e.ground(e.body.pos.x, e.body.pos.z); return sea() ? g.reef.groundAt(g.body.pos.x, g.body.pos.z) : 0; },
    /** Off the water: mid-breach, or flying. */ get airborne() { const e = land(); return e ? e.body.flyer || !e.body.grounded : sea() && (g.body.air || g.body.flyer); }, get breaching() { return sea() && g.body.air; }, get isAboveWater() { const e = land(); return e ? e.body.pos.y > e.surf(e.body.pos.x, e.body.pos.z) : sea() && g.body.pos.y > 0; }, get cameraAboveWater() { const e = land(); return e ? !!e.above : sea() && !!g.reef.above; },
    /** The trick under way, if any, then everything done this leap. */ get trick() { return g.body.tricks.cur; }, get trickProgress() { return g.body.tricks.cur ? g.body.tricks.t : 0; }, get tricks() { return [...g.body.tricks.log]; }, get tricksLanded() { return g.journal.tricks; },
    get score() { return g.journal.score; }, get best() { return g.journal.best; }, get breaches() { return g.journal.breaches; }, get arches() { return g.journal.arches; }, get formsInhabited() { return [...g.journal.forms]; }, /** Discovery order; the same list the panel on the right shows. */ get creatureHistory() { return g.journal.history; }, get historyCount() { return g.journal.forms.size; }, get countriesVisited() { return [...g.journal.countries]; },
    get previousBodyForm() { return g.prevForm; }, get previousBodyPosition() { const p = land() ? land()!.prev : g.prev; return p ? p.pos.toArray() : null; }, get nearbyTarget() { return g.target?.form ?? null; }, get nearbyDistance() { return g.target ? g.target.pos.distanceTo(g.me.pos) : null; },
    get creatures() { return census(); }, get creatureCounts() { const o: Record<string, number> = { school: g.reef.school.n, jellyfish: g.reef.jellies.n }; for (const [k, v] of Object.entries(census())) o[k] = v.count; return o; },
    get pod() { return g.reef.creatures.filter((c) => c.form === 'orca').map((c) => ({ calf: c.isCalf, podId: c.podId, state: c.mind.state, scale: c.scale, position: c.pos.toArray() })); },
    /** Every wild animal and what it is doing. */
    get wildlife() { return g.reef.creatures.map((c) => ({ id: c.id, form: c.form, state: c.mind.state, player: c.player, isCalf: c.isCalf, podId: c.podId, prey: c.mind.ball ? 'school' : c.mind.prey?.form ?? null, foe: c.mind.foe?.form ?? null, eaten: c.away > 0, position: c.pos.toArray() })); },
    get wildlifeStates() { const o: Record<string, number> = {}; for (const c of g.reef.creatures) o[c.mind.state] = (o[c.mind.state] ?? 0) + 1; return o; }, get wildlifeSeen() { return [...eco().seen]; }, get schoolState() { return g.reef.school.scattering ? 'scattering' : 'schooling'; },
    get wildlifeEvent() { return eco().event?.text ?? null; }, get wildlifeLog() { return [...eco().log]; }, get hunts() { return { ...eco().hunts }; },
    get podDefense() { const p = g.reef.eco.pod; return { active: p.active, warning: p.warning, attacker: p.foe?.form ?? null, attackerIsPlayer: !!p.foe?.player, seconds: p.t, adults: p.adults.map((c) => c.mind.state), calf: p.calf?.mind.state ?? null }; },
    /** Stamina, 0..1, and the blows landed and taken. */ get vigor() { return g.me.vigor; }, get strikes() { return eco().strikes; }, get hitsTaken() { return eco().hits; }, get staggered() { return g.me.stun > 0; }, get knockback() { return g.me.jolt.length(); }, get biting() { return g.me.biting > 0; }, get predator() { return g.hunting; },
    get resonance() { return [...g.journal.chain]; }, get reefEnergy() { return G.uEnergy.value; }, get aurora() { return G.uAurora.value; }, get glow() { return g.me.glow; }, get audio() { return g.audio.ctx?.state ?? 'locked'; }, get muted() { return g.audio.muted; },
    get checkpoint() { return g.checkpoint || null; }, get transitioning() { return g.busy; }, get held() { return g.hold || g.frozen; }, get quality() { return g.tier; }, get fps() { return Math.round(g.fps); }, get frame() { return g.frames; }, get seed() { return g.seed; }, get draws() { return g.r.info.render.calls; },

    /** Which time and place this is: modern-ocean, savanna or cretaceous. */ get era() { return eraOfWorld(g.dir.world); }, get eraName() { return ERAS[eraOfWorld(g.dir.world)].name; },
    /** Everyone alive in the era you are in, and what they are doing; null in the modern ocean. */
    get eraWildlife() { return land()?.beasts.map((b) => ({ id: b.id, species: b.species, state: b.wits.state, player: b.player, prey: b.wits.prey?.species ?? null, foe: b.wits.foe?.species ?? null, away: b.away > 0, glow: b.glow, distance: +b.pos.distanceTo(g.me.pos).toFixed(2), position: b.pos.toArray() })) ?? null; }, get eraCounts() { return land()?.census() ?? null; },
    /** Echolocation: pings sent, radius of the travelling front, how much it has lit, and moths glowing and caught. */
    get echo() { const e = land(); return { pings: e?.pings ?? 0, active: e?.echo.active ?? false, radius: e?.echo.radius ?? 0, returns: e?.echoes ?? 0, mothsLit: e?.moths?.glowing ?? 0, mothsCaught: e?.moths?.caught ?? 0, nearestMoth: e?.moths?.nearest(e.body.pos).toArray() ?? null }; },
    get stalking() { return !!land()?.stealthy; }, get footfalls() { return land()?.steps ?? 0; }, get dusk() { return land()?.dusk ?? 0; }, get cameraShake() { return eye().shake; },
    /** What has been learned by doing: unlocked species:deed keys, how many, and how many there are. */ get fieldNotes() { return g.notes.summary; }, get fieldGuide() { return g.guide.open ? g.guide.species : null; }, get labOpen() { return g.lab.open; }, get labConfig() { return { ...g.lab.genome }; },
    /** The rail on the right: what is on it, and whether it is folded into a drawer. */ get rail() { return { forms: [...document.querySelectorAll<HTMLElement>('.rail-item')].map((b) => b.dataset.form), open: g.hud.rail.open, compact: g.hud.rail.compact }; },
    /** The wild feed: its size, channel, running counts and every line so far. `by` on a voice is the real animal behind it. */ get feed() { return { zoom: g.hud.feed.zoom, tab: g.hud.feed.tab, stats: { ...g.chronicle.tally }, entries: g.chronicle.entries.map((e) => ({ ...e })) }; }, get eaten() { return eco().eaten; }, get schoolCentre() { return g.reef.school.centre.toArray(); }, /** Fish alive in the bait ball. */ get schoolCount() { return g.reef.school.count; },
    get podHunt() { const h = g.reef.eco.ring; return { active: h.active, stage: h.active ? h.stage : null, party: h.party.length, placed: h.placed, strikes: h.strikes, prey: h.ball ? 'school' : h.prey?.form ?? null }; },
    /** The engineered animal now alive, with its numbers. */ get customCreature() { return g.released ? { ...g.released.genome, name: FORMS.custom.name, era: eraOfWorld(FORMS.custom.world), ...g.released.profile, active: g.form === 'custom' } : null; },

    /** The controller: who is connected, which device the prompts are for, the sticks after their dead zones, and what has been felt. */
    get gamepad() { const p = g.input.pad; return { connected: p.connected, id: p.now?.id ?? null, index: p.now?.index ?? null, mapping: p.now?.mapping ?? null, name: p.name || null, device: p.device, move: { ...p.left }, look: { ...p.right }, thrust: p.thrust, lift: p.lift, pressed: p.down.flatMap((d, i) => (d ? [i] : [])), mapOpen: g.map.open, rumbles: g.haptics.log.map((r) => ({ ...r })), lastRumble: g.haptics.log.at(-1) ?? null }; },

    /** How the player likes to play. */ get settings() { return SET; }, /** What the body was last told to do. */ get steering() { const c = g.told; return { x: c.x, y: c.y, lift: c.lift ?? 0, boost: c.boost, slow: c.slow ?? 0, direct: !!c.direct }; },

    /** How the body is moving, read only: the verb is what it is doing with itself in a word. */
    get movement() {
      const living = sea() || !!land(), b = g.me, c = land() ? null : g.body; if (!living) return null; const round = (v: number) => +v.toFixed(4);
      return { speed: round(b.speed), /** Flat out as it is now: a surge, a wave or a fall can lend more than its own muscles. */ maxSpeed: round(Math.max(b.reach, b.speed)), bank: round(b.roll), turnRate: round(b.turnV), verb: b.verb, stealth: b.stealth, burrowed: c?.burrowed ?? false, soaring: b.soaring, diving: b.diving, fov: round(eye().fov), /** Metres from the body to the camera, along its arm. */ back: round(eye().back.x), lift: round((land() ?? g.reef.thermals).lift(b.pos)), ride: round(c?.ride ?? 0), camouflage: round(c?.hush ?? 0), freshBreath: round(c?.fresh ?? 0), leapChain: c?.porps ?? 0, slowmo: g.sandbox.savouring, dips: g.sandbox.dips };
    },
    /** Slow motion on epic moments, on or off. */ setCinematic(on = true) { g.sandbox.cinematic = on; return on; },

    // ---- version 7: the scales wired together, combat, bonds, the dark, and God mode
    /** The state every scale shares: what has been forged and done, how far each effect has eased in, and what that lends the living. */
    get worldState() { return { forged: { ...world.forged }, moon: world.moon, hurricane: world.hurricane, climate: world.climate, rifts: world.rifts, meteors: world.meteors, flares: world.flares, supernovas: world.supernovas, cosmicRain: world.rain, gold: world.gold, rogueTides: world.rogue || world.moon > 0.5, charged: world.charged, effects: world.effects.map((e) => ({ ...e })), fx: { ...world.fx }, swell: world.swell, speed: world.speed, recharge: world.recharge, sonar: world.sonar, leap: world.leap, grow: world.grow }; },
    get atomForge() { const a = g.atom, f = a.forge; return { charge: f.charge, smashes: f.smashes, pull: f.pull, chain: f.chain, lastSmash: f.last && { kinds: [...f.last.kinds], gold: f.last.gold }, falling: f.falling, electron: a.electron.toArray(), sparks: f.fx.live, selected: g.sandbox.scale === 'atom' ? g.sandbox.selected : null }; },
    get planetForge() { const t = g.planet.terra; return { moonDistance: t.far, falling: t.falling, selected: g.sandbox.scale === 'planet' ? g.sandbox.selected : null, sparks: t.fx.live }; },
    get starForge() { const s = g.star.gravity; return { worlds: s.count, slings: s.slings, fastest: s.fastest, record: s.top, pressure: s.pressure, supernova: s.nova >= 0, well: s.well.toArray(), depth: s.depth, sparks: s.fx.live, selected: g.sandbox.scale === 'star' ? g.sandbox.selected : null }; },
    get mutations() { return (Object.keys(MUTATIONS) as Mutation[]).map((id) => ({ id, name: MUTATIONS[id].name, earned: world.earned.has(id), active: world.has(id) })); },
    get godMode() { return { on: world.god, invulnerable: world.ward, turbo: world.haste, cursor: GOD[g.sandbox.cursor] }; },
    get abyssal() { const e = world.echo; return { on: world.abyss, darkness: world.fx.abyss, pings: e.n, radius: e.r, glow: e.k }; },
    /** Wind-ups, dodges, openings and stopped time. */ get combat() { const c = g.sandbox.combat; return { threat: c.threat, telegraphs: c.telegraphs, dodges: c.dodges, counters: c.counters, opening: c.openingFor, invulnerable: c.invulnerable, hitstop: g.sandbox.stopped, slowed: g.sandbox.slowed, freezes: g.sandbox.freezes }; },
    get echoBond() { const c = g.sandbox.combat, n = c.nemesis; return { nemesis: n && { name: n.name, kind: n.kind, world: n.world, hits: n.hits, id: n.who.id, position: n.who.pos.toArray(), distance: n.who.pos.distanceTo(g.me.pos) }, reclaimed: c.reclaimed, saved: c.saved, rallies: c.rallies, bonded: c.bonded.size, allies: c.friends.length }; },
    get vents() { const e = (land() ?? g.reef).elements; return { places: e.vents.map((v) => v.toArray()), warmth: land()?.warm ?? g.reef.warm, stoneFalling: e.fall >= 0, landed: e.landed }; }, /** Sizes of the hunters at the top here. */ get apexSizes() { return Object.fromEntries((land()?.beasts.map((b) => [b.species, b.size] as const) ?? g.reef.creatures.filter((c) => !c.isCalf).map((c) => [c.form, c.size] as const))); }, get waveHeight() { return waveHeight(g.me.pos.x, g.me.pos.z, G.uTime.value); },
    /** The hydrophone: under or over, how muffled, and the last voices asked for. */ get hydrophone() { return g.audio.state; },
    forge(e: Element, free = false) { if (g.dir.world !== 'atom') return false; if (free) { g.atom.forge.charge = 1; if (e === 'Au') world.gold = Math.max(3, world.gold); } g.dirty = 3; return g.sandbox.forge(e); }, smash() { g.dirty = 3; return g.sandbox.scale === 'atom' && g.sandbox.use(); },
    /** Use a power at the cosmic scale you are at, by name. */ cast(id: string) { g.dirty = 3; return g.sandbox.cast(id); }, setMoon(k: number) { g.dirty = 3; return world.pullMoon(k - world.moon); }, setGod(on = true) { return g.sandbox.god(on); }, god(id: GodAct) { return g.sandbox.do(id); }, setAbyss(on = true) { return g.sandbox.dark(on); }, setCosmicRain(n: number) { world.rain = n; },
    /** Let every effect finish easing in. */ settleWorld() { world.settle(); g.dirty = 3; }, whistle() { g.dirty = 3; return g.sandbox.combat.whistle(); }, spawnApex() { g.dirty = 3; return !!g.sandbox.combat.spawn(); }, dodge() { return g.sandbox.combat.dodge(); }, counter() { return g.sandbox.combat.counter(); },
    /** Hear one voice now. */ voice(kind: string) { return g.audio.voice(kind); },
    toggleControllerMap(on?: boolean) { g.map.toggle(on); },
    seekCheckpoint(n: string) { seek(g, n); g.hold = g.review; g.target = g.findTarget(); }, freeze() { g.frozen = true; }, resume() { g.frozen = g.hold = false; g.clock.reset(); },
    /** The current animal's three abilities and passive: names, cooldowns, what the last one did and what is in effect. */ get kit() { return g.kits.state; },
    /** XP and rank for the current animal, and for any other. */ get mastery() { return { form: g.form, ...g.kits.mastery.of(g.form) }; }, masteryOf(f: string) { return g.kits.mastery.of(f as FormId); },
    /** Slot 1, 2 or 3 exactly as its key would, cooldown and all. @returns whether it went off. */ useSlot(n: number) { g.dirty = 3; if (n === 2 || n === 3) return g.kits.use((n - 1) as 1 | 2); const u = g.kits.uses[0]; g.hud.bar.onUse(0); return g.kits.uses[0] > u; }, /** Earn mastery for the current animal. */ grantXp(n: number) { g.kits.earn(n); g.dirty = 3; return d.mastery; },
    /** Be in a biome at once: shallows, kelp, abyss or wreck. */ warpBiome(id: string) { if (!isBiome(id)) return false; g.earth.home(); return g.quest.warp(id, true); },
    /** Where you are in the sea, how strongly each biome is felt, and what can be broken. */ get biome() { return g.reef.biomes.state; },
    /** Call up a Leviathan now: kraken, megalodon or leviathan, or whichever belongs here. */ spawnBoss(kind?: string) { return g.quest.summon(isTitan(kind) ? kind : undefined); }, dismissBoss() { g.quest.hunt.dismiss(); g.dirty = 3; },
    /** The Leviathan: health, phase, and where its weak points are on the screen. */ get boss() { return g.quest.hunt.state; }, /** Move it on to a moment: windup, stagger, circle. */ bossPhase(p: 'windup' | 'stagger' | 'circle') { return g.quest.hunt.pause(p); }, /** Strike it as an ability slot (1 to 3) or a bite (4) would. */ hitBoss(n = 1) { g.dirty = 3; return g.quest.hunt.hit(n - 1); }, setBossHealth(k: number) { const h = g.quest.hunt; h.hp = Math.max(1, h.max * k); if (h.tactile) { h.tactile.hp = h.hp; h.tactile.wear(0); } g.dirty = 3; }, aimBoss() { return g.quest.hunt.aim(); },
    /** What has been earned, opened and worn. */ get trophies() { return g.quest.state; }, openTrophies() { g.quest.panel.toggle(true); }, closeTrophies() { g.quest.panel.toggle(false); }, /** Open one cosmetic, or all of them with no arguments. */ unlockCosmetic(slot?: string, id?: string) { const T = g.quest.trophies; for (const s of SLOTS) for (const c of COSMETICS[s]) if ((!slot || s === slot) && (!id || c.id === id)) T.grant(s, c.id); g.quest.panel.refresh(); return g.quest.state.unlocked; }, equipCosmetic(slot: string, id: string) { const s = SLOTS.find((k) => k === slot), ok = !!s && g.quest.trophies.wear(s, id); g.quest.panel.refresh(); g.dirty = 3; return ok; },
    // ---- version 11: things to do, things to find, and the log of both
    /** How much has been found and done: in all, by biome and era, and by animal. */ get collection() { return g.quest.wild.summary; }, /** Every hidden thing, and where it is. */ collectibleList() { return g.quest.wild.items; }, landmarkList() { return g.quest.wild.places; },
    /** What an animal has to do, and how far along each one is; the one you are, if none is named. */ activityList(form?: string) { return g.quest.wild.deeds(form ? ALIAS[form] ?? (form as FormId) : g.form); }, /** Rings and prey set out here now, and the next ring. */ get activityMarks() { return g.quest.wild.marks; },
    /** Be right on top of one, in its own world, in a body that can be there. The next step picks it up. */ teleportToCollectible(id: string) { return COLLECTIBLES.some((c) => c.id === id) && (g.earth.home(), g.quest.wild.goto(id)); }, teleportToLandmark(id: string) { return LANDMARKS.some((l) => l.id === id) && (g.earth.home(), g.quest.wild.goto(id)); },
    openCollection(on = true) { g.quest.wild.panel.toggle(on); }, closeCollection() { g.quest.wild.panel.toggle(false); }, /** Move an activity along, exactly as doing it would. Takes a full id, or just its ending for the animal you are. */ triggerActivityProgress(id: string, amount = 1) { return g.quest.wild.push(id, amount); },
    // ---- true scale, and the pod hunt
    /** How big everything is, in metres, and what follows from it. */ scaleTable: SCALE_TABLE,
    /** Be beside a blue whale, in deep water. */ spawnBlueWhaleNearPlayer() { if (g.dir.world !== 'ocean') d.becomeForm(g.body.form); g.pod.stop(true); if (g.reef.groundAt(g.body.pos.x, g.body.pos.z) > -16) { g.body.place(94, -12, 14, 0); g.snapCam(); } const ok = g.pod.bring(26); g.dirty = 3; return ok; },
    get blueWhale() { const w = g.pod.whale; return { position: w.pos.toArray(), length: w.size, speed: w.speed, mood: w.mood, distance: w.pos.distanceTo(g.body.pos), temper: w.temper?.state ?? null }; },
    /** Hunt a giant with this many orcas, or as many as the machine can carry. Anyone but an orca or a dolphin becomes an orca first. */ startOrcaPodHunt(count?: number, target: HuntTarget = 'blue-whale') { if (g.dir.world !== 'ocean' || (g.form !== 'orca' && g.form !== 'dolphin')) d.becomeForm('orca'); g.settle(); const ok = g.pod.start(count, target === 'megalodon' ? 'megalodon' : 'blue-whale'); g.dirty = 3; return ok; }, stopOrcaPodHunt() { g.pod.stop(true); g.dirty = 3; },
    podStats() { return g.pod.stats; }, /** high 80, medium 48, low 24. */ setPodQuality(q: string) { g.dirty = 3; return g.pod.setQuality(q); }, setHuntDifficulty(v: string) { g.dirty = 3; return g.pod.setDifficulty(v); }, issuePodCommand(c: string) { g.dirty = 3; return isCommand(c) && g.pod.order(c); },
    orcaAttack(k: AttackKind | 'dodge') { g.dirty = 3; return g.pod.stage(k); }, /** Be a few metres off its flank, belly, head or tail. */ huntPosition(part: 'flank' | 'belly' | 'head' | 'tail' = 'flank', gap = 3) { g.dirty = 3; return g.pod.beside(part, gap); }, setHuntEndurance(k: number) { const c = g.pod.core; if (!c) return false; c.hp = Math.max(1, c.max * k); c.wear(0); if (c.target === 'megalodon') g.quest.hunt.hp = c.hp; g.dirty = 3; return true; }, setHuntBreath(stamina: number, oxygen = 1) { const c = g.pod.core; if (!c) return false; c.stamina = stamina; c.oxygen = oxygen; return true; },
    /** The megalodon a few metres in front of the lens, turned a little, jaws as wide as they go. */ inspectMegalodon(turn = 0.62, distance = 13) { if (g.dir.world !== 'ocean') d.becomeForm(g.body.form); g.pod.stop(true); if (g.reef.groundAt(g.body.pos.x, g.body.pos.z) > -16) { g.body.place(94, -9, 14, 0); g.snapCam(); } const cam = g.reef.cam, f = new Vector3(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize(), yaw = Math.atan2(f.x, f.z); const nose = new Vector3(-Math.sin(yaw + turn), 0, -Math.cos(yaw + turn)), at = cam.position.clone().addScaledVector(f, distance).addScaledVector(nose, -5.5).add(new Vector3(f.z, 0, -f.x).multiplyScalar(1.6)); at.y = cam.position.y + 1.1; const ok = g.quest.hunt.pin(at, yaw + turn); g.hud.clearTrick(); g.hud.clearToast(); g.dirty = 3; return ok; },
    /** Whole fights with nobody watching: alone and with a pod, at every difficulty. */ simulateFights() { return simulateHuntMatrix(); }, simulateFight(o: FightSetup) { return simulateHuntFight(o); },
    openPhoto() { return g.quest.photo.toggle(true); }, closePhoto() { g.quest.photo.toggle(false); }, /** Natural, vivid, golden, noir or neon, by name or number. */ setPhotoFilter(f: string | number) { return g.quest.photo.look(typeof f === 'number' ? f : Math.max(0, FILTERS.findIndex((k) => k.id === f))); }, /** Turn the photo camera at once, in radians, and multiply its distance. */ swingPhoto(yaw: number, pitch = 0, zoom = 1) { return g.quest.photo.swing(yaw, pitch, zoom); }, snapPhoto() { return g.quest.photo.snap(); }, get photo() { return g.quest.photo.state; },
    openNews() { g.quest.news.toggle(true); }, closeNews() { g.quest.news.toggle(false); }, get newsOpen() { return g.quest.news.open; }, setMuted(m: boolean) { if (g.audio.muted !== m) g.input.onMute(); return g.audio.muted; },
    step(n: number, c: Partial<Ctl> = {}) { g.dirty = 2; g.sense(); for (let i = 0; i < n; i++) g.stepSim(1 / 60, { ...g.input.poll(), ...c }); g.target = g.findTarget(); },
    /** Render the view and count NaN, infinite and negative pixels, before and after the safety pass. */ auditPixels() { return g.auditPixels(); },
    /** Size of the wild feed: off, whisper or stream. */ setFeed(z: Zoom) { g.hud.feed.set(z); }, setFeedTab(t: 'all' | 'events' | 'voices') { g.hud.feed.channel(t); }, toggleRail(on?: boolean) { g.hud.rail.toggle(on); },
    // ---- the whole Earth: other seas, the depths, and what is hidden in them
    /** Be in a sea at once. */ travelRegion(id: string) { if (!isRegion(id)) return false; afloat(); g.earth.arrive(id); return true; }, /** Be this many metres down, over the nearest ground deep enough. @returns the depth reached. */ diveTo(metres: number) { afloat(); return g.earth.diveTo(metres); },
    /** Face a landmark: just outside the distance it is found from, or (the default) in front of it, finding it. */ gotoDiscovery(id: string, discover = true) { const k = discovery(id); if (!k) return false; afloat(); g.earth.face(k, discover ? k.view[1] : k.r + 4); if (discover) g.earth.discover(k); return true; },
    openWorldMap(tab?: MapTab) { g.earth.open(true, tab ?? 'map'); }, closeWorldMap() { g.earth.map.toggle(false); }, get worldMapOpen() { return g.earth.map.open; }, setQuality(q: Quality) { return QUALITIES.includes(q) ? g.earth.setQuality(q) : null; }, worldStats() { return g.earth.stats(); }, /** What the minimap shows, and what it cost. */ get minimap() { return g.earth.miniStats; }, /** The colour on its chart, and the ground's real height, at a place. */ chartAt(x: number, z: number) { return g.earth.chartAt(x, z); },
    // ---- version 12: menus and the lesson
    /** Which menu is up, by id, and whether the tutorial is, and at which step. */ get menus() { const m = g.menu; return { open: m ? m.id || m.className.split(' ')[0] : g.quest.photo.open ? 'photo' : null, tutorial: g.tutorial.on ? g.tutorial.at + 1 : null }; }, openHub() { g.openHub(); }, openSettings() { g.quest.settings.toggle(true); }, closeMenus() { g.shut(); }, startTutorial() { g.tutorial.start(); },
    /** Put an animal somewhere exact: the player with id omitted, or anyone from `wildlife`. */ moveTo(x: number, y: number, z: number, yaw = 0, id?: number) { const c = id === undefined ? g.body : g.reef.creatures.find((k) => k.id === id); if (!sea() || !c) return false; c.place(x, y, z, yaw); if (c === g.body) g.snapCam(); else { c.anchor.set(x, 0, z); c.depth = y; } g.target = g.findTarget(); g.dirty = 3; return true; },
    /** Tire the body you are in, or rest it: 0..1. */ setVigor(v: number) { g.me.vigor = Math.min(1, Math.max(0, v)); },
    /** Bite, as F or the Bite button would. */ strike() { return g.strike(); },
    /** Make the nearest idle hunter of a kind hungry now. */ startHunt(id: string) { const e = land(); if (e) return e.eco.provoke((ALIAS[id] ?? id) as Species); return g.reef.eco.provoke((ALIAS[id] ?? id) as OceanForm); },
    /** Swap country at once, keeping the current scale and body. */
    setCountry(id: CountryId) { if (!isCountry(id)) return false; g.settle(); g.enter(id); g.planet.faceHome(); g.snapCam(); g.target = g.findTarget(); g.dirty = 3; return true; },
    /** Be in another era at once, as its lead animal or whoever you last were there. */
    setEra(id: string) { if (!isEra(id)) return false; g.settle(); const w = ERAS[id].world; if (!isEraWorld(w)) { if (land()) d.becomeForm(g.body.form); return true; } if (g.dir.world !== w) g.arrive(w, g.eras.visited.has(w) ? g.eras.world(w).body.form ?? ERAS[id].lead : ERAS[id].lead); return true; },
    /** Send an echolocation pulse from the current body. In the sea, returns the landmark that answered. */ triggerSonar() { const e = land(); g.settle(); if (e) { const n = e.sonar(); g.deed('ability', g.form); g.dirty = 3; return n; } if (!sea()) return null; g.reef.ability(g.body); g.deed('ability', g.form); return g.earth.ping(true); },
    /** The current body's own ability, as Space. */ useAbility() { g.useAbility(); g.dirty = 3; }, /** Lie low, as N. */ stalk(on = true) { return land()?.crouch(on) ?? false; }, /** Hyenas try the pride. */ startChallenge() { return land()?.eco.challenge() ?? false; },
    /** Put the current era body somewhere exact. */ placeAt(x: number, y: number, z: number, yaw = 0) { const e = land(); if (!e) return false; e.body.place(x, y, z, yaw, e); e.snap(); g.target = g.findTarget(); g.dirty = 3; return true; },
    openFieldGuide(id?: string) { const f = id ? ALIAS[id] ?? (id as FormId) : g.form; if (!ALL_FORMS.includes(f)) return false; g.guide.show(f); return true; }, closeFieldGuide() { g.guide.hide(); },
    openLab() { g.lab.toggle(true); }, closeLab() { g.lab.toggle(false); }, /** Change any part of the design; unknown values are ignored. */ setLabConfig(c: GenomeInput) { return g.lab.set(c); }, dropLabCreature(era?: string) { return g.lab.drop(isEra(era) ? era : undefined); },
    /** Become the nearest creature of a form (or a cosmic / microscopic form) at once. */
    becomeForm(id: string) {
      const f = ALIAS[id] ?? (id as FormId); if (!ALL_FORMS.includes(f)) return false; g.settle(); if (f === 'custom') g.revive(); const w = FORMS[f].world; if (isEraWorld(w)) { g.arrive(w, f); return true; } if (w !== 'ocean') { g.jump(w, f); g.dirty = 3; return true; }
      if (g.dir.world !== 'ocean') g.jump('ocean', g.body.form); if (g.body.form !== f) g.possess(g.reef.find(f as OceanForm, g.body.pos, g.body)); g.settle(); g.exposure = EXPOSURE.ocean; g.snapCam(); g.target = g.findTarget(); g.dirty = 3; return true;
    },
    /** Throw the body into the air if it is not there already, and start a trick. Non-leapers become a dolphin first. */
    triggerFlip(kind?: TrickId): TrickId | null {
      if (!sea() || !g.body.m.leap) d.becomeForm('dolphin'); g.settle(); if (!g.body.air) g.body.launch(g.reef.env); const s: Record<string, [number, number]> = { backflip: [0, 1], frontflip: [0, -1], barrel: [1, 0], spin: [0, 0], corkscrew: [1, 1] }, [x, y] = (kind && s[kind]) || [0, 0]; g.flip({ x, y, boost: false }); g.dirty = 3; return g.body.tricks.cur;
    },
    snapshot() { return Object.fromEntries(Object.entries(d as Record<string, unknown>).filter(([, v]) => typeof v !== 'function')); },
  };
  window.__GAME_DEBUG__ = window.__ECHOTIDE__ = window.__echotide = d;
}
