import { Vector3 } from 'three';
import { CUSTOM, isInsect, type OceanForm } from '../core/forms';
import { clamp, rng, type Rng } from '../core/math';
import type { Terrain } from '../worlds/Terrain';
import { NEWCOMERS, type Creature, type Env } from './Creature';
import { footOf } from '../animals/Locomotion';
import type { AIState } from './Mind';
import { OPEN, type Guard } from './Guard';
import { PodDefense } from './PodDefense';
import { computeSpawnSpacing } from './ScaleTable';
import { PodHunt } from './PodHunt';
import type { School } from './School';

/** Bodies with a bite of their own: F, the Bite button, and every dash. */
const HUNTERS: readonly OceanForm[] = ['shark', 'orca', 'giant-squid'];
export const isHunter = (f: string) => (f === 'custom' ? CUSTOM.predator : (HUNTERS as readonly string[]).includes(f));
/** What F is called for each hunter. */
export const STRIKE_NAME: Partial<Record<string, string>> = { shark: 'Bite', orca: 'Bite', 'giant-squid': 'Lash', custom: 'Strike' };
/** Smaller predators only strike by dashing, and only at what they would really take on. */
const RAMS: Partial<Record<OceanForm, readonly OceanForm[]>> = { dolphin: ['fish', 'shark', 'squid'], squid: ['fish'], octopus: ['crab', 'fish'] };

type Quarry = OceanForm | 'ball';
/** Appetite for each kind of prey; `ball` is the bait ball. */
const DIET: Partial<Record<OceanForm, Partial<Record<Quarry, number>>>> = {
  shark: { ball: 3, fish: 2.4, turtle: 1.6, squid: 1.6, octopus: 1.2, manta: 0.7 }, orca: { ball: 2, squid: 2, turtle: 1.4, fish: 1 }, 'giant-squid': { squid: 2, fish: 1 },
  dolphin: { ball: 3, fish: 1 }, bird: { ball: 3, fish: 1 }, octopus: { crab: 2 },
};
const SENSE: Partial<Record<OceanForm, number>> = { shark: 32, orca: 42, 'giant-squid': 40, dolphin: 24, bird: 60, octopus: 7 };
/** Odds that a strike lands on something that is trying hard not to be caught. */
const CATCH: Partial<Record<Quarry, number>> = { ball: 0.7, fish: 0.65, sardine: 0.6, crab: 0.3, squid: 0.35, octopus: 0.3, manta: 0.08 };
/** Bites it takes the player, as each hunter, to finish each kind of prey. Anything not listed is an enemy and not a meal. */
const BITES: Partial<Record<OceanForm, Partial<Record<OceanForm, number>>>> = {
  shark: { fish: 1, crab: 1, squid: 1, octopus: 1, turtle: 2, manta: 2 }, orca: { fish: 1, crab: 1, squid: 1, octopus: 1, turtle: 1, manta: 1, shark: 2 }, 'giant-squid': { fish: 1, crab: 1, squid: 1, octopus: 1, turtle: 2, manta: 2, shark: 3 },
  dolphin: { fish: 1, squid: 1 }, squid: { fish: 1 }, octopus: { crab: 1, fish: 1 },
};
/** Fish taken from the ball in one pass. */
const MOUTHFUL: Partial<Record<OceanForm, number>> = { shark: 3, orca: 5, 'giant-squid': 3, custom: 2, dolphin: 1, squid: 1 };
/** How close a hunter may come before a shy animal bolts, even if it is not being chased. */
const SHY: Partial<Record<OceanForm, number>> = { octopus: 5.5, crab: 3.6 };
const LABEL: Record<Quarry, string> = { whale: 'humpback', dolphin: 'dolphin', crab: 'crab', manta: 'manta', turtle: 'sea turtle', fish: 'reef fish', orca: 'orca', shark: 'shark', bird: 'seabird', butterfly: 'butterfly', dragonfly: 'dragonfly', octopus: 'octopus', squid: 'squid', 'giant-squid': 'giant squid', urchin: 'sea urchin', 'sea-lion': 'sea lion', sardine: 'sardine', chicken: 'chicken', human: 'free diver', jellyfish: 'moon jelly', frog: 'frog', custom: 'newcomer', ball: 'mackerel' };
const Label = (q: Quarry) => LABEL[q][0].toUpperCase() + LABEL[q].slice(1), a = (n: string) => (n === 'mackerel' ? 'a mackerel' : `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`);
/** What a hit costs the player, as a share of stamina. */
const HURT: Partial<Record<OceanForm, number>> = { orca: 0.2, shark: 0.15, 'giant-squid': 0.24, whale: 0.3, dolphin: 0.1 };
/** How dangerous an engineered newcomer must look before each animal keeps its distance. */
const NERVE: Partial<Record<OceanForm, number>> = { fish: 20, crab: 26, octopus: 32, squid: 34, turtle: 38, manta: 50, dolphin: 62, shark: 70 };
const EARSHOT = 60, MOST_HUNTS = 2, /** Seconds before a pod that has made its point will be bothered by another trespasser. */ PEACE = 38;

