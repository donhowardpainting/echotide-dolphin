import { Vector3 } from 'three';
import { clamp, wrapPi } from '../core/math';
import { still } from '../core/motion';
import type { Creature } from '../creatures/Creature';
import type { Ecosystem } from '../creatures/Ecosystem';
import type { Beast } from '../eras/Beast';
import type { EraWorld } from '../eras/EraWorld';
import type { Game } from '../game/Game';
import { SPARK, SPRAY, type Particles, type Rings } from '../worlds/Effects';
import { learnedAI, MAX_KEY } from './LearnedAIController';
import { castRays, emptyInput, type Soundings } from './ObservationBuilder';
import type { AIAlly, AISteerOutput, NextScenario, Vec3Like } from './types';

/**
 * What keeps it fair. The policies were judged by their evaluations: birds and raptors never miss, crabs seldom live, and nobody catches a
 * squid. So they only lean on the steering, and the game keeps deciding who is caught.
 */
export const BALANCE = {
  /** Share of the steering a policy has, fully in hand; the scripts, the seabed and the surface keep the rest. */ say: { raptor_dive: 0.35, raptor_pack: 0.3, shark_hunt: 0.35, sea_lion_hunt: 0.35, reef_stealth: 0.3 } as Record<NextScenario, number>,
  /** Seabirds diving at once, and times their usual 70% odds of a fish. */ divers: 1, snatch: 0.8,
  /** Pteranodon: odds of a fish, and seconds between one fishing trip and the next, at the least and the most. */ fishing: 0.6, trips: [25, 45] as const,
  /** Raptors that may press an attack at once, seconds each stands back after a bite, and the start the prey is given. */ attackers: 3, regroup: 2.4, head: 1.2,
  /** Times a shark's taste for squid, and the least skill a shark is given. */ squid: 0.35, sharkSkill: 0.55,
  /** Skill given to octopus and crab: with more of it they stop hiding. */ shySkill: 0.3,
  /** Octopuses hunting crabs at once, seconds a crab that got away is left alone, and times the odds against something hidden. */ crabbers: 1, reprieve: 25, hidden: 0.3,
  /** Longest an octopus or crab stays hidden, and how long it then has to be up and about. */ hide: 7, air: 5,
  /** A policy lets go of any hunter this near a small player, metres. */ berth: 14,
  /** Times the peace after an attack in Survival, for the smallest bodies. */ respite: { crab: 2.2, fish: 1.6, sardine: 1.6, octopus: 1.5 } as Partial<Record<string, number>>,
  /** A sea lion's breath: seconds, the share at which it turns for the surface, and how near counts as there. */ breath: 80, rise: 0.25, surface: 0.55,
} as const;

interface Charge { c: Creature; scene: NextScenario; target: Vec3Like | null; threat: Creature | null; danger: number }
interface Trip { b: Beast; fish: Beast; phase: 'circle' | 'dive' | 'rise'; t: number; got: boolean }
type Body = { pos: Vector3; vel: Vector3; yaw: number };
interface Air { fx: Particles; rings: Rings }

const I = emptyInput(), A: AISteerOutput = { turn: 0, pitch: 0, throttle: 0, special: 0 }, UP = new Vector3(0, 1, 0), F = new Vector3(), OWN: [number, number] = [0, 0];
const a1: AIAlly = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, a2: AIAlly = { ...a1 }, mid: Vec3Like = { x: 0, y: 0, z: 0 };
const pace = (stamina: number) => 0.625 + 0.375 * (stamina > 0.2 ? A.throttle : Math.min(0.7, A.throttle));
const busy = (c: Creature) => c.mind.state === 'hunting' || c.mind.state === 'stalking';
const EATS_REEF: ReadonlySet<string> = new Set(['shark', 'dolphin']);
const one = () => 1;

/** The five newer policies: who they are for, what those animals are told, and what is made of the answers. Everything it lends the food webs it takes back. */
export class NextCreatures {
  private charges: Charge[] = []; private readonly mine = new Set<Creature>(); private readonly pack: Beast[] = []; private now = 0; private lent: 'ocean' | 'cretaceous' | null = null; private readonly sea: Soundings;
  /** Under the feet of whoever is being described, so that a hillside is not read as a wall. */ private foot = 0; private readonly plain: Soundings = { ground: (x, z) => this.g.eras.peek('cretaceous')!.ground(x, z) - this.foot, surf: () => -1e3 };
  private readonly breath = new Map<Creature, number>(); private readonly rising = new Set<Creature>(); private readonly spared = new Map<Creature, number>(); /** Since when each has been hidden, and until when it may not hide again. */ private readonly hid = new Map<Creature, number>(); private readonly out = new Map<Creature, number>(); private readonly goals = new Map<Creature, { x: number; y: number; z: number; until: number }>();
  private readonly rest = new Float32Array(MAX_KEY); private trip: Trip | null = null; private nextTrip = 6; private readonly told = new Map<string, number>(); private trail: { c: Body; t: number; tick: number; air: Air } | null = null; private moments: string[] = [];

