import { Vector3 } from 'three';
import type { Rig } from '../core/ChaseCamera';
import { CUSTOM, type EraForm, type EraWorldId } from '../core/forms';
import type { Mode, Profile, Genome } from '../core/genome';
import { Helm, STEEP } from '../core/Helm';
import { boostOf, type Ctl } from '../core/Input';
import { clamp, damp, lerp, smooth, TAU, wrapPi, type Rng } from '../core/math';
import { Dash } from '../creatures/Dash';
import type { Verb } from '../creatures/Feel';
import type { AIState } from '../creatures/Mind';
import { modelOf, type Model, type ModelId } from './beasts';
import { beastSkin, type BeastSkin } from './beastSkin';
import { stanceOf } from './chimera';

export type Wild = 'lioness' | 'gazelle' | 'hyena' | 'hadrosaur' | 'triceratops' | 'xiphactinus';
export type Species = EraForm | Wild | 'custom';
export type Gait = 'ground' | 'air' | 'swim';
/** How a kind of body moves. Speeds are m/s; `stand` is hip height; `hop` is the launch speed of a pounce. */
export interface Build { gait: Gait; size: number; stand: number; walk: number; run: number; burst: number; hold: number; cool: number; accel: number; turn: number; radius: number; mass: number; hop: number; beat: number; rig: Rig; /** Other ways it can go, for a body from the Lab that has more than one. */ ways?: Partial<Record<Gait, Way>>; /** The one it starts out in. */ home?: Gait; glides?: boolean }
/** The part of a build that changes with what the body is moving through. */
export type Way = Pick<Build, 'gait' | 'walk' | 'run' | 'burst' | 'turn' | 'hop' | 'beat'>;
const rig = (back: number, up: number, tilt = -0.1, fov = 62, near = 0.08): Rig => ({ back, up, tilt, fov, follow: clamp(9 / Math.sqrt(back + 4), 1.8, 4), near, cine: 0.62 });
export const BUILDS: Record<Exclude<Species, 'custom'>, Build> = {
  lion:         { gait: 'ground', size: 2.5,  stand: 0.80, walk: 2.5, run: 9.5,  burst: 16, hold: 0.42, cool: 1.4, accel: 5,   turn: 3.4, radius: 0.45, mass: 0.1, hop: 4.4, beat: 0, rig: rig(4.5, 1.15, -0.10, 62) },
  lioness:      { gait: 'ground', size: 2.3,  stand: 0.80, walk: 2.4, run: 10.5, burst: 15, hold: 0.4,  cool: 2,   accel: 5,   turn: 3.2, radius: 0.42, mass: 0.1, hop: 4,   beat: 0, rig: rig(4.4, 1.1) },
  gazelle:      { gait: 'ground', size: 1.1,  stand: 0.61, walk: 1.1, run: 11.8, burst: 14, hold: 0.4,  cool: 2.4, accel: 6,   turn: 4,   radius: 0.25, mass: 0,   hop: 3.6, beat: 0, rig: rig(3, 0.9) },
  hyena:        { gait: 'ground', size: 1.5,  stand: 0.68, walk: 2.0, run: 9,    burst: 12, hold: 0.4,  cool: 2,   accel: 4.5, turn: 3.2, radius: 0.34, mass: 0,   hop: 2.6, beat: 0, rig: rig(3.6, 1) },
  bat:          { gait: 'air',    size: 0.36, stand: 0.05, walk: 5.6, run: 10,   burst: 14, hold: 0.3,  cool: 0.9, accel: 3,   turn: 2.5, radius: 0.12, mass: 0,   hop: 0,   beat: 26, rig: rig(0.78, 0.17, -0.06, 68, 0.02) },
  trex:         { gait: 'ground', size: 12,   stand: 3.26, walk: 4.2, run: 9,    burst: 13, hold: 0.6,  cool: 2,   accel: 1.9, turn: 1.35, radius: 1.5, mass: 0.8, hop: 0,   beat: 0, rig: rig(14.5, 2.9, -0.06, 60, 0.3) },
  velociraptor: { gait: 'ground', size: 2,    stand: 0.52, walk: 3.0, run: 10.5, burst: 15, hold: 0.4,  cool: 1.1, accel: 6,   turn: 4.2, radius: 0.32, mass: 0,   hop: 5.6, beat: 0, rig: rig(3.4, 0.92, -0.10, 64) },
  pteranodon:   { gait: 'air',    size: 6,    stand: 0.4,  walk: 11,  run: 18,   burst: 25, hold: 0.5,  cool: 1.6, accel: 1.4, turn: 1.25, radius: 0.6, mass: 0.2, hop: 0,   beat: 4.6, rig: rig(6.6, 1.7, -0.13, 66, 0.12) },
  mosasaurus:   { gait: 'swim',   size: 12.5, stand: 1.1,  walk: 4.8, run: 12,   burst: 19, hold: 0.6,  cool: 1.8, accel: 1.3, turn: 0.95, radius: 1.1, mass: 0.5, hop: 0,   beat: 1.1, rig: rig(16.5, 3.6, -0.12, 60, 0.3) },
  hadrosaur:    { gait: 'ground', size: 9,    stand: 2.08, walk: 1.5, run: 7.6,  burst: 9,  hold: 0.5,  cool: 3,   accel: 1.8, turn: 1.4, radius: 1.0, mass: 0.5, hop: 0,   beat: 0, rig: rig(11, 3) },
  triceratops:  { gait: 'ground', size: 8,    stand: 1.74, walk: 1.4, run: 8,    burst: 11, hold: 0.7,  cool: 3,   accel: 2,   turn: 1.5, radius: 1.3, mass: 0.7, hop: 0,   beat: 0, rig: rig(11, 3) },
  xiphactinus:  { gait: 'swim',   size: 4,    stand: 0.4,  walk: 3.2, run: 9,    burst: 12, hold: 0.4,  cool: 2,   accel: 2.6, turn: 1.9, radius: 0.35, mass: 0,  hop: 0,   beat: 2, rig: rig(6, 1.5) },
};
/** How each carries itself: `hold` is the share of a turn kept flat out, `kick` how hard the first strides push, `drag` how fast it pulls up, `lean` how far it banks and `roll` how quickly. */
interface Style { hold: number; kick: number; drag: number; lean: number; roll: number }
const STYLE: Partial<Record<Species, Style>> & { custom: Style } = {
  lion: { hold: 0.62, kick: 1.7, drag: 4, lean: 1.35, roll: 7 }, lioness: { hold: 0.68, kick: 1.5, drag: 4.4, lean: 1.2, roll: 7 }, velociraptor: { hold: 0.82, kick: 1.6, drag: 5.6, lean: 1.6, roll: 9 }, trex: { hold: 0.5, kick: 0.6, drag: 1.7, lean: 1, roll: 3 },
  bat: { hold: 1.12, kick: 1.5, drag: 1.1, lean: 1.3, roll: 9.5 }, pteranodon: { hold: 0.76, kick: 0.85, drag: 0.42, lean: 1.12, roll: 3 }, mosasaurus: { hold: 0.62, kick: 0.6, drag: 0.6, lean: 1.5, roll: 2.4 }, custom: { hold: 0.74, kick: 1.1, drag: 3.6, lean: 1, roll: 6 },
};
/** What the Lab's stat bars mean once the animal is out in the world. */
export function customBuild(g: Genome, p: Profile): Build {
  const s = g.size, v = 0.4 + p.stats.speed / 100, a = 0.4 + p.stats.agility / 100, /* even the heaviest design should feel alive underfoot */ can = (m: Mode) => p.modes.includes(m), home: Gait = g.plan === 'swimmer' ? 'swim' : g.plan === 'flyer' ? 'air' : 'ground', L = p.metres, k = { swimmer: 1.45, quadruped: 1.75, flyer: 1.05, biped: 1.55 }[g.plan], hyper = g.ability === 'dash' ? 1.25 : 1;
  /* it is never quite as good at anything as at what its body plan is for */ const way = (gait: Gait): Way => { const v2 = v * (gait === home ? 1 : gait === 'ground' ? 0.62 : 0.85); return { gait, walk: { swim: 4, ground: 2.8 * Math.max(1, Math.sqrt(L / 3)), air: 9 }[gait] * v2, run: { swim: 11, ground: 9.5, air: 16 }[gait] * v2, burst: { swim: 17, ground: 15, air: 22 }[gait] * v2 * hyper, turn: { swim: 1.7, ground: 3.2, air: 1.6 }[gait] * a, hop: gait === 'ground' ? 3.8 : 0, beat: gait === 'air' ? 6 / s : 1.4 }; };
  const ways: Build['ways'] = { [home]: way(home) }; if (can('fly')) ways.air = way('air'); if (can('swim')) ways.swim = way('swim'); if (can('walk')) ways.ground = way('ground');
  return { ...way(home), ways, home, glides: can('glide'), size: L, stand: stanceOf(g) * s, hold: 0.42 * hyper, cool: 1.5 / hyper, accel: 3.6 * a, radius: 0.16 * L, mass: clamp((s - 0.8) * 0.4, 0, 0.6), rig: rig(L * k + 0.6, L * k * 0.27, -0.1, 62, 0.06) };
}

