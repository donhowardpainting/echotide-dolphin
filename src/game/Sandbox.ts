import { motion } from '../core/motion';
import { Vector3 } from 'three';
import { eraOfWorld, ERAS } from '../core/eras';
import { G } from '../core/globals';
import { clamp, lerp, smooth } from '../core/math';
import { ELEMENTS, MUTATIONS, world, type Element } from '../core/WorldState';
import type { DeckModel, GodItem } from '../ui/Deck';
import { RECIPES } from '../worlds/Forge';
import { Combat } from './Combat';
import type { Game } from './Game';

export type Planetary = 'moon' | 'storm' | 'meteor' | 'crack' | 'ice' | 'tropic'; export type Stellar = 'flare' | 'sling' | 'nova';
export type GodAct = 'apex' | 'meteor' | 'flare' | 'nova' | 'abyss' | 'tides' | 'ice' | 'tropic' | 'turbo' | 'exit';
const PLANET: readonly Planetary[] = ['moon', 'storm', 'meteor', 'crack', 'ice', 'tropic'], STAR: readonly Stellar[] = ['flare', 'sling', 'nova'];
export const GOD: readonly GodAct[] = ['apex', 'meteor', 'flare', 'nova', 'abyss', 'tides', 'ice', 'tropic', 'turbo', 'exit'];
const NAMES: Record<Planetary | Stellar, string> = { moon: 'Pull Moon', storm: 'Hurricane', meteor: 'Meteor', crack: 'Crack plates', ice: 'Ice age', tropic: 'Bloom', flare: 'Solar flare', sling: 'Slingshot', nova: 'Supernova' };
const GOD_NAMES: Record<GodAct, string> = { apex: 'Apex', meteor: 'Meteor', flare: 'Flare', nova: 'Supernova', abyss: 'Abyss', tides: 'Tides', ice: 'Ice age', tropic: 'Bloom', turbo: 'Turbo', exit: 'Exit' };
const D = new Vector3();

/** Everything version 7 lets you do to the world: the powers at each cosmic scale, God mode, the long dark, and the feel of a blow. */
export class Sandbox {
  readonly combat: Combat; readonly picked = { atom: 0, planet: 0, star: 0 }; /** Where the God bar's cursor is. */ cursor = 0; private frozen = 0; private slow = 0; private slowFor = 1; /** The Moon is on its way in or out by itself. */ private haul: 0 | 1 | null = null; private tremor = 0; private news: { t: number; a: string; b: string } | null = null; private debt = 0; freezes = 0; /** Extra light in the lens, 0..; an impact, lightning, a dying star. */ glare = 0; private pulling = 0;
  constructor(private readonly g: Game) {
    this.combat = new Combat(g); world.onMutation = (m) => { if (g.staging) return; const M = MUTATIONS[m]; this.news = { t: 1.5, a: M.name, b: `Mutation: ${M.does.charAt(0).toLowerCase()}${M.does.slice(1)}` }; g.journal.add(250); }; world.onThunder = () => { if (this.combat.living && !g.staging) { g.audio.thunder(); g.feel('thud', 0.6); } };
    g.atom.onSmash = (s) => { const n = s.kinds.length + s.gold; this.freeze(0.05 + Math.min(0.09, n * 0.018), 0.12); g.audio.smash(n, s.gold > 0); g.feel(s.gold || n > 3 ? 'forge' : 'smash', Math.min(1.3, 0.75 + n * 0.12)); g.journal.add(10 * n); if (s.gold && !g.staging) g.hud.toast('Cosmic gold', `${world.gold} of 3 for a relic`); else if (n > 3 && !g.staging) g.hud.trick(`${n}-chain`, '', g.hold); };
    g.planet.terra.onImpact = () => { world.meteor(); world.flash = 0.7; this.debt++; this.freeze(0.12, 0.3); g.planet.orbit.punch = 1.7; g.audio.impact(1); g.feel('quake'); }; this.land();
  }
  /** Listen to every living world that exists; called again when one is built. */
  land() { const g = this.g, hit = (at: Vector3) => { const k = clamp(1.3 - at.distanceTo(g.me.pos) / 80, 0.3, 1); if (!this.combat.living) return; world.flash = 0.9 * k; this.freeze(0.07, 0.3); (g.eras.here?.chase ?? g.chase).shake = 2.4 * k; g.audio.impact(k); g.feel('quake', k); }; g.reef.elements.onImpact = hit; for (const e of g.eras?.all ?? []) e.elements.onImpact = hit; this.combat.hook(); }
  reset() { world.calm(true); this.combat.reset(); this.picked.atom = this.picked.planet = this.picked.star = this.cursor = 0; this.frozen = this.slow = this.tremor = this.debt = this.freezes = this.glare = this.pulling = this.lull = this.lullWait = this.dips = 0; this.haul = null; this.news = null; }