  constructor(private readonly g: Game) { const R = g.reef; this.sea = { ground: (x, z) => R.groundAt(x, z), surf: (x, z) => R.ter.surf(x, z, R.t) }; }

  /** Put everything back as the scripts had it. */
  release() {
    if (!this.lent) return; this.lent = null; this.charges = []; this.mine.clear(); this.pack.length = 0; const E = this.g.reef.eco, L = this.g.eras.peek('cretaceous')?.eco; E.guests = {}; E.taste = E.fair = one; E.onCatch = () => {}; if (L) { L.lead = null; L.waits = () => false; } this.g.survival.hooks.respite = one;
    for (const c of [...this.hid.keys()]) this.reveal(c); for (const c of this.rising) c.mind.rest(); for (const c of this.g.reef.creatures) if (c.form === 'sea-lion' && busy(c)) c.mind.rest(); this.rising.clear(); this.breath.clear(); this.spared.clear(); this.out.clear(); this.goals.clear(); this.trip = null; this.trail = null;
  }
  private lend(w: 'ocean' | 'cretaceous') {
    if (this.lent === w) return; this.release(); this.lent = w; this.g.survival.hooks.respite = () => BALANCE.respite[this.g.form] ?? 1;
    if (w === 'ocean') { const E = this.g.reef.eco; E.taste = (by, prey) => this.taste(by, prey); E.fair = (by) => this.fair(by); E.onCatch = (by) => this.caught(by); }
    else { const L = this.g.eras.world('cretaceous').eco; L.lead = (b, dt) => this.fish(b, dt); L.waits = (b, v) => this.waits(b, v); this.nextTrip = 6; }
  }
  /** Spoken for this tick, so that the older policies leave it alone. */
  claims(c: Creature) { return this.mine.has(c); }
  private free(c: Creature) { return !c.player && !c.yours && !c.follow && c.away <= 0 && !c.air && !c.sub && c.stun <= 0 && c.sit <= 0; }
  /** A small player is near enough for a sharper hunter to be bad news: the scripts have it, and the older policies are kept off it too. */
  private crowds(c: Creature) { const me = this.g.body; return me.size < 1.5 && !me.flyer && me.pos.distanceTo(c.pos) < BALANCE.berth + c.size; }

  // ------------------------------------------------------------ rules lent to the food web
  private taste(by: Creature, prey: Creature | null) {
    const all = this.g.reef.creatures, others = (n: number) => all.filter((o) => o !== by && o.form === by.form && busy(o)).length >= n; if (by.form === 'bird') return learnedAI.ready('raptor_dive') && others(BALANCE.divers) ? 0 : 1;
    if (by.form === 'shark' && prey?.form === 'squid' && learnedAI.ready('shark_hunt')) return BALANCE.squid;
    if (prey && (prey.form === 'crab' || prey.form === 'octopus') && learnedAI.ready('reef_stealth')) { if (by.form === 'octopus' && others(BALANCE.crabbers)) return 0; if ((this.spared.get(prey) ?? 0) > this.now) return 0; return prey.stealth ? 0.1 : 1; } return 1;
  }
  private fair(by: Creature) { const v = by.mind.prey; return (by.form === 'bird' && learnedAI.ready('raptor_dive') ? BALANCE.snatch : 1) * (v?.stealth && learnedAI.ready('reef_stealth') ? BALANCE.hidden : 1); }
  /** A raptor that has just bitten, one too many, and all of them for the first moments of a chase. */
  private waits(b: Beast, v: Beast) {
    if (!learnedAI.ready('raptor_pack') || b.species !== 'velociraptor') return false; if (b.wits.t < BALANCE.head || this.rest[b.id] > 0) return true; const d = b.pos.distanceToSquared(v.pos); let ahead = 0;
    for (const o of this.g.eras.peek('cretaceous')!.beasts) if (o !== b && !o.player && o.species === b.species && o.away <= 0 && o.wits.prey === v && o.wits.state === 'hunting' && this.rest[o.id] <= 0) { const q = o.pos.distanceToSquared(v.pos); if (q < d || (q === d && o.id < b.id)) ahead++; } return ahead >= BALANCE.attackers;
  }

