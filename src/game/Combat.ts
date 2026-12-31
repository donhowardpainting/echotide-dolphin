import { Vector3, type Scene } from 'three';
import { isInsect, type FormId, type WorldId } from '../core/forms';
import { clamp } from '../core/math';
import { keyFor } from '../core/Settings';
import { world } from '../core/WorldState';
import type { Creature } from '../creatures/Creature';
import { isHunter } from '../creatures/Ecosystem';
import type { Guard } from '../creatures/Guard';
import type { Beast } from '../eras/Beast';
import { BOND, COUNTER, CROWN, Marks, WARN } from '../worlds/Marks';
import type { Game } from './Game';

type Body = Creature | Beast;
/** The hunters at the top: they never strike the player without showing it first. */
const APEX = new Set<string>(['shark', 'orca', 'giant-squid', 'lion', 'lioness', 'trex', 'mosasaurus']);
const TITLES: Partial<Record<string, string>> = { shark: 'Scarfin', orca: 'Blackmaw', 'giant-squid': 'Inkwraith', lion: 'Ashmane', lioness: 'Ashmane', trex: 'Dreadjaw', mosasaurus: 'Deepcrown', velociraptor: 'Sicklequeen', hyena: 'Cacklefang', triceratops: 'Threehorn' };
/** Seconds: the wind-up; how long a dodge stays good; how often one may be tried; the opening it buys. */
const WINDUP = 0.85, GRACE = 0.45, EVERY = 0.7, OPENING = 2.6, /** Blows to take a mark back. */ RECLAIM = 3;
interface Threat { phase: 'coil' | 'go'; t: number }
export interface Nemesis { who: Body; name: string; kind: string; world: WorldId; hits: number }
const D = new Vector3(), P = new Vector3();
const isBeast = (b: Body): b is Beast => 'species' in b, kindOf = (b: Body): string => (isBeast(b) ? b.species : b.form);

/** The dance between the player and whatever wants to eat them: wind-ups, dodges, openings, grudges and friends. */
export class Combat implements Guard<Body> {
  nemesis: Nemesis | null = null; reclaimed = 0; dodges = 0; counters = 0; telegraphs = 0; rallies = 0; saved = 0; readonly bonded = new Set<Body>(); /** Who has an opening against them, and how much of it is left. */ opening: { who: Body; left: number } | null = null;
  private readonly threats = new Map<Body, Threat>(); /** Set on the player by force: seconds left, or Infinity for a grudge. */ private readonly set = new Map<Body, number>(); private readonly allies = new Map<Body, number>(); private window = 0; private wait = 0; private safe = 0; /** Seconds for which nothing can find the player. */ private veil = 0; private call = 0; private prowl = 0; private readonly marks = new Map<Scene, Marks>();
  constructor(private readonly g: Game) { this.hook(); }
  /** Stand between the food webs and the player. Called again when another era has been built. */
  hook() { this.g.reef.eco.guard = this as Guard<Creature>; for (const e of this.g.eras?.all ?? []) e.eco.guard = this as Guard<Beast>; }
  reset() { this.nemesis = null; this.opening = null; this.dodges = this.counters = this.telegraphs = this.rallies = this.saved = this.reclaimed = 0; this.veil = this.window = this.wait = this.safe = this.call = this.prowl = 0; for (const s of [this.threats, this.set, this.allies, this.bonded]) s.clear(); }
  get living() { const g = this.g; return g.dir.world === 'ocean' || !!g.eras.here; }
  private get bodies(): readonly Body[] { const e = this.g.eras.here; return e ? e.beasts : this.g.reef.creatures; }
  private get fx() { return this.g.eras.here ?? this.g.reef; }
  private near(b: Body) { return b.pos.distanceTo(this.g.me.pos); }
  title(b: Body) { return this.nemesis?.who === b ? this.nemesis.name : this.g.nameOf((b.form ?? 'lion') as FormId, b); }
  /** The attack nearest to landing, for the debug view. */
  get threat() { let best: { who: Body; phase: string; k: number } | null = null; for (const [who, t] of this.threats) if (!best || t.phase === 'go') best = { who, phase: t.phase, k: t.phase === 'coil' ? clamp(t.t / WINDUP, 0, 1) : 1 }; return best && { kind: kindOf(best.who), phase: best.phase, progress: best.k, distance: this.near(best.who) }; }
  get friends() { return [...this.allies.keys()]; } get openingFor() { return this.opening && { kind: kindOf(this.opening.who), left: this.opening.left }; } get invulnerable() { return this.safe > 0 || world.ward; }

