import { Vector3 } from 'three';
import { BIOMES, presence } from '../core/biomes';
import { ERAS, eraOfWorld } from '../core/eras';
import { CUSTOM, isInsect, type FormId, type OceanForm } from '../core/forms';
import type { Ctl } from '../core/Input';
import { clamp, rng, smooth, type Rng } from '../core/math';
import { settings } from '../core/Settings';
import { world } from '../core/WorldState';
import type { Creature } from '../creatures/Creature';
import type { Beast } from '../eras/Beast';
import type { Game } from '../game/Game';
import { TUNING, type Difficulty, type GameMode, type Tuning } from './Difficulty';
import { appetite, hunters, predatorSpec, TIPS, type PredatorSpec } from './FoodChain';
import { lifeStages } from './lifeStage';
import { evaluatePredationRisk, NOTICE, type PredationContext, type PredationRisk } from './Predation';
import { forage, mealOf, Vitals, type VitalSigns } from './Vitals';

type Animal = Creature | Beast;
const wild = (a: Animal): a is Creature => 'mind' in a;
export const GRACE = 6; /** Seconds after a hit in which nothing else can land. */ const MERCY = 2.4;
/** One blow never takes a body that still has this much health, and leaves it at least this much. */ const STURDY = 35, LEFT = 8;
/** Seconds after a dash that it still throws a hunter off, between looks around, and that a hunter which has struck keeps to itself. */ const WAKE = 1, GLANCE = 0.12, SATED = 14;
/** Too busy with its own affairs to hunt the player. */ const BUSY = new Set(['hunting', 'stalking', 'fleeing', 'scattering', 'defending', 'counter-attacking']);

export interface RunStats { time: number; distance: number; nearMisses: number; hits: number; meals: number; discoveries: number; seas: string[]; forms: FormId[] }
export interface SurvivalState { vitals: VitalSigns; run: RunStats }
export interface Death { cause: string; run: RunStats; form: FormId; difficulty: Difficulty }
export interface Threat extends PredationRisk { distance: number; at: Vector3; /** Watching, winding up, or on its way. */ phase: 'watch' | 'windup' | 'strike'; /** The hunter's own. */ level: number }
interface Stalk { who: Animal; spec: PredatorSpec; kind: string; phase: Threat['phase']; /** Seconds of undivided attention so far. */ notice: number; t: number; /** What the odds were when it struck: getting away can only improve on them. */ odds: number }
/** Where the player stands, as anything hungry would see it. */
interface Self { cover: number; schooling: number; schoolNear: boolean; altitude: number; speed: number; camouflage: number }

const V = new Vector3(), W = new Vector3();
const blank = (): RunStats => ({ time: 0, distance: 0, nearMisses: 0, hits: 0, meals: 0, discoveries: 0, seas: [], forms: [] });

/** Survival mode: a body with needs, in a sea where some of the others are hungry too. In Explore none of it runs. */
export class Survival {
  readonly vitals = new Vitals(); run = blank(); death: Death | null = null; threat: Threat | null = null; grace = GRACE; mercy = 0; /** What is being eaten just now, in words. */ eating = '';
  /** For features that know more: how well the body is blended in, 0..1, over and above what it does by itself. */ readonly hooks: { camouflage: () => number; /** Times the peace after an attack, for bodies with little to defend themselves with. */ respite: () => number } = { camouflage: () => 0, respite: () => 1 };
  onDeath = (_: Death) => {}; onHit = (_: number) => {};
  private rnd: Rng; private stalk: Stalk | null = null; private readonly fed = new WeakMap<object, number>(); private clock = 0; private glance = 0; private calm = 0; private prowl = 12; private prowler: { c: Creature; t: number } | null = null; private me: Animal | null = null; private place = ''; private readonly was = new Vector3(); private counts = { dash: 0, air: false }; private dashed = 9; private soaked = false; private base = 0; private mode: GameMode; private self: Self = { cover: 0, schooling: 0, schoolNear: false, altitude: 0, speed: 0, camouflage: 0 };

