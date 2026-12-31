import { Vector3 } from 'three';
import { kitOf, type Ability, type Fx, type Kit, type Passive } from '../core/abilities';
import type { Deed } from '../core/facts';
import type { FormId } from '../core/forms';
import { clamp, damp, TAU } from '../core/math';
import { Mastery, PERKS, perkLine } from '../core/mastery';
import type { Creature } from '../creatures/Creature';
import type { Beast } from '../eras/Beast';
import type { KitModel } from '../ui/AbilityBar';
import { Cracks } from '../worlds/Cracks';
import { BUBBLE, SAND, SPARK, SPRAY } from '../worlds/Effects';
import type { Game } from './Game';
import { magic } from '../ui/Magic';

type Body = Creature | Beast;
const isBeast = (b: Body): b is Beast => 'species' in b, UP = new Vector3(0, 1, 0), D = new Vector3(), P = new Vector3();
/** Experience for what you do; an ability is worth more for each animal it reaches, up to eight. */
const XP = { signature: 2, ability: 6, touched: 1.5, combo: 8, alive: 3 }, DEEDS: Partial<Record<Deed, number>> = { strike: 9, feed: 14, breach: 6, 'echo-catch': 8, pack: 5, dive: 6, stalk: 8 };
/** Seconds within which a different ability chains, and between payments for staying alive. */
const CHAIN = 3.5, ALIVE = 20, WAIT = 0.25;

/**
 * Three abilities and a passive for whoever the player is. The numbers are in `core/abilities.ts`; this turns them into pushes, dazes,
 * veils and shockwaves, the same way for a crab and for a T-Rex. It also keeps the cooldowns and the species mastery.
 */
export class Kits {
  readonly mastery = new Mastery(); /** Uses this session by slot, and the longest chain. */ readonly uses = [0, 0, 0]; chain = 0; best = 0; /** What the last ability reached. */ last: { form: FormId; slot: number; name: string; hits: number } | null = null;
  private readonly wait = new Map<string, { left: number; of: number }>(); private readonly live = [0, 0, 0]; private combo = { slot: -1, t: 0 }; private alive = 0; private passing = false; private kin = false; private look = 0; private vigor = 1;
  private readonly held = new Map<Body, { t: number; k: number }>(); private readonly shown = new Map<Body, number>(); private spark = 0; private grip: { who: Body; t: number; bite: boolean } | null = null; private slam: { fx: Fx; t: number; up: boolean } | null = null;
  private haste = { t: 0, k: 0 }; private lift = { t: 0, v: 0 }; private strobe = 0; private camo = 0; /** The part of the veil that is this ability's own, 0..1. */ private cloak = 0; private readonly cracks = new Map<object, Cracks>(); private body: Body | null = null;
  constructor(private readonly g: Game) {}
  reset() { this.wait.clear(); this.drop(); this.uses.fill(0); this.chain = this.best = 0; this.last = null; this.combo.t = 0; this.alive = 0; for (const c of this.cracks.values()) c.clear(); }
  /** Let go of everything that belongs to the body just left. */
  private drop() { if (this.body) this.body.skin.veil.set(0, 0, 0, 0); this.held.clear(); this.shown.clear(); this.grip = this.slam = null; this.haste.t = this.lift.t = this.strobe = this.camo = this.cloak = 0; this.live.fill(0); this.passing = false; this.look = this.chain = this.combo.t = 0; }