  // ------------------------------------------------------------ telling
  gather() {
    const w = this.g.dir.world === 'cretaceous' ? 'cretaceous' : 'ocean'; this.lend(w); this.charges = []; this.mine.clear(); this.pack.length = 0; I.own = null; if (w === 'cretaceous') this.gatherLand(this.g.eras.world(w)); else this.gatherSea();
  }
  private gatherSea() {
    const g = this.g, R = g.reef, me = g.body.pos, ball = R.school.centre, seen = R.creatures, near = (f: string, r: number) => seen.some((c) => c.form === f && !c.player && c.away <= 0 && c.pos.distanceTo(me) < r);
    // Fetched when somebody who could use it is about, and not before.
    if (seen.some((c) => c.form === 'bird' && busy(c))) learnedAI.want('raptor_dive'); if (seen.some((c) => c.form === 'shark' && busy(c))) learnedAI.want('shark_hunt'); if (near('sea-lion', 120)) learnedAI.want('sea_lion_hunt'); if (near('octopus', 40) || near('crab', 40)) learnedAI.want('reef_stealth');
    const lions = learnedAI.ready('sea_lion_hunt'), reef = learnedAI.ready('reef_stealth'), rest: Charge[] = []; if (lions) R.eco.guests = { 'sea-lion': { ball: 2, sardine: 2.4, fish: 2.2, squid: 0.5 } }; else if (R.eco.guests['sea-lion']) { R.eco.guests = {}; for (const c of seen) if (c.form === 'sea-lion' && busy(c)) c.mind.rest(); }
    for (const c of seen) {
      if (busy(c) && (c.form === 'bird' || c.form === 'shark' || c.form === 'sea-lion') && this.crowds(c)) { this.mine.add(c); continue; }
      if (c.form === 'crab' && (c.away > 0 || c.mind.state === 'fleeing')) this.spared.set(c, this.now + BALANCE.reprieve); if (!this.free(c)) continue; const m = c.mind, q = m.ball ? ball : m.prey && !m.prey.player ? m.prey.pos : null, kind = m.ball ? 'ball' : m.prey?.form;
      if (c.form === 'bird') { if (busy(c) && q && learnedAI.ready('raptor_dive')) this.charge(c, 'raptor_dive', { x: q.x, y: m.state === 'hunting' ? -0.5 : -3, z: q.z }, null); else if (this.trail?.c === c && learnedAI.ready('raptor_dive')) { c.forward(F); this.charge(c, 'raptor_dive', { x: c.pos.x + F.x * 40, y: 18, z: c.pos.z + F.z * 40 }, null); } }
      else if (c.form === 'shark') { /* squid and the rest are beyond this policy; the older one has them */ if (busy(c) && q && (kind === 'ball' || kind === 'fish' || kind === 'turtle') && learnedAI.ready('shark_hunt')) this.charge(c, 'shark_hunt', q, null); }
      else if (c.form === 'sea-lion') { if (lions && (this.rising.has(c) || (busy(c) && kind !== 'squid')) && !this.crowds(c)) this.charge(c, 'sea_lion_hunt', q ?? this.closest(c, 'sardine', 60)?.pos ?? ball, this.closest(c, 'shark', 60)); }
      else if (reef && (c.form === 'octopus' || c.form === 'crab')) {
        const T = this.menace(c), d = T ? T.pos.distanceTo(c.pos) : 99; if (c.form === 'crab') { if (c.paddling || (d > 20 && c.pos.distanceTo(me) > 25)) continue; rest.push({ c, scene: 'reef_stealth', target: this.scrap(c), threat: T, danger: d }); } else if (busy(c) || d < 16) rest.push({ c, scene: 'reef_stealth', target: q ?? this.closest(c, 'crab', 60)?.pos ?? null, threat: T, danger: d });
      }
    }
    // The reef has more of them than a batch does: hunters first, then whoever is in most danger, then whoever is nearest to the lens.
    const rank = (k: Charge) => (busy(k.c) ? -100 : 0) + k.danger + k.c.pos.distanceTo(me) * 0.2; rest.sort((x, y) => rank(x) - rank(y)); for (const k of rest.slice(0, 10)) this.charge(k.c, k.scene, k.target, k.threat, k.danger);
    for (const k of this.charges) this.tellSea(k);
  }
  private charge(c: Creature, scene: NextScenario, target: Vec3Like | null, threat: Creature | null, danger = 99) { if (c.id >= MAX_KEY) return; this.charges.push({ c, scene, target, threat, danger }); this.mine.add(c); }
  private closest(c: Creature, form: string, far: number) { let best: Creature | null = null; for (const o of this.g.reef.creatures) if (o !== c && o.form === form && o.away <= 0) { const d = o.pos.distanceTo(c.pos); if (d < far) { far = d; best = o; } } return best; }
  /** The nearest animal that would eat this one, whoever is being it. */
  private menace(c: Creature) { let best: Creature | null = null, far = 60; for (const o of this.g.reef.creatures) if (o !== c && o.away <= 0 && (EATS_REEF.has(o.form) || (c.form === 'crab' && o.form === 'octopus' && (o.player || busy(o))))) { const d = o.pos.distanceTo(c.pos); if (d < far) { far = d; best = o; } } return best; }
  /** What a crab is walking to: something small on the sand, a few steps off and never far from home. */
  private scrap(c: Creature) {
    const was = this.goals.get(c); if (was && was.until > this.now && Math.hypot(was.x - c.pos.x, was.z - c.pos.z) > 0.35) return was; const a = Math.random() * 6.283, r = Math.max(1, c.orbit) * Math.sqrt(Math.random()), x = c.anchor.x + Math.cos(a) * r, z = c.anchor.z + Math.sin(a) * r, q = { x, y: this.g.reef.groundAt(x, z) + 0.034, z, until: this.now + 15 }; this.goals.set(c, q); return q;
  }
  /** 0..1: tucked in beside coral or rock. */
  private cover(c: Creature) { let k = 0; for (const d of this.g.reef.env.flora.near(c.pos.x, c.pos.z) ?? []) k = Math.max(k, 1 - (Math.hypot(c.pos.x - d.x, c.pos.z - d.z) - d.r - c.m.radius) / 1.2); return clamp(k, 0, 1); }