  constructor(private readonly g: Game) { this.rnd = rng(g.seed ^ 0x5a1f); this.mode = settings.gameMode; settings.onChange(() => this.sync()); }
  get on() { return settings.gameMode === 'survival'; } get tuning(): Tuning { return TUNING[settings.difficulty]; }
  /** Somewhere, or in the middle of something, that it stays out of: other scales, journeys, the great hunts, the lesson, God mode. */
  get suspended() { const g = this.g; return g.staging || g.busy || !!g.fungi?.inside || !!g.pod?.core || g.quest.hunt.active || g.earth.crossing.active || g.tutorial.on || world.god || (g.dir.world !== 'ocean' && !g.eras.here); }
  get live() { return this.on && !this.death && !this.suspended; }
  /** No breath for a burst of any kind. */ get spent() { return this.live && !this.vitals.able; }
  private get found() { const g = this.g, L = g.quest.wild.log; return g.earth.log.count + L.found + L.reached; }

  // ------------------------------------------------------------ runs
  /** The mode was changed, by whichever switch. A run left for Explore is still there to come back to. */
  private sync() { const m = settings.gameMode; if (m === this.mode) return; this.mode = m; this.release(); if (m === 'explore') { this.threat = null; if (this.death) { this.death = null; this.fresh(); } } else { if (this.death) this.fresh(); this.settleIn(); } }
  /** A new life. */ begin() { this.death = null; this.fresh(); this.settleIn(); }
  private fresh() { this.vitals.reset(); this.run = blank(); this.base = this.found; }
  private settleIn() { this.release(); this.threat = null; this.me = null; this.place = ''; this.grace = GRACE; this.mercy = 0; this.calm = 0; this.eating = ''; this.prowl = GRACE + this.tuning.prowl[0] * 0.5; this.base = this.found - this.run.discoveries; }
  get state(): SurvivalState { return { vitals: this.vitals.signs, run: { ...this.run, seas: [...this.run.seas], forms: [...this.run.forms] } }; }
  /** Pick a run up from a save. */ restore(s: SurvivalState | null) { this.death = null; this.fresh(); if (s) { this.vitals.reset(s.vitals); this.run = { ...s.run, seas: [...s.run.seas], forms: [...s.run.forms] }; } this.settleIn(); }

  // ------------------------------------------------------------ what the rest of the game tells it
  /** Out of breath: the boost is let go of. */ limit(c: Ctl): Ctl { return c.boost && this.live && (this.vitals.winded || this.vitals.stamina <= 0) ? { ...c, boost: false } : c; }
  ate(size: number, n = 1) { if (!this.live) return; this.vitals.feed(mealOf(this.g.me.size, size, n)); this.run.meals += n; }
  /** A blow landed by the wildlife itself, for its own reasons. */ struck(kind: string, cost: number) { if (this.live) this.wound(cost * 90 * this.tuning.damage, predatorSpec(kind)?.death ?? 'Overwhelmed by an animal much bigger than you'); }
  /** Lose health. @returns whether it counted. */
  wound(amount: number, cause: string, sure = false) {
    if (!this.on || this.death || !(amount > 0) || (!sure && (this.mercy > 0 || this.grace > 0 || this.g.sandbox.combat.invulnerable))) return false; const v = this.vitals, g = this.g;
    if (!sure && v.health > STURDY) amount = Math.min(amount, v.health - LEFT); v.hurt(amount); this.mercy = MERCY * Math.min(2, this.hooks.respite()); this.run.hits++; this.onHit(amount); g.feel('hurt', 0.7 + amount / 100); const eye = g.eras.here?.chase ?? g.chase; eye.shake = Math.max(eye.shake, 0.9 + amount / 60); if (v.health <= 0) this.die(cause); return true;
  }
  private die(cause: string) { if (this.death) return; this.release(); this.threat = null; this.vitals.health = 0; this.run.discoveries = Math.max(0, this.found - this.base); this.death = { cause, run: this.state.run, form: this.g.form, difficulty: settings.difficulty }; this.g.input.release(); this.onDeath(this.death); }