  /** Whatever was in effect belonged to the last body, not to this one. */
  private sync() { const me = this.g.me; if (me === this.body) return; this.drop(); this.body = me; this.vigor = me.vigor; }
  get kit(): Kit | null { return this.living ? (this.g.dir.world === 'ocean' ? this.g.body.stage?.kit : null) ?? kitOf(this.g.form) : null; }
  private get living() { return this.g.dir.world === 'ocean' || !!this.g.eras.here; }
  private get bodies(): readonly Body[] { return this.g.eras.here?.beasts ?? this.g.reef.creatures; }
  private get fx() { return this.g.eras.here ?? this.g.reef; }
  private get rank() { return this.mastery.of(this.g.form).rank; }
  /** By name as well, so a redesigned lab animal starts fresh. */ private key(i: number) { return `${this.g.form} ${this.kit?.slots[i].name}`; }
  private ground(x: number, z: number) { const e = this.g.eras.here; return e ? e.ground(x, z) : this.g.reef.groundAt(x, z); }
  /** How long an ability takes to return, for the body and rank of the moment. */
  cooldown(base: number) { return base * (1 - PERKS.cool(this.rank)); }
  /** Seconds until each is ready. */
  get cooldowns() { return [Math.max(0, this.g.cooling), ...[1, 2].map((i) => Math.max(0, this.wait.get(this.key(i))?.left ?? 0))]; }

  // ------------------------------------------------------------ using them
  /** Space has just gone off: the rest of what the first slot does. */
  signature(echo = 0) { const k = this.kit; if (!k) return; this.sync(); const s = k.slots[0]; this.live[0] = 0.6; this.done(0, s, s.fx ? this.apply(s.fx, false) : 0, echo); }
  /** Slots 1 and 2, the tactical one and the ultimate. @returns true if it went off. */
  use(i: 1 | 2) {
    const g = this.g, k = this.kit; if (g.fungi.take(i === 1 ? 'slot1' : 'slot2')) return true; if (!k || g.busy) return false; this.sync(); const s = k.slots[i], w = this.wait.get(this.key(i)); if (w && w.left > 0) { if (w.left > WAIT) g.audio.spent(); return false; }
    const of = this.cooldown(s.cool), f = s.fx!; this.wait.set(this.key(i), { left: of, of }); this.live[i] = Math.max(0.7, f.veil ?? 0, f.shield ?? 0, f.haste?.[0] ?? 0, f.reveal ?? 0, f.lift?.[0] ?? 0); g.me.act = 1; g.sandbox.ping();
    g.audio.kit(f.sound, clamp(Math.log10(g.me.size * 10) / 2.2, 0, 1)); g.feel(f.feel); this.done(i, s, this.apply(f, true)); return true;
  }
  private done(i: number, s: Ability, hits: number, echo = 0) {
    const g = this.g; this.uses[i]++; this.last = { form: g.form, slot: i, name: s.name, hits }; const chained = this.combo.t > 0 && this.combo.slot !== i; g.progress.note('ability'); this.chain = chained ? this.chain + 1 : 1; this.best = Math.max(this.best, this.chain); this.combo = { slot: i, t: CHAIN };
    if (i) { g.journal.add(12 + 4 * hits); g.hud.toast(s.name, hits && s.fx?.r ? `${hits} ${hits === 1 ? 'animal' : 'animals'} caught in it` : s.does); }
    this.earn((i ? XP.ability : XP.signature) + (i ? Math.min(8, hits) * XP.touched : 0) + (chained ? XP.combo * Math.min(3, this.chain - 1) : 0)); g.quest.landed(i, hits + echo);
  }
  deed(d: Deed) { const n = DEEDS[d]; if (n) this.earn(n); }
  /** Bring every ability back sooner. */ refresh(s: number) { for (const i of [1, 2]) { const w = this.wait.get(this.key(i)); if (w) w.left -= s; } this.g.chill(s); }
  /** Know this animal a little better. */
  earn(n: number) {
    const g = this.g; if (g.staging || !this.living) return; g.progress.earn(n); const r = this.mastery.earn(g.form, n); if (!r) return; g.quest.trophies.rank(r); g.hud.toast(`${g.nameOf(g.form)} mastery, rank ${r}`, perkLine(r)); g.audio.rankUp(r); g.feel('rank'); magic.burst('level', g.hud.said); g.me.glow = 1; const F = this.fx, z = g.me.size; for (let i = 0; i < 3; i++) F.rings.fire(1, g.me.pos, UP, 0, z * 0.3, z * (0.9 + i * 0.5), 1.1, ['#6CF6FF', '#FFD75E', '#B78CFF'][i], i * 0.14, 0.9);
  }