  // ------------------------------------------------------------ time
  /** Stop the world for `sec`, then let it come back over `slow`. */
  freeze(sec: number, slow = 0) { if (this.g.staging) return; const m = motion(); sec *= m; slow *= m; this.frozen = Math.max(this.frozen, sec); this.slow = this.slowFor = Math.max(slow, 0.001); this.freezes++; }
  get stopped() { return this.frozen > 0; } get slowed() { return this.frozen > 0 || this.slow > 0.001; }
  /** How much of this step the world gets. */
  warp(dt: number) { this.lullWait -= dt; if (this.frozen > 0) { this.frozen -= dt; return dt * 0.015; } if (this.slow > 0.001) { this.slow -= dt; return dt * lerp(1, 0.22, clamp(this.slow / this.slowFor, 0, 1)); } if (this.lull > 0) { const u = 1 - this.lull / this.lullFor; this.lull -= dt; return dt * lerp(1, this.lullTo, u < 0.2 ? smooth(0, 0.2, u) : 1 - smooth(0.2, 1, u)); } return dt; }

  /** Turn the stylish slow motion off here; hit-stop is separate. */ cinematic = true; /** Moments savoured so far. */ dips = 0; private lull = 0; private lullFor = 1; private lullTo = 1; private lullWait = 0;
  /** A breath held over something splendid: time dips to `to` at once and eases all the way back within `sec`. Never two close together. */
  savour(sec = 0.32, to = 0.42) { if (!this.cinematic || this.g.staging || this.lullWait > 0 || this.slowed) return false; this.lull = this.lullFor = clamp(sec, 0.2, 0.4); this.lullTo = lerp(1, clamp(to, 0.4, 1), motion()); this.lullWait = 2.6; this.dips++; return true; }
  get savouring() { return this.lull > 0; }

  step(dt: number, real: number) {
    const g = this.g, w = g.dir.world; world.step(dt); this.combat.step(dt); if (this.news && (this.news.t -= real) < 0) { if (!g.staging) { g.hud.toast(this.news.a, this.news.b); g.audio.cosmic(); } this.news = null; }
    if (this.haul !== null) { const before = world.moon; world.pullMoon((this.haul ? 1 : -1) * dt * 0.75); if (world.moon === before) this.haul = null; } this.glare = Math.max(world.flash, w === 'star' ? g.star.gravity.glare * 2.2 : 0);
    if (this.combat.living && !g.busy) { if (this.debt > 0) { this.debt = 0; this.stone(false); } if (world.fx.quake > 0.05) { const c = g.eras.here?.chase ?? g.chase; c.shake = Math.max(c.shake, world.fx.quake * 0.55); if ((this.tremor -= dt) < 0) { this.tremor = 1.9; if (!g.staging) { g.audio.rumble(world.fx.quake); g.feel('quake', 0.5 * world.fx.quake); } } } if (world.haste) g.me.vigor = 1; }
  }
  /** Moon by hand: the triggers, or Q and T. */
  steer(dt: number, lift: number) { if (this.g.dir.world !== 'planet' || this.g.busy) return; const p = this.g.input.pad, d = clamp(-lift + (p.active ? p.pull - p.thrust : 0), -1, 1); if (Math.abs(d) < 0.05) { this.pulling = 0; return; } this.haul = null; const was = world.moon; world.pullMoon(d * dt * 0.7); if (world.moon !== was && (this.pulling -= dt) < 0) { this.pulling = 0.32; this.g.feel('tide', 0.5 + world.moon * 0.6); this.g.audio.tide(world.moon); } }