  // ------------------------------------------------------------ every step
  step(dt: number, ctl: Ctl) {
    if (!this.on || this.death) return; if (this.suspended) { this.release(); this.threat = null; this.me = null; return; }
    const g = this.g, me = g.me, v = this.vitals, R = this.run; this.clock += dt; const where = g.eras.here ? ERAS[eraOfWorld(g.dir.world)].name : g.earth.place;
    if (me !== this.me || where !== this.place) { if (me !== this.me) { this.counts = { dash: me.burst.count, air: me.air }; this.was.copy(me.pos); this.dashed = 9; } this.me = me; this.place = where; this.grace = Math.max(this.grace, GRACE); this.release(); this.threat = null; this.enrol(where); }
    this.grace = Math.max(0, this.grace - dt); this.mercy = Math.max(0, this.mercy - dt); this.calm -= dt; this.dashed += dt;
    const step = me.pos.distanceTo(this.was); if (step < 40 * dt + 0.5) R.distance += step; this.was.copy(me.pos); R.time += dt; R.discoveries = Math.max(0, this.found - this.base);
    const dashes = Math.max(0, me.burst.count - this.counts.dash), leaps = me.air && !this.counts.air ? 1 : 0; this.counts.dash = me.burst.count; this.counts.air = me.air; if (dashes) this.dashed = 0;
    const eats = this.graze(me); this.eating = v.hunger < 99.5 ? eats.what : ''; const starving = v.starving, before = v.health; v.step(dt, { boost: ctl.boost ? clamp(ctl.thrust ?? 1, 0, 1) * g.progress.effort : 0, dashes, leaps, resting: me.speed < 0.35 * this.easy(me), forage: eats.rate, drain: this.tuning.drain * (g.form === 'custom' ? CUSTOM.hunger : 1) });
    if (starving && v.health <= 0 && before > 0) { this.die('Starved, too long without a meal'); return; }
    /* something small thrashing at the surface is soon noticed from below */ const wet = wild(me) && me.sub && isInsect(me.form); if (wet && !this.soaked) this.prowl = Math.min(this.prowl, 1); this.soaked = wet;
    if ((this.glance -= dt) <= 0) { this.glance = GLANCE; this.look(); } this.hunt(dt); if (!this.death) this.roam(dt);
  }
  /** The run remembers everywhere it went, and everyone it was. */ private enrol(where: string) { const R = this.run, f = this.g.form; if (!R.seas.includes(where)) R.seas.push(where); if (!R.forms.includes(f)) R.forms.push(f); }
  private easy(a: Animal) { return wild(a) ? a.m.cruise : a.m.run * 0.4; } private top(a: Animal) { return wild(a) ? a.m.boost : a.m.run; }
  private graze(me: Animal) {
    const g = this.g; if (!wild(me)) return forage(g.form, { ground: 9, deep: 0, speed: 0, blossom: false, reef: false }); const p = me.pos, ground = p.y - g.reef.groundAt(p.x, p.z), blossom = me.form === 'butterfly' && ground < 2.5 && (Math.hypot(p.x - g.reef.island.meadow.x, p.z - g.reef.island.meadow.z) < 7 || g.reef.env.perches().some((q) => q.distanceToSquared(p) < 1.2));
    return forage(g.form, { ground, deep: g.reef.env.surf(p.x, p.z) - p.y, speed: clamp(me.speed / this.top(me), 0, 1), blossom, reef: !!g.reef.env.flora.near(p.x, p.z)?.length || this.self.cover > 0.2 });
  }

