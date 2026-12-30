import { Vector3 } from 'three';
import { calmSec, MOVE_DEFS, pickMove, telegraphSec, type HuntCore, type HuntMove } from '../creatures/HuntCore';
import type { BiomeId } from '../core/biomes';
import { FORMS, isInsect } from '../core/forms';
import { G } from '../core/globals';
import { clamp, damp, lerp, smooth, TAU, wrapPi } from '../core/math';
import { BUBBLE, INK, SAND, SPARK } from '../worlds/Effects';
import { COUNTER, WARN, type Marks } from '../worlds/Marks';
import { Titan, type TitanId } from '../worlds/Titans';
import type { Game } from './Game';

export type Phase = 'arrive' | 'circle' | 'windup' | 'strike' | 'recover' | 'stagger' | 'dying' | 'leave';
type Move = 'sweep' | 'vortex' | 'lunge' | 'bite' | 'beam' | 'surge' | 'shakeoff' | 'dive';
interface MoveDef { name: string; /** Seconds of attack. */ sec: number; /** Metres it wants between you when it winds up. */ from: number; hint: string }
const MOVES: Record<Move, MoveDef> = {
  sweep: { name: 'Tentacle Sweep', sec: 1.25, from: 18, hint: 'Dash through the arms' }, vortex: { name: 'Ink Vortex', sec: 2.8, from: 18, hint: 'Swim out of the pull' },
  lunge: { name: 'Charging Lunge', sec: 1.35, from: 24, hint: 'Dash aside' }, bite: { name: 'Shockwave Bite', sec: 1.7, from: 15, hint: 'Dash through the wave' },
  beam: { name: 'Abyssal Beam', sec: 2.0, from: 23, hint: 'Keep moving across it' }, surge: { name: 'Vortex Surge', sec: 2.6, from: 16, hint: 'Get clear, then dash' },
  shakeoff: { name: MOVE_DEFS.shakeoff.name, sec: MOVE_DEFS.shakeoff.sec, from: 11, hint: MOVE_DEFS.shakeoff.hint }, dive: { name: MOVE_DEFS.dive.name, sec: MOVE_DEFS.dive.sec, from: 14, hint: MOVE_DEFS.dive.hint },
};
export const TITANS: Record<TitanId, { name: string; moves: [Move, Move]; hp: number; ring: number; rate: number; home: BiomeId[]; line: string }> = {
  kraken: { name: 'Colossal Kraken', moves: ['sweep', 'vortex'], hp: 420, ring: 23, rate: 1, home: ['wreck'], line: 'Eight arms rise out of the dark' },
  megalodon: { name: 'Ancient Megalodon', moves: ['lunge', 'bite'], hp: 400, ring: 22, rate: 3, home: ['shallows', 'kelp'], line: 'Something older than the reef is hunting' },
  leviathan: { name: 'Abyssal Leviathan', moves: ['beam', 'surge'], hp: 440, ring: 22, rate: 1.8, home: ['abyss'], line: 'The deep has opened its eyes' },
};
export const TITAN_IDS = Object.keys(TITANS) as TitanId[]; export const isTitan = (s: unknown): s is TitanId => typeof s === 'string' && s in TITANS;
/** Damage by ability slot, then a bite; how much more an open weak point takes; and how near each has to be. */
const DAMAGE = [7, 20, 36, 12], OPEN = 2.4, REACH = [34, 34, 34, 7];
/** Seconds of sea time before the first one comes unasked, and between them after that. */
const FIRST = 210, EVERY = [150, 210] as const; const WINDUP = 2.1, FLOOR = 0.08;
export interface BossModel { id: TitanId; name: string; k: number; level: 1 | 2; phase: Phase; /** What it is doing, in words. */ status: string; hint: string; /** 0..1 through the wind-up. */ wind: number; open: boolean; nodes: boolean[]; lock: number }
const D = new Vector3(), P = new Vector3(), A = new Vector3(), UP = new Vector3(0, 1, 0), R = Math.random;

/** One Leviathan at a time: how it comes, circles, warns and strikes, and what your abilities do to it. */
export class Leviathan {
  id: TitanId | null = null; phase: Phase = 'arrive'; hp = 0; level: 1 | 2 = 1; t = 0; move: Move | null = null; lock = -1; readonly pos = new Vector3(); private readonly vel = new Vector3(); yaw = 0; private pitch = 0; private roll = 0; private readonly act = new Vector3(); private lit = 0; private pain = 0; private gone = 0; private spin = 0; private side = 1; private n = 0; private until = 0; private hold = 1; private far = 0; private age = 0; private landed = false; private tick = 0; private aimP = 0; private readonly dir = new Vector3();
  /** Seconds of sea time until the next comes by itself. */ wait = FIRST; auto = true; counters = 0; telegraphs = 0; hits = 0; dealt = 0; private rota = 0; private readonly titans = new Map<TitanId, Titan>();
  onSlain: (id: TitanId) => void = () => {};
  /** The orca fight, while there is one: its phases, its temper and its endurance come from there instead. See `OrcaCombat.ts`. */ tactile: HuntCore | null = null; /** Somebody else it is after for the moment. */ decoy: Vector3 | null = null; /** What it does, for the pod to hear. */ onStage: (s: 'warn' | 'strike' | 'land' | 'reel', m: HuntMove | null) => void = () => {};
  /** 0..1, how wide the jaws are, eased every step. */ jaw = 0; private snapT = 0; /** Held still with its mouth open, to be looked at. */ posed: { pos: Vector3; yaw: number } | null = null;
  constructor(private readonly g: Game) {}
  get active() { return this.id !== null; } get titan() { return this.id ? this.titans.get(this.id)! : null; } get def() { return this.id ? TITANS[this.id] : null; } get max() { return this.def?.hp ?? 1; }
  /** Its weak points can be hurt. */ get open() { return this.phase === 'windup' || this.phase === 'stagger' || (this.phase === 'recover' && this.t < 1.1); }
  private get fx() { return this.g.reef; }
  reset() { this.dismiss(); this.wait = FIRST; this.counters = this.telegraphs = this.hits = this.dealt = 0; }
  dismiss() { this.titan?.hide(); this.id = null; this.posed = this.tactile = this.decoy = null; this.lock = -1; this.move = null; }