  private tellSea({ c, scene, target, threat }: Charge) {
    const reef = scene === 'reef_stealth', S = learnedAI.skill; I.x = c.pos.x; I.y = c.pos.y; I.z = c.pos.z; I.vx = c.vel.x; I.vy = c.vel.y; I.vz = c.vel.z; I.yaw = c.form === 'crab' ? c.course : c.yaw; I.maxSpeed = c.m.boost; I.stamina = c.vigor; I.role = c.form === 'crab' ? -1 : 1; I.skill = scene === 'shark_hunt' ? Math.max(S, BALANCE.sharkSkill) : reef ? Math.min(S, BALANCE.shySkill) : S; I.target = target; I.threat = threat?.pos ?? null; I.own = null;
    if (scene === 'shark_hunt') { I.ally1 = I.ally2 = I.centroid = null; } else this.kin(c, this.g.reef.creatures.filter((o) => o.form === c.form && o.away <= 0));
    if (reef) { OWN[0] = c.form === 'crab' ? c.buried : c.hush; OWN[1] = this.cover(c); I.own = OWN; } else if (scene === 'sea_lion_hunt') { OWN[0] = this.breath.get(c) ?? 1; OWN[1] = 0; I.own = OWN; } castRays(I, this.sea, c.flyer); learnedAI.observe(scene, c.id, I);
  }
  /** Its two nearest companions, and the middle of them all. */
  private kin(c: Body, all: readonly Body[], flat = false) {
    let b1: Body | null = null, b2: Body | null = null, d1 = 3600, d2 = 3600, n = 0; mid.x = mid.y = mid.z = 0; for (const o of all) { if (o === c) continue; const q = o.pos.distanceToSquared(c.pos); if (q > 3600) continue; n++; mid.x += o.pos.x; mid.y += o.pos.y; mid.z += o.pos.z; if (q < d1) { b2 = b1; d2 = d1; b1 = o; d1 = q; } else if (q < d2) { b2 = o; d2 = q; } }
    const put = (o: Body | null, a: AIAlly) => { if (!o) return null; a.x = o.pos.x; a.y = flat ? I.y : o.pos.y; a.z = o.pos.z; a.vx = o.vel.x; a.vy = flat ? 0 : o.vel.y; a.vz = o.vel.z; return a; }; I.ally1 = put(b1, a1); I.ally2 = put(b2, a2); if (n) { mid.x /= n; mid.y /= n; mid.z /= n; } I.centroid = n ? mid : null;
  }

  private gatherLand(e: EraWorld) {
    const raptors = e.beasts.filter((b) => b.species === 'velociraptor' && b.away <= 0), hunting = raptors.filter((b) => !b.player && b.stun <= 0 && b.wits.prey?.species === 'hadrosaur' && (b.wits.state === 'hunting' || b.wits.state === 'stalking')), wings = e.beasts.filter((b) => b.species === 'pteranodon' && b.away <= 0);
    if (hunting.length && learnedAI.want('raptor_pack')) for (const b of hunting) {
      const v = b.wits.prey!; let T: Beast | null = null, far = 60; for (const o of e.beasts) if (o.species === 'trex' && o.away <= 0) { const d = o.pos.distanceTo(b.pos); if (d < far) { far = d; T = o; } }
      this.foot = e.ground(b.pos.x, b.pos.z); this.beast(b, b.pos.y - this.foot, { x: v.pos.x, y: v.pos.y - e.ground(v.pos.x, v.pos.z), z: v.pos.z }, T && { x: T.pos.x, y: T.pos.y - e.ground(T.pos.x, T.pos.z), z: T.pos.z }); I.vy = 0; this.kin(b, raptors, true); castRays(I, this.plain, true); if (learnedAI.observe('raptor_pack', b.id, I)) this.pack.push(b);
    }
    const t = this.trip; if (!wings.length || !learnedAI.want('raptor_dive') || !t) return; const b = t.b, p = t.fish.pos; b.forward(F); this.beast(b, b.pos.y, t.phase === 'rise' ? { x: b.pos.x + F.x * 40, y: 18, z: b.pos.z + F.z * 40 } : { x: p.x, y: t.phase === 'dive' ? -0.5 : -3, z: p.z }, null); this.kin(b, wings); castRays(I, e, true); learnedAI.observe('raptor_dive', b.id, I);
  }
  private beast(b: Beast, y: number, target: Vec3Like, threat: Vec3Like | null) { I.x = b.pos.x; I.y = y; I.z = b.pos.z; I.vx = b.vel.x; I.vy = b.vel.y; I.vz = b.vel.z; I.yaw = b.yaw; I.maxSpeed = b.m.run; I.stamina = b.vigor; I.skill = learnedAI.skill; I.role = 1; I.own = null; I.target = target; I.threat = threat; }