/** What a body needs to know about where it is. */
export interface Place {
  readonly era: EraWorldId; t: number; rnd: Rng; readonly view: { yaw: number; pitch: number }; ground(x: number, z: number): number; land(x: number, z: number): number; slope(x: number, z: number, o: Vector3): Vector3; clear(p: Vector3, r: number): void; /** Sea level, or far below everything where there is none. */ surf(x: number, z: number): number;
  roof(x: number, z: number): number; /** Rising air, m/s. */ lift(p: Vector3): number; stepped(b: Beast): void; landed(b: Beast, v: number): void; dashed(b: Beast): void; splashed(b: Beast, v: number): void;
}
export const HOME = { x: 0, z: -58, r: 158 } as const;
const F = new Vector3(), D = new Vector3(), S = new Vector3();

/** What one wild animal is attending to. The ecology writes it; the body only reads the goal. */
export class Wits { state: AIState = 'cruising'; t = 0; left = 0; hunger = 20; wound = 0; foe: Beast | null = null; prey: Beast | null = null; urge = false; readonly goal = new Vector3(); /** 0 walk .. 1 run. */ pace = 0; go = 1; burst = false; become(s: AIState) { if (s === this.state) return false; this.state = s; this.t = 0; return true; } rest(s: AIState = 'cruising') { this.become(s); this.foe = this.prey = null; this.urge = this.burst = false; this.pace = 0; this.go = 1; this.left = 0; } }