  // ------------------------------------------------------------ what the food webs ask
  coil(by: Body, foe: Body, dt: number) {
    if (foe === this.g.me && this.hidden) return true; if (foe !== this.g.me || !this.living || (!APEX.has(kindOf(by)) && !this.set.has(by))) return false; const t = this.threats.get(by), d = this.near(by);
    if (!t) { if (d > 9 + by.size * 1.25 || by.stun > 0 || by.facing(foe.pos) < 0.2) return false; this.threats.set(by, { phase: 'coil', t: 0 }); this.telegraphs++; if (!this.g.staging) { this.g.audio.telegraph(kindOf(by), by.size); this.g.feel('telegraph'); } return true; }
    if (t.phase === 'coil') { t.t += dt; if (t.t < WINDUP) return true; t.phase = 'go'; t.t = 0; if (isBeast(by)) by.pounce(foe as Beast); else { by.lunge(foe as Creature); by.burst.wait = 0; by.burst.ask(); } if (!this.g.staging) this.g.audio.lunge(kindOf(by), by.size); } return false;
  }
  spared(by: Body, foe: Body) {
    if (foe !== this.g.me) return false; if (this.window > 0) { this.perfect(by); return true; } this.threats.delete(by); if (world.ward && this.safe <= 0) { this.safe = 0.3; const e = this.fx; e.rings.fire(1, foe.pos, D.set(0, 1, 0), 0, foe.size * 0.3, foe.size * 0.9, 0.5, '#FFD75E', 0, 0.8); return true; } return this.safe > 0;
  }
  downed(by: Body, routed: boolean) { this.threats.delete(by); this.opening = null; if (routed && TITLES[kindOf(by)] && !this.g.staging) this.crown(by); }
  struck(v: Body, by: Body) {
    if (this.allies.has(by) && v !== this.g.me) { v.vigor = Math.max(0, v.vigor - (world.has('apex') ? 0.2 : 0.1)); this.threats.delete(v); if (v.vigor < 0.25 && this.nemesis?.who !== v) this.scare(v, by); return; }
    if (by !== this.g.me) return; if (this.nemesis?.who === v) { this.wound(); return; } this.set.delete(v); const prey = isBeast(v) ? v.wits.prey ?? v.wits.foe : v.mind.prey ?? v.mind.foe; if (prey && prey !== this.g.me && this.friendly(prey) && !this.friendly(v)) this.save(prey, v);
  }