  // ------------------------------------------------------------ coming and going
  /** Which one belongs here, taking turns where several might. */
  private pick(b: BiomeId): TitanId { const own = TITAN_IDS.filter((t) => TITANS[t].home.includes(b)); return b === 'shallows' ? TITAN_IDS[(this.rota++ + 1) % 3] : own[0] ?? 'megalodon'; }
  /** Call one up. @returns false where there is no sea for it. */
  spawn(kind?: TitanId): boolean {
    const g = this.g; if (g.dir.world !== 'ocean' || g.dir.busy) return false; if (this.id) this.dismiss(); const id = (this.id = kind ?? this.pick(g.reef.biomes.here)), me = g.body, yaw = g.chase.yaw.x; let T = this.titans.get(id); if (!T) this.titans.set(id, (T = new Titan(id, g.reef.scene)));
    for (const n of T.nodes) { n.hp = 1; n.flash = 0; } T.beam(0); this.hp = TITANS[id].hp; this.level = 1; this.lock = -1; this.n = this.age = this.far = this.gone = this.pain = this.lit = 0; this.side = R() < 0.5 ? -1 : 1; this.act.set(0, 0, 0); let best = -1e9; // come from wherever there is most water
    for (const a of [0, 0.5, -0.5, 1, -1, 1.7, -1.7]) { const x = me.pos.x - Math.sin(yaw + a) * 40, z = me.pos.z - Math.cos(yaw + a) * 40, s = -g.reef.groundAt(x, z) - Math.abs(a) * 9 - Math.max(0, g.reef.groundAt(lerp(x, me.pos.x, 0.5), lerp(z, me.pos.z, 0.5)) + 6) * 6; if (s > best) { best = s; this.pos.set(x, me.pos.y, z); } } this.pos.y = this.level_(this.pos.x, this.pos.z, me.pos.y); this.vel.set(0, 0, 0); this.yaw = this.toward(me.pos); this.pitch = this.roll = 0; this.enter('arrive', 2.6); this.pose();
    if (!g.staging) { g.audio.roar(id); g.feel('nemesis'); this.shake(1.2); g.hud.clearToast(); g.hud.trick(TITANS[id].name, TITANS[id].line, g.frozen); } g.dirty = 3; return true;
  }
  /** As near to `y` as there is room for something this deep in the body. */
  private level_(x: number, z: number, y: number) { const up = this.tactile?.lift ?? 0, r = this.id === 'leviathan' ? 2.4 : this.id === 'megalodon' ? lerp(2.6, 1.0, up) : 3.4, lo = this.fx.groundAt(x, z) + r + 0.4; return Math.max(Math.min(lo, -1.5), Math.min(y, -r - 1)); }
  private toward(q: Vector3) { return Math.atan2(this.pos.x - q.x, this.pos.z - q.z); }
  private enter(p: Phase, sec: number) { this.phase = p; this.t = 0; this.until = sec; this.landed = false; this.tick = 0; }