  // ------------------------------------------------------------ being looked at
  /** How the player stands just now: hidden, in company, high or deep, and how much of a hurry it is in. */
  private survey(): Self {
    const g = this.g, me = g.me, p = me.pos, e = g.eras.here, size = me.size, speed = clamp(me.speed / Math.max(0.1, this.top(me)), 0, 1), hook = clamp(this.hooks.camouflage() || 0, 0, 1);
    if (e || !wild(me)) { const surf = e ? e.surf(p.x, p.z) : 0, land = e ? e.land(p.x, p.z) : 0, b = me as Beast; return { cover: b.crouch > 0.5 ? 0.5 : 0, schooling: 0, schoolNear: false, altitude: surf > land ? p.y - surf : Math.max(0, p.y - land - (b.flyer ? 0 : b.m.stand)), speed, camouflage: hook }; }
    const R = g.reef, F = R.env.flora, fits = 1 - 0.85 * smooth(1.6, 6, size); let cover = 0; for (const d of F.near(p.x, p.z) ?? []) cover = Math.max(cover, 1 - (Math.hypot(p.x - d.x, p.y - d.y, p.z - d.z) - d.r - size * 0.5) / 1.5);
    if (p.y < -1) cover = Math.max(cover, 0.75 * presence(BIOMES.kelp, p.x, p.z) * Number(!R.abroad)); if (isInsect(me.form) && R.env.perches().some((q) => q.distanceToSquared(p) < 0.7)) cover = Math.max(cover, 0.7);
    let kin = 0; for (const o of R.creatures) if (o !== me && o.form === me.form && o.away <= 0 && o.pos.distanceTo(p) < 3 + size * 2) kin++; const S = R.school, near = S.centre.distanceTo(p) < 22, ball = size < 3 && near ? clamp(S.within(p, 2.6) / 26, 0, 1) * (size < 1.4 ? 1 : 0.5) : 0;
    return { cover: clamp(cover, 0, 1) * fits, schooling: Math.max(ball, Math.min(0.5, kin * 0.14)), schoolNear: near && size < 1.4 && !me.flyer, altitude: p.y - R.env.surf(p.x, p.z), speed, camouflage: clamp(Math.max(me.hush, me.buried, hook), 0, 1) };
  }
  private context(who: Animal, kind: string): PredationContext {
    const g = this.g, me = g.me, s = this.self, rest = this.fed.get(who), hunger = rest !== undefined && this.clock - rest < 60 ? clamp(0.2 + (this.clock - rest) / 60, 0.2, 1) : wild(who) ? clamp(1.05 - who.mind.hunger / 90, 0.55, 1) : 0.8;
    return { predator: kind, prey: g.form, distance: who.pos.distanceTo(me.pos), altitude: s.altitude, hunger, predatorSize: who.size, preySize: me.size, speed: s.speed, cover: s.cover, schooling: s.schooling, schoolNear: s.schoolNear, camouflageFactor: s.camouflage, canCamouflage: g.form === 'octopus' || g.form === 'crab' || this.hooks.camouflage() > 0, lifeStageMultiplier: lifeStages.multiplier(lifeStages.current), evading: me.burst.active || this.dashed < WAKE, predatorLevel: g.progress.wild(who.id), preyLevel: g.progress.level(), guard: g.form === 'custom' ? CUSTOM.guard : 1, grace: this.grace, difficulty: settings.difficulty };
  }
  /** Free to take an interest: grown, at home, and not in the middle of a hunt or a fight of its own. */
  private free(c: Animal) {
    if (c.player || c.away > 0 || c.stun > 0 || c.yours) return false; if (!wild(c)) return !BUSY.has(c.wits.state); if (c.follow || c.isCalf || c.air || BUSY.has(c.mind.state)) return false; const E = this.g.reef.eco; return !c.podId || (!E.pod.active && !E.ring.active);
  }
  private kindOf(c: Animal): string { return wild(c) ? c.form : c.species; }
  /** Weigh up everybody near enough, and keep an eye on the worst. Whoever is already hunting stays the one that counts, unless somebody clearly outdoes it. */
  look() {
    const g = this.g, me = g.me, e = g.eras.here; this.self = this.survey(); let best: { who: Animal; kind: string; spec: PredatorSpec; r: PredationRisk; k: number } | null = null; const now = this.stalk;
    for (const who of (e ? e.beasts : g.reef.creatures) as readonly Animal[]) {
      const mine = who === now?.who, kind = this.kindOf(who); if (!mine && (now?.phase === 'strike' || !this.free(who))) continue; if (who === me || !appetite(kind, g.form) || (wild(who) && wild(me) && who.podId && who.podId === me.podId)) continue; const spec = predatorSpec(kind)!; if (who.pos.distanceTo(me.pos) > spec.sense + 4) continue;
      const r = evaluatePredationRisk(this.context(who, kind)), k = r.intent * (mine ? 1.35 : 1); if (!best || k > best.k) best = { who, kind, spec, r, k };
    }
    if (!best || (best.r.state === 'unnoticed' && best.who !== now?.who)) { if (!now) { this.threat = null; return; } if (!best) { this.release(); this.threat = null; return; } }
    const b = best, rested = this.fed.get(b.who), idle = rested !== undefined && this.clock - rested < SATED * this.hooks.respite(); if (b.who !== now?.who) { this.release(); this.stalk = idle ? null : { who: b.who, spec: b.spec, kind: b.kind, phase: 'watch', notice: 0, t: 0, odds: 100 }; }
    const s = this.stalk, phase = s?.phase ?? 'watch'; this.threat = { ...b.r, chance: phase === 'strike' ? Math.min(s!.odds, b.r.chance) : b.r.chance, state: phase === 'watch' || b.r.state === 'unnoticed' ? b.r.state : 'striking', escapeTip: wild(me) && me.sub && !(me.form === 'custom' && CUSTOM.swims) ? (isInsect(me.form) ? 'Struggle free of the water' : 'Break the surface') : phase !== 'watch' && b.spec.tips.includes('dash') && b.kind !== 'bird' && b.kind !== 'fish' && !me.burst.active && this.dashed >= WAKE ? TIPS.dash : b.r.escapeTip, distance: b.who.pos.distanceTo(me.pos), at: b.who.pos, phase, level: g.progress.wild(b.who.id) };
    if (s?.phase === 'watch' && b.r.state === 'unnoticed' && s.notice <= 0) { this.release(); this.threat = null; }
  }