  // ------------------------------------------------------------ the player's side
  /** Any dodge: dash, dive or burst. @returns true if it was perfect. */
  dodge() {
    if (!this.living || this.wait > 0) return false; this.wait = EVERY; const me = this.g.me; for (const [b, t] of this.threats) if ((t.phase === 'go' || t.t > WINDUP - 0.16) && this.near(b) < me.size * 0.5 + b.size * 0.5 + 3.2 + b.speed * 0.34) { this.perfect(b); return true; } this.window = GRACE * this.g.progress.reflex; return false;
  }
  private perfect(by: Body) {
    const g = this.g, me = g.me; this.dodges++; this.window = 0; this.wait = 0.2; this.safe = 1; this.threats.delete(by); by.stun = Math.max(by.stun, 1.9); by.biting = 0; by.speed *= 0.4; if (isBeast(by)) { by.wits.become('defending'); by.wits.wound = 3.2; by.wits.left = Math.max(by.wits.left, 9); } else { by.mind.become('defending'); by.mind.wound = 3.2; by.mind.left = Math.max(by.mind.left, 9); }
    D.copy(me.pos).sub(by.pos); P.set(-D.z, 0, D.x).normalize(); if (P.dot(me.vel) < 0) P.negate(); me.jolt.addScaledVector(P, 5 + me.size * 0.6); this.opening = { who: by, left: OPENING }; g.sandbox.freeze(0.12, 0.85); this.shake(1.1); this.burst(P.copy(me.pos).lerp(by.pos, 0.35), Math.min(9, 2.4 + by.size * 0.5), '#6CF6FF'); g.feel('dodge'); g.audio.dodge(); g.journal.add(120); g.kits.earn(14); g.progress.survived();
    const pad = g.input.pad.active; g.hud.trick('Perfect dodge', g.input.touchMode && !pad ? 'Strike back, or become it' : pad ? 'X to counter, Y to become it' : `Click to counter, ${keyFor('become')} to become it`, g.hold || g.frozen);
  }
  /** Spend the opening on a blow. @returns false if there is none. */
  counter() {
    const o = this.opening, g = this.g; if (!o || g.busy) return false; const { who } = o, me = g.me; this.opening = null; this.counters++; this.safe = 1.2; D.copy(who.pos).sub(me.pos); const d = Math.max(0.1, D.length()); D.multiplyScalar(1 / d); me.pos.addScaledVector(D, Math.max(0, Math.min(6, d - (who.size + me.size) * 0.45))); if (isBeast(me)) me.pounce(who as Beast); else me.lunge(who as Creature);
    who.vigor = Math.max(0, who.vigor - Math.min(0.95, 0.5 * g.progress.might)); who.stun = Math.max(who.stun, 1.3); who.jolt.addScaledVector(D, 9 / Math.max(1, Math.sqrt(who.size / 3))); g.sandbox.freeze(0.16, 0.35); this.shake(1.6); this.burst(P.copy(who.pos).addScaledVector(D, -who.size * 0.3), Math.min(12, 3 + who.size * 0.7), '#FFB84D'); this.sparks(P, who.size); g.feel('counter'); g.audio.counter(who.size); g.journal.add(200); g.deed('strike', g.form); g.kits.earn(8);
    g.hud.trick('Counter-strike', this.nemesis?.who === who ? `${this.nemesis.name} reels` : '', g.hold || g.frozen); if (this.nemesis?.who === who) this.wound(); else { this.set.delete(who); if (who.vigor < 0.3) this.scare(who, me); } return true;
  }
  /** The body an opening lets you take. */ take() { const o = this.opening; if (!o || !o.who.form || o.who.away > 0) return null; this.opening = null; return o.who; }

  // ------------------------------------------------------------ nemesis
  /** It has beaten you, and everyone will know. */
  crown(by: Body) { const kind = kindOf(by), g = this.g; if (this.nemesis?.who === by) { this.nemesis.hits = 0; } else this.nemesis = { who: by, name: TITLES[kind] ?? 'Old Scar', kind, world: g.dir.world, hits: 0 }; by.vigor = 1; this.prowl = 9; this.set.delete(by); world.version++; g.audio.nemesis(); g.feel('nemesis'); g.hud.clearToast(); g.hud.trick(this.nemesis.name, 'Your new Nemesis carries your Echo Mark'); return this.nemesis; }
  private wound() { const n = this.nemesis!, g = this.g; n.hits++; if (n.hits >= RECLAIM) { this.reclaim(); return; } this.prowl = 0; g.hud.toast(`${n.name}, ${n.hits} of ${RECLAIM}`, 'Keep at it to take back your Echo Mark'); }
  private reclaim() {
    const n = this.nemesis!, g = this.g; this.nemesis = null; this.reclaimed++; this.set.delete(n.who); this.threats.delete(n.who); this.burst(n.who.pos, 14, '#FFD75E'); this.sparks(n.who.pos, 6); g.me.vigor = 1; g.me.glow = 1; g.sandbox.freeze(0.2, 0.6); this.shake(1.4); g.audio.cosmic(); g.feel('reclaim'); g.journal.add(800); world.version++; g.hud.trick('Echo Mark reclaimed', `${n.name} is beaten`); world.earn('apex'); this.scare(n.who, g.me);
  }