/** A living body from another time or place. The player and the animal's own wits drive the same legs, wings and fins. */
export class Beast {
  readonly pos = new Vector3(); readonly vel = new Vector3(); yaw = 0; pitch = 0; roll = 0; speed = 0; turnV = 0; pitV = 0; phase: number; vy = 0; grounded = true; /** Seconds left of a folded-wing fall. */ swoop = 0;
  crouch = 0; /** Asked to stay low. */ low = false; gallop = 0; stretch = 0; beat = 0.4; tuck = 0; act = 0; bite = 0; biting = 0; glow = 0; boostK = 0; dash = 0; carry = 0; aloft = 0; private step2 = 0; private under = 0;
  player = false; yours = false; away = 0; stun = 0; vigor = 1; readonly jolt = new Vector3(); readonly wits = new Wits(); readonly home = new Vector3(); orbit = 8; depth = 4; readonly slot = new Vector3(); scale = 1; quarry: Beast | null = null;
  /** 0..1 folded into a dive; seconds of the climb out of one; seconds of a pounce still in the air; seconds of standing stock still, because something is out there. */ stoop = 0; pull = 0; leaping = 0; alert = 0; /** 0..1 carried by warm air. */ soar = 0; private readonly style: Style; private readonly lag = new Vector3(); private readonly lagV = new Vector3(); private wasV = 0; private wasY = 0;
  readonly burst: Dash; /** Its one breath, 0..1, if it is a kind that has to hold it, and whether it has turned for the surface. */ o2 = 1; rising = false; private changed = 0; readonly skin: BeastSkin; private whim = 0; private wx = 0;