  // ------------------------------------------------------------ being hunted
  private hunt(dt: number) {
    const s = this.stalk, r = this.threat, me = this.g.me; if (!s || !r) return; const d = s.who.pos.distanceTo(me.pos); if (s.who.away > 0) { this.release(); this.threat = null; return; }
    if (s.phase === 'watch') {
      s.notice = clamp(s.notice + (r.state === 'striking' ? 1 : r.state === 'stalking' ? 0.5 : -0.4) * dt, r.state === 'unnoticed' ? 0 : 0.01, 1.5); this.close(s, d, false);
      if (s.notice > 1 && this.calm <= 0 && this.mercy <= 0 && r.intent >= NOTICE.stalking && d < s.spec.lunge + me.size * 0.5) { s.phase = 'windup'; s.t = this.tuning.windup; this.glance = 0; this.g.feel('pulse', 0.7); this.g.audio.telegraph(s.kind, s.who.size); } return;
    }
    if (s.phase === 'windup') { s.t -= dt; this.close(s, d, false); if (r.intent < NOTICE.curious || d > s.spec.lunge * 1.9) { this.missed(s, `The ${s.spec.name.toLowerCase()} lost you`); return; } if (s.t <= 0 && (s.kind !== 'bird' || s.t < -1.2 || s.who.facing(me.pos) > 0.2)) this.launch(s, r); return; }
    s.t += dt; this.close(s, d, true, dt); const bird = s.kind === 'bird', p = s.who.pos, reach = 0.5 + s.who.size * 0.42 + me.size * 0.5, there = bird && wild(s.who) ? p.y - this.g.reef.env.surf(p.x, p.z) < 1.5 && Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < 2.6 : d < reach;
    if (there) { if (bird && wild(s.who)) this.g.reef.env.splash(s.who, 5.5, false); this.look(); this.bite(s, this.threat?.chance ?? 0); } else if (s.t > (bird ? 3 : s.kind === 'fish' ? 1.2 : 1.7)) this.missed(s, `Too quick for the ${s.spec.name.toLowerCase()}`);
  }
  /** It has reached you: the odds on the screen are the ones that are rolled. */
  private bite(s: Stalk, odds: number) {
    const g = this.g, me = g.me, who = s.who; who.bite = 1; if (g.sandbox.combat.invulnerable || this.rnd() * 100 >= odds) { this.missed(s, `The ${s.spec.name.toLowerCase()} missed. You had a ${100 - odds}% chance of that`); return; }
    const push = V.copy(me.pos).sub(who.pos); if (push.lengthSq() < 1e-4) push.set(0, 1, 0); push.normalize().multiplyScalar(5 * clamp(me.size, 0.15, 1.4)); me.jolt.add(push); me.stun = Math.max(me.stun, 0.25); g.audio.thud(Math.max(0.6, who.size), 0.9); if (!g.eras.here) g.reef.impact(me.pos, W.copy(push).normalize(), clamp(me.size * 0.4, 0.15, 2), false);
    if (this.wound(s.spec.damage * this.tuning.damage * g.progress.harm(s.kind, who.id) * (0.85 + 0.3 * this.rnd()), s.spec.death) && !this.death) g.hud.toast(`${s.spec.name} strike`, 'Get clear before it comes round again'); this.rest(s, 1.4);
  }
  private missed(s: Stalk, how: string) { const g = this.g; this.run.nearMisses++; g.progress.survived(); g.audio.dodge(); g.feel('pulse', 0.6); if (!g.staging) g.hud.toast('Near miss', how); this.rest(s, 1); }
  private rest(s: Stalk, k: number) { this.fed.set(s.who, this.clock); this.calm = this.tuning.calm * k * this.hooks.respite() * (0.8 + 0.4 * this.rnd()); this.prowl = Math.max(this.prowl, this.calm + this.tuning.prowl[0] * 0.5); this.release(true); this.threat = null; }
  /** Let the hunter go back to its own life: a bird climbs away, and everyone else swims off. */
  private release(away = false) {
    const s = this.stalk; this.stalk = null; this.prowler = null; if (!s || !wild(s.who) || BUSY.has(s.who.mind.state)) return; const c = s.who, m = c.mind; m.rest(); if (!away) return; m.hunger = Math.max(m.hunger, 26); const f = c.forward(V); this.steer(c, W.copy(c.pos).addScaledVector(f, 40), true, 1.2, 1.4); m.goal.y = c.flyer ? 18 : clamp(c.pos.y - 2, -44, -1.5); m.left = 2.6;
  }
  private steer(c: Creature, to: Vector3, boost: boolean, pace: number, keen: number) { const m = c.mind; m.urge = true; m.left = 0.5; m.hunger = Math.max(m.hunger, 20); m.boost = boost; m.pace = pace; m.keen = keen; m.goal.copy(to); if (!c.flyer) { m.goal.y = Math.min(m.goal.y, -0.3 - c.size * 0.2); m.goal.y = Math.max(m.goal.y, this.g.reef.ter.height(m.goal.x, m.goal.z) + c.m.clear * c.scale + 0.3); } }
  /** Bring the hunter nearer. It swims there itself, so it can be outrun. In the other eras the animals keep to their own ways, and strike only when you come close. */
  private close(s: Stalk, d: number, all: boolean, dt = 0) {
    const c = s.who, me = this.g.me; if (!wild(c) || c.air) return; const to = W.copy(me.pos); if (!all && this.threat && this.threat.intent < NOTICE.curious) return; if (all || s.phase === 'windup') to.addScaledVector(me.vel, clamp(d / 14, 0, 0.5));
    if (c.form === 'bird') { if (all) { to.y = 0; /* the stoop is sure of its line, whatever the wings are doing */ const k = V.copy(me.pos).sub(c.pos); k.y = Math.max(k.y, -c.pos.y); c.pos.addScaledVector(k.normalize(), Math.min(d, 9 * dt)); } else to.y = me.pos.y + 9; this.steer(c, to, all || d > 26, 1, 1.9); return; } if (c.form === 'fish' && !all) { this.steer(c, to, d > 3.5, 1.4, 2); return; }
    if (all) { if (c.burst.ready && c.facing(me.pos) > 0.6) c.burst.ask(); c.bite = Math.max(c.bite, 0.7); } this.steer(c, to, all || (s.phase === 'windup' && d > s.spec.lunge * 0.8), s.phase === 'windup' ? 1.3 : 1.5, all ? 2.8 : 1.6);
  }
  private launch(s: Stalk, r: Threat) {
    const g = this.g, me = g.me, c = s.who; s.phase = 'strike'; s.t = 0; s.odds = r.chance; this.glance = 0; g.audio.lunge(s.kind, c.size); if (!wild(c)) { c.pounce(me as Beast); c.burst.ask(); return; }
    if (c.form === 'fish' && this.self.altitude > -0.3 && !(wild(me) && me.sub)) { /* up out of the water, on the arc that meets you */ const T = 0.45, v = V.copy(me.pos).addScaledVector(me.vel, T).sub(c.pos).divideScalar(T); v.y += 4.9 * T; v.clampLength(0, 9.5); c.pos.y = Math.max(c.pos.y, g.reef.env.surf(c.pos.x, c.pos.z) - 0.1); c.air = true; c.airT = 0; c.peak = 0; c.vel.copy(v); c.yaw = Math.atan2(-v.x, -v.z); g.reef.env.splash(c, 3, true); }
    else if (c.form !== 'bird') { c.lunge(me as Creature); c.burst.ask(); }
  }