  // ------------------------------------------------------------ being hit
  /** One of the player's abilities has gone off, or a bite (3). @returns how many it reached: 0 or 1. */
  hit(slot: number): number {
    const T = this.titan, g = this.g; if (!T || this.phase === 'dying' || this.phase === 'leave' || g.dir.world !== 'ocean') return 0; const me = g.body, reach = REACH[slot] + me.size * 0.5; let i = -1, d = me.pos.distanceTo(this.pos) - T.look.size * 0.3;
    T.nodes.forEach((n, k) => { const q = n.at.distanceTo(me.pos); d = Math.min(d, q); if (n.hp > 0 && (i < 0 || q < T.nodes[i].at.distanceTo(me.pos))) i = k; }); if (d > reach) return 0; if (this.lock >= 0 && T.nodes[this.lock]?.hp > 0) i = this.lock;
    const open = this.open && i >= 0, was = this.phase, rank = g.kits.mastery.of(g.form).rank; let hurt = DAMAGE[slot] * (1 + 0.08 * (rank - 1)) * (open ? OPEN : 1); this.hits++; this.pain = open ? 1 : 0.55; const at = P.copy(i >= 0 ? T.nodes[i].at : this.pos).clone();
    if (open) {
      const n = T.nodes[i]; n.hp = Math.max(0, n.hp - (slot === 0 || slot === 3 ? 0.5 : 1)); n.flash = 1.4; if (n.hp <= 0) { if (this.lock === i) this.lock = T.nodes.findIndex((k) => k.hp > 0); if (T.nodes.every((k) => k.hp <= 0)) { hurt += 55; for (const k of T.nodes) k.hp = 1; } }
      if (was === 'windup') { const was2 = this.move!; this.counters++; T.beam(0); this.reel(2.6); g.hud.trick('Counter', `${MOVES[was2].name} broken`, g.frozen); g.audio.weakPoint(true); g.kits.earn(10); g.sandbox.freeze(slot === 2 ? 0.07 : 0.055, 0.3); this.shake(1.7); g.feel('counter'); this.move = null; } else { g.audio.weakPoint(false); g.sandbox.freeze(0.04, 0.12); this.shake(1); g.feel('hit'); } this.burst(at, true);
    } else { g.audio.thud(9, 0.6); this.shake(0.5); g.feel('strike', 0.8); this.burst(at, false); }
    this.vel.addScaledVector(D.copy(this.pos).sub(me.pos).normalize(), open ? 5 : 2); if (this.tactile) { hurt *= 0.4; this.tactile.wear(hurt); this.hp = this.tactile.hp; } else this.hp = Math.max(0, this.hp - hurt); this.dealt += hurt; if (this.level === 1 && this.hp < this.max * 0.5 && this.hp > 0) { this.level = 2; if (!g.staging) g.audio.roar(this.id!); this.fx.pulses.fire(this.pos, 34, 90, T.look.color, 1.6); }
    if (this.hp <= 0) this.slay(); g.dirty = Math.max(g.dirty, 2); return 1;
  }
  /** Stopped in its tracks: everything it had begun is called off. */
  reel(sec = 2.4) { if (!this.id || this.phase === 'dying' || this.phase === 'leave') return; this.titan!.beam(0); this.enter('stagger', sec); this.move = null; if (this.tactile) { this.tactile.move = null; this.tactile.warning = false; } this.onStage('reel', null); }
  /** The jaws shut on whatever is in front of them, now. */
  snap() { this.jaw = 1; this.snapT = 0.35; this.g.audio.jaws(); }
  /** Knocked by a blow. */
  shove(d: Vector3, v: number) { this.vel.addScaledVector(d, v); this.pain = Math.max(this.pain, 0.9); }
  private slay() {
    const T = this.titan!, g = this.g; this.enter('dying', 3.4); T.beam(0); this.lock = -1; g.sandbox.freeze(0.07, 0.9); this.shake(2.6); g.audio.roar(this.id!, true); g.feel('supernova'); for (const n of T.nodes) { this.burst(n.at, true); n.hp = 0; } this.fx.biomes.shed(this.pos, 26); for (let i = 0; i < 3; i++) this.fx.rings.fire(1, this.pos, UP, 0, 2, 20 + i * 8, 1.6 + i * 0.3, T.look.color, i * 0.2, 0.8); this.fx.pulses.fire(this.pos, 40, 130, T.look.color, 2); this.onSlain(this.id!);
  }
  private burst(at: Vector3, big: boolean) {
    const F = this.fx, T = this.titan!, n = D.copy(F.cam.position).sub(at).normalize().clone(), c = T.look.color, warm = this.id === 'leviathan' ? 0.05 : 0.9; F.rings.fire(0, at, n, 0, 0.3, big ? 7 : 3.2, 0.6, c, 0, 1.6); if (big) { F.rings.fire(0, at, n, 0, 0.2, 4, 0.42, '#FFFFFF', 0.05, 1.3); F.pulses.fire(at, 34, 46, c, 1.4); }
    for (let i = 0; i < (big ? 90 : 26); i++) { D.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar((big ? 7 : 4) * (0.4 + R())); F.fx.emit(SPARK, at.x, at.y, at.z, D.x, D.y, D.z, 0.06 + R() * 0.11, 0.6 + R() * 0.8, warm); } for (let i = 0; i < (big ? 70 : 20); i++) F.fx.emit(BUBBLE, at.x + (R() - 0.5) * 2, at.y + (R() - 0.5) * 2, at.z + (R() - 0.5) * 2, (R() - 0.5) * 5, R() * 3, (R() - 0.5) * 5, 0.03 + R() ** 3 * 0.16, 1 + R() * 1.6);
  }
  private shake(k: number) { const c = this.g.chase; c.shake = Math.max(c.shake, k); }