  // ------------------------------------------------------------ friends
  friendly(c: Body): boolean {
    const me = this.g.me; if (c === me || c.away > 0) return false; if (this.bonded.has(c) || c.yours) return true; if (isBeast(me) || isBeast(c)) { const f = (b: Body) => { const k = kindOf(b); return k === 'lioness' ? 'lion' : k; }; return f(me) === f(c) && this.nemesis?.who !== c && !this.set.has(c) && !['trex', 'mosasaurus'].includes(f(c)); }
    if (this.nemesis?.who === c || this.set.has(c) || c.flyer !== me.flyer) return false; return c.form === me.form || (!isHunter(me.form) && !isInsect(me.form) && me.form !== 'crab' && c.form === 'dolphin');
  }
  private save(prey: Body, from: Body) { if (this.bonded.has(prey) && this.saved) return; this.saved++; this.bonded.add(prey); prey.glow = 1; this.scare(from, this.g.me); this.g.hud.trick('Echo Bond', `You saved a ${this.g.nameOf((prey.form ?? 'dolphin') as FormId, prey).toLowerCase()}`); this.g.feel('rally'); world.earn('apex'); }
  private scare(v: Body, by: Body) { this.set.delete(v); this.threats.delete(v); const e = this.g.eras.here; if (isBeast(v)) e?.eco.bolt(v, by as Beast, 7); else this.g.reef.eco.bolt(v, by as Creature, 7); }
  /** Who the pack should go for. */
  private quarry(): Body | null { const n = this.nemesis; if (this.opening) return this.opening.who; for (const b of this.threats.keys()) return b; if (n && n.world === this.g.dir.world && n.who.away <= 0 && this.near(n.who) < 75) return n.who; for (const b of this.set.keys()) if (this.near(b) < 60) return b; let best: Body | null = null, d = 38; for (const b of this.bodies) { const at = isBeast(b) ? b.wits.foe : b.mind.foe; if (b !== this.g.me && b.away <= 0 && at === this.g.me && this.near(b) < d) { best = b; d = this.near(b); } } return best; }
  /** The long call. Bonded animals and your own kind drop everything and come. @returns how many. */
  whistle() {
    const g = this.g, me = g.me; if (!this.living || g.busy || this.call > 0) return 0; this.call = 2.2; this.rallies++; const far = world.has('apex') ? 95 : 60, foe = this.quarry(), kin = this.bodies.filter((b) => b !== foe && this.friendly(b)).sort((a, b) => this.near(a) - this.near(b)), come = kin.filter((b, i) => this.near(b) < far || (i < 2 && this.near(b) < 170)).slice(0, 8);
    for (const b of come) { this.bonded.add(b); this.allies.set(b, 16); b.vigor = 1; b.glow = Math.max(b.glow, 0.7); b.act = Math.max(b.act, 0.6); if (foe) this.sic(b, foe); } if (!foe && isBeast(me)) g.eras.here!.eco.rally(me, far);
    for (let i = 0; i < 3; i++) this.fx.rings.fire(1, me.pos, D.set(0, 1, 0), 0, me.size * 0.3, 9 + i * 7 + me.size, 1.1 + i * 0.25, i % 2 ? '#FFB84D' : '#6CF6FF', i * 0.14, 0.7); this.fx.pulses.fire(me.pos, 34, 80, '#FFB84D', 1.1); me.act = 1; g.audio.whistle(g.form); g.feel('rally'); g.deed('ability', g.form);
    const n = come.length, who = n ? g.nameOf((come[0].form ?? 'dolphin') as FormId, come[0]).toLowerCase() : ''; g.hud.toast(n ? `${n} ${n === 1 ? 'answers' : 'answer'} your call` : 'No one near enough to answer', n ? (foe ? `Your ${who} pack turns on ${this.nemesis?.who === foe ? this.nemesis.name : `the ${this.title(foe).toLowerCase()}`}` : `They are with you, and will fight beside you`) : 'Save one of your kind, or call closer to them'); return n;
  }
  private sic(b: Body, foe: Body) { if (isBeast(b)) { if (b.wits.foe !== foe) { b.wits.rest(); b.wits.foe = foe as Beast; b.wits.wound = 0.3; b.wits.become('defending'); } b.wits.left = 12; } else { if (b.mind.foe !== foe) { b.mind.rest(); b.mind.foe = foe as Creature; b.mind.wound = 0.3; b.mind.become('defending'); } b.mind.left = 12; } }