  // ------------------------------------------------------------ doing
  step(dt: number) {
    this.now += dt; for (let i = 0; i < MAX_KEY; i++) if (this.rest[i] > 0) this.rest[i] -= dt; this.glitter(dt);
    if (this.lent === 'cretaceous') { this.stepLand(dt); return; } if (this.lent !== 'ocean') return; this.breathe(dt); for (const c of [...this.hid.keys()]) this.hold(c); for (const k of this.charges) if (this.free(k.c)) { if (k.scene === 'reef_stealth') this.reef(k, dt); else this.swim(k, dt); }
  }
  private lean(c: Creature, w: number, dt: number) {
    const p = c.pos; let climb = A.pitch; if (c.flyer) { if (climb < 0 && p.y - this.sea.surf(p.x, p.z) < 1.2) climb = 0; } else { if (climb > 0 && this.sea.surf(p.x, p.z) - p.y < (this.rising.has(c) ? 0.3 : 1.5 + c.size * 0.3)) climb = 0; if (climb < 0 && p.y - this.sea.ground(p.x, p.z) < c.m.clear * c.scale + 1.5) climb = 0; }
    c.yaw = wrapPi(c.yaw + A.turn * c.m.turn * w * dt); if (climb * c.pitch < 0 || Math.abs(c.pitch) < 0.7) c.pitch += climb * c.m.pitch * w * dt; c.speed += (pace(c.vigor) * c.m.boost - c.speed) * (1 - Math.exp(-1.5 * dt)) * w;
  }
  /** Birds, sharks and sea lions: a nudge to the wheel and the throttle. Whether anything is caught is for the food web to say. */
  private swim({ c, scene, target, threat }: Charge, dt: number) {
    if (this.crowds(c) || c.mind.prey?.player) return; if (!busy(c) && !this.rising.has(c) && this.trail?.c !== c) return;
    if (scene === 'sea_lion_hunt' && threat && threat.pos.distanceTo(c.pos) < 9 + threat.size * 0.5 && busy(c)) { const E = this.g.reef.eco; E.count(false, c.pos); c.mind.hunger = 20; E.bolt(c, threat, 4); return; }
    const w = learnedAI.steer(scene, c.id, A) * BALANCE.say[scene]; if (w <= 0) return; this.lean(c, w, dt);
    if (scene !== 'raptor_dive' && c.mind.state === 'hunting' && A.special > 0.5 && c.vigor > 0.2 && this.rest[c.id] <= 0 && c.burst.ready && target && Math.hypot(target.x - c.pos.x, target.z - c.pos.z) < 12 + c.size && c.facing(target as Vector3) > 0.6) { this.rest[c.id] = 3; c.burst.ask(); }
  }

  /** The game keeps a diver's breath and nobody else's, so a sea lion's is kept here. It is never let drown. */
  private breathe(dt: number) {
    if (!learnedAI.ready('sea_lion_hunt')) { if (this.rising.size) { for (const c of this.rising) c.mind.rest(); this.rising.clear(); } return; }
    for (const c of this.g.reef.creatures) {
      if (c.form !== 'sea-lion' || c.player || c.away > 0) { this.rising.delete(c); continue; } const m = c.mind, was = this.breath.get(c) ?? 0.5 + 0.1 * (c.id % 5), up = c.air || c.ashore || !!c.deck || !!c.cling || this.sea.surf(c.pos.x, c.pos.z) - c.pos.y < BALANCE.surface; this.breath.set(c, up ? 1 : Math.max(0.05, was - (dt / BALANCE.breath) * (1 + 0.8 * c.boostK)));
      if (up) { if (this.rising.delete(c)) { m.rest(); this.sigh(c); } continue; } if (was > BALANCE.rise && !this.rising.has(c)) continue; if (m.state === 'fleeing' || c.follow || c.yours) { this.rising.delete(c); continue; }
      if (busy(c)) { this.g.reef.eco.count(false, c.pos); m.rest(); m.hunger = Math.max(m.hunger, 8); } this.rising.add(c); c.forward(F); m.urge = true; m.left = 0.5; m.pace = 1.3; m.keen = 1.5; m.boost = was < 0.12; m.goal.set(c.pos.x + F.x * 7, -0.05, c.pos.z + F.z * 7);
    }
  }