/** The parts of the reef the wildlife lives in and leaves marks on. */
export interface Habitat {
  readonly creatures: readonly Creature[]; readonly env: Env; readonly ter: Terrain; readonly school: School;
  groundAt(x: number, z: number): number;
  /** Water thrown about by a blow: `scales` for a caught fish. */ impact(at: Vector3, dir: Vector3, size: number, scales: boolean): void;
  inkCloud(c: Creature): void; alarmRing(at: Vector3, first: boolean): void;
}
/** Moments the game answers with sound, camera and score. */
export interface WildHooks { struck(victim: Creature, caught: boolean): void; /** The player has eaten `n` of something. */ ate(at: Vector3, size: number, n: number): void; hurt(by: Creature, cost: number, routed: boolean): void; alarm(at: Vector3, first: boolean): void; impact(at: Vector3, size: number): void }
/** What kind of story a line in the feed belongs to. */
export type FeedTag = 'Hunt' | 'Feed' | 'Escape' | 'School' | 'Pod' | 'Pride' | 'Pack' | 'Herd' | 'Stand';
export const tagFor = (k: WildEvent['kind']): FeedTag => (k === 'escape' ? 'Escape' : k === 'defense' ? 'Stand' : 'Hunt');
export interface WildEvent { text: string; tag: FeedTag; kind: 'hunt' | 'escape' | 'defense' | 'strike'; age: number; /** Stays up while the thing it describes is still going on. */ hold: boolean }

const D = new Vector3(), M = new Vector3(), Q = new Vector3(), W = new Vector3();

/**
 * The food web. Now and then a predator gets hungry, stalks something, gives chase, and either feeds or gives up; prey sees it
 * coming and does whatever its kind does about it; families close ranks. Everything here only sets intentions: bodies swim themselves.
 */
export class Ecosystem {
  readonly pod: PodDefense; readonly ring: PodHunt; event: WildEvent | null = null; readonly log: string[] = []; /** Every state change this session, as form:state. */ readonly seen = new Set<string>();
  guard: Guard<Creature> = OPEN; /** What levels are worth: times what the player's blows do, and times what one from this animal does to the player. */ edge: { might(a: Creature): number; tough(by: Creature): number } = { might: () => 1, tough: () => 1 }; hunts = { started: 0, caught: 0, escaped: 0 }; /** Blows the player has landed and taken, and prey it has eaten. */ strikes = 0; hits = 0; eaten = 0; /** Every line, banner or not. */ onSay = (_: WildEvent) => {}; /** A hunt near the player has ended. */ onHunt = (_: boolean) => {};
  /* For the learned AI, which sets these while it is on and puts them back when it is not. */
  /** Hunters that otherwise only cruise, and their appetites. */ guests: Partial<Record<OceanForm, Partial<Record<Quarry, number>>>> = {}; /** Times the appetite of `by` for one animal, or for the bait ball if there is none. */ taste: (by: Creature, prey: Creature | null) => number = () => 1; /** Times the odds that a strike by this one lands. */ fair: (by: Creature) => number = () => 1; /** A wild hunter has caught something. */ onCatch = (_: Creature) => {};
  private diet(f: OceanForm) { return DIET[f] ?? this.guests[f]; }
  private rnd: Rng; private gap = 0; private tick = 0; private spooked = 0; private readonly told = new Map<string, number>(); private now = 0; private readonly hit = new Set<Creature>(); private player: Creature | null = null; private ballHit = false; /** How long the player has been crowding the pod, and seconds until the pod minds again. */ private crowd = 0; private truce = 0; private readonly homes = new Map<Creature, Vector3>();

  constructor(readonly home: Habitat, private seed: number, readonly on: WildHooks) { this.rnd = rng(seed ^ 0xec0); this.pod = new PodDefense(this); this.ring = new PodHunt(this); }