  // ------------------------------------------------------------ calling things down on yourself
  /** An apex hunter, close ahead and looking at you. */
  spawn() {
    const g = this.g, me = g.me, e = g.eras.here; if (!this.living || g.busy) return null; const want = e ? (e.era === 'savanna' ? (me.form === 'lion' ? 'hyena' : 'lion') : isBeast(me) && me.m.gait === 'swim' ? 'mosasaurus' : 'trex') : 'shark', free = this.bodies.filter((b) => b !== me && this.nemesis?.who !== b && !b.yours && !this.allies.has(b)), b = free.filter((k) => kindOf(k) === want).sort((p, q) => this.near(p) - this.near(q))[0]; if (!b) return null;
    const back = 11 + b.size * 0.9 + me.size * 0.4, x = me.pos.x - Math.sin(me.yaw) * back, z = me.pos.z - Math.cos(me.yaw) * back, yaw = me.yaw + Math.PI; b.away = 0; if (isBeast(b)) { b.place(x, me.pos.y, z, yaw, e!); if (want === 'hyena') b.grown = 1.7; } else { const y = clamp(me.pos.y, g.reef.groundAt(x, z) + 1.6, -1.8); b.place(x, y, z, yaw); b.skin.mesh.visible = true; } b.vigor = 1; b.stun = 0.5;
    this.set.set(b, 45); this.goad(b, 0.7); this.burst(b.pos, 5 + b.size, '#FF5A1E'); this.shake(0.8); g.audio.summon(kindOf(b), b.size); g.feel('nemesis', 0.8); return b;
  }
  /** Keep this one's attention on the player. */
  private goad(b: Body, wait = 0.8) {
    const me = this.g.me; if (isBeast(b)) { const w = b.wits; if (w.foe !== me || (w.state !== 'defending' && w.state !== 'counter-attacking')) { w.rest(); w.foe = me as Beast; w.wound = wait; w.become('defending'); } w.left = 16; /* over the 14 at which outnumbered hyenas lose their nerve */ w.wound = Math.min(w.wound, 3.2); b.home.lerp(me.pos, 0.02); } else { const m = b.mind; if (m.foe !== me || (m.state !== 'defending' && m.state !== 'counter-attacking')) { m.rest(); m.foe = me as Creature; m.wound = wait; m.become('defending'); } m.left = 12; b.anchor.lerp(P.set(me.pos.x, 0, me.pos.z), 0.02); }
  }

  /** Nothing lands for a while. */ shield(sec: number) { this.safe = Math.max(this.safe, sec); }
  /** Drop out of sight: whoever was after the player forgets, and nobody new starts. @returns how many were shaken off. */
  hide(sec: number) { this.veil = Math.max(this.veil, sec); return this.lose(); }
  get veiled() { return this.veil > 0; }
  /** The same, but also when the body has hidden itself: an octopus gone the colour of the rock, a crab under the sand. */ get hidden() { const me = this.g.me; return this.veil > 0 || (!isBeast(me) && me.stealth); }
  private lose() { const g = this.g, me = g.me; let n = 0; this.threats.clear(); this.set.clear(); for (const b of this.bodies) { if (b === me) continue; if (isBeast(b)) { if (b.wits.foe === me && b.wits.state !== 'fleeing') { b.wits.rest(); b.wits.wound = 3; n++; } } else if (b.mind.foe === me && b.mind.state !== 'fleeing') { b.mind.rest(); b.mind.wound = 3; n++; } } const pod = g.reef.eco.pod; if (pod.active && pod.foe === me) { pod.stop(); n++; } return n; }