  /** Those an ability can touch, nearest first: not your own kind, and nobody already eaten. */
  private within(r: number) { const me = this.g.me, C = this.g.sandbox.combat; return this.bodies.filter((b) => b !== me && b.away <= 0 && b.pos.distanceTo(me.pos) < r + b.size * 0.3 && !C.friendly(b)).sort((a, b) => a.pos.distanceToSquared(me.pos) - b.pos.distanceToSquared(me.pos)); }
  private slow(b: Body, t: number, k: number) { const h = this.held.get(b); this.held.set(b, { t: Math.max(t, h?.t ?? 0), k: Math.max(k, h && h.t > 0 ? h.k : 0) }); }
  /** @returns how many animals it reached. */
  private apply(f: Fx, loud: boolean) {
    const g = this.g, me = g.me, C = g.sandbox.combat, e = g.eras.here, reach = 1 + PERKS.reach(this.rank), r = (f.r ?? 0) * reach; let n = 0;
    if (f.haste) this.haste = { t: Math.max(f.haste[0], loud ? 0 : this.haste.t), k: Math.max(f.haste[1], this.haste.t > 0 && !loud ? this.haste.k : 0) }; if (f.heal) me.vigor = Math.min(1, me.vigor + f.heal); if (f.shield) C.shield(f.shield); if (f.veil) { n += C.hide(f.veil); this.camo = f.veil; if (!isBeast(me) && me.gait === 'crab' && !me.paddling) me.digT = f.veil; if (!isBeast(me) && me.form === 'octopus') g.camo.blend(); } if (!isBeast(me) && me.form === 'human' && f.heal) me.calm = 12;
    if (f.lift && (isBeast(me) ? me.m.gait !== 'ground' : true)) this.lift = { t: f.lift[0], v: f.lift[1] }; if (f.strobe) this.strobe = 0.9;
    if (f.dash) { me.burst.wait = 0; me.burst.ask(); me.dash = Math.max(me.dash, 1.1); } if (f.hop) this.hop(me, f.hop);
    if (f.slam && !isBeast(me) && me.m.leap) { this.slam = { fx: f, t: 5, up: me.air }; if (me.air) me.vel.y = Math.min(me.vel.y, -15); else me.breachT = 3.2; } else if (r) n += this.shock(f, r);
    if (f.bite) { if (isBeast(me)) me.pounce(e!.eco.aim(me)); else me.lunge(g.reef.eco.aim(me)); g.audio.bite(g.form); }
    if (f.grab) { const t = this.within(r).filter((b) => me.facing(b.pos) > -0.1 && b.size < me.size * 2.2)[0]; if (t) { this.grip = { who: t, t: 1.1, bite: g.hunting }; n = Math.max(1, n); const from = me.mouth(new Vector3()), to = t.pos.clone().sub(from), d = to.length(); to.multiplyScalar(1 / Math.max(d, 0.1)); for (let i = 0; i < 6; i++) this.fx.rings.fire(0, from.clone().addScaledVector(to, (d * i) / 6), to, 2, me.size * 0.05, me.size * 0.11, 0.8, f.color, i * 0.03, 0.9); } }
    if (f.herd) { const S = g.reef.school, F = me.forward(new Vector3()); if (!e) { S.herd = { c: me.pos.clone().addScaledVector(F, me.size * 1.1), t: 9, r: 3.6, dir: F.multiplyScalar(0.6) }; n += S.count > 0 ? 1 : 0; } } if (f.rally && isBeast(me)) n += e!.eco.rally(me, 110); if (f.ink && !isBeast(me)) g.reef.inkCloud(me);
    if (f.crack) { let c = this.cracks.get(this.fx.scene); if (!c) this.cracks.set(this.fx.scene, (c = new Cracks(this.fx.scene))); c.open(me.pos, r || me.size * 2, (x, z) => this.ground(x, z)); }
    if (loud) { this.show(f, r || me.size * 1.6); if (f.shake) { const c = e?.chase ?? g.chase; c.shake = Math.max(c.shake, f.shake); if (f.shake > 2) g.sandbox.freeze(0.06, 0.18); } } return n;
  }
  private hop(me: Body, v: number) { if (!isBeast(me)) me.hop(v); else if (me.m.gait === 'ground' && me.grounded) { me.grounded = false; me.aloft = 0; me.vy = v; me.low = false; } }
  /** Everything an ability does to the animals round it. */
  private shock(f: Fx, r: number) {
    const g = this.g, me = g.me, e = g.eras.here, near = this.within(r); if (!(f.stun || f.slow || f.knock || f.scare || f.wound || f.reveal)) return 0;
    for (const b of near) {
      const d = Math.max(0.5, b.pos.distanceTo(me.pos)), k = 1 - 0.5 * clamp(d / r, 0, 1), heavy = clamp(Math.sqrt(me.size / b.size), 0.35, 1.8); if (f.stun) { b.stun = Math.max(b.stun, f.stun * k); this.slow(b, f.stun * k, 0.92); b.glow = Math.max(b.glow, 0.5); } if (f.slow) { this.slow(b, f.slow[0], f.slow[1]); b.glow = Math.max(b.glow, 0.3); }
      if (f.knock) { D.copy(b.pos).sub(me.pos); if (isBeast(b) && b.m.gait === 'ground') D.y = 0; b.jolt.addScaledVector(D.normalize(), f.knock * k * heavy); } if (f.reveal) { this.shown.set(b, f.reveal); b.glow = 1; } if (f.wound && !f.grab) b.vigor = Math.max(0.06, b.vigor - f.wound * k);
      if (f.scare && d < r) { if (isBeast(b)) e?.eco.bolt(b, me as Beast, f.scare); else g.reef.eco.bolt(b, me as Creature, f.scare); }
    } if (!e && f.knock && f.knock > 6 && !f.herd && g.reef.school.within(me.pos, r) > 0) g.reef.school.scatter(me.vel); return near.length;
  }