  /** Octopus and crab. While something is close behind them the old ways out, ink, jets and a dash for shelter, are the only ones. */
  private reef({ c, target, threat }: Charge, dt: number) {
    const m = c.mind, E = this.g.reef.eco, crab = c.form === 'crab', d = threat ? threat.pos.distanceTo(c.pos) : 99, hidden = c.stealth; if (m.state === 'fleeing' || m.state === 'scattering') { this.reveal(c); return; }
    const chased = !!threat && (threat.player ? threat.burst.active || threat.biting > 0 || threat.speed > threat.m.cruise * 1.3 : threat.mind.prey === c || threat.mind.state === 'hunting');
    if (threat && chased && !hidden && d < (crab ? 2.2 : 3.5) + threat.size * 0.3) { this.reveal(c); E.bolt(c, threat, 3); return; }
    const w = learnedAI.steer('reef_stealth', c.id, A); if (w <= 0) return; const wary = d < (crab ? 5 : 8) + (threat?.size ?? 0) * 0.4;
    if (this.hid.has(c)) return; if (wary && w > 0.6 && (this.out.get(c) ?? 0) <= this.now && (A.throttle <= -0.5 || this.cover(c) > 0.35 || d < ((crab ? 5 : 8) + (threat?.size ?? 0) * 0.4) * 0.6)) { if (busy(c)) { E.count(false, c.pos); m.rest(); m.hunger = Math.max(m.hunger, 14); } c.hiding = true; this.hid.set(c, this.now); return; }
    const say = w * BALANCE.say.reef_stealth; if (!crab) { if (busy(c) && target) this.lean(c, say, dt); return; }
    if (m.urge || !c.grounded || c.speed < 0.02) return; const yaw = c.course + A.turn * 2.5, v = pace(c.vigor) * c.m.cruise * 1.2, k = (1 - Math.exp(-8 * dt)) * say; c.vel.x += (-Math.sin(yaw) * v - c.vel.x) * k; c.vel.z += (-Math.cos(yaw) * v - c.vel.z) * k;
  }
  /** Hidden, for a while: long enough for a shadow to pass, and never so long that it is only waiting to be found. */
  private hold(c: Creature) {
    const since = this.now - (this.hid.get(c) ?? 0), octo = c.form === 'octopus'; if (!this.free(c) || c.mind.urge || since > BALANCE.hide || /* no sand to sink into, or no ground to match: standing still would only be waiting */ (octo ? since > 3.5 && c.hush < 0.2 : since > 1.5 && c.buried < 0.2) || !learnedAI.ready('reef_stealth')) { this.reveal(c); return; } if (octo) c.skin.veil.x = 0.35 * c.hush;
    if (c.stealth) this.moment(octo ? 'blend' : 'burrow', c.pos, this.g.reef, c.size, octo ? 'shimmer' : 'rustle', octo ? 'An octopus goes quite still, and becomes the reef' : 'A crab tucks itself into the sand until the shadow passes', (t) => this.g.reef.eco.say(t, 'escape', c.pos));
  }
  private reveal(c: Creature) { c.hiding = false; if (this.hid.delete(c)) this.out.set(c, this.now + BALANCE.air); if (c.form === 'octopus' && !c.player) c.skin.veil.x = 0; }