  // ------------------------------------------------------------ the cosmic scales
  /** The scale with a deck of powers that you are at, if any. */
  get scale(): 'atom' | 'planet' | 'star' | null { const w = this.g.dir.world; return w === 'atom' || w === 'planet' || w === 'star' ? w : null; }
  private get ids(): readonly string[] { const s = this.scale; return s === 'atom' ? ELEMENTS : s === 'planet' ? PLANET : s === 'star' ? STAR : []; }
  get selected(): string | null { const s = this.scale; return s ? this.ids[this.picked[s]] : null; }
  cycle(d: 1 | -1) { const s = this.scale, n = this.ids.length; if (!s) return false; this.picked[s] = (this.picked[s] + d + n) % n; this.g.audio.tick(); this.g.feel('tick'); return true; }
  /** The main action here: smash in the atom, or let the chosen power go. A place on the screen, in clip space, aims it. */
  use(x?: number, y?: number) {
    const g = this.g, s = this.scale; if (!s || g.busy) return false; if (s === 'atom') { const at = x === undefined ? null : g.atom.forge.pick(x, y!, g.atom.cam); if (x !== undefined && !at) return g.atom.smash(); return g.atom.smash(at); } return this.cast(this.selected!, x, y);
  }
  /** The other button in the atom: turn charge into the chosen element. */
  forge(e: Element = this.selected as Element) {
    const g = this.g; if (this.scale !== 'atom' || g.busy) return false; const r = RECIPES[e]; this.picked.atom = ELEMENTS.indexOf(e); if (!g.atom.forge.make(e)) { g.audio.spent(); g.feel('tick'); g.hud.toast(r.gold > world.gold ? 'Needs cosmic gold' : 'Not enough charge', r.gold > world.gold ? 'Set off a supernova in the star, then gather what falls here' : `${r.name} takes ${Math.round(r.cost * 100)}%. Pulse, then smash, to build it`); return false; }
    this.freeze(0.14, 0.4); g.atom.orbit.punch = 1.8; g.audio.forge(ELEMENTS.indexOf(e)); g.feel('forge', 1.2); g.journal.add(150); g.hud.toast(`${r.name} forged`, r.does); return true;
  }
  /** Let a power go, by name. */
  cast(id: string, x?: number, y?: number) {
    const g = this.g, s = this.scale; if (g.busy || !s) return false; if (s === 'atom') return this.forge(id as Element); const i = this.ids.indexOf(id); if (i < 0) return false; this.picked[s] = i;
    if (s === 'planet') {
      const T = g.planet.terra, at = x === undefined ? null : g.planet.under(x, y!); switch (id as Planetary) {
        case 'moon': this.haul = world.moon > 0.5 ? 0 : 1; g.audio.tide(1); g.feel('tide'); g.hud.toast(this.haul ? 'The Moon swings in' : 'The Moon drifts out', this.haul ? 'Rogue waves are building in the ocean below' : 'The tides below are easing'); break;
        case 'storm': { const on = world.storm(); if (on) T.storm(at ?? g.planet.aim(-0.34)); g.audio.gale(); g.feel('tide'); g.hud.toast(on ? 'Hurricane spinning up' : 'The storm breaks up', on ? 'High seas, rain and lightning below' : 'Skies are clearing'); break; }
        case 'meteor': if (T.falling) return false; T.meteor(at ?? g.planet.aim(0.3)); g.audio.incoming(); g.feel('tick'); g.hud.toast('Meteor inbound', 'The sky below will burn'); break;
        case 'crack': world.crack(); T.crack(at ?? g.planet.aim(0.12)); g.planet.orbit.punch = 1.3; this.freeze(0.08, 0.2); g.audio.rumble(1.4); g.feel('quake'); g.hud.toast('Plates torn open', 'Vents and tremors on the seafloor below'); break;
        case 'ice': case 'tropic': this.climate(id === 'ice' ? 'ice' : 'tropical'); break;
      } return true;
    }
    switch (id as Stellar) {
      case 'flare': g.useAbility(); break;
      case 'sling': { const n = g.star.sling(); this.freeze(0.05, 0.25); g.audio.sling(g.star.gravity.fastest); g.feel('sling'); g.journal.add(15 * n); g.hud.toast('Gravity slingshot', `${n} ${n === 1 ? 'world' : 'worlds'} thrown. Fastest so far, ${Math.round(g.star.gravity.top * 60)} km/s`); break; }
      case 'nova': if (g.star.gravity.squeeze(world.god ? 1 : 0.34)) this.supernova(); else { g.star.orbit.punch = 0.8; g.audio.rumble(0.9); g.feel('quake', 0.6); g.hud.toast('Core pressure rising', `${Math.round(g.star.gravity.pressure * 100)}%. Keep pressing, or throw worlds at it`); } break;
    } return true;
  }
  private supernova() { const g = this.g; world.supernova(); if (this.scale === 'star') g.star.supernova(); world.flash = 1; G.uAurora.value = 1; this.freeze(0.24, 1.3); g.audio.supernova(); g.feel('supernova'); g.journal.add(500); g.hud.trick('Supernova', 'Cosmic gold is raining into the atom', g.hold || g.frozen); }
  private climate(c: 'ice' | 'tropical') { const g = this.g, now = world.setClimate(c); g.audio.climate(now); g.feel('tide'); g.hud.toast(now === 'ice' ? 'Ice age' : now === 'tropical' ? 'Tropical bloom' : 'Climate restored', now === 'ice' ? 'Ice creeps from the poles. Cold light and snow below' : now === 'tropical' ? 'Green land, warm shallows and gold light below' : 'Everything settles back to normal'); }