  // ------------------------------------------------------------ hitting back
  /** Land a blow on the player, unless they are shielded, hidden or mid-dash. It wounds; it never finishes. */
  private strike(k: number, push: Vector3) {
    const g = this.g, me = g.body, C = g.sandbox.combat; if (C.invulnerable || C.hidden || me.burst.active || me.air) { if (!this.landed) { this.landed = true; g.audio.dodge(); g.kits.earn(6); g.hud.trick('Slipped past', MOVES[this.move ?? 'sweep'].name, g.frozen); } return; }
    this.landed = true; const cost = this.tactile && this.move && this.move in MOVE_DEFS ? this.tactile.cost(this.move as HuntMove) : k * (this.level === 2 ? 1.15 : 1); me.vigor = Math.max(FLOOR, me.vigor - cost); me.jolt.addScaledVector(push, 11 / Math.max(1, Math.sqrt(me.size / 2.5))); me.stun = Math.max(me.stun, 0.25); this.shake(1.6 + cost * 2); g.hud.feed.hurt(cost); g.feel('hurt', 0.8 + cost); g.audio.thud(9, 1);
  }
  private blow(dt: number, me: { pos: Vector3; size: number }) {
    const m = this.move!, d = this.pos.distanceTo(me.pos), k = this.t / this.until, F = this.fx, T = this.titan!; D.copy(me.pos).sub(this.pos).multiplyScalar(1 / Math.max(d, 0.1)); const push = D.clone();
    if (m === 'sweep') { this.act.set(damp(this.act.x, 1, 9, dt), damp(this.act.y, 0.7, 6, dt), lerp(-1.5, 1.5, smooth(0.08, 0.75, k)) * this.side); this.vel.addScaledVector(push, 16 * dt); if (!this.landed && k > 0.28 && k < 0.72 && d < 20 + me.size * 0.3) { P.set(-push.z, 0, push.x).multiplyScalar(-this.side); this.strike(0.2, P.clone().add(push).normalize()); } if (R() < dt * 90) { const a = this.yaw + (R() - 0.5) * 2.4, r = 6 + R() * 8; F.fx.emit(BUBBLE, this.pos.x - Math.sin(a) * r, this.pos.y + (R() - 0.5) * 4, this.pos.z - Math.cos(a) * r, Math.cos(a) * 6 * this.side, R(), -Math.sin(a) * 6 * this.side, 0.04 + R() * 0.12, 1.2); } }
    else if (m === 'vortex' || m === 'surge') {
      const ink = m === 'vortex', last = !ink && k > 0.72; this.act.y = damp(this.act.y, ink ? 1.6 : 0, 5, dt); if (!last) { const pull = smooth(30, 8, d) * smooth(0, 0.15, k) * (ink ? 6.4 : 7.6); me.pos.addScaledVector(push, -pull * dt); me.pos.x += -push.z * pull * 0.7 * dt; me.pos.z += push.x * pull * 0.7 * dt; }
      for (let i = 0; i < 3; i++) if (R() < dt * 60) { const a = R() * TAU, r = 5 + R() * 13, y = (R() - 0.5) * 7; if (ink && R() < 0.42) F.fx.emit(INK, this.pos.x + Math.cos(a) * r * 0.6, this.pos.y + y, this.pos.z + Math.sin(a) * r * 0.6, -Math.sin(a) * 6 - Math.cos(a) * 3, y * -0.2, Math.cos(a) * 6 - Math.sin(a) * 3, 0.7 + R() * 0.8, 2.4 + R() * 1.6, R(), true); else F.fx.emit(R() < 0.5 ? BUBBLE : SPARK, this.pos.x + Math.cos(a) * r, this.pos.y + y, this.pos.z + Math.sin(a) * r, -Math.sin(a) * 9 - Math.cos(a) * 6, y * -0.3, Math.cos(a) * 9 - Math.sin(a) * 6, 0.06 + R() * 0.09, 1.3, ink ? 0.9 : 0.05); }
      this.tick -= dt; if (this.tick <= 0) { this.tick = 0.45; F.rings.fire(0, this.pos, UP, 0, last ? 2 : 17, last ? 26 : 3, 0.9, T.look.color, 0, 0.9); if (!last && d < 7.5) this.strike(0.07, push.clone().negate().add(UP).normalize()); } if (last && !this.landed && d < 20) this.strike(0.2, push); }
    else if (m === 'lunge') { const go = smooth(0, 0.1, k) * smooth(1, 0.72, k); this.vel.copy(this.dir).multiplyScalar(36 * go); if (!this.landed) { T.mouth(P); if (P.distanceTo(me.pos) < 4.2 + me.size * 0.3 || d < 4.4) this.strike(0.27, A.copy(this.dir).add(UP).normalize().clone()); } if (R() < dt * 120) F.fx.emit(BUBBLE, this.pos.x + (R() - 0.5) * 5, this.pos.y + (R() - 0.5) * 4, this.pos.z + (R() - 0.5) * 5, -this.dir.x * 4, R() * 2, -this.dir.z * 4, 0.04 + R() * 0.12, 1.4); }
    else if (m === 'bite') { T.mouth(P); if (this.tick === 0) { this.tick = 1; this.snapT = 0.25; this.onStage('land', 'bite'); for (let i = 0; i < 3; i++) F.rings.fire(1, P, UP, 0, 1, 30, 1.3, T.look.color, i * 0.1, 0.8); F.rings.fire(0, P, UP, 0, 1, 32, 1.35, '#FFFFFF', 0, 1); F.pulses.fire(P, 24, 40, T.look.color, 2); this.shake(1.4); this.g.audio.thud(12, 1); for (let i = 0; i < 60; i++) { const a = R() * TAU; F.fx.emit(SAND, P.x, P.y, P.z, Math.cos(a) * 14 * R(), (R() - 0.5) * 6, Math.sin(a) * 14 * R(), 0.5, 1.3); } } const r = this.t * 23, q = P.distanceTo(me.pos); if (!this.landed && r < 32 && Math.abs(q - r) < 1.8) this.strike(0.18, push); }
    else if (m === 'shakeoff') { /* coiled one way in the warning, it goes round the other, twice, and nothing can hold on */
      this.roll = this.side * (-0.7 + (TAU * 2 + 0.7) * smooth(0, 0.86, k)); this.forward(A); this.vel.lerp(P.copy(A).multiplyScalar(5), 1 - Math.exp(-2 * dt)); if (this.tick === 0 && this.t > 0.22) { this.tick = 1; this.onStage('land', 'shakeoff'); for (let i = 0; i < 3; i++) F.rings.fire(0, this.pos, A, (i - 1) * 9, 2, 13, 0.8, i % 2 ? '#F7FBF9' : '#BFF6FF', i * 0.12, 1.1); this.shake(1.2); }
      if (!this.landed && this.t > 0.22 && k < 0.8 && d < T.look.size * 0.5 + 3) { P.copy(me.pos).sub(this.pos); P.addScaledVector(A, -clamp(P.dot(A), -T.look.size * 0.5, T.look.size * 0.5)); if (P.length() < 6.5) this.strike(0.19, P.normalize().clone()); } for (let i = 0; i < 4; i++) { const a = R() * TAU, u = (R() - 0.5) * T.look.size * 0.8; D.set(Math.cos(a), Math.sin(a), 0).applyEuler(T.root.rotation); F.fx.emit(BUBBLE, this.pos.x + A.x * u + D.x * 2.4, this.pos.y + A.y * u + D.y * 2.4, this.pos.z + A.z * u + D.z * 2.4, D.x * 9, D.y * 9, D.z * 9, 0.04 + R() * 0.14, 1.1); } }
    else if (m === 'dive') { this.dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); this.vel.lerp(P.copy(this.dir).multiplyScalar(this.t < 2 ? 9 : 4), 1 - Math.exp(-1.6 * dt)); this.pitch = damp(this.pitch, this.t < 1.8 ? -0.55 : 0.1, 2.4, dt); this.yaw = wrapPi(this.yaw + this.side * 0.4 * dt); if (R() < dt * 70) F.fx.emit(BUBBLE, this.pos.x + (R() - 0.5) * 4, this.pos.y + 1.5, this.pos.z + (R() - 0.5) * 4, 0, 2, 0, 0.05 + R() * 0.12, 2); if (this.tactile && this.tactile.lift > 0.7 && this.t > 1.2) this.reel(2.2); }
    else { const on = smooth(0, 0.08, k) * smooth(1, 0.9, k); this.turn(me.pos, 0.42, dt, 0.5); T.beam(on, 1.1 + 0.15 * Math.sin(this.t * 40), 46); T.mouth(P); this.forward(A); const along = D.copy(me.pos).sub(P).dot(A), off = D.addScaledVector(A, -along).length(); this.tick -= dt; if (on > 0.7 && along > 0 && along < 46 && off < 1.6 + me.size * 0.22 && this.tick <= 0) { this.tick = 0.4; this.strike(0.1, push); } if (R() < dt * 90) { const u = R() * 40; F.fx.emit(SPARK, P.x + A.x * u, P.y + A.y * u, P.z + A.z * u, (R() - 0.5) * 5, (R() - 0.5) * 5, (R() - 0.5) * 5, 0.12, 0.7, 0.03); } this.shake(0.35 * on); }
  }
  forward(o: Vector3) { const c = Math.cos(this.pitch); return o.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  private turn(q: Vector3, rate: number, dt: number, pitch = 1) { const e = wrapPi(this.toward(q) - this.yaw), s = clamp(e * 3, -rate, rate); this.yaw = wrapPi(this.yaw + s * dt); this.roll = damp(this.roll, clamp(s * 0.28, -0.4, 0.4), 3, dt); const d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z); this.aimP = clamp(Math.atan2(q.y - this.pos.y, d), -0.6, 0.6) * pitch; this.pitch = damp(this.pitch, this.aimP, 3, dt); }

  // ------------------------------------------------------------ time
  step(dt: number, quiet: boolean) {
    const g = this.g, sea = g.dir.world === 'ocean' && !g.dir.busy, me = g.body; if (this.posed) { this.stand(dt); return; } if (!this.id) { if (sea && !quiet && this.auto && !me.flyer && !isInsect(me.form) && !me.afoot && me.gait !== 'crab' && me.size > 0.15 && FORMS[g.form].world === 'ocean' && (this.wait -= dt) <= 0) { this.wait = lerp(EVERY[0], EVERY[1], R()); this.spawn(); } return; }
    const T = this.titan!, X = this.def!, C = this.tactile, foe = C && this.decoy ? this.decoy : me.pos; this.t += dt; this.age += dt; if (C) { this.hp = C.hp; const was = this.level; this.level = C.phase > 1 ? 2 : 1; if (was === 1 && this.level === 2 && !g.staging) g.audio.roar(this.id); if (C.over && this.phase !== 'dying' && this.phase !== 'leave') this.slay(); }  for (const n of T.nodes) n.flash = Math.max(0, n.flash - dt * 1.6); this.pain = Math.max(0, this.pain - dt * 3.4); const d = this.pos.distanceTo(me.pos), over = me.pos.y > 1 || me.flyer; this.far = d > 85 || !sea || over ? this.far + dt : Math.max(0, this.far - dt * 2);
    if ((this.far > 14 || (this.age > 260 && !C && this.phase === 'circle')) && this.phase !== 'dying' && this.phase !== 'leave') { this.enter('leave', 3); this.lock = -1; T.beam(0); if (sea) g.hud.toast(`${X.name} has gone`, 'It sinks back out of sight, and will return'); }
    const speed2 = this.level === 2 ? 1.25 : 1; this.lit = damp(this.lit, this.phase === 'windup' ? 0.35 + 0.65 * smooth(0, 0.6, this.t / this.until) : this.phase === 'stagger' ? 1 : this.phase === 'recover' ? 0.55 : 0.08, 7, dt); if (this.phase !== 'strike') { this.act.x = damp(this.act.x, this.phase === 'windup' ? 0.45 : 0, 3, dt); this.act.y = damp(this.act.y, this.phase === 'windup' ? 0.9 : this.phase === 'stagger' ? 0.5 : 0, 3, dt); this.act.z = damp(this.act.z, this.phase === 'windup' && this.move === 'sweep' ? -1.4 * this.side : 0, 3, dt); }
    switch (this.phase) {
      case 'arrive': this.turn(me.pos, 1.6, dt); this.go(me.pos, X.ring, 17, dt); if (this.t > this.until && d < X.ring + 10) this.circle(); else if (this.t > 9) this.circle(); break;
      case 'circle': { /* hemmed in by a pod it goes slower, and shows its side */ const ring = C ? 14 : X.ring, held = C && C.podSize && C.command === 'surround' ? 0.62 : 1; this.spin += this.side * dt * (0.42 * speed2 * held * (C ? 1.25 : 1)); A.set(me.pos.x + Math.sin(this.spin) * ring, me.pos.y + 1.5 * Math.sin(this.t * 0.6), me.pos.z + Math.cos(this.spin) * ring); D.copy(A).sub(this.pos); const l = D.length(); D.multiplyScalar(Math.min(l * 1.1, 11 * speed2 * held) / Math.max(l, 0.01)); this.vel.lerp(D, 1 - Math.exp(-2 * dt)); if (this.id === 'kraken') this.turn(me.pos, 1.2, dt); else this.turn(P.copy(this.pos).addScaledVector(this.vel, 2).lerp(foe, smooth(this.until - 0.8, this.until, this.t)), 1.5, dt, 0.6); if (this.t > this.until && d < X.ring * 1.9) this.warn(); break; }
      case 'windup': { const m = MOVES[this.move!]; this.turn(foe, C ? 2.6 : 1.9, dt); this.go(foe, m.from, 7, dt); if (this.move === 'shakeoff') this.roll = damp(this.roll, -0.7 * this.side, 5, dt); if (this.t > this.until) { this.dir.copy(foe).sub(this.pos).normalize(); const s = m.sec; this.enter('strike', s); if (C) { C.warning = false; this.onStage('strike', this.move as HuntMove); } if (!g.staging) g.audio.titanStrike(this.move!); } break; }
      case 'strike': this.blow(dt, me); if (this.phase !== 'strike') break; if (this.t > this.until) { T.beam(0); this.enter('recover', (C ? 1.4 : 1.7) / speed2); this.move = null; this.roll = wrapPi(this.roll); if (C) C.move = null; } if (this.move !== 'lunge' && this.move !== 'dive') this.vel.multiplyScalar(Math.exp(-2.4 * dt)); break;
      case 'recover': this.turn(me.pos, 0.7, dt); this.vel.multiplyScalar(Math.exp(-1.6 * dt)); if (this.t > this.until) this.circle(); break;
      case 'stagger': this.vel.multiplyScalar(Math.exp(-1.8 * dt)); this.roll = damp(this.roll, 0.55 * this.side * smooth(this.until, this.until - 1, this.t), 3, dt); this.pitch = damp(this.pitch, 0.25, 2, dt); if (R() < dt * 26) { const n = T.nodes[Math.floor(R() * 3)].at; this.fx.fx.emit(BUBBLE, n.x, n.y, n.z, (R() - 0.5) * 2, 1 + R() * 2, (R() - 0.5) * 2, 0.05 + R() * 0.1, 1.6); } if (this.t > this.until) this.circle(); break;
      case 'dying': { const k = clamp(this.t / this.until, 0, 1); this.gone = smooth(0.12, 1, k) * 0.92; this.vel.multiplyScalar(Math.exp(-2 * dt)); this.pos.y -= dt * 0.7; this.roll += dt * 0.35 * this.side; if (R() < dt * 60) { A.set((R() - 0.5) * 6, (R() - 0.5) * 4, (R() - 0.5) * T.look.size).applyEuler(T.root.rotation).add(this.pos); this.fx.fx.emit(SPARK, A.x, A.y, A.z, (R() - 0.5) * 2, 1 + R() * 3, (R() - 0.5) * 2, 0.10 + R() * 0.12, 1.6, this.id === 'leviathan' ? 0.05 : 0.9); } if (k >= 1) { this.wait = lerp(EVERY[0], EVERY[1], R()); this.dismiss(); return; } break; }
      case 'leave': this.gone = clamp(this.t / this.until, 0, 1); this.vel.set(0, -5, 0); if (this.t > this.until) { this.wait = lerp(EVERY[0], EVERY[1], R()); this.dismiss(); return; } break;
    }
    this.pos.addScaledVector(this.vel, dt); if (this.phase !== 'leave' && this.phase !== 'dying') this.pos.y = damp(this.pos.y, this.level_(this.pos.x, this.pos.z, this.phase === 'strike' && this.move === 'lunge' ? this.pos.y : this.phase === 'strike' && this.move === 'dive' ? -60 : lerp(me.pos.y + 0.6, -0.5, C?.lift ?? 0)), this.move === 'dive' ? 0.8 : 2.4, dt); else this.pos.y = Math.max(this.pos.y, this.fx.ter.height(this.pos.x, this.pos.z) - 5);
    if (this.phase !== 'strike' && this.phase !== 'dying') { const near = C ? 0 : T.look.size * 0.36 + me.size * 0.4; if (d < near && d > 0.1) this.pos.addScaledVector(D.copy(this.pos).sub(me.pos).setY(0).normalize(), (near - d) * Math.min(1, dt * 5)); } this.chew(dt); this.pose(); this.follow(dt);
  }
  /** The mouth. Shut while it circles, wide for as long as it is warning you, and then very suddenly shut again. */
  private chew(dt: number) {
    if (this.snapT > 0) { this.snapT -= dt; this.jaw = damp(this.jaw, this.snapT > 0.2 ? 1 : 0, 30, dt); return; } const w = this.t / this.until, bites = this.move === 'lunge' || this.move === 'bite';
    const want = this.phase === 'windup' ? (bites ? smooth(0, 0.55, w) : 0.25) : this.phase === 'strike' ? (this.move === 'lunge' ? (this.landed ? 0 : smooth(1, 0.72, w)) : this.move === 'bite' ? 0.15 : 0.3) : this.phase === 'stagger' ? 0.42 : this.phase === 'dying' ? 0.5 : 0.10 + 0.05 * Math.sin(this.age * 1.3); this.jaw = damp(this.jaw, want, want > this.jaw ? 6 : 22, dt);
  }
  /** Bring it up close and open its mouth, for a good look. */
  pin(pos: Vector3, yaw: number) { if (this.id !== 'megalodon' && !this.spawn('megalodon')) return false; this.posed = { pos: pos.clone(), yaw }; this.move = null; this.enter('circle', 1e9); this.lit = 0; this.stand(0); return true; }
  private stand(dt: number) { const o = this.posed!, T = this.titan; if (!T) { this.posed = null; return; } this.age += dt; this.pos.copy(o.pos); this.yaw = o.yaw; this.pitch = 0.04; this.roll = 0; this.jaw = 1; this.lit = this.pain = this.gone = 0; this.pose(); }
  /** Hold off at a distance, facing. */
  private go(q: Vector3, r: number, v: number, dt: number) { D.copy(q).sub(this.pos); const l = Math.max(D.length(), 0.1), w = clamp((l - r) * 1.3, -v, v); this.vel.lerp(D.multiplyScalar(w / l), 1 - Math.exp(-2.6 * dt)); }
  private circle() { const me = this.g.body; this.spin = Math.atan2(this.pos.x - me.pos.x, this.pos.z - me.pos.z); if (R() < 0.35) this.side *= -1; const C = this.tactile; this.enter('circle', C ? calmSec(C.phase, C.difficulty, C.moves) : (this.level === 2 ? 1.5 : 2.4) + R() * 1.2); }
  /** Show what is coming, and light the places that can stop it. */
  warn(m?: Move) { const X = this.def; if (!X) return; const C = this.tactile; this.move = m ?? (C ? (pickMove('megalodon', C.phase, C.moves++) as Move) : X.moves[this.n++ % 2]); this.telegraphs++; this.hold = C ? telegraphSec(C.phase, C.difficulty) : this.level === 2 ? WINDUP * 0.8 : WINDUP; this.enter('windup', this.hold); if (C) { C.move = this.move as HuntMove; C.warning = true; this.onStage('warn', C.move); }
    if (this.id === 'megalodon' && this.move !== 'dive') { /* a ring of warning, amber and then red, closing on the open mouth */ const T = this.titan!; T.mouth(P); this.forward(A); const h = this.hold; this.fx.rings.fire(0, P, A, 0, 9, 2.4, h, '#FFB02E', 0, 1.5); this.fx.rings.fire(0, P, A, 0, 11, 2.0, h * 0.62, '#FF3B1E', h * 0.36, 1.7); this.fx.pulses.fire(P, 26, 34, '#FF6A2E', 1.2); } if (!this.g.staging) { this.g.audio.titanWarn(this.id!); this.g.feel('telegraph'); } }
  private pose() { const T = this.titan; if (!T) return; T.pose({ pos: this.pos, yaw: this.yaw, pitch: this.pitch, roll: this.roll, act: this.act, rate: this.def!.rate * (this.phase === 'stagger' || this.phase === 'dying' ? 0.45 : 1), lit: this.lit, hurt: this.pain, gone: this.gone, scale: 1, jaw: this.id === 'megalodon' ? this.jaw : 0 }); }

  // ------------------------------------------------------------ aiming
  /** Hold the view on a weak point; asked again it moves to the next, and after the last it lets go. @returns false with nothing to hold. */
  aim(): boolean { const T = this.titan; if (!T || this.phase === 'dying' || this.phase === 'leave') return false; let i = this.lock + 1; while (i < T.nodes.length && T.nodes[i].hp <= 0) i++; this.lock = i < T.nodes.length ? i : -1; this.g.audio.lock(this.lock >= 0); this.g.feel('tick'); return true; }
  private follow(dt: number) { const g = this.g, T = this.titan; if (this.lock < 0 || !T || g.input.viewing || g.dir.world !== 'ocean') return; const q = T.nodes[this.lock].at, me = g.body.pos, c = g.chase; if (g.input.direct) { const b = g.body, k = Math.min(1, 3.4 * dt); g.input.lead(clamp(wrapPi(Math.atan2(me.x - q.x, me.z - q.z) - b.yaw), -1.2, 1.2) * k, clamp(clamp(Math.atan2(q.y - me.y, Math.hypot(q.x - me.x, q.z - me.z)), -1, 0.9) - b.pitch, -0.6, 0.6) * k); return; } const y = wrapPi(Math.atan2(me.x - q.x, me.z - q.z) - c.yaw.x - c.cine), p = clamp(Math.atan2(q.y - me.y, Math.hypot(q.x - me.x, q.z - me.z)), -0.7, 0.6) - c.aim, k = Math.min(1, 3.4 * dt); g.input.turn.x += clamp(y, -1.2, 1.2) * k; g.input.turn.y += clamp(p, -0.6, 0.6) * k * 0.6; }
  /** Rings on the open weak points, and one on whichever is held. */
  marks(M: Marks) { const T = this.titan; if (!T || this.phase === 'dying' || this.phase === 'leave') return; const w = clamp(this.t / this.until, 0.05, 1); T.nodes.forEach((n, i) => { if (n.hp <= 0) return; if (this.phase === 'windup') M.add(WARN, n.at, n.r * 3.2, w); if (this.lock === i || this.phase === 'stagger') M.add(COUNTER, n.at, n.r * 2.6, this.phase === 'stagger' ? clamp(1 - w, 0, 1) : 1); }); }

  get model(): BossModel | null {
    const X = this.def, T = this.titan; if (!X || !T || this.g.dir.world !== 'ocean') return null; const m = this.move ? MOVES[this.move] : null, S: Record<Phase, string> = { arrive: 'Rising from the deep', circle: 'Circling you', windup: `${m?.name} incoming`, strike: m?.name ?? '', recover: 'Recovering', stagger: 'Staggered', dying: 'Defeated', leave: 'Sinking away' };
    return { id: this.id!, name: X.name, k: this.hp / X.hp, level: this.level, phase: this.phase, status: S[this.phase], hint: this.phase === 'windup' ? (this.tactile && this.move && this.move in MOVE_DEFS ? MOVE_DEFS[this.move as HuntMove].hint : 'Hit a glowing weak point') : this.phase === 'stagger' ? 'Weak points open, strike now' : this.phase === 'strike' ? m!.hint : this.phase === 'recover' ? 'Weak points still lit' : this.phase === 'dying' ? 'The tide is yours' : 'Weak points light before it strikes', wind: this.phase === 'windup' ? clamp(this.t / this.until, 0, 1) : 0, open: this.open, nodes: T.nodes.map((n) => n.hp > 0), lock: this.lock };
  }
  /** Skip ahead to the moment that matters; for review tools. */
  pause(at: Phase | 'open', m?: Move) { if (!this.id) return false; if (at === 'windup' || at === 'open') { this.warn(m); this.t = this.until * 0.55; } else if (at === 'stagger') this.enter('stagger', 2.6); else if (at === 'circle') this.circle(); this.g.dirty = 3; return true; }
  get state() { const T = this.titan, v = new Vector3(), cam = this.fx.cam; return { active: this.active, jaw: +this.jaw.toFixed(3), tactile: !!this.tactile, stage: this.tactile?.phase ?? null, id: this.id, name: this.def?.name ?? null, hp: this.hp, max: this.def?.hp ?? 0, phase: this.id ? this.phase : null, move: this.move, level: this.level, open: this.id ? this.open : false, lock: this.lock, counters: this.counters, telegraphs: this.telegraphs, hits: this.hits, dealt: this.dealt, wait: this.wait, position: this.pos.toArray(), distance: this.id ? this.pos.distanceTo(this.g.body.pos) : null, nodes: T?.nodes.map((n) => { v.copy(n.at).project(cam); return { hp: n.hp, at: n.at.toArray(), screen: [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight], ahead: v.z < 1 }; }) ?? [], time: G.uTime.value }; }
}