  step(dt: number) {
    this.veil -= dt; if (this.living && this.hidden) this.lose(); this.window -= dt; this.wait -= dt; this.safe -= dt; this.call -= dt; this.prowl -= dt; if (this.opening && ((this.opening.left -= dt) <= 0 || this.opening.who.away > 0)) this.opening = null; if (!this.living) { this.threats.clear(); return; } const me = this.g.me, list = this.bodies;
    for (const [b, t] of this.threats) { const angry = (isBeast(b) ? b.wits.state : b.mind.state) === 'counter-attacking'; if (t.phase === 'go') t.t += dt; if (!angry || b.away > 0 || b.stun > 0 || t.t > 2.4 || !list.includes(b)) this.threats.delete(b); }
    for (const [b, left] of this.set) { if (left - dt <= 0 || b.away > 0 || !list.includes(b)) { this.set.delete(b); continue; } this.set.set(b, left - dt); if (b.stun <= 0) this.goad(b); }
    const n = this.nemesis; if (n && n.world === this.g.dir.world && !this.hidden) { if (n.who === me || n.who.away > 0) { if (n.who === me) this.nemesis = null; else this.reclaim(); } else { if (this.prowl < -16) this.prowl = 7; if (this.prowl <= 0 && n.who.stun <= 0 && this.near(n.who) < (isBeast(n.who) ? 66 : 44)) this.goad(n.who, 1.4); else if (this.prowl > 0 || this.near(n.who) >= 44) { const h = isBeast(n.who) ? n.who.home : n.who.anchor; h.x += (me.pos.x - h.x) * Math.min(1, dt * 0.4); h.z += (me.pos.z - h.z) * Math.min(1, dt * 0.4); } } }
    const foe = this.allies.size ? this.quarry() : null; let i = 0; for (const [b, left] of this.allies) { if (left - dt <= 0 || b.away > 0 || b === me || !list.includes(b)) { this.allies.delete(b); continue; } this.allies.set(b, left - dt); if (foe) this.sic(b, foe); else if (!isBeast(b)) { const m = b.mind; if (m.foe) m.rest(); const a = me.yaw + (i % 2 ? 1 : -1) * (0.9 + 0.35 * (i >> 1)), r = 3 + b.size * 0.7 + me.size * 0.5; m.urge = true; m.left = 1; m.keen = 2; m.goal.set(me.pos.x - Math.sin(a) * r, Math.min(me.pos.y, -1.4), me.pos.z - Math.cos(a) * r); const d = m.goal.distanceTo(b.pos); m.pace = clamp(0.8 + d * 0.1, 0.8, 2); m.boost = d > 10; } i++; }
  }
  private shake(k: number) { const c = this.g.eras.here?.chase ?? this.g.chase; c.shake = Math.max(c.shake, k); }
  private burst(at: Vector3, r: number, color: string) { const F = this.fx, cam = F.cam; P.copy(cam.position).sub(at).normalize(); const n = P.clone(), o = at.clone(); F.rings.fire(0, o, n, 0, 0.2, r, 0.55, color, 0, 1.6); F.rings.fire(0, o, n, 0, 0.1, r * 0.6, 0.4, '#FFFFFF', 0.05, 1.2); F.pulses.fire(o, 40, r * 5, color, 1.4); }
  private sparks(at: Vector3, size: number) { const F = this.fx; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, y = Math.random() * 2 - 1, v = (3 + Math.random() * 7) * Math.sqrt(Math.max(1, size / 3)); F.fx.emit(3, at.x, at.y, at.z, Math.cos(a) * v, y * v * 0.8, Math.sin(a) * v, 0.05 + Math.random() * 0.08, 0.5 + Math.random() * 0.6, 0.6 + Math.random() * 0.4); } }
  /** Draw the marks for the world about to be shown. */
  prepare() {
    if (!this.living) return; const F = this.fx, S = F.scene; let M = this.marks.get(S); if (!M) this.marks.set(S, (M = new Marks(S))); M.begin(); const ring = (b: Body) => Math.max(0.5, b.size * 0.62), n = this.nemesis, up = (b: Body) => P.copy(b.pos).setY(b.pos.y + (isBeast(b) && b.m.gait === 'ground' ? b.size * 0.04 : 0));
    for (const [b, t] of this.threats) M.add(WARN, up(b), ring(b) * 1.7, t.phase === 'coil' ? clamp(t.t / WINDUP, 0.05, 1) : 1); if (n && n.world === this.g.dir.world && n.who.away <= 0) M.add(CROWN, up(n.who), ring(n.who) * 1.45); if (this.opening) M.add(COUNTER, up(this.opening.who), ring(this.opening.who) * 1.5, this.opening.left / OPENING); for (const b of this.allies.keys()) M.add(BOND, up(b), ring(b) * 1.05); if (!this.g.eras.here && this.g.dir.world === 'ocean') this.g.quest?.hunt.marks(M); M.end(F.cam);
  }
}