  private stepLand(dt: number) {
    const e = this.g.eras.peek('cretaceous'); if (!e) return; for (const b of e.beasts) if (b.species === 'velociraptor' && b.wits.wound > 1.45 && b.wits.state === 'hunting' && this.rest[b.id] <= 0) this.rest[b.id] = BALANCE.regroup;
    for (const b of this.pack) { const s = b.wits.state; if (b.player || b.stun > 0 || b.away > 0 || !b.grounded || !b.wits.prey || (s !== 'hunting' && s !== 'stalking') || this.rest[b.id] > 0) continue; const w = learnedAI.steer('raptor_pack', b.id, A) * BALANCE.say.raptor_pack * (s === 'stalking' ? 0.5 : 1); if (w <= 0 || b.speed < 0.3) continue; b.yaw = wrapPi(b.yaw + A.turn * b.m.turn * w * dt); if (s === 'hunting') b.speed += (pace(b.vigor) * b.m.run - b.speed) * (1 - Math.exp(-2 * dt)) * w; }
    if (this.pack.filter((b) => b.wits.state === 'hunting').length > 2) this.moment('pack', this.pack[0].pos, null, 2, 'rustle', 'The pack moves as one, each watching the others', (t) => e.eco.say(t, 'hunt', this.pack[0].pos));
    const t = this.trip; if (!t) { if (learnedAI.ready('raptor_dive') && (this.nextTrip -= dt) < 0) this.depart(e); return; } if (t.b.player || t.b.away > 0 || t.fish.away > 0) { this.home(); return; }
    const w = learnedAI.steer('raptor_dive', t.b.id, A) * BALANCE.say.raptor_dive, b = t.b; if (w <= 0) return; const climb = A.pitch < 0 && b.pos.y - e.surf(b.pos.x, b.pos.z) < 2 ? 0 : A.pitch; b.yaw = wrapPi(b.yaw + A.turn * b.m.turn * w * dt); if (climb * b.pitch < 0 || Math.abs(b.pitch) < 0.8) b.pitch += climb * 1.25 * w * dt; b.speed += (pace(b.vigor) * b.m.run - b.speed) * (1 - Math.exp(-dt)) * w;
  }
  /** One Pteranodon leaves the flock for the old sea, where the big fish are driving small ones up to the light. */
  private depart(e: EraWorld) {
    this.nextTrip = 5; const fish = e.beasts.filter((b) => b.species === 'xiphactinus' && b.away <= 0 && e.land(b.pos.x, b.pos.z) < -3), wings = e.beasts.filter((b) => b.species === 'pteranodon' && !b.player && !b.yours && b.away <= 0 && b.stun <= 0); if (!fish.length || !wings.length) return false; const f = fish[Math.floor(Math.random() * fish.length)]; wings.sort((a, b) => a.pos.distanceToSquared(f.pos) - b.pos.distanceToSquared(f.pos)); this.trip = { b: wings[0], fish: f, phase: 'circle', t: 0, got: false }; return true;
  }
  private home() { const [lo, hi] = BALANCE.trips; if (this.trip && !this.trip.b.player) this.trip.b.wits.urge = false; this.trip = null; this.nextTrip = lo + (hi - lo) * Math.random(); }
  /** The trip itself, before any policy leans on it: over the shoal, down, and away again. */
  private fish(b: Beast, dt: number) {
    const t = this.trip, e = this.g.eras.peek('cretaceous'); if (!t || t.b !== b || !e) return false; if (!learnedAI.ready('raptor_dive')) { this.home(); return false; } const w = b.wits, p = t.fish.pos, flat = Math.hypot(p.x - b.pos.x, p.z - b.pos.z), up = b.pos.y - e.surf(b.pos.x, b.pos.z); t.t += dt; w.urge = true; w.go = 1;
    if (t.phase === 'circle') { w.goal.set(p.x, 14, p.z); w.pace = flat > 40 ? 0.7 : 0.1; if (flat < 24 && b.pos.y < 24 && b.facing(p) > 0.5) { t.phase = 'dive'; t.t = 0; } else if (t.t > 40) { this.home(); return false; } return true; }
    if (t.phase === 'dive') {
      w.goal.set(p.x, 0, p.z); w.pace = 0.5; if (up < 3.6 && flat < 5) { t.got = Math.random() < BALANCE.fishing; t.phase = 'rise'; t.t = 0; e.splashed(b, 4); b.dash = Math.max(b.dash, 0.5); if (t.got) { this.trail = { c: b, t: 2.4, tick: 0, air: e }; this.moment('rise', b.pos, e, 2, 'swell', 'A Pteranodon lifts away with a silver fish, and the light goes with it', (s) => e.eco.say(s, 'strike', b.pos)); } } else if (t.t > 5) { t.phase = 'rise'; t.t = 0; } return true;
    }
    b.forward(F).setY(0).normalize(); w.goal.set(b.pos.x + F.x * 40, 18, b.pos.z + F.z * 40); w.pace = 0.7; if (t.t > 3.4) { this.home(); return false; } return true;
  }

  // ------------------------------------------------------------ small wonders
  private caught(by: Creature) { if (by.form !== 'bird' || !learnedAI.ready('raptor_dive')) return; this.trail = { c: by, t: 2.4, tick: 0, air: this.g.reef }; this.moment('rise', by.pos, this.g.reef, 0.8, 'swell', '', () => {}); }
  private sigh(c: Creature) {
    const R = this.g.reef, y = this.sea.surf(c.pos.x, c.pos.z); if (c.pos.distanceTo(this.g.me.pos) < 45) for (let i = 0; i < (still() ? 4 : 12); i++) R.fx.emit(SPRAY, c.pos.x + (Math.random() - 0.5) * 0.3, y + 0.15, c.pos.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.6, 1 + Math.random(), (Math.random() - 0.5) * 0.6, 0.015 + Math.random() * 0.02, 0.8, Math.random(), true);
    this.moment('breath', c.pos, null, c.size, 'breath', 'A sea lion comes up for one long, warm breath', (t) => R.eco.say(t, 'hunt', c.pos));
  }
  /** A little light, a quiet sound and a few kind words, near enough to be noticed and not often enough to be a habit. */
  private moment(kind: string, at: Vector3, air: Air | null, size: number, cue: 'shimmer' | 'swell' | 'breath' | 'rustle', text: string, say: (t: string) => void) {
    const far = at.distanceTo(this.g.me.pos); if (far > 45 || this.g.staging || this.now - (this.told.get(kind) ?? -99) < 22) return; this.told.set(kind, this.now); this.moments.push(kind); if (this.moments.length > 12) this.moments.shift(); this.g.audio.cue(cue, 0.45 * (1 - far / 60)); if (text) say(text); if (!air) return;
    if (!still()) air.rings.fire(1, at, UP, 0, size * 0.3, size * 1.1, 1.3, '#9FF0E0', 0, 0.2); for (let i = 0, n = still() ? 4 : 14; i < n; i++) { const a = Math.random() * 6.283, u = size * (0.3 + 0.35 * Math.random()); air.fx.emit(SPARK, at.x + Math.cos(a) * u, at.y + Math.random() * 0.25, at.z + Math.sin(a) * u, -Math.cos(a) * 0.15, 0.08, -Math.sin(a) * 0.15, 0.012 + Math.random() * 0.012, 1 + Math.random() * 0.7, 0.15, true); }
  }
  /** Drops falling from a bird on its way up. */
  private glitter(dt: number) {
    const T = this.trail; if (!T) return; T.t -= dt; const p = T.c.pos; if (T.t <= 0) { this.trail = null; return; } T.tick -= dt; if (still() || T.tick > 0 || p.distanceTo(this.g.me.pos) > 60) return; T.tick = 0.07; const s = () => (Math.random() - 0.5) * 0.3; T.air.fx.emit(SPRAY, p.x + s(), p.y - 0.2, p.z + s(), T.c.vel.x * 0.4, 0, T.c.vel.z * 0.4, 0.02 + Math.random() * 0.02, 1, Math.random(), true); T.air.fx.emit(SPARK, p.x + s(), p.y - 0.15, p.z + s(), T.c.vel.x * 0.2, -0.3, T.c.vel.z * 0.2, 0.014, 0.8, 0.5, true);
  }