  constructor(readonly species: Species, readonly m: Build, readonly id: number, rnd: Rng, model?: Model, scale = 1) {
    const M = model ?? modelOf(species as ModelId); this.skin = beastSkin(M.geo, M.bones, M.unit, M.look, 'era'); this.scale = scale; this.style = STYLE[species] ?? { ...STYLE.custom, hold: 0.72 }; this.skin.mesh.scale.setScalar(scale); this.burst = new Dash({ burst: m.burst, time: m.hold, cool: m.cool, tint: '#FFE2B0' }); this.phase = rnd() * TAU; this.whim = rnd() * 3;
  }
  get form(): EraForm | 'custom' | null { return this.species === 'lioness' ? 'lion' : this.species === 'custom' || this.species in PLAYABLE ? (this.species as EraForm | 'custom') : null; }
  get size() { return this.m.size * this.grown; } /** What carbon has added to it. */ grown = 1; get air() { return false; } get flyer() { return this.m.gait === 'air'; }
  forward(o = F) { const c = Math.cos(this.pitch); return o.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  mouth(o: Vector3) { this.forward(o); return o.multiplyScalar(this.size * (this.flyer ? 0.2 : 0.40)).add(this.pos); }
  facing(q: Vector3) { this.forward(D); S.copy(q).sub(this.pos); return S.dot(D) / Math.max(0.01, S.length()); }
  place(x: number, y: number, z: number, yaw: number, e: Place) { if (this.m.home) this.take(this.m.home); this.pos.set(x, this.m.gait === 'ground' ? e.ground(x, z) + this.m.stand : y, z); this.yaw = yaw; this.pitch = this.roll = this.turnV = this.pitV = this.vy = this.stretch = this.gallop = this.crouch = this.swoop = this.stun = this.bite = this.biting = this.aloft = this.dash = this.carry = this.stoop = this.pull = this.leaping = this.alert = this.soar = this.wasV = this.wasY = 0; this.lag.set(0, 0, 0); this.lagV.set(0, 0, 0); this.low = this.rising = false; this.o2 = 1; this.changed = 0; this.grounded = true; this.jolt.set(0, 0, 0); this.burst.clear(); this.speed = this.m.gait === 'ground' ? 0 : this.m.walk; this.forward(this.vel).multiplyScalar(this.speed); return this; }

  get stealth() { return this.crouch > 0.5 && this.leaping <= 0; } get soaring() { return this.soar > 0.5; } get diving() { return this.stoop > 0.5; }
  get reach() { return this.burst.active ? Math.max(this.m.burst, this.m.run) : this.m.run; }
  get verb(): Verb {
    const m = this.m, fast = this.speed > m.walk * 1.35; if (m.gait === 'air') return this.pull > 0 ? 'pull-up' : this.diving ? (this.size < 1 ? 'swoop' : 'dive-bomb') : this.soaring ? 'soar' : this.beat > 0.35 ? 'flap' : 'fly'; if (this.burst.active && this.leaping <= 0) return 'burst';
    if (m.gait === 'swim') return fast && this.boostK < 0.3 ? 'glide' : 'swim'; if (!this.grounded) return this.leaping > 0 ? 'pounce' : 'hop'; return this.stealth ? 'stalk' : fast ? 'run' : this.speed > 0.1 ? 'walk' : 'rest';
  }
  /** A dash with the hind legs in it: low, long and flat, the way it is facing. */
  lunge(at: Beast | null) {
    if (!this.m.hop || !this.grounded) return false; const m = this.m, v = Math.max(this.speed, m.burst); this.grounded = false; this.aloft = 0; this.vy = m.hop * 0.72; this.speed = v; if (at) this.quarry = at; const h = at ? Math.atan2(this.pos.x - at.pos.x, this.pos.z - at.pos.z) : this.yaw; this.vel.x = -Math.sin(h) * v; this.vel.z = -Math.cos(h) * v; this.biting = 0.6; this.bite = 1; this.leaping = 0.9; this.low = false; return true;
  }

  /** Straight up and on, if the feet are on the ground and built for it. */
  jump() { if (this.m.ways?.air && this.m.gait === 'ground' && this.grounded && this.stun <= 0) { this.take('air'); this.pos.y += 0.3; this.pitch = 0.5; this.pull = 0.5; this.speed = Math.max(this.speed, this.m.walk * 0.8); return true; } if (!this.m.hop || !this.grounded || this.stun > 0) return false; this.grounded = false; this.aloft = 0; this.vy = this.m.hop * 0.85; this.low = false; return true; }
  /** Change how it goes: out of the air into the water, or up on its feet. */
  private take(g: Gait) { const w = this.m.ways?.[g]; if (!w || this.m.gait === g) return false; Object.assign(this.m, w); Object.assign(this.burst.def, { burst: w.burst }); this.changed = 0.7; this.pitV = this.turnV = this.vy = this.stoop = this.swoop = this.leaping = 0; this.low = false; this.grounded = true; this.aloft = 0; this.stretch = this.gallop = 0; return true; }
  /** Where one way of going gives out and another takes over. Only bodies from the Lab have more than one. */
  private shift(dt: number, c: Ctl | null, e: Place) {
    const m = this.m, W = m.ways; if (!W) return; this.changed = Math.max(0, this.changed - dt); const p = this.pos, sea = e.surf(p.x, p.z), land = e.land(p.x, p.z), deep = sea - land, r = m.radius, shore = Math.max(m.stand * 0.9, r * 2.45 + 0.05), down = !!c && (c.y < -0.2 || (c.lift ?? 0) < -0.2 || (this.helm.on && this.helm.pitch < -0.15)), up = !!c && ((c.lift ?? 0) > 0.3 || c.boost);
    if (m.gait === 'swim') {
      if (c && CUSTOM.water !== Infinity) { const air = p.y > sea - r * 0.55 - 0.3; if (air) { this.o2 = 1; this.rising = false; } else { this.o2 = Math.max(0, this.o2 - (dt / CUSTOM.water) * (1 + 0.8 * this.boostK)); if (this.o2 < 0.16 + (sea - p.y) / Math.max(2, m.walk) / CUSTOM.water) this.rising = true; } } else { this.o2 = 1; this.rising = false; }
      if (this.changed > 0) return; if (W.air && c && up && this.pitch > 0.3 && p.y > sea - r * 0.9 - 0.2) { this.take('air'); p.y = sea + 0.9 * Math.sqrt(Math.max(1, this.size) / 3) + 0.1; this.pitch = 0.5; this.pull = 0.6; this.speed = Math.max(this.speed, m.walk); e.splashed(this, 5); } else if (W.ground && deep < shore) { this.take('ground'); this.pitch = 0; }
      return;
    }
    this.o2 = 1; this.rising = false; if (this.changed > 0) return;
    if (m.gait === 'ground') { if (W.swim && deep > shore * 1.25 && p.y < sea + m.stand) { this.take('swim'); p.y = Math.min(p.y, sea - r * 0.6); this.speed = Math.max(this.speed, m.walk * 0.6); e.splashed(this, 3); } else if (W.air && c && this.grounded && (c.lift ?? 0) > 0.3) this.jump(); return; }
    const gap = this.size < 1 ? 0.3 : 0.9 * Math.sqrt(this.size / 3), room = p.y - Math.max(land, sea); if (W.swim && c && deep > shore * 1.6 && this.pitch < -0.35 && down && room < gap * 1.7) { const v = this.speed; this.take('swim'); p.y = sea - r * 0.7; this.speed = Math.min(v, m.burst); e.splashed(this, clamp(v * 0.5, 3, 12)); }
    else if (W.ground && c && down && !c.boost && deep < 0.1 && p.y - e.ground(p.x, p.z) < gap * 1.5 + m.stand * 0.6) { this.take('ground'); this.grounded = false; this.speed *= 0.4; this.vel.multiplyScalar(0.4); }
  }
  /** Spring at something, claws or jaws first. */
  pounce(at: Beast | null) { this.quarry = at; this.biting = 0.55; this.bite = 1; if (this.m.hop && this.grounded) { const d = at ? at.pos.distanceTo(this.pos) : 5; this.grounded = false; this.aloft = 0; this.vy = this.m.hop * clamp(0.62 + d * 0.045, 0.65, 1); this.speed = Math.max(this.speed, clamp(d * 1.5 + (at ? at.speed * 0.9 : 0), 6, this.m.burst * 1.05)); this.biting = 0.8; const h = at ? Math.atan2(this.pos.x - at.pos.x, this.pos.z - at.pos.z) : this.yaw; this.vel.x = -Math.sin(h) * this.speed; this.vel.z = -Math.cos(h) * this.speed; /* all the push happens before the feet leave the ground */ } else { this.dash = Math.max(this.dash, 0.8); this.speed = Math.max(this.speed, this.m.run * 0.9); } this.low = false; }

  step(dt: number, ctl: Ctl | null, e: Place) {
    this.leaping = this.grounded && this.leaping < 0.8 ? 0 : Math.max(0, this.leaping - dt); this.alert = Math.max(0, this.alert - dt); this.pull = Math.max(0, this.pull - dt); const k = ctl && this.stun <= 0 ? ctl : ctl ? { ...ctl, x: ctl.x * 0.2, y: ctl.y * 0.2, boost: false } : null; this.act = damp(this.act, 0, this.size > 6 ? 0.9 : 1.5, dt); this.bite = damp(this.bite, 0, this.size > 6 ? 2.6 : 4.5, dt); this.dash = damp(this.dash, 0, 1.7, dt); this.glow = Math.max(0, this.glow - dt / 9); this.stun = Math.max(0, this.stun - dt); this.biting = Math.max(0, this.biting - dt); this.vigor = Math.min(1, this.vigor + dt * 0.05); this.carry = this.burst.active ? 0.4 : Math.max(0, this.carry - dt);
    if (!ctl && this.wits.burst && this.burst.ready) this.burst.ask(); if (this.burst.step(dt, this.grounded || this.m.gait !== 'ground')) e.dashed(this);
    this.shift(dt, k, e); if (this.m.gait === 'ground') this.walk(dt, k, e); else if (this.m.gait === 'air') this.fly(dt, k, e); else this.swim(dt, k, e);
    const q = this.quarry; if (this.biting > 0 && q && q.away <= 0 && this.facing(q.pos) > 0) { const u = 1 - Math.exp(-7 * dt); this.yaw = wrapPi(this.yaw + wrapPi(Math.atan2(this.pos.x - q.pos.x, this.pos.z - q.pos.z) - this.yaw) * u); } else if (this.biting <= 0) this.quarry = null;
    if (this.jolt.lengthSq() > 1e-3) { this.pos.addScaledVector(this.jolt, dt); this.jolt.multiplyScalar(Math.exp(-3.6 * dt)); }
    const hx = this.pos.x - HOME.x, hz = this.pos.z - HOME.z, far = Math.hypot(hx, hz); if (far > HOME.r + 12) { this.pos.x -= (hx / far) * (far - HOME.r - 12); this.pos.z -= (hz / far) * (far - HOME.r - 12); } this.pose(dt);
  }
  /** Where the mouse is pointing it. */ readonly helm = new Helm();
  /** Which way, how steeply and how hard: from the stick in the camera's frame, or from the animal's own wits. */
  private intent(dt: number, c: Ctl | null, e: Place) {
    if (c?.direct) { const lift = c.lift ?? 0, hand = this.helm.take(c.aim, this.yaw, this.pitch, Math.hypot(c.x, c.y) > 0.05 || Math.abs(lift) > 0.05), run = boostOf(c), M = this.m; if (hand) return { yaw: this.helm.yaw, pitch: this.helm.pitch, go: Math.max(0.8, run), run }; return { yaw: this.yaw - c.x * Math.min(1.5, (M.turn * 1.25) / lerp(4, 2, M.mass)), pitch: clamp(c.y * 1.08 + lift * 1.15, -STEEP, STEEP), go: Math.max(run ? 1 : 0.5, Math.min(1, Math.hypot(c.x * 0.8, c.y)), Math.abs(lift)) * (1 - 0.6 * (c.slow ?? 0)), run }; }
    if (c) { const m = Math.min(1, Math.hypot(c.x, c.y)), lift = c.lift ?? 0; let yaw = this.yaw, pitch = lift * 0.8, go = Math.max(m, this.m.gait === 'swim' ? Math.abs(lift) * 0.7 : 0); if (m > 0.06) { yaw = e.view.yaw - Math.atan2(c.x, c.y); pitch += e.view.pitch * (c.y / Math.hypot(c.x, c.y)); } if (c.boost && !go) go = 1; return { yaw, pitch: clamp(pitch, -1.1, 1.1), go, run: boostOf(c) }; }
    const w = this.wits, p = this.pos; if (!w.urge && this.alert > 0) return { yaw: this.yaw, pitch: 0, go: 0, run: 0 }; if (!w.urge) { this.whim -= dt; if (this.whim < 0) { this.whim = 2 + e.rnd() * 5; this.wx = e.rnd(); } const dir = this.id % 2 ? 1 : -1, an = Math.atan2(p.z - this.home.z, p.x - this.home.x) + dir * 0.7; w.goal.set(this.home.x + Math.cos(an) * this.orbit, this.depth, this.home.z + Math.sin(an) * this.orbit); w.go = this.m.gait === 'ground' && this.wx < 0.62 ? 0 : 1; w.pace = 0; }
    const g = w.goal, flat = Math.hypot(g.x - p.x, g.z - p.z), stop = this.m.gait === 'ground' && flat < Math.max(0.5, this.size * 0.25) ? 0 : 1; return { yaw: Math.atan2(p.x - g.x, p.z - g.z), pitch: clamp(Math.atan2(g.y - p.y, flat + this.size * 0.4), -0.9, 0.8), go: w.go * stop, run: w.pace };
  }
  private turn(dt: number, yaw: number, max: number, gain: number) { let a = wrapPi(yaw - this.yaw); if (Math.abs(a) > 2.4 && a * this.turnV < 0 && Math.abs(this.turnV) > 0.3) a = -a; this.turnV = damp(this.turnV, clamp(a * gain, -max, max), lerp(12, 3.2, this.m.mass), dt); this.yaw = wrapPi(this.yaw + this.turnV * dt); return a; }

  private walk(dt: number, c: Ctl | null, e: Place) {
    const m = this.m, K = this.style, p = this.pos, w = this.intent(dt, c, e), D2 = this.burst, sneaking = this.low && !D2.active && !w.run, soft = c ? smooth(0, 1, w.go) : w.go; this.crouch = damp(this.crouch, sneaking ? 1 : 0, 7, dt); this.boostK = damp(this.boostK, w.run && w.go > 0 ? 1 : 0, 4, dt);
    const off = this.grounded ? (w.go > 0.05 ? this.turn(dt, w.yaw, m.turn * (D2.active ? 1.4 : lerp(1, c ? K.hold : 0.72, this.gallop)), 5) : this.turn(dt, this.yaw, m.turn, 5)) : 0, ease = 1 - 0.62 * smooth(0.5, 2.2, Math.abs(off));
    const top = D2.active ? m.burst : lerp(m.walk * soft * (sneaking ? 0.55 : 1), m.run, w.run * Math.min(1, w.go * 2)) * ease + this.dash * m.run * 0.6; if (this.grounded) this.speed = damp(this.speed, top, D2.active ? 14 : top > this.speed ? m.accel * 0.7 * (c ? lerp(K.kick, 1, clamp(this.speed / Math.max(top, 0.1), 0, 1)) : 1) : c ? K.drag : lerp(5, 2.4, m.mass), dt);
    D.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(this.speed); this.vel.x = damp(this.vel.x, D.x, this.grounded ? 12 : 1.5, dt); this.vel.z = damp(this.vel.z, D.z, this.grounded ? 12 : 1.5, dt);
    // Steep walls and deep water turn feet back; everything else is walked over.
    const look = Math.max(0.35, this.size * 0.16), len = Math.max(0.01, Math.hypot(this.vel.x, this.vel.z)), ux = this.vel.x / len, uz = this.vel.z / len, g0 = e.ground(p.x, p.z), ga = e.ground(p.x + ux * look, p.z + uz * look), wade = m.ways?.swim ? -1e9 : -m.stand * 0.42;
    if (this.grounded && ((ga - g0) / look > 1.5 || ga < wade)) { e.slope(p.x + ux * look, p.z + uz * look, S); const l = S.length(); if (l > 0.01) { S.multiplyScalar((ga < wade ? -1 : 1) / l); const v = this.vel.x * S.x + this.vel.z * S.z; if (v > 0) { this.vel.x -= S.x * v; this.vel.z -= S.z * v; } if (ga < wade) { this.vel.x -= S.x * 1.2; this.vel.z -= S.z * 1.2; } } this.speed = Math.min(this.speed, Math.max(1, Math.hypot(this.vel.x, this.vel.z))); if (!c) this.wx = 0; }
    p.x += this.vel.x * dt; p.z += this.vel.z * dt; e.clear(p, m.radius * 0.8); const hx = p.x - HOME.x, hz = p.z - HOME.z, far = Math.hypot(hx, hz); if (far > HOME.r) { p.x -= (hx / far) * (far - HOME.r); p.z -= (hz / far) * (far - HOME.r); }
    const g = e.ground(p.x, p.z) + m.stand; if (this.grounded) { if (p.y - g > 0.5 + this.speed * 0.03) { this.grounded = false; this.vy = 0; this.aloft = 0; } else p.y = damp(p.y, g, lerp(18, 9, m.mass), dt); } else { this.aloft += dt; this.vy -= 13 * dt; if (m.glides && this.vy < -1.4) { this.vy = damp(this.vy, -1.4, 9, dt); this.speed = Math.max(this.speed, m.walk * 1.6); this.tuck = damp(this.tuck, 0, 8, dt); } else this.tuck = damp(this.tuck, 1.15, 8, dt); p.y += this.vy * dt; if (p.y <= g) { p.y = g; this.grounded = true; e.landed(this, -this.vy); this.vy = 0; } } this.vel.y = this.grounded ? 0 : this.vy;
    const h = this.size * 0.3, tilt = Math.atan2(e.ground(p.x - Math.sin(this.yaw) * h, p.z - Math.cos(this.yaw) * h) - e.ground(p.x + Math.sin(this.yaw) * h, p.z + Math.cos(this.yaw) * h), h * 2); this.pitch = damp(this.pitch, this.grounded ? clamp(tilt, -0.6, 0.6) * 0.8 : clamp(this.vy * 0.07, -0.5, 0.5), 7, dt); this.roll = damp(this.roll, clamp(this.turnV * this.speed * 0.012 * (c ? K.lean : 1), c ? -0.3 : -0.22, c ? 0.3 : 0.22), c ? K.roll : 6, dt);
    this.gallop = damp(this.gallop, smooth(m.walk * 1.5, m.run * 0.8, this.speed), 5, dt); this.stretch = damp(this.stretch, this.grounded ? 0 : clamp(this.vy * 0.25 + 0.35, -0.3, 1), 9, dt); const stride = m.stand * lerp(2.3, 5.4, this.gallop), before = Math.floor(this.phase / Math.PI); if (this.grounded) this.phase += (TAU * Math.min(this.speed, m.burst)) / stride * dt; if (this.grounded && Math.floor(this.phase / Math.PI) !== before && this.speed > 0.5) e.stepped(this);
  }

  /** Wings: the stick turns and climbs. Height becomes speed and speed becomes height; warm air is free. */
  private fly(dt: number, c: Ctl | null, e: Place) {
    const m = this.m, K = this.style, p = this.pos, D2 = this.burst; let x: number, y: number, run: number; if (c) { x = c.x; y = clamp(c.y + (c.lift ?? 0), -1, 1); run = boostOf(c); if (c.direct && this.helm.take(c.aim, this.yaw, this.pitch, Math.hypot(x, y) > 0.05)) { x = clamp(wrapPi(this.helm.yaw - this.yaw) * -4 / m.turn, -1, 1); y = clamp((this.helm.pitch - this.pitch) * 4, -1, 1); } } else { const w = this.intent(dt, null, e); x = clamp(wrapPi(w.yaw - this.yaw) * -1.8, -1, 1); y = clamp((w.pitch - this.pitch) * 2.2, -1, 1); run = w.run; } this.boostK = damp(this.boostK, run, 4, dt);
    const hx = p.x - HOME.x, hz = p.z - HOME.z, far = Math.hypot(hx, hz); if (far > HOME.r - 14) x = lerp(x, clamp(wrapPi(Math.atan2(hx, hz) - this.yaw) * -1.4, -1, 1), smooth(HOME.r - 14, HOME.r + 6, far));
    this.turnV = damp(this.turnV, -x * m.turn * (D2.active ? 1.3 : 1) * (c ? lerp(1.1, K.hold, clamp((this.speed - m.walk) / (m.run - m.walk), 0, 1)) : 1), lerp(8, 4, m.mass), dt); this.yaw = wrapPi(this.yaw + this.turnV * dt); this.pitV = damp(this.pitV, y * (this.size < 1 ? 2.2 : 1.25) * (y * this.pitch < 0 ? 1.7 : 1), 10, dt); this.pitch = clamp(this.pitch + this.pitV * dt, c?.direct ? -STEEP : -1.15, c?.direct ? STEEP : 0.95); if (Math.abs(y) < 0.05) this.pitch = damp(this.pitch, 0.02, 1.6, dt); this.roll = damp(this.roll, clamp(this.turnV / m.turn, -1, 1) * 0.95 * (c ? K.lean : 1), c ? K.roll : 5, dt); this.stoop = damp(this.stoop, c && this.pull <= 0 ? smooth(0.34, 0.7, -this.pitch) : 0, 6, dt); if (this.pull > 0) this.pitch = damp(this.pitch, 0.62, 4.5, dt);
    if (this.swoop > 0) { const low = p.y - Math.max(e.ground(p.x + this.vel.x * 0.5, p.z + this.vel.z * 0.5), e.surf(p.x, p.z)) < 5 + this.speed * 0.12; this.swoop = low || (y > 0.6 && this.swoop < 2.2) ? 0 : this.swoop - dt; if (this.swoop > 0) this.pitch = damp(this.pitch, -0.80, 6, dt); } // level out just above whatever is below
    const sink = -Math.sin(this.pitch), top = Math.max(m.walk * 0.55, lerp(m.walk, m.run, run) * (1 - 0.5 * (c?.slow ?? 0)) + sink * (sink > 0 ? m.run * 0.85 : m.walk * 0.4) + this.dash * m.run * 0.5 + this.stoop * m.run * 0.22); if (D2.active) this.speed = damp(this.speed, Math.max(top, m.burst), 9, dt); else this.speed = damp(this.speed, top, this.speed > top ? (c ? K.drag : 0.7) : m.accel * (c ? lerp(K.kick, 1, clamp(this.speed / top, 0, 1)) : 1), dt);
    this.forward(D).multiplyScalar(this.speed); const lift = e.lift(p) * (1 - 0.8 * this.stoop); this.soar = damp(this.soar, smooth(0.4, 2, lift), 2.4, dt); D.y += lift; this.vel.lerp(D, 1 - Math.exp(-6 * dt)); p.addScaledVector(this.vel, dt); e.clear(p, m.radius);
    const gap = this.size < 1 ? 0.3 : 0.9 * Math.sqrt(this.size / 3), floor = Math.max(e.ground(p.x, p.z), e.surf(p.x, p.z)) + gap, ahead = Math.max(e.ground(p.x + this.vel.x * 0.6, p.z + this.vel.z * 0.6), e.surf(p.x, p.z)) + gap, room = p.y - Math.max(floor, ahead); if (room < gap * 3 && this.pitch < 0.5) this.pitch = damp(this.pitch, ahead > p.y ? 0.8 : 0.10, 7 * (1 - smooth(0, gap * 3, room)), dt); if (p.y < floor) { p.y = Math.max(damp(p.y, floor, 16, dt), floor - gap * 0.7); if (this.vel.y < 0) this.vel.y = 0; }
    const roof = e.roof(p.x, p.z) - gap * 1.4; if (p.y > roof) { p.y = damp(p.y, Math.max(roof, floor), 14, dt); this.pitch = Math.min(this.pitch, -0.05); } const ceil = this.size < 1 ? 34 : 118; if (p.y > ceil) this.pitch = damp(this.pitch, Math.min(this.pitch, -0.06), 2, dt);
    const small = this.size < 1, climb = smooth(0.10, 0.5, this.pitch), tuck = smooth(0.45, 0.95, -this.pitch), glide = small ? 0.72 + 0.28 * Math.sin(e.t * 1.7 + this.id) : lift > 1 ? 0.05 : Math.sin(e.t * 0.5 + this.id * 1.9) > 0.45 ? 0.42 : 0.07; this.tuck = damp(this.tuck, Math.max(tuck, D2.surge * (small ? 0 : 0.5)), 5, dt); this.beat = damp(this.beat, Math.max(glide, run * 0.8, climb * 0.7, this.dash) * (1 - tuck * 0.9), 6, dt); this.phase += dt * m.beat * (1 + 0.6 * Math.max(run, climb)); this.gallop = 0;
  }

  /** Fins, under the surface of an old sea. */
  private swim(dt: number, c: Ctl | null, e: Place) {
    const m = this.m, K = this.style, fast = clamp((this.speed - m.walk) / (m.run - m.walk), 0, 1), p = this.pos, w = this.intent(dt, c, e), D2 = this.burst, maxP = c?.direct ? STEEP : 1.0; this.boostK = damp(this.boostK, w.run, 4, dt); if (this.under > 0) w.pitch = Math.max(w.pitch, 0.08); if (this.rising) { w.pitch = 1; w.go = 1; }
    this.turn(dt, w.yaw, m.turn * (c ? 1.25 * lerp(1, K.hold, fast) : 1) * (D2.active ? 1.4 : 1) * (0.4 + 0.6 * Math.min(1, w.go)), lerp(4, 2, m.mass)); this.pitV = damp(this.pitV, clamp((clamp(w.pitch, -maxP, maxP) - this.pitch) * 3, -1, 1) * 1.1, lerp(9, 3, m.mass), dt); this.pitch = clamp(this.pitch + this.pitV * dt, -maxP, maxP);
    const top = lerp(m.walk * (c ? lerp(0.6, 1, w.go) : 1), m.run, w.run * w.go) + this.dash * m.run * 0.9; this.speed = D2.active ? damp(this.speed, Math.max(top, m.burst), 13, dt) : damp(this.speed, top, this.speed > top ? (c ? Math.min(K.drag, 1.4) : 1.1) : m.accel * (c ? lerp(K.kick, 1, clamp(this.speed / top, 0, 1)) : 1), dt); this.forward(D).multiplyScalar(this.speed); this.vel.lerp(D, 1 - Math.exp(-lerp(7, 2.4, m.mass) * dt)); p.addScaledVector(this.vel, dt);
    const surf = e.surf(p.x, p.z), high = surf - m.radius * 0.55; if (p.y > high) { p.y = damp(p.y, high, 6, dt); this.pitch = Math.min(this.pitch, 0.06); } if (p.y > surf - m.radius * 1.3 && this.speed > m.run * 0.8 && e.rnd() < dt * 6) e.splashed(this, this.speed * 0.4);
    const bed = e.land(p.x, p.z) + m.radius * 1.05, shelf = e.land(p.x, p.z) + m.radius * 1.9; this.under = bed - p.y; if (this.under > 0) p.y += this.under * Math.min(1, dt * 8); if (shelf > high) { e.slope(p.x, p.z, S); const l = S.length(); if (l > 0.004) { S.multiplyScalar(1 / l); p.addScaledVector(S, -Math.min(9 * dt, (shelf - high) * dt * 5)); const v = this.vel.dot(S); if (v > 0) this.vel.addScaledVector(S, -v); } } this.roll = damp(this.roll, clamp(this.turnV / m.turn, -1, 1) * 0.5 * (c ? lerp(1, K.lean, fast) : 1), c ? Math.min(K.roll, 4) : 4, dt); this.phase += dt * m.beat * (2 + (this.speed * 2.6) / Math.sqrt(this.size));
  }
  get course() { return Math.hypot(this.vel.x, this.vel.z) > 0.05 ? Math.atan2(-this.vel.x, -this.vel.z) : this.yaw; }

  /** Loose hair is hung on springs: it swings wide in a turn, streams back at speed, lifts as the body drops and stands up in a roar. */
  private sway(dt: number) {
    if (dt <= 0) return; const m = this.m, h = Math.min(dt, 1 / 30), push = clamp((this.speed - this.wasV) / dt / 30, -1, 1), climb = this.grounded ? 0 : this.vy, jerk = clamp((climb - this.wasY) / dt / 60, -1, 1); this.wasV = this.speed; this.wasY = climb;
    const run = clamp(this.speed / m.run, 0, 1.4), bob = this.grounded ? Math.sin(this.phase * 2 - 0.9) * (0.05 + 0.16 * this.gallop) * Math.min(1, this.speed / Math.max(0.6, m.walk)) : 0;
    D.set(clamp(this.turnV / m.turn, -1.2, 1.2) * (0.22 + 0.25 * run), bob - clamp(climb * 0.09, -0.45, 0.45) - jerk * 0.4, 0.42 * run * run + push * 0.5); const L = this.lag, V = this.lagV;
    V.x += ((D.x - L.x) * 95 - V.x * 9) * h; V.y += ((D.y - L.y) * 150 - V.y * 11) * h; V.z += ((D.z - L.z) * 80 - V.z * 9) * h; L.addScaledVector(V, h); L.clampScalar(-1.1, 1.1);
    const w = this.skin.sway; w.set(L.x, L.y, L.z, damp(w.w, this.act * 0.62 + this.bite * 0.14 + (this.stun > 0 ? 0.2 : 0), 9, dt));
  }

  pose(dt: number) {
    this.sway(dt);
    const o = this.skin.mesh, s = this.skin, m = this.m, water = m.gait === 'swim'; o.visible = this.away <= 0; o.position.copy(this.pos); o.position.y -= this.crouch * m.stand * 0.20; if (this.grown !== 1 || o.scale.x !== this.scale) { o.scale.setScalar(this.scale * this.grown); if (m.gait === 'ground') o.position.y += m.stand * this.scale * (this.grown - 1); } o.rotation.set(this.pitch, this.yaw, this.roll); this.step2 = damp(this.step2, clamp(this.turnV / m.turn, -1.3, 1.3), 5, dt); const k = clamp((this.speed - m.walk) / (m.run - m.walk), 0, 1.4);
    s.swim.set(this.phase, water ? 0.048 + 0.045 * k + 0.02 * this.bite : 0, this.step2 + Math.sin(this.phase * 2.3) * this.bite * 0.35 * Number(water), m.gait === 'air' ? this.beat : water ? 0.16 : this.flyer ? 0.3 : 0.05); const breath = 0.05 + 0.04 * Math.sin(this.phase * 0.3 + this.id); s.act.set(this.act, clamp(Math.max(this.act * 1.15, this.biting > 0 ? 0.45 + 0.75 * Math.abs(Math.sin(this.biting * 9)) : 0, this.bite * 0.9) + breath, 0, 1.2), this.glow, this.crouch);
    const gait = m.gait === 'ground' ? clamp(this.speed / Math.max(0.6, m.walk), 0, 1) : water ? 0.35 : 0; s.dir.set(damp(s.dir.x, this.grounded ? gait : gait * 0.3, 8, dt), this.stretch, this.gallop, m.gait === 'air' ? this.tuck : m.gait === 'ground' ? (m.glides ? this.tuck : 1.15) : water ? 0.35 : 0);
  }
}
const PLAYABLE: Record<EraForm, 1> = { lion: 1, bat: 1, trex: 1, velociraptor: 1, pteranodon: 1, mosasaurus: 1 };