  // ------------------------------------------------------------ what it looks like
  private show(f: Fx, r: number) {
    const F = this.fx, me = this.g.me, o = me.pos, z = me.size, R = Math.random, foot = isBeast(me) && me.m.gait === 'ground' ? me.m.stand * 0.9 : 0, flat = P.copy(o).setY(o.y - foot + 0.1), wide = Math.min(r, 34), fwd = me.forward(new Vector3());
    if (f.r && !f.grab) { for (let i = 0; i < 3; i++) F.rings.fire(0, flat, UP, 0, z * 0.25, wide * (0.7 + i * 0.15), 0.85 + i * 0.22, f.color, i * 0.11, 0.8 - i * 0.2); F.rings.fire(1, o, UP, 0, z * 0.2, wide * 0.8, 0.9, f.color, 0, 0.45); F.pulses.fire(o, 30, wide * 1.7, f.color, 1.2); } else F.pulses.fire(o, 20, z * 3, f.color, 0.9);
    if (f.dash || f.lift) for (let i = 0; i < 4; i++) F.rings.fire(0, o, f.lift ? UP : fwd, f.lift ? -3 : -z * 0.9, z * 0.12, z * (0.5 + i * 0.12), 0.8, f.color, i * 0.08, 0.9);
    if (f.shield) for (let i = 0; i < 2; i++) F.rings.fire(1, o, UP, 0, z * 0.45, z * 0.85, 1.4 + i * 0.5, f.color, i * 0.25, 1);
    for (let i = 0; i < (f.bubbles ?? 0); i++) { const wet = isBeast(me) ? me.m.gait === 'swim' : o.y < 0.2 && !me.flyer, a = R() * TAU, w = f.herd ? wide * 0.42 * (0.85 + R() * 0.2) : z * 0.5 * Math.sqrt(R()); if (!wet) break; F.fx.emit(BUBBLE, o.x + Math.cos(a) * w, o.y - z * 0.15 - R() * (f.herd ? 4 : 0.6), o.z + Math.sin(a) * w, Math.cos(a) * (f.knock ?? 0) * 0.7 * R(), 0.6 + R() * (f.herd ? 2.2 : 1), Math.sin(a) * (f.knock ?? 0) * 0.7 * R(), (0.02 + Math.pow(R(), 3) * 0.10) * Math.sqrt(z / 2.5), 1.2 + R() * (f.herd ? 3 : 1.4)); }
    const land = isBeast(me) ? me.m.gait === 'ground' : me.afoot; if (land) for (let i = 0; i < (f.dust ?? 0); i++) { const a = R() * TAU, u = 0.3 + 0.7 * R(), s = Math.min(1.6, z * 0.16), v = f.r ? Math.min(12, r * 0.5) : z; F.fx.emit(SAND, o.x + Math.cos(a) * z * 0.25 * u, flat.y, o.z + Math.sin(a) * z * 0.25 * u, Math.cos(a) * v * u, s * (1 + R() * 3), Math.sin(a) * v * u, s * (0.5 + R() * 0.7), 0.9 + R() * 1.2); }
    const lights = f.strobe || f.reveal || f.veil || f.heal || f.rally ? 60 : 24, warm = parseInt(f.color.slice(1, 3), 16) > 170 ? 0.85 : 0.1; for (let i = 0; i < lights; i++) { D.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); const s = z * 0.45; F.fx.emit(SPARK, o.x + D.x * s, o.y + D.y * s * 0.7, o.z + D.z * s, D.x * z * (0.5 + R()), D.y * z * 0.6 + 0.3, D.z * z * (0.5 + R()), 0.016 * Math.sqrt(z) * (0.7 + R()), 0.8 + R() * 1.3, warm); }
  }

  // ------------------------------------------------------------ time
  step(dt: number) {
    const g = this.g; for (const w of this.wait.values()) w.left -= dt; for (let i = 0; i < 3; i++) this.live[i] = Math.max(0, this.live[i] - dt); if ((this.combo.t -= dt) <= 0) this.chain = 0; for (const c of this.cracks.values()) c.step(dt); if (!this.living) { if (this.body) { this.drop(); this.body = null; } return; }
    const me = g.me, k = this.kit; if (!k) return; this.sync(); const std = this.mastery.of(g.form), F = this.fx;
    if ((this.alive += me.speed > 0.2 ? dt : 0) > ALIVE) { this.alive = 0; this.earn(XP.alive); } this.passive(k.passive, dt, me);
    if (this.haste.t > 0) { this.haste.t -= dt; this.hurry(me, this.haste.k, dt); } if (this.lift.t > 0) { this.lift.t -= dt; this.raise(me, this.lift.v * dt); }
    for (const [b, h] of this.held) { if ((h.t -= dt) <= 0 || b.away > 0) { this.held.delete(b); continue; } b.pos.addScaledVector(b.vel, -h.k * dt); b.speed *= Math.exp(-h.k * 2.2 * dt); }
    this.spark -= dt; const puff = this.spark < 0; if (puff) this.spark = 0.11; for (const [b, t] of this.shown) { if (t - dt <= 0 || b.away > 0) { this.shown.delete(b); continue; } this.shown.set(b, t - dt); b.glow = Math.max(b.glow, 0.75); if (puff) for (let i = 0; i < 2; i++) F.fx.emit(SPARK, b.pos.x + (Math.random() - 0.5) * b.size * 0.3, b.pos.y + (Math.random() - 0.5) * b.size * 0.15, b.pos.z + (Math.random() - 0.5) * b.size * 0.3, 0, 0.05, 0, clamp(0.035 * Math.sqrt(b.size), 0.02, 0.16), 2.6, 0.95); }
    const G2 = this.grip; if (G2) { const b = G2.who; if ((G2.t -= dt) <= 0 || b.away > 0) { this.grip = null; if (b.away <= 0) { b.stun = Math.max(b.stun, 1.2); b.vigor = Math.max(0.06, b.vigor - (k.slots.find((s) => s.fx?.grab)?.fx?.wound ?? 0)); if (G2.bite) { if (isBeast(me)) me.pounce(b as Beast); else me.lunge(b as Creature); } } } else { me.mouth(P); const y = isBeast(b) && b.m.gait === 'ground' ? b.pos.y : P.y; D.set(P.x - b.pos.x, y - b.pos.y, P.z - b.pos.z); const d = D.length(), stop = b.size * 0.35; if (d > stop) b.pos.addScaledVector(D, Math.min(1, dt * 4.5) * (1 - stop / d)); this.slow(b, 0.2, 0.95); b.stun = Math.max(b.stun, 0.3); } }
    const S = this.slam; if (S && !isBeast(me)) { if (me.air) S.up = true; else if (S.up) { this.slam = null; const r = (S.fx.r ?? 8) * (1 + PERKS.reach(std.rank)), hit = this.shock(S.fx, r); this.show({ ...S.fx, bubbles: 160 }, r); this.spray(me.pos, me.size); g.chase.shake = Math.max(g.chase.shake, 1.6); g.audio.kit('quake', 0.4); g.feel('slam'); if (hit) this.earn(Math.min(8, hit) * XP.touched); if (this.last) this.last.hits = hit; } else if ((S.t -= dt) <= 0) this.slam = null; }
    if (this.camo > 0) this.camo -= dt; const V = me.skin.veil; this.cloak = damp(this.cloak, this.camo > 0 ? 1 : 0, 5, dt); V.x = Math.max(this.cloak, isBeast(me) ? 0 : me.hush * (0.80 + 0.06 * Math.sin(me.phase * 2.1))) * (isBeast(me) ? 1 : 1 - (me.skin.camo[0]?.w ?? 0)); /* a painted skin does its own hiding, and must be seen to */ /* skin that matches the rock breathes with it */ V.y = damp(V.y, PERKS.sheen(std.rank), 3, dt); if (this.strobe > 0) { this.strobe -= dt; me.glow = Math.max(me.glow, 0.5 + 0.5 * Math.sin(this.strobe * 40)); }
    if (std.rank > 2 && Math.random() < dt * 2.2 * (std.rank - 2)) F.fx.emit(SPARK, me.pos.x + (Math.random() - 0.5) * me.size * 0.6, me.pos.y + (Math.random() - 0.5) * me.size * 0.25, me.pos.z + (Math.random() - 0.5) * me.size * 0.6, 0, 0.12, 0, 0.018 * Math.sqrt(me.size), 1.6, Math.random());
  }
  private spray(p: Vector3, z: number) { for (let i = 0; i < 160; i++) { const a = Math.random() * TAU, u = 0.4 + Math.random(); this.fx.fx.emit(SPRAY, p.x, 0.2, p.z, Math.cos(a) * 7 * u, 2 + Math.random() * 5, Math.sin(a) * 7 * u, 0.05 * Math.sqrt(z / 2.5) * (0.4 + Math.random()), 1.3); } }
  private hurry(me: Body, k: number, dt: number) { if (me.air) return; me.pos.x += me.vel.x * k * dt; me.pos.z += me.vel.z * k * dt; if (isBeast(me) ? me.m.gait !== 'ground' : !me.afoot) me.pos.y += me.vel.y * k * dt; }
  /** Up or down through whatever the body moves in, never out of it. */
  private raise(me: Body, d: number) { if (me.air) return; const e = this.g.eras.here, p = me.pos, floor = this.ground(p.x, p.z) + (isBeast(me) ? me.m.radius * 1.1 : me.m.clear * me.scale), roof = me.flyer ? Math.min(60, e ? e.roof(p.x, p.z) - 1.5 : 60) : (e ? e.surf(p.x, p.z) : 0) - 0.8; if (d > 0 && p.y < roof) p.y = Math.min(roof, p.y + d); else if (d < 0 && p.y > floor) p.y = Math.max(floor, p.y + d); }
  private passive(p: Passive, dt: number, me: Body) {
    if ((this.look -= dt) < 0) { this.look = 0.3; const near = 13 + me.size * 2, C = this.g.sandbox.combat; this.kin = this.bodies.some((b) => b !== me && b.away <= 0 && b.form === me.form && b.pos.distanceTo(me.pos) < near); if (p.sense) for (const b of this.bodies) if (b !== me && b.away <= 0 && b.pos.distanceTo(me.pos) < p.sense) b.glow = Math.max(b.glow, 0.35); if (p.dread) for (const b of this.bodies) if (b !== me && b.away <= 0 && b.size < me.size * 0.8 && b.pos.distanceTo(me.pos) < p.dread && !C.friendly(b)) this.slow(b, 0.5, 0.25); }
    const on = (this.passing = this.at(p, me)), lost = this.vigor - me.vigor; if (on) { if (p.armor && lost > 0.02) me.vigor = Math.min(1, me.vigor + lost * p.armor); if (p.regen) me.vigor = Math.min(1, me.vigor + p.regen * dt); if (p.dash) me.burst.wait -= p.dash * dt; if (p.speed) this.hurry(me, p.speed, dt); if (p.cool) { for (const i of [1, 2]) { const w = this.wait.get(this.key(i)); if (w) w.left -= p.cool * dt; } this.g.chill(p.cool * dt); } } this.vigor = me.vigor;
  }
  private at(p: Passive, me: Body) {
    const g = this.g, e = g.eras.here; switch (p.when) {
      case 'always': return true; case 'kin': return this.kin; case 'school': return !e && g.reef.school.centre.distanceTo(me.pos) < 16; case 'deep': return (e ? e.surf(me.pos.x, me.pos.z) : 0) - me.pos.y > (e ? 8 : 15);
      case 'grip': return !isBeast(me) && me.gripping; case 'low': return me.flyer && me.pos.y < 7; case 'dusk': return (e?.dusk ?? 0) > 0.4; case 'lift': return !!e && e.lift(me.pos) > 1; case 'fast': return me.speed > 8; case 'hurt': return me.vigor < 0.5;
    }
  }

  // ------------------------------------------------------------ for the HUD and the tests
  /** Everything the bar shows, or null where there is no kit. */
  get model(): KitModel | null {
    const g = this.g, k = this.kit; if (!k) return null; const m = this.mastery.of(g.form); return { form: g.form, rank: m.rank, k: m.k, passive: { name: k.passive.name, does: k.passive.does, on: this.passing }, chain: this.chain > 1 ? this.chain : 0, slots: k.slots.map((s, i) => { const w = i ? this.wait.get(this.key(i)) : { left: g.cooling, of: g.coolFor }, left = Math.max(0, w?.left ?? 0); return { name: s.name, icon: s.icon, does: s.does, left, charge: w && left > 0 ? clamp(1 - left / Math.max(w.of, 0.01), 0, 1) : 1, live: this.live[i] > 0 }; }) };
  }
  get state() { if (this.living) this.sync(); const k = this.kit, C = this.g.sandbox.combat; return { form: this.g.form, slots: k?.slots.map((s) => s.name) ?? null, passive: k && { ...k.passive, active: this.passing }, cooldowns: this.cooldowns, uses: [...this.uses], chain: this.chain, bestChain: this.best, last: this.last && { ...this.last }, veiled: C.veiled, shielded: C.invulnerable, haste: this.haste.t > 0 ? this.haste.k : 0, held: this.held.size, revealed: this.shown.size, grappling: !!this.grip, slamming: !!this.slam, cracks: [...this.cracks.values()].some((c) => c.live), camouflage: this.cloak, sheen: this.g.me.skin.veil.y }; }
}