  // ------------------------------------------------------------ for tests
  get state() {
    return { world: this.lent, balance: BALANCE, steering: [...this.charges.map((k) => ({ policy: k.scene, id: k.c.id, form: k.c.form, player: k.c.player, target: !!k.target, danger: k.danger })), ...this.pack.map((b) => ({ policy: 'raptor_pack' as const, id: b.id, form: b.species, player: b.player, target: true, danger: 99 })), ...(this.trip ? [{ policy: 'raptor_dive' as const, id: this.trip.b.id, form: this.trip.b.species, player: this.trip.b.player, target: true, danger: 99 }] : [])],
      hidden: [...this.hid.keys()].map((c) => ({ id: c.id, form: c.form, hush: c.hush, buried: c.buried })), breath: [...this.breath].map(([c, left]) => ({ id: c.id, left, rising: this.rising.has(c) })), trip: this.trip && { phase: this.trip.phase, id: this.trip.b.id }, resting: this.pack.filter((b) => this.rest[b.id] > 0).length, moments: [...this.moments], respite: this.g.survival.hooks.respite() };
  }
  /** Bring one about: a scenario's name, `reef_hide` for a shark over an octopus, or `sea_lion_breath` for one that needs air. */
  stage(s: string) {
    const g = this.g, R = g.reef, E: Ecosystem = R.eco; if (s === 'raptor_pack' || (s === 'raptor_dive' && g.dir.world === 'cretaceous')) { const e = g.eras.here; if (!e || e.era !== 'cretaceous') return false; if (s === 'raptor_pack') return e.eco.provoke('velociraptor'); if (!learnedAI.ready('raptor_dive') || (!this.trip && !this.depart(e))) return false; const t = this.trip!; t.phase = 'circle'; t.t = 0; t.b.place(t.fish.pos.x + 34, 16, t.fish.pos.z, Math.PI / 2, e); return true; }
    if (g.dir.world !== 'ocean') return false; const find = (f: string) => R.creatures.find((c) => c.form === f && !c.player && !c.yours && c.away <= 0), c = find(s === 'raptor_dive' ? 'bird' : s === 'shark_hunt' ? 'shark' : s.startsWith('sea_lion') ? 'sea-lion' : 'octopus'); if (!c) return false; const q = R.school.centre, look = (x: number, z: number) => Math.atan2(x - q.x, z - q.z);
    if (s === 'reef_hide') { const T = find('shark'); if (!T) return false; c.mind.rest(); c.mind.hunger = 60; this.out.delete(c); T.mind.rest(); T.mind.hunger = 60; T.place(c.pos.x + 5, Math.max(c.pos.y + 2.5, R.ter.height(c.pos.x + 5, c.pos.z) + 2), c.pos.z, 0); return true; }
    if (s === 'sea_lion_breath') { if (!learnedAI.ready('sea_lion_hunt')) return false; c.place(-14, -4, -16, look(-14, -16)); this.breath.set(c, 0.2); return true; }
    for (const o of R.creatures) if (busy(o)) o.mind.rest(); if (s === 'reef_stealth') return E.provoke('octopus'); if (s !== 'raptor_dive' && s !== 'shark_hunt' && s !== 'sea_lion_hunt') return false; if (c.flyer) c.place(q.x - 26, 10, q.z - 8, look(q.x - 26, q.z - 8)); else c.place(-14, -5, -20, look(-14, -20));
    const was = E.taste; E.taste = (_, o) => (o ? 0 : 1); try { return E.provoke(c.form); } finally { E.taste = was; }
  }
}