  reset() {
    this.rnd = rng(this.seed ^ 0xec0); this.event = null; this.log.length = 0; this.seen.clear(); this.told.clear(); this.hit.clear(); this.now = this.tick = this.spooked = 0; this.gap = 11; this.hunts = { started: 0, caught: 0, escaped: 0 }; this.strikes = this.hits = this.eaten = 0; this.pod.stop(); this.ring.stop(); this.event = null; this.log.length = 0; this.told.clear(); this.crowd = 0; this.truce = 6; this.homes.clear(); this.flock.clear(); this.settleApart();
    for (const c of this.home.creatures) { c.mind.reset(8 + (c.form in NEWCOMERS ? (c.id * 11) % 34 : this.rnd() * 34)); this.homes.set(c, c.anchor.clone()); }
  }
  /** At their true sizes some of the big ones would begin inside each other: ease any such pair apart, and their homes with them. A pod keeps its own formation. */
  private settleApart() {
    const loose = this.home.creatures.filter((c) => !c.flyer && c.form !== 'crab' && c.form !== 'octopus' && c.form !== 'fish' && c.form !== 'custom' && !(c.form in NEWCOMERS)), flat = new Vector3();
    for (let pass = 0; pass < 4; pass++) for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) { const a = loose[i], b = loose[j]; if (a.podId && a.podId === b.podId) continue; const need = computeSpawnSpacing(a.form, b.form), d = a.pos.distanceTo(b.pos); if (d >= need) continue; flat.subVectors(a.pos, b.pos).setY(0); if (flat.lengthSq() < 1e-4) flat.set(1, 0, 0); flat.normalize().multiplyScalar((need - d) * 0.5); a.pos.add(flat); a.anchor.add(flat); b.pos.sub(flat); b.anchor.sub(flat); }
  }
  /** The player moves from one body to another: neither keeps an old grudge. */
  handover(from: Creature, to: Creature) { from.mind.rest(); to.mind.rest(); to.vigor = 1; this.hit.clear(); if (this.pod.active && (this.pod.foe === from || to.podId)) this.pod.stop(); if (this.ring.active && (to.podId || from.podId || this.ring.prey === to)) this.ring.stop(); this.crowd = 0; for (const c of this.home.creatures) if (c.mind.foe === from || c.mind.foe === to) c.mind.rest(); this.hush(to); }

  /** A hunt with the great pod is on; set by the game. The reef's own pod hunt is `ring`. */ greatHunt = () => false;
  /** Pod lines are for a pod hunt. The one exception is a pod's defence, which a player with teeth is part of. */
  private podNews(kind: WildEvent['kind'], player = this.player) { return this.ring.active || this.greatHunt() || (kind === 'defense' && !!player && isHunter(player.form)); }
  /** Take down a pod line that has outlived its hunt. */
  private hush(player = this.player) { if (this.event?.tag === 'Pod' && !this.podNews(this.event.kind, player)) this.event = null; }

  say(text: string, kind: WildEvent['kind'], at: Vector3 | null, hold = false, tag: FeedTag = tagFor(kind)) {
    if (at && this.player && at.distanceTo(this.player.pos) > EARSHOT) return; if (tag === 'Pod' && !this.podNews(kind)) { this.log.push(text); if (this.log.length > 24) this.log.shift(); return; } // on record, but not shown
    const e = { text, kind, tag, age: 0, hold }, stale = tag !== 'Feed' && this.now - (this.told.get(text) ?? -99) < 7;
    if (!stale) this.onSay(e); if (stale && !hold) return; this.told.set(text, this.now); if (!hold && (this.event?.hold || (this.event?.tag === 'Feed' && tag !== 'Feed' && this.event.age < 2))) return;
    this.event = e; this.log.push(text); if (this.log.length > 24) this.log.shift();
  }
  /** Plain names for sentences. */
  nameOf(c: Creature) { return LABEL[c.form]; } aName(c: Creature) { return a(LABEL[c.form]); }
  /** The pod has calmed down and will let a passer-by pass. */ settled() { this.truce = PEACE; this.crowd = 0; }
  private be(c: Creature, s: AIState) { if (c.mind.become(s)) this.seen.add(`${c.form}:${s}`); }
  /** A predator that has not eaten for a while: used by reviews and tests to see a hunt on demand. */
  provoke(form: OceanForm) { const c = this.home.creatures.find((k) => k.form === form && !k.player && this.mayHunt(k)); if (!c) return false; c.mind.hunger = 0; this.gap = 0; return this.choose(c, 200); }

  step(dt: number, player: Creature | null) {
    this.player = player; this.now += dt; this.gap -= dt; this.tick++; this.spooked -= dt;
    if (this.event) { this.event.age += dt; if (!this.event.hold && this.event.age > 4.5) this.event = null; }
    for (const c of this.home.creatures) {
      const m = c.mind; m.t += dt; m.hunger -= dt; m.ink -= dt; m.wound -= dt; c.stun = Math.max(0, c.stun - dt); c.vigor = Math.min(1, c.vigor + dt * (c === player ? 0.055 : 0.014)); /* the wounded stay wounded for a while */
      if (c.away > 0) { c.away -= dt; if (c.away <= 0 || c.player) this.comeBack(c); continue; }
      if (c === player) { this.strikeFrom(c, dt); continue; }
      if (isInsect(c.form)) continue;
      if ((this.pod.active && this.pod.has(c)) || this.ring.has(c)) continue; if (c.form === 'shark' && (this.tick + c.id) % 6 === 0) this.respect(c);
      switch (m.state) {
        case 'stalking': this.stalk(c); break;
        case 'hunting': this.hunt(c); break;
        case 'fleeing': case 'scattering': this.run(c, dt); break;
        case 'defending': case 'counter-attacking': this.retaliate(c, dt); break;
        default:
          if (m.urge && (m.left -= dt) < 0) m.rest(); // a bird climbing out of its dive
          if ((this.tick + c.id) % 10 === 0) this.look(c, player);
          if (m.hunger < 0 && this.gap < 0 && this.rnd() < dt * 0.3 && this.mayHunt(c)) this.choose(c);
      }
    }
    this.trespass(dt, player); this.pod.step(dt, player); this.ring.step(dt, player); this.herd(player); if (this.flock.size) this.disperse(dt); this.hush();
  }

  // ------------------------------------------------------------ hunting
  private mayHunt(c: Creature) {
    if (!this.diet(c.form) || (this.guests[c.form] && (c.ashore || c.cling || c.deck || c.haul)) || c.follow || c.yours || c.isCalf || c.air || c.mind.state === 'hunting' || c.mind.state === 'stalking') return false;
    if (c.podId && (this.pod.active || this.ring.active)) return false; if (c.form === 'shark' && this.orcas(c, 28)) return false;
    return !c.podId || !!c.pod; // the matriarch never starts a hunt; her escorts do
  }
  private choose(c: Creature, sense = SENSE[c.form] ?? 26) {
    const diet = this.diet(c.form)!, m = c.mind; let live = 0; for (const o of this.home.creatures) if (o.mind.state === 'hunting' || o.mind.state === 'stalking') live++; if (live >= (c.podId ? 1 : MOST_HUNTS)) return false;
    if (c.podId) { const on = this.ring.start(c, sense); if (on) { this.gap = 16 + this.rnd() * 12; } else m.hunger = 6 + this.rnd() * 8; return on; }
    let best: Creature | null = null, ball = false, bs = 0; const score = (d: number, k: number) => (d < sense ? k * (1.2 - d / sense) * (0.5 + this.rnd()) : 0);
    if (diet.ball) { bs = score(c.pos.distanceTo(this.home.school.centre), diet.ball) * this.taste(c, null); ball = bs > 0; }
    for (const o of this.home.creatures) { const k = diet[o.form]; if (!k || o === c || o.player || o.away > 0 || o.yours || o.mind.state === 'fleeing') continue; const s = score(o.pos.distanceTo(c.pos), k) * (this.guarded(o, c) ? 0.15 : 1) * (1.3 - 0.3 * o.vigor) * this.taste(c, o); if (s > bs) { bs = s; best = o; ball = false; } }
    if (!best && !ball) { m.hunger = 6 + this.rnd() * 8; return false; }
    m.prey = best; m.ball = ball; this.be(c, 'stalking'); this.hunts.started++; this.gap = 12 + this.rnd() * 12; const what = LABEL[ball ? 'ball' : best!.form]; this.say(c.form === 'bird' ? `Seabird circling over ${what}` : `${Label(c.form)} stalking ${what}`, 'hunt', c.pos); return true;
  }
  /** Is something bigger than the hunter, and not afraid of it, keeping company with this one? */
  private guarded(o: Creature, by: Creature) { return this.home.creatures.some((k) => k !== o && k !== by && (k.form === 'orca' || k.form === 'whale') && k.size > by.size && k.pos.distanceTo(o.pos) < 12); }
  private quarry(c: Creature) { return c.mind.ball ? this.home.school.centre : c.mind.prey && c.mind.prey.away <= 0 && !c.mind.prey.player ? c.mind.prey.pos : null; }
  private kind(c: Creature): Quarry { return c.mind.ball ? 'ball' : c.mind.prey!.form; }
  /** Fed or not, it will be a good while before this one tries again. */
  private sated(c: Creature) { c.mind.rest(); c.mind.hunger = 34 + this.rnd() * 46; }
  /** Closing in slowly from below, or for a bird from above, before anyone has noticed. */
  private stalk(c: Creature) {
    const m = c.mind, q = this.quarry(c), bird = c.form === 'bird'; if (!q) { this.sated(c); return; }
    const flat = Math.hypot(q.x - c.pos.x, q.z - c.pos.z), near = bird ? 15 : 5.5 + c.size; m.urge = true; m.boost = false; m.pace = c.form === 'octopus' ? 1 : flat > 22 ? 1.5 : 1.05; m.keen = 1.3;
    if (bird) m.goal.set(q.x, 9, q.z); else { m.goal.set(q.x, q.y - 1.1, q.z); this.offFloor(m.goal, c); }
    if (c.form === 'octopus' ? flat < 1.6 : flat < near) { this.be(c, 'hunting'); m.wound = 0; this.say(bird ? 'Seabird diving for fish' : `${Label(c.form)} hunting ${LABEL[this.kind(c)]}`, 'hunt', c.pos); if (m.prey) this.bolt(m.prey, c, 5); return; }
    if (m.t > 16) this.sated(c);
  }
  private hunt(c: Creature) {
    const m = c.mind, q = this.quarry(c), bird = c.form === 'bird'; if (!q) { this.sated(c); return; }
    m.urge = m.boost = true; m.pace = 1; m.keen = 1.9; const v = m.prey?.vel, d = q.distanceTo(c.pos); m.goal.copy(q); if (v) m.goal.addScaledVector(v, clamp(d / 14, 0, 0.7));
    if (bird) {
      m.goal.y = 0; const h = c.pos.y - this.home.env.surf(c.pos.x, c.pos.z);
      if (h < 1.4 && this.home.ter.height(c.pos.x, c.pos.z) < -0.6) { this.home.env.splash(c, 5.5, false); const got = Math.hypot(q.x - c.pos.x, q.z - c.pos.z) < 9 && this.rnd() < 0.7 * this.fair(c); if (got) this.onCatch(c); if (got && m.prey) this.take(m.prey); if (m.ball) this.home.school.scatter(c.vel); if (m.ball && got) this.home.school.eat(c.pos, 9, 1); this.say(got ? 'Seabird snatched a fish' : 'Seabird missed and climbed away', got ? 'strike' : 'escape', c.pos); this.count(got, c.pos); this.sated(c); m.urge = m.boost = true; m.left = 2.6; m.goal.copy(c.forward(D).multiplyScalar(40).add(c.pos)).setY(18); return; }
      if (m.t > 7) { this.count(false, c.pos); this.sated(c); } return;
    }
    if (d < 5 + c.size * 1.5 && c.burst.ready && c.facing(q) > 0.75) c.burst.ask();
    const hit = m.ball ? d < 1.6 + c.size * 0.3 : this.touches(c, m.prey!, 0.35);
    if (hit) {
      const k = this.kind(c), got = this.rnd() < (CATCH[k] ?? 0) * this.fair(c); if (got) this.onCatch(c); c.bite = 1; c.forward(D); this.home.impact(c.mouth(M), D, Math.min(c.size, 3) * 0.5, got); if (m.ball) { this.home.school.scatter(c.vel); if (got) this.home.school.eat(c.pos, 2.6, 2); } else { m.prey!.jolt.addScaledVector(D, 3); if (got) this.take(m.prey!); else this.bolt(m.prey!, c, 5); }
      this.say(got ? `${Label(c.form)} caught ${a(LABEL[k])}` : k === 'turtle' ? "Sea turtle's shell held" : `${Label(k)} slipped away from the ${LABEL[c.form]}`, got ? 'strike' : 'escape', c.pos); this.count(got, c.pos); this.sated(c); return;
    }
    if (m.t > (c.form === 'octopus' ? 4 : 8)) { this.say(`${Label(c.form)} gave up the chase`, 'escape', c.pos); this.count(false, c.pos); this.sated(c); }
  }
  began() { this.hunts.started++; }
  count(got: boolean, at: Vector3) { if (got) this.hunts.caught++; else this.hunts.escaped++; if (this.player && at.distanceTo(this.player.pos) < EARSHOT) this.onHunt(got); }
  /** Small fish are eaten; another takes its place at home a little later. */
  take(v: Creature, mine = false) { if (v.player || (v.yours && !mine)) return; v.yours = false; v.follow = null; v.away = 14 + this.rnd() * 10; v.mind.rest(); v.skin.mesh.visible = false; }
  comeBack(c: Creature) {
    c.away = 0; c.vigor = 1; if (!c.player) { // someone new moves in, at whichever home of its kind is furthest from the hunter
      let far = -1; const P = this.player?.pos; if (P) for (const [k, h] of this.homes) { if (k.form !== c.form) continue; const d = Math.hypot(h.x - P.x, h.z - P.z); if (d > far) { far = d; c.anchor.copy(h); } } const y = c.form === 'crab' ? this.home.groundAt(c.anchor.x, c.anchor.z) + 0.034 : c.depth; const an = c.id * 2.4, x = c.anchor.x + Math.cos(an) * c.orbit, z = c.anchor.z + Math.sin(an) * c.orbit, foot = c.gait === 'foot' || c.form === 'frog' ? footOf(c)!.h * c.unitScale : 0; c.place(x, foot ? this.home.groundAt(x, z) + foot : c.form === 'crab' || c.form === 'octopus' ? this.home.groundAt(x, z) + (c.form === 'crab' ? 0.034 : 0.3) : Math.max(y, this.home.ter.height(x, z) + c.m.clear * c.scale + 0.5), z, 0); } c.skin.mesh.visible = true; }

  // ------------------------------------------------------------ being hunted
  /** A glance round for anything dangerous. */
  private look(c: Creature, player: Creature | null) {
    if (player?.form === 'custom' && this.size(c, player)) return;
    const shy = SHY[c.form] ?? 0; for (const p of this.home.creatures) {
      const mine = p === player, st = p.mind.state, after = st === 'hunting' || st === 'stalking'; if (p === c || (!mine && !after) || !this.fears(c, p)) continue;
      const lunging = mine ? p.burst.active || p.biting > 0 : st === 'hunting', closing = mine && isHunter(p.form) && p.speed > p.m.cruise * 1.25 && p.facing(c.pos) > 0.55, r = lunging ? 6 + p.size * 0.7 : closing ? Math.max(shy, 4) + p.size * 0.6 : shy ? shy + p.size * 0.2 : 0; if (r && p.pos.distanceTo(c.pos) < r) { this.bolt(c, p, 3 + this.rnd() * 2); return; }
    }
  }
  /** Everyone judges a creature they have never seen by its bulk, armour and teeth: give way, ignore it, or see it off. */
  private size(c: Creature, p: Creature) {
    const nerve = NERVE[c.form], m = c.mind, d = p.pos.distanceTo(c.pos); if (nerve === undefined || c.yours || c.podId || c.flyer || m.foe || d > 5 + CUSTOM.threat * 0.1 + c.size) return false;
    if (CUSTOM.threat > nerve) { this.bolt(c, p, 2.5 + this.rnd() * 2); this.say(c.form === 'shark' ? 'Shark giving way to the newcomer' : `${Label(c.form)} fleeing the newcomer`, 'escape', c.pos); return true; }
    if (c.form === 'shark' && CUSTOM.predator && !CUSTOM.flies && m.ink <= 0) { m.rest(); m.ink = 26; this.be(c, 'defending'); m.foe = p; m.left = 8; m.wound = 1.4; this.say('Shark challenging the newcomer', 'defense', c.pos); return true; } return false;
  }
  /** A roar or alarm from the player: whatever is not brave leaves. @returns how many. */
  startle(by: Creature, reach: number) { let n = 0; for (const c of this.home.creatures) { const nerve = NERVE[c.form]; if (nerve === undefined || c === by || c.yours || c.away > 0 || CUSTOM.threat < nerve - 18 || c.pos.distanceTo(by.pos) > reach) continue; this.bolt(c, by, 4 + this.rnd() * 2); n++; } if (n) this.say('The reef empties at your roar', 'escape', null); return n; }
  /** The player has leapt: its own kind catch the mood and go up too, and whatever school it came down on bursts apart. */
  frolic(by: Creature) { let n = 0; for (const c of this.home.creatures) if (c !== by && c.form === by.form && c.form === 'dolphin' && c.away <= 0 && !c.air && !c.mind.urge && c.leapT > 0 && c.pos.distanceTo(by.pos) < 32) c.leapT = 0.15 + 0.5 * n++; const S = this.home.school; if (S.centre.distanceTo(by.pos) < 7 + by.size) S.scatter(by.vel); return n; }
  private readonly flock = new Map<Creature, number>();
  /** Something enormous has come out of the sea: every seabird in sight goes to turn over the place for a while, then home. */
  wheel(at: Vector3) { for (const c of this.home.creatures) if (c.form === 'bird' && !c.player && c.away <= 0 && !c.follow && !c.mind.urge && c.pos.distanceTo(at) < 130) { c.anchor.set(at.x, 0, at.z); this.flock.set(c, 16 + this.rnd() * 6); if (c.leapT < 0) c.leapT = 10; } }
  private disperse(dt: number) { for (const [c, t] of this.flock) { if (t - dt > 0 && !c.player && !c.follow) { this.flock.set(c, t - dt); continue; } this.flock.delete(c); const h = this.homes.get(c); if (h && !c.player && !c.follow && !c.yours) c.anchor.copy(h); } }
  private fears(c: Creature, p: Creature) { if (c.flyer || c.yours || c.podId || isHunter(c.form) || c.form === 'whale') return false; return (p.player ? DIET[p.form] : this.diet(p.form))?.[c.form] !== undefined || isHunter(p.form); }
  /** Run for it, each in its own way. */
  bolt(c: Creature, foe: Creature, sec: number) {
    if (c.player || c.flyer) return; const m = c.mind, fresh = m.state !== 'fleeing' && m.state !== 'scattering'; m.rest(); this.be(c, c.form === 'fish' ? 'scattering' : 'fleeing'); m.foe = foe; m.left = sec; m.urge = m.boost = true; m.keen = c.form === 'turtle' || c.form === 'manta' ? 2.6 : 1.7;
    if (c.form === 'crab') { if (fresh) this.say('Crab scuttled for shelter', 'escape', c.pos); if (c.pos.distanceTo(foe.pos) < 2) c.burst.ask(); return; } c.burst.ask();
    if ((c.form === 'octopus' || c.form === 'squid') && m.ink <= 0) { m.ink = 9; this.home.inkCloud(c); c.act = 1; this.say(`${Label(c.form)} inked and fled`, 'escape', c.pos); }
    else if (c.form === 'fish' && fresh) { for (const o of this.home.creatures) if (o.form === 'fish' && o !== c && o.away <= 0 && o.mind.state === 'schooling' && o.pos.distanceTo(c.pos) < 6) this.bolt(o, foe, sec); }
    else if ((c.form === 'turtle' || c.form === 'manta') && fresh) this.say(`${Label(c.form)} banked hard away from the ${LABEL[foe.form]}`, 'escape', c.pos);
  }
  private run(c: Creature, dt: number) {
    const m = c.mind, f = m.foe; m.left -= dt; if (!f || m.left < 0 || f.pos.distanceTo(c.pos) > 26 + f.size) { m.rest(); return; }
    D.copy(c.pos).sub(f.pos); if (D.lengthSq() < 0.01) D.set(1, 0, 0); const banks = c.form === 'turtle' || c.form === 'manta', side = banks && m.t < 1.3 ? (c.id % 2 ? 1.5 : -1.5) : Math.sin(m.t * 3.1 + c.id * 1.7) * 0.45, x = D.x - D.z * side, z = D.z + D.x * side, l = Math.hypot(x, z) + 0.01, far = 8 + c.size * 3;
    const lift = c.form === 'octopus' ? (m.t < 1.4 ? 5 : -3) : c.form === 'turtle' ? 1.2 : clamp(D.y, -1.5, 1.5); m.goal.set(c.pos.x + (x / l) * far, clamp(c.pos.y + lift, -44, -1.2), c.pos.z + (z / l) * far);
    if (c.form !== 'octopus') this.offFloor(m.goal, c); if (m.t > 1.2 && c.form !== 'crab' && c.burst.ready && f.pos.distanceTo(c.pos) < 5 + f.size * 0.5) c.burst.ask();
  }
  /** The bait ball breaks when something with teeth comes through it. */
  private herd(player: Creature | null) {
    const S = this.home.school; if (this.spooked > 0) return;
    for (const c of this.home.creatures) { if (c.flyer || !(c.mind.state === 'hunting' || (c === player && (isHunter(c.form) || c.form === 'dolphin') && (c.burst.active || c.biting > 0 || (isHunter(c.form) && c.speed > c.m.cruise * 1.6))))) continue; if (c.pos.distanceTo(S.centre) < 3.4 + c.size * 0.5) { S.scatter(c.vel); this.spooked = 3.5; this.say(`Baitball split around the ${LABEL[c.form]}`, 'escape', S.centre, false, 'School'); return; } }
  }

  // ------------------------------------------------------------ who gives way to whom
  /** Grown orcas within reach of this one: the nearest, how far, and their combined size. */
  private orcas(c: Creature, far: number) { let near: Creature | null = null, d = far, might = 0; for (const o of this.home.creatures) { if (o.form !== 'orca' || o.isCalf || o.away > 0) continue; const q = o.pos.distanceTo(c.pos); if (q > far) continue; might += o.size; if (q < d) { d = q; near = o; } } return near ? { near, d, might } : null; }
  /** A shark adds up what it is facing. One orca is twice its size and never far from the next, so it keeps its distance, drops a hunt and runs when pressed. */
  private respect(c: Creature) {
    const m = c.mind; if (c.follow || c.air || m.state === 'counter-attacking' && m.foe?.form !== 'orca') return; const o = this.orcas(c, 36); if (!o || o.might < c.size * 1.4) return;
    const after = m.state === 'hunting' || m.state === 'stalking', pressed = (this.pod.active && this.pod.foe === c) || this.ring.prey === c || (o.near.player && (o.near.burst.active || o.near.biting > 0)), room = pressed ? 34 : after ? 24 : 15; if (o.d > room) return;
    if (m.state === 'fleeing' && m.foe?.form === 'orca') { m.foe = o.near; m.left = Math.max(m.left, 2.6); m.boost = pressed || o.d < 9; if (pressed && o.d < 7 && c.burst.ready) c.burst.ask(); return; }
    if (after) { this.count(false, c.pos); this.say('Shark dropped its hunt as the orcas closed in', 'escape', c.pos, false, 'Pod'); } else this.say(pressed ? 'Shark turned and ran from the orca pod' : 'Shark giving the orcas a wide berth', 'escape', c.pos, false, 'Pod');
    m.rest(); this.be(c, 'fleeing'); m.foe = o.near; m.left = 5; m.urge = true; m.boost = pressed || o.d < 9; m.pace = 1.3; m.keen = 1.8; m.hunger = Math.max(m.hunger, 14 + this.rnd() * 10); if (pressed) c.burst.ask();
  }
  /** Too near the calf, or in among the family, for too long: the pod turns to face it. */
  private trespass(dt: number, player: Creature | null) {
    this.truce -= dt; if (this.pod.active) return; const pod = this.home.creatures.filter((c) => c.podId && !c.player && c.away <= 0), calf = pod.find((c) => c.isCalf); if (pod.filter((c) => !c.isCalf).length < 2) return;
    const rude = player && !player.podId && !player.air && (player.form === 'shark' || player.form === 'giant-squid' || (player.form === 'custom' && CUSTOM.predator && !CUSTOM.flies)), inside = rude && pod.some((c) => c.pos.distanceTo(player.pos) < (c.isCalf ? 10 : 6) + c.size * 0.4);
    this.crowd = clamp(this.crowd + (inside ? dt : -dt), 0, 3); if (rude && this.crowd > 1.5) { this.pod.rally(calf ?? pod[0], player!, true); return; }
    if (this.truce > 0 || !calf) return; for (const s of this.home.creatures) if (s.form === 'shark' && !s.player && !s.follow && s.away <= 0 && s.pos.distanceTo(calf.pos) < 14) { this.pod.rally(calf, s, true); return; }
  }

  // ------------------------------------------------------------ striking
  /** Mouth to the nearest point of the other body, allowing for both of their sizes. */
  touches(a: Creature, v: Creature, extra: number) { a.mouth(M); v.forward(W); const half = v.size * 0.38, t = clamp(Q.copy(M).sub(v.pos).dot(W), -half, half); Q.copy(v.pos).addScaledVector(W, t); return M.distanceTo(Q) < v.m.radius * v.scale + a.m.radius * a.scale * 0.8 + 0.25 + extra; }
  private canStrike(a: Creature, v: Creature) { if (v === a || v.away > 0 || v.air || v.flyer || (a.podId && a.podId === v.podId)) return false; return isHunter(a.form) || !!RAMS[a.form]?.includes(v.form); }
  /** While the player bites or dashes, whatever they run into is struck, once each. */
  private strikeFrom(a: Creature, dt: number) {
    a.biting = Math.max(0, a.biting - dt); a.carry = a.burst.active ? 0.4 : Math.max(0, a.carry - dt); const biting = a.biting > 0; if (!biting && !(a.carry > 0 && (isHunter(a.form) || RAMS[a.form]))) { if (this.hit.size) this.hit.clear(); this.ballHit = false; return; } if (a.air) return; if (!biting && isHunter(a.form)) a.lean(this.aim(a));
    for (const v of this.home.creatures) if (!this.hit.has(v) && this.canStrike(a, v) && this.touches(a, v, biting ? 0.55 : 0.2)) { this.hit.add(v); this.land(a, v, a.carry > 0 ? 1.25 : 1); }
    const most = MOUTHFUL[a.form] ?? 0, gape = 0.5 + a.size * 0.12 + (biting ? 0.45 : 0); if (!this.ballHit && this.home.school.within(a.mouth(M), gape) > 0) {
      this.ballHit = true; const n = most ? this.home.school.eat(M, gape + 0.3, most) : 0; this.home.school.scatter(a.vel); a.bite = 1; this.home.impact(M, a.forward(D), 1, true); if (n) this.feast(a, n === 1 ? 'a mackerel' : `${n} mackerel`, M, 0.3, n); else this.say('You hit the bait ball', 'strike', null, false, 'School'); }
  }
  /** Turn a bite toward whatever is worth biting just ahead. */
  aim(a: Creature) {
    let best: Creature | null = null, bs = 0.35; for (const v of this.home.creatures) { if (!this.canStrike(a, v)) continue; const d = v.pos.distanceTo(a.pos), far = 5 + a.size * 1.2 + v.size * 0.5; if (d > far) continue; const s = a.facing(v.pos) * (1.3 - d / far) * (this.bites(a, v) ? 1.25 : 1); if (s > bs) { bs = s; best = v; } }
    return best;
  }
  private land(a: Creature, v: Creature, power: number) {
    const dir = a.vel.lengthSq() > 0.5 ? D.copy(a.vel).normalize().clone() : a.forward(D).clone(), k = clamp(Math.sqrt(a.size / v.size), 0.35, 2), need = this.bites(a, v); this.strikes++; if (need) v.vigor = Math.max(0, v.vigor - (1.02 * this.edge.might(a)) / need); const caught = need > 0 && v.vigor <= 0.05;
    v.jolt.addScaledVector(dir, 6.5 * k * power); v.stun = 0.35; a.bite = 1; this.home.impact(a.mouth(M), dir, clamp(v.size * 0.4, 0.4, 2.2), caught); this.on.struck(v, caught); this.guard.struck(v, a);
    if (caught) { const name = v.isCalf ? 'a calf' : this.aName(v); this.take(v, true); this.feast(a, name, v.pos, v.size, 1); return; } this.react(v, a);
  }
  /** Bites the player needs to finish this one, or 0 if it is not food. */
  bites(a: Creature, v: Creature) { if (v.podId) return 0; if (a.form === 'custom') return CUSTOM.predator && v.form !== 'whale' && v.size < a.size * 1.05 ? Math.max(1, Math.round((v.size / a.size) * 2)) : 0; return BITES[a.form]?.[v.form] ?? 0; }
  /** Fed: strength comes back at once, and the next dash with it. */
  private feast(a: Creature, what: string, at: Vector3, size: number, n: number) { this.eaten += n; a.vigor = Math.min(1, a.vigor + 0.22 + Math.min(0.4, size * 0.25)); a.burst.wait = 0; a.bite = 1; this.say(`You caught and ate ${what}`, 'strike', null, false, 'Feed'); this.on.ate(at, size, n); this.onHunt(true); }
  /** Is anything set on driving this one off? */
  embattled(c: Creature) { return (this.pod.active && this.pod.foe === c) || this.home.creatures.some((k) => k.mind.foe === c && k.mind.roused); }
  private react(v: Creature, foe: Creature) {
    if (v.podId && v.form === 'orca') { this.pod.rally(v, foe); return; } const stand = (sec: number, text: string) => { const m = v.mind; m.rest(); this.be(v, 'defending'); m.foe = foe; m.left = sec; m.wound = 0.5; this.say(text, 'defense', null); };
    if (v.form === 'shark' && foe.form === 'orca') { this.bolt(v, foe, 8); this.say('Shark fled from the orca', 'escape', null, false, 'Pod'); } else if (v.form === 'shark') stand(9, 'Shark turning to fight back'); else if (v.form === 'giant-squid') { this.home.inkCloud(v); v.act = 1; stand(12, 'Giant squid lashing back'); } else if (v.form === 'whale') stand(6, 'Humpback swinging its flukes'); else if (v.form === 'dolphin' && isHunter(foe.form)) stand(6, 'Dolphin ramming back'); else { this.bolt(v, foe, 6); if (!this.event || this.event.age > 0.01) this.say(`${Label(v.form)} fleeing`, 'escape', null); }
  }
  private retaliate(c: Creature, dt: number) {
    const m = c.mind, f = m.foe; m.left -= dt; if (!f || m.left < 0 || f.away > 0 || f.pos.distanceTo(c.pos) > 48) { m.rest(); m.hunger = Math.max(m.hunger, 20); return; }
    if (m.state === 'defending') { this.flank(c, f, c.id * 1.9 + m.t * 0.5, 5 + c.size * 0.6); if (m.wound <= 0) this.be(c, 'counter-attacking'); } else this.charge(c, f, dt); this.solid(c, f);
  }

  // ------------------------------------------------------------ fighting, shared with the pod
  setState(c: Creature, s: AIState) { this.be(c, s); }
  /** Hold a place around the foe, always facing in or circling. */
  flank(c: Creature, f: { pos: Vector3 }, an: number, r: number) { const m = c.mind; m.urge = true; m.goal.set(f.pos.x + Math.cos(an) * r, clamp(f.pos.y + Math.sin(an * 1.7) * 1.4, -44, -1.6), f.pos.z + Math.sin(an) * r); this.offFloor(m.goal, c); const d = m.goal.distanceTo(c.pos); m.boost = d > 9; m.pace = clamp(0.9 + d * 0.08, 0.9, 1.9); m.keen = 2; }
  /** Two bodies in a fight never share the same water: the bigger one gives way least. */
  solid(c: Creature, f: Creature) {
    c.forward(W); const half = c.size * 0.36, t = clamp(Q.copy(f.pos).sub(c.pos).dot(W), -half, half); Q.copy(c.pos).addScaledVector(W, t); const gap = D.copy(f.pos).sub(Q), d = gap.length(), min = c.m.radius * c.scale + f.m.radius * f.scale + 0.35; if (d >= min) return;
    if (d < 0.05) gap.set(0, 1, 0); else gap.multiplyScalar(1 / d); const k = (min - d) * 0.22, w = c.size / (c.size + f.size); f.pos.addScaledVector(gap, k * w); c.pos.addScaledVector(gap, -k * (1 - w) * 1.6);
  }
  /** Straight at them, at full speed. @returns true on contact. */
  charge(c: Creature, f: Creature, dt: number) {
    const m = c.mind, d = f.pos.distanceTo(c.pos); if (this.guard.coil(c, f, dt)) { m.urge = true; m.boost = false; m.pace = 0.12; m.keen = 3.2; m.goal.copy(f.pos); m.t = 0; c.speed *= Math.exp(-3.2 * dt); c.bite = Math.max(c.bite, 0.55); return false; } m.urge = m.boost = true; m.pace = 1.1; m.keen = 2.6; m.goal.copy(f.pos).addScaledVector(f.vel, clamp(d / 22, 0, 0.5));
    if (d < 9 + c.size && c.burst.ready && c.facing(f.pos) > 0.8) c.burst.ask(); if (d < 7 + c.size && c.facing(f.pos) > 0.3) c.pos.addScaledVector(D.copy(f.pos).sub(c.pos).multiplyScalar(1 / Math.max(d, 0.1)), 2.6 * dt); // the last few metres are sure
    c.bite = Math.max(c.bite, d < 5 + c.size * 0.6 ? 0.8 : 0); if (m.wound > 0 || f.air || !this.touches(c, f, 0.35)) { if (m.t > 5) { this.be(c, 'defending'); m.wound = 0.7; } return false; }
    if (this.guard.spared(c, f)) { m.wound = 1.8; this.be(c, 'defending'); return false; } const dir = c.vel.lengthSq() > 1 ? D.copy(c.vel).normalize().clone() : D.copy(f.pos).sub(c.pos).normalize().clone(); f.jolt.addScaledVector(dir, 9 * clamp(Math.sqrt(c.size / f.size), 0.5, 1.7)); f.jolt.y += 1.2; f.stun = Math.max(f.stun, 0.42); c.jolt.addScaledVector(dir, -7); c.jolt.y += 1.6; c.speed *= 0.35; c.bite = 1; m.wound = 1.7 + this.rnd() * 0.8; this.be(c, 'defending'); this.home.impact(f.pos, dir, clamp(f.size * 0.45, 0.5, 2.4), false); this.on.impact(f.pos, c.size);
    if (f.player) { this.hits++; const cost = (HURT[c.form] ?? 0.12) * this.edge.tough(c); f.vigor = Math.max(0, f.vigor - cost); f.burst.wait = Math.max(f.burst.wait, 0.9); const routed = f.vigor <= 0.02; if (routed) { f.stun = 1; f.vigor = 0.35; this.standDown(f); } this.on.hurt(c, cost, routed); this.guard.downed(c, routed); } else { this.guard.struck(f, c); this.bolt(f, c, 6); }
    return true;
  }
  /** Beaten: everyone who was angry has made their point. */
  private standDown(f: Creature) { this.pod.stop('Driven off. The pod closes round its calf'); for (const c of this.home.creatures) if (c.mind.foe === f) c.mind.rest(); }
  private offFloor(g: Vector3, c: Creature) { g.y = Math.max(g.y, this.home.ter.height(g.x, g.z) + c.m.clear * c.scale + 0.4); if (!c.flyer) g.y = Math.min(g.y, -1.3); }
}