  // ------------------------------------------------------------ the sea is never empty
  /** Now and then something hungry comes by. Nobody is conjured up: one of the animals already here drifts over, from somewhere out of sight. */
  private roam(dt: number) {
    const g = this.g, me = g.me, P = this.prowler; if (!wild(me)) return; if (P) { P.t -= dt; if (P.t < 0 || this.stalk || !this.free(P.c)) { this.prowler = null; return; } this.steer(P.c, W.copy(me.pos).setY(P.c.flyer ? 12 : me.pos.y - 1), false, 1.5, 1.4); return; }
    if (this.stalk || this.grace > 0 || (this.prowl -= dt) > 0) return; const [lo, hi] = this.tuning.prowl; this.prowl = lo + (hi - lo) * this.rnd(); const y = this.self.altitude, kinds = hunters(g.form).filter((k) => { const s = predatorSpec(k)!; return k !== 'orca' && k !== 'giant-squid' && y > s.reach[0] - s.reach[2] * 0.5 && y < s.reach[1] + s.reach[2] * 0.5; }); if (!kinds.length) return;
    const kind = kinds[Math.floor(this.rnd() * kinds.length)] as OceanForm, spec = predatorSpec(kind)!, all = g.reef.creatures.filter((c) => c.form === kind && !c.podId && this.free(c) && this.clock - (this.fed.get(c) ?? -99) > SATED * this.hooks.respite()).sort((a, b) => a.pos.distanceToSquared(me.pos) - b.pos.distanceToSquared(me.pos)); if (!all.length) return; let c = all[0];
    if (c.pos.distanceTo(me.pos) > spec.sense * 1.3) { c = all[all.length - 1]; const at = this.unseen(c, spec.sense * 0.8); if (!at || this.seen(c.pos)) return; c.place(at.x, at.y, at.z, Math.atan2(at.x - me.pos.x, at.z - me.pos.z)); c.pose(0.016); } this.prowler = { c, t: 14 };
  }
  private seen(p: Vector3) { const cam = this.g.reef.cam; if (p.distanceTo(cam.position) > 90) return false; V.copy(p).project(cam); return V.z < 1 && Math.abs(V.x) < 1.15 && Math.abs(V.y) < 1.15; }
  private unseen(c: Creature, r: number): Vector3 | null {
    const g = this.g, p = g.me.pos, a0 = this.rnd() * 6.283; for (let i = 0; i < 10; i++) { const a = a0 + i * 2.4, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, floor = g.reef.ter.height(x, z), y = c.flyer ? 13 : clamp(p.y - 1, Math.max(-44, floor + c.m.clear * c.scale + 0.6), -1.2 - c.size * 0.1); if (!c.flyer && floor > -1.6 - c.size * 0.9) continue; const at = new Vector3(x, y, z); if (!this.seen(at)) return at; } return null;
  }

  // ------------------------------------------------------------ for tests and reviews
  /** Forget the grace that is left and look around now. */ expose() { this.grace = 0; this.mercy = 0; this.calm = 0; this.me = this.g.me; this.was.copy(this.g.me.pos); this.counts = { dash: this.g.me.burst.count, air: this.g.me.air }; this.place = this.g.eras.here ? ERAS[eraOfWorld(this.g.dir.world)].name : this.g.earth.place; this.enrol(this.place); this.release(); this.look(); return this.threat; }
  /** Count this one as hungry whatever it had last. */ starve(c: Creature) { this.fed.delete(c); c.mind.rest(); c.mind.hunger = 1; }
}