  // ------------------------------------------------------------ god mode, and the dark
  god(on = !world.god) { const g = this.g; world.setGod(on); this.cursor = 0; g.audio.god(on); g.feel(on ? 'nemesis' : 'tick'); g.dirty = 3; g.hud.toast(on ? 'God mode' : 'God mode off', on ? 'Every mutation is yours' : 'Back to what you have earned'); return on; }
  dark(on = !world.abyss) { const g = this.g; world.dark(on); g.audio.abyss(on); g.feel('tide'); g.dirty = 3; g.hud.toast(on ? 'Abyssal dark' : 'Light returns', on ? 'Every call you make lights up the world' : 'You can see again'); if (on && this.combat.living) world.ping(g.me.pos); return on; }
  /** In the dark, any call is a lamp. */
  ping() { if (world.abyss && this.combat.living) world.ping(this.g.me.pos); }
  private stone(tell = true) { const g = this.g, e = g.eras.here; (e ?? g.reef).elements.drop(g.me.pos, g.me.yaw); if (tell) world.meteor(); g.audio.incoming(); }
  aim(d: 1 | -1) { this.cursor = (this.cursor + d + GOD.length) % GOD.length; this.g.audio.tick(); this.g.feel('tick'); }
  do(id: GodAct = GOD[this.cursor]) {
    const g = this.g; if (!world.god) return false; this.cursor = GOD.indexOf(id); if (g.busy && id !== 'exit') return false; g.dirty = 3; switch (id) {
      case 'exit': this.god(false); break; case 'abyss': this.dark(); break;
      case 'apex': { if (!this.combat.living) { g.hud.toast('Nothing to hunt you here', 'Go down to the ocean or another era first'); return false; } const b = this.combat.spawn(); if (!b) return false; g.hud.toast(`${this.combat.title(b)} ahead`, 'Watch for the ring, then dodge'); break; }
      case 'meteor': if (this.combat.living) { this.stone(); g.hud.toast('Meteor inbound', 'Look up'); } else if (this.scale === 'planet') this.cast('meteor'); else { world.meteor(); this.debt++; g.audio.incoming(); g.hud.toast('Meteor sent', 'It will be falling when you go down'); } break;
      case 'flare': if (this.scale === 'star') g.useAbility(); else { world.flare(); G.uAurora.value = 1; world.flash = 0.35; g.audio.ability('star'); g.feel('tide', 1.3); g.hud.toast('Solar flare', 'Aurora overhead, and every creature supercharged'); } break;
      case 'nova': this.supernova(); break; case 'ice': this.climate('ice'); break; case 'tropic': this.climate('tropical'); break;
      case 'tides': { const on = world.tides(); g.audio.tide(1); g.feel('tide'); g.hud.toast(on ? 'Rogue tides' : 'The sea settles', on ? 'Ride a face and leap from the crest' : ''); break; }
      case 'turbo': world.ward = world.haste = !world.haste; world.version++; g.audio.god(world.haste); g.feel('dash'); g.hud.toast(world.haste ? 'Turbo' : 'Turbo off', world.haste ? 'Nearly twice the speed, and nothing can hurt you' : ''); break;
    } return true;
  }
  /** What has become of the world, ready to draw. */
  private on(id: string) { return id === 'moon' ? world.moon > 0.5 : id === 'storm' ? world.hurricane : id === 'ice' ? world.climate === 'ice' : id === 'tropic' ? world.climate === 'tropical' : id === 'abyss' ? world.abyss : id === 'tides' ? world.rogue : id === 'turbo' ? world.haste : id === 'meteor' ? this.g.planet.terra.falling : false; }
  get godBar(): GodItem[] | null { return world.god ? GOD.map((id, i) => ({ id, label: GOD_NAMES[id], on: this.on(id), at: i === this.cursor && this.g.input.pad.active })) : null; }
  get deck(): DeckModel | null {
    const g = this.g, s = this.scale; if (!s || g.dir.busy) return null; const sel = this.picked[s], F = g.atom.forge; if (s === 'atom') return { scale: s, title: 'Quantum forge', meter: { label: 'Charge', k: world.god ? 1 : F.charge }, note: `${F.smashes} smashed · ${world.gold} gold`, items: ELEMENTS.map((e, i) => ({ id: e, label: RECIPES[e].name, glyph: e, color: RECIPES[e].color, sub: world.forged[e] ? `×${world.forged[e]}` : RECIPES[e].gold ? `${Math.min(world.gold, 3)}/3 gold` : `${Math.round(RECIPES[e].cost * 100)}%`, on: world.forged[e] > 0, ready: F.can(e), at: i === sel })) };
    const items = (s === 'planet' ? PLANET : STAR).map((id, i) => ({ id, label: id === 'moon' && this.on('moon') ? 'Push Moon' : NAMES[id], on: this.on(id), ready: true, at: i === sel, sub: '' }));
    return s === 'planet' ? { scale: s, title: 'Terraform', meter: { label: 'Moon', k: world.moon }, note: `${world.meteors} ${world.meteors === 1 ? 'impact' : 'impacts'} · ${world.rifts} ${world.rifts === 1 ? 'rift' : 'rifts'}`, items } : { scale: s, title: 'Star forge', meter: { label: 'Pressure', k: g.star.gravity.pressure }, note: `${g.star.gravity.slings} thrown · ${world.supernovas} ${world.supernovas === 1 ? 'nova' : 'novae'}`, items };
  }
  /** The name of what lies below, for the badge. */ get below() { return ERAS[eraOfWorld(this.g.dir.world)].short; }
  /** Point a click or tap from the window at something in this scale. */
  tap(x: number, y: number) { D.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0); return this.use(D.x, D.y); }
}
