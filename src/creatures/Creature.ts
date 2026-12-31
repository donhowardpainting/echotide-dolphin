import { world } from '../core/WorldState';
import { Quaternion, Vector3 } from 'three';
import { boostOf, type Ctl } from '../core/Input';
import type { Rig } from '../core/ChaseCamera';
import { Spring } from '../core/ChaseCamera';
import { Helm, STEEP } from '../core/Helm';
import { CUSTOM, isCephalopod, isFlyer, isInsect, type OceanForm } from '../core/forms';
import { clamp, damp, lerp, smooth, TAU, wrapPi, type Rng } from '../core/math';
import type { Arch, Flora } from '../worlds/Flora';
import { afar, LEE, range, REEF_C, REEF_R, TIDE, type Terrain } from '../worlds/Terrain';
import { Dash, DASHES } from './Dash';
import { FEEL, type Moment, type Verb } from './Feel';
import { flyBird, flyerInstinct, flyInsect, flyTo } from './Flight';
import { winged } from './hybrid';
import { Mind } from './Mind';
import { dress, makeSkin, type ModelId, type Skin } from './models';
import { amphibious, breathe, chase, drift, GAIT, hang, lift, mindful, outing, paddle, poseLimbs, potter, walk, type Gait } from '../animals/Locomotion';
import { alight, bump, carry, climb, hurdle, loosen, lounge, perch, skirt } from '../animals/Solidity';
import type { Solid, Solids } from '../worlds/Solids';
import type { StageDef } from '../animals/LifeStages';
import { SCALE_TABLE, type ScaleId } from './ScaleTable';
import { creep, grips, octopusInstinct } from './Octopus';
import { Tricks, type TrickId } from './Tricks';

/** `leap` is the launch speed of a full breach (0 = never leaves the water); `flip` is seconds per trick. */
export interface Motion { size: number; cruise: number; boost: number; accel: number; turn: number; pitch: number; bank: number; beat: number; amp: number; radius: number; leap: number; flip: number; clear: number; /** Heavier bodies answer later. */ mass: number }
export const MOTION: Record<OceanForm, Motion> = {
  whale:     { size: 15,   cruise: 3.6, boost: 9.5,  accel: 0.8, turn: 0.46, pitch: 0.5,  bank: 0.45, beat: 0.62, amp: 0.085, radius: 2.0,  leap: 9.2, flip: 1.55, clear: 3.6, mass: 1 },
  orca:      { size: 6.5,  cruise: 4.6, boost: 13,   accel: 1.7, turn: 1.05, pitch: 1.1,  bank: 0.8,  beat: 0.78, amp: 0.092, radius: 0.95, leap: 10.6, flip: 0.98, clear: 1.5, mass: 0.35 },
  dolphin:   { size: 2.5,  cruise: 5.4, boost: 14.5, accel: 2.8, turn: 1.85, pitch: 1.75, bank: 1.0,  beat: 1.05, amp: 0.105, radius: 0.42, leap: 11.4, flip: 0.66, clear: 0.75, mass: 0 },
  shark:     { size: 3,    cruise: 3.5, boost: 12.5, accel: 2.4, turn: 1.45, pitch: 1.15, bank: 0.6,  beat: 0.72, amp: 0.10,  radius: 0.45, leap: 0,   flip: 0.8,  clear: 0.8, mass: 0.1 },
  manta:     { size: 5,    cruise: 3.4, boost: 8.5,  accel: 1.5, turn: 1.1,  pitch: 1.0,  bank: 0.85, beat: 0.75, amp: 0.13,  radius: 0.8,  leap: 8.4, flip: 0.86, clear: 1.1, mass: 0.2 },
  turtle:    { size: 1.3,  cruise: 1.5, boost: 4.2,  accel: 1.8, turn: 1.3,  pitch: 1.1,  bank: 0.6,  beat: 1.4,  amp: 0.13,  radius: 0.42, leap: 0,   flip: 1,    clear: 0.55, mass: 0 },
  fish:      { size: 0.31, cruise: 1.7, boost: 5.6,  accel: 6,   turn: 3.0,  pitch: 2.2,  bank: 0.35, beat: 7,    amp: 0.10,  radius: 0.1,  leap: 0,   flip: 1,    clear: 0.22, mass: 0 },
  crab:      { size: 0.22, cruise: 0.74, boost: 1.6, accel: 11, turn: 1.1,  pitch: 0,    bank: 0,    beat: 26,   amp: 0,     radius: 0.05, leap: 0,   flip: 1,    clear: 0, mass: 0 },
  bird:      { size: 1.6,  cruise: 10.5, boost: 19,  accel: 1.7, turn: 1.45, pitch: 1.35, bank: 1.05, beat: 5.2,  amp: 0,     radius: 0.3,  leap: 0,   flip: 1,    clear: 0.5, mass: 0 },
  butterfly: { size: 0.15, cruise: 0.62, boost: 2.1, accel: 5,   turn: 2.4,  pitch: 1.9,  bank: 0.55, beat: 27,   amp: 0,     radius: 0.05, leap: 0,   flip: 1,    clear: 0.07, mass: 0 },
  dragonfly: { size: 0.12, cruise: 1.0, boost: 4.4,  accel: 7,   turn: 2.8,  pitch: 2.1,  bank: 0.7,  beat: 120,  amp: 0,     radius: 0.05, leap: 0,   flip: 1,    clear: 0.07, mass: 0 },
  octopus:   { size: 1.2,  cruise: 2.3, boost: 6.2,  accel: 3.4, turn: 1.9,  pitch: 1.6,  bank: 0.5,  beat: 1.3,  amp: 0,     radius: 0.2,  leap: 0,   flip: 1,    clear: 0.2, mass: 0 },
  squid:     { size: 1.6,  cruise: 4.4, boost: 11.5, accel: 3.2, turn: 2.0,  pitch: 1.7,  bank: 0.75, beat: 1.25, amp: 0,     radius: 0.22, leap: 0,   flip: 1,    clear: 0.6, mass: 0 },
  'giant-squid': { size: 12, cruise: 4.8, boost: 13.5, accel: 1.8, turn: 1.0, pitch: 0.95, bank: 0.6, beat: 0.72, amp: 0,     radius: 1.1,  leap: 0,   flip: 1,    clear: 2.4, mass: 0.35 },
  urchin:    { size: 0.10, cruise: 0.15, boost: 0.34, accel: 3,  turn: 1.6,  pitch: 0,    bank: 0,    beat: 4,    amp: 0,     radius: 0.045, leap: 0,  flip: 1,    clear: 0.05, mass: 0 },
  'sea-lion': { size: 2.2, cruise: 4.2, boost: 11.5, accel: 3.4, turn: 2.3,  pitch: 2.1,  bank: 1.2,  beat: 0.9,  amp: 0.06,  radius: 0.30, leap: 8.6, flip: 0.7,  clear: 0.42, mass: 0 },
  sardine:   { size: 0.20, cruise: 1.9, boost: 6.4,  accel: 7,   turn: 3.4,  pitch: 2.4,  bank: 0.4,  beat: 8,    amp: 0.11,  radius: 0.045, leap: 0,  flip: 1,    clear: 0.14, mass: 0 },
  chicken:   { size: 0.40, cruise: 0.9, boost: 2.9,  accel: 9,   turn: 5,    pitch: 0,    bank: 0,    beat: 9,    amp: 0,     radius: 0.13, leap: 0,   flip: 1,    clear: 0, mass: 0 },
  human:     { size: 1.75, cruise: 1.6, boost: 3.8,  accel: 2,   turn: 1.7,  pitch: 1.6,  bank: 0.6,  beat: 1.25, amp: 0.05,  radius: 0.22, leap: 0,   flip: 1,    clear: 0.36, mass: 0 },
  jellyfish: { size: 0.35, cruise: 0.5, boost: 1.3,  accel: 1.2, turn: 1.2,  pitch: 1.1,  bank: 0.3,  beat: 1.1,  amp: 0,     radius: 0.14, leap: 0,   flip: 1,    clear: 0.3, mass: 0 },
  frog:      { size: 0.10, cruise: 0.8, boost: 2.2,  accel: 6,   turn: 4,    pitch: 2.4,  bank: 0.4,  beat: 2.2,  amp: 0,     radius: 0.035, leap: 0,  flip: 1,    clear: 0.06, mass: 0 },
  /* rewritten by the Creature Lab: see custom.ts */
  custom:    { size: 2.5,  cruise: 4,   boost: 11,   accel: 2.8, turn: 1.7,  pitch: 1.4,  bank: 0.9,  beat: 1,    amp: 0.1,   radius: 0.4,  leap: 0,   flip: 0.8,  clear: 0.75, mass: 0 },
};
export const RIGS: Record<OceanForm, Rig> = {
  whale:     { back: 21, up: 4.6, tilt: -0.10, fov: 60, follow: 1.7, near: 0.4, cine: 0.78 },
  orca:      { back: 10.2, up: 2.7, tilt: -0.12, fov: 60, follow: 2.8, near: 0.15, cine: 0.7 },
  dolphin:   { back: 4.1, up: 1.15, tilt: -0.08, fov: 62, follow: 3.6, near: 0.08, cine: 0.62 },
  shark:     { back: 5.0, up: 1.35, tilt: -0.10, fov: 62, follow: 3.2, near: 0.08, cine: 0.7 },
  manta:     { back: 7.4, up: 2.1, tilt: -0.14, fov: 62, follow: 2.5, near: 0.12, cine: 0.7 },
  turtle:    { back: 2.7, up: 0.72, tilt: -0.10, fov: 60, follow: 2.8, near: 0.05, cine: 0.7 },
  fish:      { back: 0.98, up: 0.20, tilt: -0.05, fov: 64, follow: 4.6, near: 0.03, cine: 0.7 },
  crab:      { back: 0.70, up: 0.150, tilt: 0.12, fov: 66, follow: 5, near: 0.02, cine: 0 },
  bird:      { back: 2.5, up: 0.78, tilt: -0.15, fov: 66, follow: 3.4, near: 0.06, cine: 0.55 },
  butterfly: { back: 0.35, up: 0.085, tilt: -0.05, fov: 60, follow: 4.2, near: 0.012, cine: 0.6 },
  dragonfly: { back: 0.31, up: 0.072, tilt: -0.05, fov: 62, follow: 4.6, near: 0.012, cine: 0.6 },
  octopus:   { back: 2.5, up: 0.62, tilt: -0.10, fov: 62, follow: 3.4, near: 0.05, cine: 0.6 },
  squid:     { back: 2.7, up: 0.7, tilt: -0.10, fov: 62, follow: 3.4, near: 0.06, cine: 0.7 },
  'giant-squid': { back: 13.5, up: 3.3, tilt: -0.12, fov: 62, follow: 2.3, near: 0.25, cine: 0.75 },
  urchin:    { back: 0.46, up: 0.15, tilt: 0.02, fov: 60, follow: 4.4, near: 0.02, cine: 0 },
  'sea-lion': { back: 3.7, up: 1.0, tilt: -0.08, fov: 62, follow: 3.6, near: 0.06, cine: 0.62 },
  sardine:   { back: 0.66, up: 0.14, tilt: -0.05, fov: 64, follow: 4.8, near: 0.02, cine: 0.7 },
  chicken:   { back: 1.25, up: 0.36, tilt: -0.02, fov: 60, follow: 4.6, near: 0.03, cine: 0 },
  human:     { back: 3.2, up: 0.85, tilt: -0.10, fov: 62, follow: 3.2, near: 0.06, cine: 0.62 },
  jellyfish: { back: 1.15, up: 0.26, tilt: -0.05, fov: 60, follow: 2.8, near: 0.03, cine: 0.6 },
  frog:      { back: 0.46, up: 0.22, tilt: -0.16, fov: 60, follow: 4.8, near: 0.015, cine: 0 },
  custom:    { back: 4.6, up: 1.25, tilt: -0.10, fov: 62, follow: 3, near: 0.06, cine: 0.62 },
};
/** Those who came with the More Animals update. They keep to their own dice, so that the older residents of a seed are where they always were. */
export const NEWCOMERS: Partial<Record<OceanForm, true>> = { urchin: true, 'sea-lion': true, sardine: true, chicken: true, human: true, jellyfish: true, frog: true };
/** The length each animal was sculpted at. A crab's is its reach, claws and all, round a shell that is already true to life. */
const SCULPTED = Object.fromEntries(Object.entries(MOTION).map(([f, m]) => [f, m.size])) as Record<OceanForm, number>;
/** Everybody at their real size: the body, what it bumps into, the water it needs under it, and how far back it is filmed from. */
for (const f of Object.keys(MOTION) as OceanForm[]) {
  if (f === 'custom' || f === 'crab') continue; const s = SCALE_TABLE[f as ScaleId], m = MOTION[f], r = RIGS[f], k = s.metres / m.size; m.size = s.metres; m.radius = s.bodyRadius; m.clear *= k; r.back *= k; r.up *= k;
}
/** From sculpted to true size. The Lab writes its own size and sculpts to match. */
export const unitOf = (f: OceanForm) => (f === 'custom' ? 1 : MOTION[f].size / SCULPTED[f]);
/** The camera distance follows the body: a calf is filmed closer than its mother. */
export const rigOf = (c: Creature): Rig => { const r = c.stage?.body?.rig ?? RIGS[c.form], k = c.scale; return k === 1 ? r : { ...r, back: r.back * k, up: r.up * k }; };

/** What a body needs to know about the world around it. */
export interface Env {
  /** Where the player's camera looks; their stick is read relative to it. */ readonly view: { yaw: number; pitch: number };
  t: number; ter: Terrain; flora: Flora; rnd: Rng; surf(x: number, z: number): number; /** Highest thing to stand on; given how high the feet are, what is overhead is left out and what floats is let in. */ ground(x: number, z: number, feet?: number): number; /** Everything here that cannot be swum through. */ solids(): Solids; perches(): readonly Vector3[];
  splash(c: Creature, speed: number, out: boolean): void; trick(c: Creature, id: TrickId): void; landed(c: Creature, tricks: readonly TrickId[], height: number): void; thread(c: Creature, a: Arch): void; dashed(c: Creature): void;
  /** Rising air, m/s. */ lift(p: Vector3): number; /** The pressure wave off something big going the same way, 0..1. */ wake(c: Creature): number; /** Only ever the player's own body. */ moment(c: Creature, k: Moment, power: number): void;
}
/** A stick turned into intent: which way to go, at what slope, and how hard (0..1). */
export interface Wish { yaw: number; pitch: number; go: number }

const F = new Vector3(), D = new Vector3(), G1 = new Vector3(), G2 = new Vector3(), QU = new Quaternion(), UP = new Vector3(0, 1, 0), QY = new Quaternion(), QX = new Quaternion(), XX = new Vector3(1, 0, 0), ZZ = new Vector3(0, 0, 1);
const LEAPERS: readonly OceanForm[] = ['dolphin', 'orca', 'sea-lion'];
/** Share of cruising speed kept while the stick is at rest: fish keep gliding, soft bodies hang in the water. */
const HUB = { x: 0, z: 0 }, GLIDE = 0.62, HANG = 0.12;

/** A living body. Whoever holds it, the player or its own instincts, drives it through the same controls. */
export class Creature {
  pos = new Vector3(); vel = new Vector3(); yaw = 0; pitch = 0; roll = 0; speed = 0; turnV = 0; pitV = 0; /** How far the seabed is pushing up this step, metres. */ private wall = 0; boostK = 0; dash = 0; phase: number;
  air = false; airT = 0; peak = 0; barrel = 0; /** Seconds left of autopilot into a breach. */ breachT = 0; wet = 0; readonly tricks: Tricks; private flair = false; private told = 0;
  /** Wing state for flyers: stroke amplitude, dive tuck, and where an insect is resting. */ beat = 0.4; tuck = 0; sit = 0; perch: Vector3 | null = null; perchT = 3;
  /** Player-triggered burst; `dash` above is the push some abilities give. */ readonly burst: Dash; /** Octopus: arms on the ground, 0..1 blend into that pose, and seconds since letting go. */ gripping = false; stance = 0; loose = 9; /** Mantle squeeze, 0..1. */ pulse = 0; /** Seconds of ink still leaving the siphon. */ inking = 0; readonly soft: boolean; crabYaw = 0;
  glow = 0; act = 0; snapK = 0; player = false; yours = false; active = true;
  anchor = new Vector3(); orbit = 6; depth = -5; follow: Creature | null = null; /** Formation: swim at `slot` (right, up, behind) of `pod`. */ pod: Creature | null = null; readonly slot = new Vector3(); private pace = 1; leapT = 6;
  private whim = 0; private wx = 0; private wy = 0; /** Falling or jumping, m/s. */ vy = 0; grounded = true; readonly normal = new Vector3(0, 1, 0); private gy = new Spring(); private breath = 0;
  // How this body is being itself at the moment; see Feel.ts.
  /** Seconds of long glide left after a sprint, and 0..1 of how still the tail is. */ coast = 0; still = 0; /** 0..1 riding a wave face or a bow wave. */ ride = 0; /** Leaps in a row, and seconds since the last came down. */ porps = 0; private dryT = 99;
  /** Octopus: 0..1 matched to the ground it sits on, and how long it has kept still. */ hush = 0; /** Wearing colours the player chose: keeping still no longer hides it, only wearing the right ones does. */ dressed = false; private quiet = 0; /** A wild octopus or crab that has decided to be part of the reef for a moment. */ hiding = false;
  /** Crab: 0..1 under the sand; asked to dig in; seconds an ability keeps it there; seconds of springing out. */ buried = 0; digging = false; digT = 0; popT = 0; private dug = false; private spent = false;
  /** Turtle: seconds of fresh breath, of the breath being taken, and until the next is worth taking. */ fresh = 0; sip = 0; private lungs = 0;
  /** Wings: 0..1 carried by warm air, 0..1 folded into a stoop, seconds of the pull-up out of one, and which have been told. */ soar = 0; stoop = 0; pull = 0; soared = false; stooped = false;
  /** How it gets about, and for those with two ways, which one it is using: up on land, or off the bottom on its paddles. */ gait: Gait; ashore = false; paddling = false; /** Seconds off the ground, until the next jump, of holding still, of standing idle, of wings beating on the way down. */ aloft = 0; rest = 0; held = 0; idle = 0; flutter = 0;
  /** Seconds of spines up, of barking, of an unbroken glide, and of a slowed heart. */ guard = 0; bark = 0; glideT = 0; calm = 0; /** A diver's one breath, 0..1; whether they are under, and whether they are on their way up for the next. */ o2 = 1; under = false; rising = false;
  /** Wings in the water: whether it is under, for how long, how nearly an insect has struggled free, 0..1, and seconds of shaking off before it can go back in. */ sub = false; subT = 0; escape = 0; shakeT = 0;
  /** The age it is, if it did not start out grown up, and how far along that age it has come, 0..1. */ stage: StageDef | null = null; growth = 0; /** Octopus: how well its skin matches what it is on, 0..1, when it has been told what to wear. */ match = 0;
  readonly skin: Skin; m: Motion; flyer: boolean;
  /** What it is standing on, climbing, folded up on, or making for, if that is a solid thing and not the ground; and the last one it ran into, which way that faced, and how long ago. */ deck: Solid | null = null; cling: Solid | null = null; perched: Solid | null = null; haul: Solid | null = null; struck: Solid | null = null; readonly skin_n = new Vector3(0, 1, 0); scrape = 99;
  /** Seconds climbing, on a perch, since stepping off an edge, and until it will land again; and how far the swell had moved the ice under it. */ clingT = 0; perchFor = 0; off = 0; landT = 0; rode: Solid | null = null; rideX = 0; rideY = 0;

  /** Attention: what this animal is doing about its neighbours. */ readonly mind: Mind; /** Family: the whole pod shares an id; the calf is its smallest body. */ podId: string | null = null; isCalf = false;
  /** A blow still being absorbed, m/s, and seconds of being too shaken to steer. */ readonly jolt = new Vector3(); stun = 0; /** Jaw or arms, 0 closed..1 snapped open, and seconds left in which a bite can land. */ bite = 0; biting = 0;
  /** Stamina, 0..1. */ vigor = 1; /** Eaten: seconds until another of its kind turns up in its place. */ away = 0;

  constructor(readonly form: OceanForm, readonly id: number, rnd: Rng) {
    this.mind = new Mind(form); this.unit = unitOf(form); this.gait = GAIT[form] ?? 'swim';
    this.skin = makeSkin(form); this.m = MOTION[form]; this.flyer = isFlyer(form); this.soft = isCephalopod(form); this.burst = new Dash(DASHES[form]); this.tricks = new Tricks(this.m.flip); this.phase = rnd() * TAU; this.whim = rnd() * 3; this.young = form in NEWCOMERS;
  }
  /** Be this old. Null is simply grown up. The mesh, the name and whoever is inside stay the same. */
  age(s: StageDef | null) {
    const b = s?.body, f = this.form; this.stage = s; this.growth = 0; this.m = b ? b.m : MOTION[f]; this.unit = b ? b.m.size / b.sculpted : unitOf(f); this.gait = b?.gait ?? GAIT[f] ?? 'swim'; this.flyer = b ? false : isFlyer(f); this.ashore = this.paddling = false; loosen(this); this.grounded = false; this.vy = 0; this.perch = null; this.sub = false; this.escape = this.shakeT = 0; this.sit = this.flutter = this.held = 0; this.roll = this.pitch = 0; this.gripping = false; this.skin.dir.set(0, 0, 0, 0); if (f !== 'custom') dress(this.skin, (b?.model ?? f) as ModelId); this.settle();
  }
  /** Feet, or claws, on the ground, whoever they belong to. */
  get afoot() { return this.gait === 'crab' ? !this.paddling : this.gait === 'foot' || this.gait === 'cocoon' || this.ashore; }
  /** Lift a crab off the bottom. */ rise(e: Env | null = null) { return lift(this, e); }
  get size() { return this.m.size * this.scale; }
  /** Size as born, times whatever carbon has done to it since. */ get scale() { return this.born * this.grown; } set scale(v: number) { this.born = v; } private born = 1; grown = 1; /** What the mesh is drawn at to be that size. */ private unit: number; /** From sculpted metres to the size it is drawn at. */ get unitScale() { return this.scale * this.unit; } private readonly young: boolean; /** A turn of the body that is only seen, radians: a tail brought round to strike. */ whirl = 0;
  forward(o = F) { const c = Math.cos(this.pitch); return o.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  place(x: number, y: number, z: number, yaw: number) {
    this.pos.set(x, y, z); this.yaw = yaw; this.pitch = this.roll = this.turnV = this.pitV = 0; this.air = false; this.barrel = this.dash = this.breachT = this.wet = this.sit = this.tuck = 0; this.pace = 1; this.perch = null; this.tricks.clear(); this.burst.clear(); this.crabYaw = yaw; this.gripping = false; this.stance = 0; this.jolt.set(0, 0, 0); this.stun = this.bite = this.biting = 0; this.loose = 9; this.normal.set(0, 1, 0);
    loosen(this); this.ashore = this.paddling = false; this.aloft = this.rest = this.held = this.flutter = this.guard = this.bark = this.glideT = this.calm = 0; this.o2 = 1; this.under = this.rising = this.sub = false; this.subT = this.escape = this.shakeT = 0; this.speed = this.gait === 'crab' || this.gait === 'foot' || this.gait === 'cocoon' || this.form === 'octopus' ? 0 : this.m.cruise; this.forward(this.vel).multiplyScalar(this.speed); this.gy.set(y); this.vy = 0; this.grounded = true; this.settle(); return this;
  }

  /** Forget every mood of movement: a fresh start, or somebody else's body now. */
  settle() { this.coast = this.still = this.ride = this.porps = this.hush = this.quiet = this.buried = this.digT = this.popT = this.fresh = this.sip = this.lungs = this.soar = this.stoop = this.pull = 0; this.dryT = 99; this.digging = this.dug = this.spent = this.soared = this.stooped = false; }
  /** Nothing that hunts by eye can pick it out. */
  get stealth() { return (this.hush > 0.7 && !this.dressed) || this.buried > 0.7 || this.match > 0.62; }
  get burrowed() { return this.buried > 0.7; } get soaring() { return this.soar > 0.5; } get diving() { return this.stoop > 0.5; }
  /** The top speed this body could be holding right now. */
  get reach() { return this.burst.active ? Math.max(this.burst.def.burst, this.m.boost) : this.m.boost; }
  get verb(): Verb {
    const f = this.form, fast = this.speed > this.m.cruise * 1.35; if (this.air && this.form === 'custom' && this.tuck > 0.5) return 'glide'; if (this.air) return LEAPERS.includes(f) && !this.tricks.log.length ? 'porpoise' : 'breach'; if (this.cling) return 'climb'; if (this.flyer && this.sub && f === 'custom' && CUSTOM.swims) return this.burst.active ? 'burst' : 'swim'; if (this.flyer && this.sub) return isInsect(f) ? 'struggle' : 'plunge-dive'; if (this.flyer && !this.ashore) return this.sit > 0 || this.perched ? 'perch' : this.pull > 0 ? 'pull-up' : this.diving ? 'dive-bomb' : this.soaring ? 'soar' : this.beat > 0.35 ? 'flap' : 'fly';
    if (this.gait === 'cocoon') return 'cocoon'; if (this.paddling) return this.burst.active ? 'burst' : 'crab-swim'; if (this.gait === 'foot' || this.ashore) return this.flutter > 0 ? 'flutter' : !this.grounded ? 'hop' : this.speed > 0.02 ? (f === 'urchin' || f === 'butterfly' ? 'creep' : this.boostK > 0.5 ? 'run' : 'walk') : f === 'sea-lion' ? 'haul-out' : 'rest'; if (this.gait === 'drift') return this.burst.active ? 'burst' : 'drift';
    if (f === 'crab') return this.buried > 0.35 ? 'burrow' : this.popT > 0 ? 'ambush' : !this.grounded ? 'hop' : this.speed > 0.05 ? 'scuttle' : 'rest'; if (this.hush > 0.7 && (!this.dressed || this.match > 0.62)) return 'camouflage'; if (this.gripping) return this.speed > 0.05 ? 'crawl' : 'rest';
    if (this.burst.active) return this.soft ? 'jet' : 'burst'; if (this.sip > 0) return 'fresh-breath'; if (this.ride > 0.35) return 'wake-surf'; if (this.coast > 0 && this.still > 0.4) return 'glide'; return this.soft && fast ? 'jet' : f === 'turtle' ? 'paddle' : 'swim';
  }

  step(dt: number, ctl: Ctl | null, e: Env) {
    const c = !ctl ? this.instinct(dt, e) : this.stun > 0 ? { ...ctl, x: ctl.x * 0.2, y: ctl.y * 0.2, boost: false } : ctl; if (ctl) { this.pace = 1; this.sit = 0; this.perch = null; }
    this.act = damp(this.act, 0, 2.2, dt); this.snapK = damp(this.snapK, 0, 9, dt); this.dash = damp(this.dash, 0, 1.7, dt); this.bite = damp(this.bite, 0, 5, dt); this.glow = Math.max(0, this.glow - dt / 28);
    if (this.burst.step(dt, !this.air)) { if (this.gait === 'crab' && !this.paddling) this.hop(0.5); if (this.flyer) this.dash = Math.max(this.dash, 1); e.dashed(this); }
    if (this.flyer && this.burst.active) this.speed = damp(this.speed, this.burst.def.burst, 9, dt);
    carry(this); if (this.cling) climb(this, dt, c, e, !!ctl); else if (this.perched) perch(this, dt, c, !!ctl); else switch (this.gait) {
      case 'crab': if (ctl && !this.paddling && (c.lift ?? 0) > 0.3) this.rise(e); if (this.paddling && ctl) { this.buried = damp(this.buried, 0, 16, dt); paddle(this, dt, c, e); } else if (ctl) this.scurry(dt, c, e); else if (!outing(this, dt, e)) this.crawl(dt, c, e); break;
      case 'foot': walk(this, dt, c, e, !!ctl); break; case 'both': amphibious(this, dt, c, e, !!ctl); break; case 'drift': drift(this, dt, c, e, !!ctl); break; case 'cocoon': hang(this, dt, e); break;
      default: if (this.form === 'custom') { if (this.flyer) winged(this, dt, c, e, !!ctl); else this.dip(dt, c, e, !!ctl); } else if (this.flyer && !isInsect(this.form)) { flyBird(this, dt, c, e); if (!this.sub) alight(this, dt, c, e, !!ctl); } else if (this.flyer) flyInsect(this, dt, c, e); else if (ctl && this.form === 'human') { this.swim(dt, mindful(this, c, e), e, true); breathe(this, dt, e); } else this.swim(dt, c, e, !!ctl);
    }
    this.moods(dt, e); this.home(dt); if (this.jolt.lengthSq() > 1e-3) { this.pos.addScaledVector(this.jolt, dt); this.jolt.multiplyScalar(Math.exp(-3.6 * dt)); }
    bump(this, dt, c, e, !!ctl); this.pose(dt);
  }
  /** Swimming, for a body that may have to come up for air. */
  dip(dt: number, c: Ctl, e: Env, mine: boolean) { if (this.form !== 'custom' || !mine) { this.swim(dt, c, e, mine); return; } if (CUSTOM.water === Infinity) { this.o2 = Math.min(1, this.o2 + dt); this.swim(dt, c, e, true); return; } this.swim(dt, mindful(this, c, e), e, true); breathe(this, dt, e, CUSTOM.water); }
  /** Timers, and the one thing an octopus does by doing nothing. */
  private moods(dt: number, e: Env) {
    this.guard = Math.max(0, this.guard - dt); this.bark = Math.max(0, this.bark - dt); this.fresh = Math.max(0, this.fresh - dt); this.lungs = Math.max(0, this.lungs - dt); this.dryT += this.air ? 0 : dt; if (!this.player && (this.buried > 0 || this.hiding) && this.form !== 'octopus') { const p = this.pos, down = this.hiding && this.grounded && e.ground(p.x, p.z) - e.ter.height(p.x, p.z) < 0.03; this.buried = damp(this.buried, down ? 1 : 0, down ? 5.5 : 9, dt); } if (this.form === 'custom' && CUSTOM.camo && this.player) { const slow = this.speed < this.m.cruise * 0.7 && !this.burst.active && !this.air && this.bite < 0.1; this.quiet = slow ? this.quiet + dt : 0; const was = this.hush; this.hush = damp(this.hush, this.quiet > 0.8 ? 1 : 0, this.quiet > 0.8 ? 2.2 : 6, dt); if (was <= 0.5 && this.hush > 0.5) e.moment(this, 'vanish', 1); } if (this.form !== 'octopus') return;
    const p = this.pos, near = (this.player || this.hiding) && this.speed < 0.3 && !this.burst.active && this.inking <= 0 && this.bite < 0.1 && this.stun <= 0 && (this.gripping || p.y - e.ground(p.x, p.z) < 0.9 || !!e.flora.near(p.x, p.z)); this.quiet = near ? this.quiet + dt : 0;
    const was = this.hush; this.hush = damp(this.hush, this.quiet > 1.2 ? 1 : 0, this.quiet > 1.2 ? 2.2 : 8, dt); if (this.player && was <= 0.5 && this.hush > 0.5) e.moment(this, 'vanish', 1);
  }
  /** Where the bite is. */
  mouth(o: Vector3) { this.forward(o); return o.multiplyScalar(this.size * 0.42).add(this.pos); }
  /** 1 = dead ahead, 0 = abeam, -1 = behind. */
  facing(q: Vector3) { this.forward(D); G2.copy(q).sub(this.pos); return G2.dot(D) / Math.max(0.01, G2.length()); }
  /** Throw the body forward, mouth first, toward `at` if there is something there. */
  lunge(at: Creature | null) {
    this.quarry = at; this.biting = 0.5; this.bite = 1; this.dash = Math.max(this.dash, 0.7); this.speed = Math.max(this.speed, this.m.boost * 0.95); }
  private quarry: Creature | null = null; private drawn = false; /** Seconds a dash still carries its weight after the kick is spent. */ carry = 0;
  /** A hunter's dash leans, gently, toward prey that is nearly in line with it. */
  lean(at: Creature | null) { this.drawn = !!at && this.facing(at.pos) > 0.8; if (this.drawn) this.quarry = at; }
  /** While a bite is open the body bends toward what it is biting. */
  private home(dt: number) {
    const q = this.quarry; const open = this.biting > 0, lean = this.drawn; this.drawn = false; if (!(open || lean) || !q || q.away > 0 || this.air || this.facing(q.pos) < 0.1) return; const p = this.pos, a = q.pos, k = 1 - Math.exp(-(open ? 9 : 3.5) * dt);
    this.yaw = wrapPi(this.yaw + wrapPi(Math.atan2(p.x - a.x, p.z - a.z) - this.yaw) * k); this.pitch += (clamp(Math.atan2(a.y - p.y, Math.hypot(a.x - p.x, a.z - p.z) + 0.1), -1, 0.9) - this.pitch) * k;
  }

  /** Left alone, the player's body makes its own way: this heading, or null while somebody is steering. */ roam: number | null = null;
  /** Where the mouse is pointing it. */ readonly helm = new Helm();
  /** The Simple scheme. Up is up: the stick is the body's own, whichever way the camera looks, and the body keeps swimming while it is steered. */
  private direct(c: Ctl): Wish {
    const m = this.m, lift = c.lift ?? 0, bend = 0.84 * Math.min(1.5, (m.turn * lerp(1.5, 1.15, m.mass)) / lerp(4.6, 1.7, m.mass)), hand = this.helm.take(c.aim, this.yaw, this.pitch, Math.hypot(c.x, c.y) > 0.05 || Math.abs(lift) > 0.05);
    if (hand) return { yaw: this.helm.yaw, pitch: this.helm.pitch, go: this.soft ? 0.7 : 0.8 };
    return { yaw: this.yaw - c.x * bend, pitch: clamp(c.y * 1.08 + lift * 1.15, -STEEP, STEEP), go: Math.max(c.boost ? 1 : this.soft ? 0 : 0.5, Math.min(1, Math.hypot(c.x * 0.8, c.y)), Math.abs(lift)) };
  }
  /** Which way the player means, in the frame of the picture they are looking at. */
  wish(c: Ctl, e: Env): Wish {
    if (c.direct) return this.direct(c); const V = e.view, m = Math.min(1, Math.hypot(c.x, c.y)), lift = c.lift ?? 0; let yaw = this.yaw, pitch = lift * 0.8, go = Math.max(m, Math.abs(lift) * 0.7);
    if (m > 0.06) { yaw = V.yaw - Math.atan2(c.x, c.y); pitch += V.pitch * (c.y / Math.hypot(c.x, c.y)); }
    if (c.boost && !go) go = 1; return { yaw, pitch: clamp(pitch, -1.2, 1.2), go };
  }
  /** Come round to a heading: the turn rate eases in, and eases out again before it gets there. */
  steer(dt: number, yaw: number, will: number, max: number, gain: number) {
    let e = wrapPi(yaw - this.yaw); if (Math.abs(e) > 2.2 && e * this.turnV < 0 && Math.abs(this.turnV) > 0.3) e = -e; // nearly about-face: finish the turn already begun
    this.turnV = damp(this.turnV, clamp(e * gain, -max, max) * will, lerp(11, 2.8, this.m.mass), dt); this.yaw = wrapPi(this.yaw + this.turnV * dt);
  }
  /** Direction of travel, which for a crab is not where it faces. */
  get course() { return Math.hypot(this.vel.x, this.vel.z) > 0.05 ? Math.atan2(-this.vel.x, -this.vel.z) : this.yaw; }

  // ------------------------------------------------------------ swimming
  swim(dt: number, c: Ctl, e: Env, mine: boolean) {
    const m = this.m, p = this.pos, surf = e.surf(p.x, p.z), k = this.scale; let y = c.y, boost = boostOf(c);
    if (this.breachT > 0) { this.breachT -= dt; if (!this.air) { boost = 1; y = this.pitch < 0.98 ? 1 : 0; } }
    this.boostK = damp(this.boostK, boost, 4, dt); this.tricks.step(dt, this.air, mine ? c : null);
    if (this.air) { this.fly(dt, c, e, surf); return; }
    const w = mine ? this.wish(c, e) : null, D2 = this.burst;
    if (this.form === 'octopus') { const o = w ?? { yaw: this.yaw - c.x, pitch: c.y, go: Math.min(1, Math.hypot(c.x, c.y)) }; if (grips(this, dt, o, boost > 0.6, e)) { creep(this, dt, o, boost, e); this.stance = damp(this.stance, 1, 7, dt); return; } this.stance = damp(this.stance, 0, 6, dt); }
    this.wet = damp(this.wet, 0, 6, dt); const K = FEEL[this.form], fast = clamp((this.speed - m.cruise) / (m.boost - m.cruise), 0, 1), kick = D2.active || boost > 0.5; let x = c.x; const dx = p.x - REEF_C.x, dz = p.z - REEF_C.z, far = !mine ? afar(p.x, p.z) : TIDE.open || this.roam !== null ? 0 : afar(p.x, p.z) - LEE; /* whoever means to leave is never turned round at the border: the next sea opens there */ if (w && this.roam !== null) w.yaw = this.roam;
    if (far > REEF_R) { const home = wrapPi(Math.atan2(dx, dz) - this.yaw); x = lerp(x, clamp(-home * 1.4, -1, 1), smooth(REEF_R, REEF_R + 22, far)); } // the current leans you home
    if (kick) this.coast = K.coast; else if (this.coast > 0) { const was = this.coast; this.coast = this.speed > m.cruise * 1.08 ? was - dt : 0; if (mine && was === K.coast && this.speed > m.cruise * 1.8) e.moment(this, 'coast', this.speed / m.boost); } const gliding = mine && !kick && this.coast > 0;
    const own = !!w && !!c.direct, maxP = own ? STEEP : lerp(1.32, 0.98, m.mass), level = own && !c.y && !c.lift && !this.helm.on && !this.breachT;
    if (w) {
      if (far > REEF_R) w.yaw += wrapPi(Math.atan2(dx, dz) - w.yaw) * smooth(REEF_R, REEF_R + 22, far);
      const deep = surf - p.y; if (m.leap && boost > 0.5 && !this.breachT && c.y > 0.5 && w.pitch > -0.12 && deep < 7) w.pitch = Math.max(w.pitch, deep < 4 * Math.sqrt(k) ? 0.85 : 0.42); // near the surface, a charge ahead becomes a porpoising leap
      if (this.breachT > 0) { w.pitch = 1; w.go = 1; } else if (this.soft && w.go < 0.05 && this.form === 'octopus') w.pitch = own ? -0.18 : -0.5; /* at rest it sinks, but never so far down that Up has to undo it first */
      if (this.wall > 0) w.pitch = Math.max(w.pitch, 0.06);
      this.steer(dt, w.yaw, far > REEF_R || this.roam !== null ? 1 : 0.45 + 0.55 * Math.min(1, w.go), m.turn * lerp(1.5, 1.15, m.mass) * (D2.active ? 1.5 : 1) * lerp(1, K.hold, fast) * (gliding ? K.sweep : 1), lerp(4.6, 1.7, m.mass));
      this.pitV = damp(this.pitV, clamp((clamp(w.pitch, -maxP, maxP) - this.pitch) * lerp(4, 1.9, m.mass) * (level ? 0.5 : 1), -1, 1) * m.pitch * (own ? (this.soft ? 1.6 : lerp(1.15, 1.75, m.mass)) : 1.15), lerp(10, own ? 5 : 3, m.mass), dt); this.pitch = clamp(this.pitch + this.pitV * dt, -maxP, maxP);
    } else {
      const keen = this.mind.keen; this.turnV = damp(this.turnV, -x * m.turn * (1 + boost * 0.15) * keen, lerp(6, 1.6, m.mass) * keen, dt); this.yaw += this.turnV * dt;
      this.pitV = damp(this.pitV, y * m.pitch * keen, lerp(9, 2.4, m.mass) * keen, dt); this.pitch = clamp(this.pitch + this.pitV * dt, -maxP, maxP); if (Math.abs(y) < 0.05) this.pitch = damp(this.pitch, 0, lerp(0.95, 0.4, m.mass), dt);
    }
    if (this.soft) this.squeeze(dt, boost, w ? w.go : 1);
    const gait = (w ? lerp(this.soft ? HANG : GLIDE, 1, w.go) : 1) * (this.soft ? 0.82 + 0.45 * this.pulse : 1), push = this.dash * m.boost * 1.1, lent = mine ? this.surf(dt, e, surf, w ? w.go : 0) : 1, cap = Math.max(D2.def.burst, m.boost) * 1.25;
    const top = Math.min(cap, lerp(m.cruise * gait, m.boost * (this.soft ? gait : 1), boost) * this.pace + push) * lent * (own ? 1 - 0.62 * (c.slow ?? 0) : 1), idle = mine && this.speed > top * 1.06 && !kick; this.still = damp(this.still, idle ? 1 : 0, idle ? 3 : 7, dt);
    if (D2.active) this.speed = damp(this.speed, Math.max(top, D2.def.burst), 15, dt); else this.speed = damp(this.speed, top, this.speed > top ? (gliding ? K.slip : D2.surge > 0.05 ? 3 : w ? K.drag : 0.8) : m.accel * (w ? lerp(K.kick, 1, clamp(this.speed / top, 0, 1)) : 1), dt);
    if (mine && this.form === 'turtle') this.breathe(dt, e, surf); const under = surf - m.radius * k * 0.8 + 0.1 * Math.sin(Math.PI * this.sip) - p.y, leap = m.leap > 0 && this.speed > m.cruise * 1.35;
    if (!leap && under < 0.9 && !(D2.active && m.leap && this.pitch > 0.35)) { this.pitch = Math.min(this.pitch, lerp(-0.04, 0.6, clamp(under / 0.9, 0, 1))); if (under < 0) p.y += under * Math.min(1, dt * 5); }
    this.forward(D).multiplyScalar(this.speed); if (w && this.form === 'octopus') { if (w.go < 0.05) D.y -= own ? 0.4 : 0.7; else if (!kick && w.pitch < 0.2 && !own && this.loose > 0.45) D.y -= 0.9 * smooth(1.3, 0.3, p.y - e.ground(p.x, p.z)); } /* arms reach for rock that is nearly in reach */ if (own && c.lift) D.y += c.lift * Math.min(1.4, m.cruise * 0.35); if (this.ride > 0.1 && surf - p.y > 1.1) D.y += 0.7 * this.ride; this.vel.lerp(D, 1 - Math.exp(-(D2.active ? 14 : lerp(w ? 8 : 6.5, own ? 3 : 1.6, m.mass)) * dt)); p.addScaledVector(this.vel, dt);
    this.roll = damp(this.roll, clamp(this.turnV / m.turn, -1.2, 1.2) * m.bank * (w ? lerp(1, K.lean, fast) : 1), w ? K.roll : 3.8, dt); if (this.barrel) this.barrel -= Math.sign(this.barrel) * Math.min(Math.abs(this.barrel), dt * 5.4);
    if (!this.soft) this.phase += dt * m.beat * (2.2 + this.speed * (this.form === 'fish' ? 0.9 : this.form === 'whale' ? 0.42 : this.form === 'orca' ? 0.62 : 0.95)) / Math.sqrt(k) * (1 - 0.72 * this.still);
    this.shore(dt, e); this.collide(dt, e);
    if (m.leap && p.y > surf + m.radius * k * 0.15) this.takeOff(e, c);
    for (const a of e.flora.arches) if (e.t - a.done > 6 && G1.copy(p).sub(a.mid).lengthSq() < 7 && Math.abs(G1.dot(a.dir)) < 0.7) { a.done = e.t; e.thread(this, a); }
  }
  /** Free speed, for those built to take it: down the face of a swell, or in the water a whale is already pushing. @returns how much faster. */
  private surf(dt: number, e: Env, surf: number, go: number) {
    const p = this.pos, deep = surf - p.y; let k = 0; if (go > 0.5 && LEAPERS.includes(this.form)) { const face = deep < 2.8 ? smooth(0.05, 0.3, surf - e.surf(p.x - Math.sin(this.yaw) * 3, p.z - Math.cos(this.yaw) * 3)) * smooth(2.8, 1.2, deep) : 0; k = Math.max(face, e.wake(this)); }
    const was = this.ride; this.ride = damp(was, k, k > was ? 3 : 1.6, dt); if (was <= 0.5 && this.ride > 0.5) e.moment(this, 'ride', 1); return (1 + 0.3 * this.ride) * (this.fresh > 0 ? 1 + 0.25 * Math.min(1, this.fresh) : 1);
  }
  /** Air: a turtle that comes up for it rolls over the surface in one slow arc and goes down new. */
  private breathe(dt: number, e: Env, surf: number) {
    if (this.sip > 0) { this.sip = Math.max(0, this.sip - dt / 1.2); this.pitch = damp(this.pitch, 0.32 * Math.cos(Math.PI * (1 - this.sip)), 4, dt); return; }
    if (this.lungs > 0 || surf - this.m.radius * this.scale * 0.8 - this.pos.y > 0.32) return; this.sip = 1; this.lungs = 9; this.fresh = 6; this.vigor = 1; this.burst.wait = 0; e.moment(this, 'breath', 1);
  }
  /** Fill the mantle slowly, then snap it shut: one stroke of the jet. */
  private squeeze(dt: number, boost: number, go: number) {
    this.phase += dt * this.m.beat * (2 + 2.6 * go + 2.6 * boost + 6 * this.burst.surge); const u = (this.phase / TAU) % 1, jet = u < 0.28 ? smooth(0, 0.28, u) : 1 - smooth(0.28, 1, u);
    this.pulse = damp(this.pulse, Math.max(jet * (0.35 + 0.65 * go), this.burst.active ? 1 : 0, this.dash * 0.8, this.bite), 16, dt);
  }
  /** Leaving the water always feels like a leap: a committed climb is topped up to a full-height launch. */
  private takeOff(e: Env, c: Ctl) {
    const full = this.breachT > 0, chain = this.player && this.dryT < 4 ? Math.min(0.12, this.porps * 0.04) : 0, up = (this.player ? world.leap : 1) * (1 + chain), v = this.m.leap * (full ? 1 : 0.86) * up; this.air = true; this.airT = this.peak = 0; this.breachT = 0; this.wet = 1; this.pitV = 0; this.flair = e.rnd() < 0.6; this.tricks.takeOff(c); this.told = 0;
    if (full || this.pitch > 0.42) this.vel.y = Math.max(this.vel.y, v); this.vel.y = Math.min(this.vel.y, this.m.leap * 1.1 * up); const h = Math.hypot(this.vel.x, this.vel.z), most = this.m.boost * (1 + chain), least = this.player && !full && LEAPERS.includes(this.form) ? this.m.boost * 0.62 : 0; if (h < least && h > 0.5) { this.vel.x *= least / h; this.vel.z *= least / h; } if (h > most) { this.vel.x *= most / h; this.vel.z *= most / h; } hurdle(this, e, up); e.splash(this, this.speed, true); if (this.player) e.moment(this, 'leap', this.vel.y);
  }
  /** Start a leap from wherever the body is; used by the review and debug tools. */
  launch(e: Env) { const p = this.pos; p.y = e.surf(p.x, p.z) + this.m.radius * 0.3; this.pitch = 0.95; this.speed = this.m.boost * 0.85; this.breachT = 1; this.forward(this.vel).multiplyScalar(this.speed); this.takeOff(e, { x: 0, y: 0, boost: false }); this.pose(0.016); }
  /** @returns true if a new trick began. */
  flip(x: number, y: number, e: Env) { if (!this.air) return false; const ok = this.tricks.trigger(x, y); if (ok) { if (this.vel.y < 2.5 && this.tricks.log.length < 3) this.vel.y += 1.3; this.announce(e); } return ok; }
  private announce(e: Env) { while (this.told < this.tricks.log.length) e.trick(this, this.tricks.log[this.told++]); }

  private fly(dt: number, c: Ctl, e: Env, surf: number) {
    const p = this.pos, v = this.vel, m = this.m, before = this.tricks.log.length; this.airT += dt; const sail = this.form === 'custom' && CUSTOM.glides && v.y < 1.5 && c.y > -0.3; /* stiff fins turn the fall into a glide, for as long as there is speed to spend */ v.y -= (sail ? 9.8 * (1 - 0.8 * clamp(Math.hypot(v.x, v.z) / (m.boost * 0.5), 0, 1)) : 9.8) * dt; if (sail) { v.x *= Math.exp(-0.12 * dt); v.z *= Math.exp(-0.12 * dt); v.y = Math.max(v.y, -2.6); } this.tuck = damp(this.tuck, sail ? 1 : 0, 6, dt); this.announce(e);
    if (!this.player && this.flair && this.airT > 0.22 && !before) this.flip(0, e.rnd() < 0.5 ? 1 : 0, e);
    const turn = -c.x * 0.7 * dt, s = Math.sin(turn), k = Math.cos(turn), vx = v.x * k + v.z * s; v.z = v.z * k - v.x * s; v.x = vx; this.yaw += turn; // a little drift, so you can aim the landing
    this.peak = Math.max(this.peak, p.y - surf); this.speed = v.length(); this.pitch = damp(this.pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)), 4.5, dt); this.roll = damp(this.roll, 0, 2, dt); p.addScaledVector(v, dt); this.phase += dt * 5; this.wet = damp(this.wet, 0.75, 0.3, dt);
    const g = e.ter.height(p.x, p.z); if (g > -m.clear - 0.8) { // over the beach: the leap bends back out to sea
      const up = e.ter.slope(p.x, p.z, G1, 3), l = Math.max(0.01, up.length()); v.addScaledVector(up, (-34 * dt) / l); if (p.y < g + m.radius) { /* eased, not thrown: the lens is right behind */ const k = 1 - Math.exp(-9 * dt); p.y = Math.min(g + m.radius, p.y + 20 * dt); v.x += ((-up.x / l) * 7 - v.x) * k; v.z += ((-up.z / l) * 7 - v.z) * k; v.y = Math.max(v.y, damp(v.y, 3.4, 26, dt)); this.yaw = wrapPi(this.yaw + wrapPi(Math.atan2(up.x, up.z) - this.yaw) * (1 - Math.exp(-5 * dt))); }
    }
    if (p.y < surf - m.radius * this.scale * 0.3 && v.y < 0) { this.air = false; e.splash(this, v.length(), false); if (this.airT > 0.35) e.landed(this, this.tricks.log, this.peak); this.speed = Math.min(this.speed, m.boost * 1.05); if (this.player && this.airT > 0.3) { this.porps = this.dryT < 4 ? Math.min(5, this.porps + 1) : 1; this.dryT = 0; this.dash = Math.max(this.dash, FEEL[this.form].surge * (1 + 0.15 * (this.porps - 1))); e.moment(this, 'splashdown', this.peak); } }
  }
  /** Swimmers slide along the shallows instead of beaching. */
  shore(dt: number, e: Env) {
    const p = this.pos, lim = -(this.m.clear + this.m.radius * 0.9) * this.scale, over = e.ter.height(p.x, p.z) - lim; if (over <= 0) return;
    const up = e.ter.slope(p.x, p.z, G1, 3), l = up.length(); if (l < 0.02) return; up.multiplyScalar(1 / l); p.addScaledVector(up, -Math.min(over / l, 7 * dt + over * dt * 6)); const vn = this.vel.dot(up); if (vn > 0) this.vel.addScaledVector(up, -vn);
    this.yaw += clamp(wrapPi(Math.atan2(up.x, up.z) - this.yaw), -1, 1) * Math.min(1, over) * 1.5 * dt;
  }
  collide(dt: number, e: Env) {
    const p = this.pos, m = this.m, k = this.scale, clear = m.clear * k, nose = this.forward(G2).multiplyScalar(this.size * 0.34), need = Math.max(e.ter.height(p.x + nose.x, p.z + nose.z), e.ter.height(p.x, p.z)) + clear - p.y;
    this.wall = need > 0 ? need : 0; if (need > 0) { p.y += need * Math.min(1, dt * 7); if (this.player) { if (this.pitch < 0.06) this.pitch = damp(this.pitch, 0.06, 6, dt); } else if (this.pitch < 0.35) this.pitch = damp(this.pitch, 0.4, 3.5, dt); if (this.vel.y < 0) this.vel.y *= Math.exp(-8 * dt); }
    const push = (x: number, y: number, z: number, r: number) => { G1.set(p.x - x, p.y - y, p.z - z); const R = r + m.radius * k, l = G1.length(); if (l < R && l > 1e-3) { G1.multiplyScalar(1 / l); p.addScaledVector(G1, (R - l) * Math.min(1, dt * 14)); const vn = this.vel.dot(G1); if (vn < 0) this.vel.addScaledVector(G1, -vn); } };
    for (const a of e.flora.arches) { a.span ??= Math.max(...a.pts.map((q) => q.distanceTo(a.mid))) + a.r; const far = a.span + 2.5 + m.radius * k; if (G1.copy(p).sub(a.mid).lengthSq() < far * far) for (let i = 0; i < a.pts.length - 1; i++) { const A = a.pts[i], B = a.pts[i + 1]; G2.copy(B).sub(A); const t = clamp(G1.copy(p).sub(A).dot(G2) / G2.lengthSq(), 0, 1); push(A.x + G2.x * t, A.y + G2.y * t, A.z + G2.z * t, a.r); } }
  }

  // ------------------------------------------------------------ walking
  /**
   * The player's crab. It goes where the stick points on the screen, at once and in any direction, and turns its shell so that the
   * way it is going is mostly sideways, which is how a crab runs.
   */
  private scurry(dt: number, c: Ctl, e: Env) {
    const m = this.m, v = this.vel, D2 = this.burst, w = this.wish(c, e), push = Math.min(1, Math.hypot(c.x, c.y)); w.go = push > 0.06 ? push : c.boost ? 1 : 0; const under = this.dig(dt, (c.lift ?? 0) < -0.3, w.go, e); if (under) w.go = 0; if ((D2.active || this.popT > 0) && w.go < 0.05) w.yaw = this.crabYaw;
    const pace = D2.active ? D2.def.burst : this.popT > 0 ? 2.6 : Math.min(1, w.go) * lerp(m.cruise, m.boost, boostOf(c)), hold = this.grounded || D2.active || this.popT > 0; this.boostK = damp(this.boostK, w.go > 0 ? boostOf(c) : 0, 6, dt); if (w.go > 0.05) this.crabYaw = w.yaw;
    const vx = -Math.sin(w.yaw) * pace, vz = -Math.cos(w.yaw) * pace, k = 1 - Math.exp(-(D2.active ? 22 : !hold ? 2.5 : pace > this.speed ? 7.5 : 10) * dt); v.x += (vx - v.x) * k; v.z += (vz - v.z) * k;
    if (w.go > 0.05) { const L = w.yaw + 1.12, R = w.yaw - 1.12; this.steer(dt, Math.abs(wrapPi(L - this.yaw)) < Math.abs(wrapPi(R - this.yaw)) ? L : R, 1, 6.6, 9); } else this.steer(dt, this.yaw, 1, 5, 7);
    this.tread(dt, e);
  }
  /** Into the sand while it is asked for, and out of it again all at once. @returns true while it should hold still. */
  private dig(dt: number, held: boolean, go: number, e: Env) {
    const p = this.pos, sand = this.grounded && e.ground(p.x, p.z) - e.ter.height(p.x, p.z) < 0.03; this.popT = Math.max(0, this.popT - dt); this.digT = Math.max(0, this.digT - dt); if (!held) this.spent = false;
    const down = sand && !this.burst.active && go < 0.3 && ((held && !this.spent) || this.digging || this.digT > 0); if (down && !this.dug) e.moment(this, 'burrow', 1);
    if (this.dug && !down) { this.digging = false; this.digT = 0; this.spent = held; if (this.buried > 0.4 && this.grounded) { this.hop(go > 0.05 ? 0.8 : 0.55); if (go > 0.05) this.popT = 0.38; e.moment(this, 'ambush', go > 0.05 ? 1 : 0.5); } }
    if (!sand) this.digging = false; this.dug = down; this.buried = damp(this.buried, down ? 1 : 0, down ? 5.5 : 16, dt); return down;
  }
  private crawl(dt: number, c: Ctl, e: Env) {
    const m = this.m, run = c.boost ? m.boost : m.cruise; this.boostK = damp(this.boostK, c.boost ? 1 : 0, 6, dt); this.yaw += -c.x * m.turn * dt * (this.player ? 1 : 0.9); this.turnV = -c.x;
    const s = Math.sin(this.yaw), k = Math.cos(this.yaw), fx = -s * c.y + k * c.x, fz = -k * c.y - s * c.x, l = Math.max(1, Math.hypot(fx, fz)), gr = 1 - Math.exp(-(this.grounded ? m.accel : 1.5) * dt);
    this.vel.x += ((fx / l) * run - this.vel.x) * gr; this.vel.z += ((fz / l) * run - this.vel.z) * gr; this.tread(dt, e);
  }
  /** Legs, ground and gravity, shared by every crab whoever is driving. Blocked one way, it slides along the other. */
  private tread(dt: number, e: Env) {
    const m = this.m, p = this.pos, v = this.vel, s = Math.sin(this.yaw), k = Math.cos(this.yaw), ease = this.player && !this.deck ? this.brink(e) * dt : dt, foot = p.y - 0.034 * this.unitScale + 0.12, leave = this.player && (!!this.deck || this.off > 0), G = (x: number, z: number) => e.ground(x, z, foot), nx = p.x + v.x * ease, nz = p.z + v.z * ease, g0 = Math.max(G(p.x, p.z), p.y), rise = 0.10 + Math.hypot(v.x, v.z) * dt * 3.5;
    const open = (x: number, z: number) => { const g = G(x, z); return g - g0 <= rise && Math.hypot(x - REEF_C.x, z - REEF_C.z) < REEF_R && (leave || Math.max(g, e.ter.height(x, z)) > -24); };
    if (open(nx, nz)) { p.x = nx; p.z = nz; } else if (open(nx, p.z)) { p.x = nx; v.z *= 0.5; } else if (open(p.x, nz)) { p.z = nz; v.x *= 0.5; } else { v.x *= 0.5; v.z *= 0.5; }
    this.speed = Math.hypot(this.vel.x, this.vel.z); const h = 0.034 * this.unitScale, gy = G(p.x, p.z) + h;
    if (this.grounded) { p.y = gy > p.y ? damp(p.y, gy, 22, dt) : p.y - gy > 0.12 ? p.y : damp(p.y, gy, 22, dt); if (p.y - gy > 0.12) { this.grounded = false; this.vy = 0; } } else { this.vy -= (p.y > 0 ? 6 : 2.6) * dt; p.y += this.vy * dt; if (p.y <= gy) { p.y = gy; this.grounded = true; e.splash(this, 0.5, false); } }
    const q = 0.05, N = (x: number, z: number) => (this.deck ? Math.max(G(x, z), gy - h - q * 1.6) : G(x, z)); G1.set(N(p.x - q, p.z) - N(p.x + q, p.z), q * 2, N(p.x, p.z - q) - N(p.x, p.z + q)).normalize(); this.normal.lerp(this.grounded ? G1 : UP, 1 - Math.exp(-9 * dt)).normalize();
    this.phase += dt * m.beat * Math.min(1.4, this.speed * 1.35); const inv = 1 / Math.max(this.speed, 0.05), lx = (this.vel.x * k - this.vel.z * s) * inv, lz = (-this.vel.x * s - this.vel.z * k) * inv; this.skin.dir.x = damp(this.skin.dir.x, lx, 10, dt); this.skin.dir.y = damp(this.skin.dir.y, lz, 10, dt);
  }
  /** The water pushes back harder and harder on a crab bound for the open sea or the deep, rather than stopping it dead. @returns the share of its pace it keeps. */
  private brink(e: Env) {
    const p = this.pos, v = this.vel, x = p.x - REEF_C.x, z = p.z - REEF_C.z, h = e.ter.height(p.x, p.z), out = v.x * x + v.z * z > 0 ? smooth(REEF_R - 8, REEF_R - 0.5, Math.hypot(x, z)) : 0, down = e.ter.height(p.x + v.x * 0.2, p.z + v.z * 0.2) < h ? smooth(-19, -23.8, h) : 0; return 1 - Math.max(out, down);
  }
  hop(v = 0.95) { if (this.grounded) { this.grounded = false; this.vy = v; return true; } return false; }

  // ------------------------------------------------------------ autonomy
  private ai: Ctl = { x: 0, y: 0, boost: false };
  /** Circle an anchor, explore, keep formation, and now and then leap for no reason at all. */
  private instinct(dt: number, e: Env): Ctl {
    const a = this.ai, p = this.pos; if (this.mind.urge && !this.air) return this.pursue(dt, a, e); if (this.hiding) { a.x = 0; a.y = this.form === 'octopus' && !this.gripping ? -0.6 : 0; a.lift = 0; a.boost = false; return a; } if (this.flyer) return flyerInstinct(this, dt, e, a);
    this.whim -= dt; if (this.whim < 0) { this.whim = 1.5 + e.rnd() * 3.5; this.wx = (e.rnd() - 0.5) * 0.5; this.wy = (e.rnd() - 0.5) * 0.24; }
    if (this.form === 'sea-lion' && !this.air) { const l = lounge(this, e, a); if (l) { this.follow = null; this.pace = 1; return l; } }
    if (this.gait === 'crab') { this.follow = null; return this.scuttle(a, e.t); } if (this.gait === 'foot' || this.ashore) { this.follow = null; return potter(this, e, a); }
    if (this.form === 'octopus') { this.follow = null; return octopusInstinct(this, e, a); }
    if (this.pod && this.pod.active && this.pod !== this && !this.air && this.leapT > 0) return this.formation(dt, a, e);
    this.pace = 1;
    if (this.follow) { // an old body keeps you company, as far as the water allows
      const f = this.follow.pos, k = 1 - Math.exp(-0.9 * dt), nx = this.anchor.x + (f.x - this.anchor.x) * k, nz = this.anchor.z + (f.z - this.anchor.z) * k; if (e.ter.height(nx, nz) < -5.5) { this.anchor.x = nx; this.anchor.z = nz; }
      this.depth = clamp(f.y + (this.follow.form === 'crab' ? 3.0 : this.form === 'whale' ? 1 : 1.4), -40, -2.0);
    }
    const { x: ax, z: az } = range(this.anchor, this.orbit, HUB);
    const dir = this.id % 2 ? 1 : -1, an = Math.atan2(p.z - az, p.x - ax) + dir * 0.75, tx = ax + Math.cos(an) * this.orbit, tz = az + Math.sin(an) * this.orbit; let ty = this.depth + Math.sin(e.t * 0.23 + this.id) * this.orbit * 0.12; const jumper = LEAPERS.includes(this.form);
    a.boost = false; if (jumper) { this.leapT -= dt; if (this.leapT < 0) ty = 3; if (this.leapT < -3 || this.air) this.leapT = (this.form === 'orca' ? 22 : 13) + e.rnd() * 18; a.boost = this.leapT < 0; }
    const wp = clamp((ty - p.y) / (this.orbit * 0.7 + 1), -0.8, 0.85), leaping = this.leapT < 0 && jumper; a.x = clamp(wrapPi(Math.atan2(p.x - tx, p.z - tz) - this.yaw) * -1.5, -1, 1) + this.wx * 0.3; a.y = leaping ? 1 : clamp((wp - this.pitch) * 2.2 + this.wy, -1, 1); if (leaping && this.pitch > 0.95) a.y = 0; return this.avoidShore(a, e);
  }
  /** Go where the mind wants to be, as fast as it wants to get there. */
  private pursue(dt: number, a: Ctl, e: Env): Ctl {
    const U = this.mind, p = this.pos, g = U.goal, flat = Math.hypot(g.x - p.x, g.z - p.z); a.boost = U.boost && this.stun <= 0; a.lift = 0; this.sit = 0;
    if (this.flyer) return flyTo(this, a, g, 2.4);
    if (this.gait === 'foot' || this.ashore) return chase(this, a); if (this.gait === 'crab') { const s = Math.sin(this.yaw), k = Math.cos(this.yaw), d = Math.max(flat, 0.01), vx = (g.x - p.x) / d, vz = (g.z - p.z) / d; a.x = vx * k - vz * s; a.y = -vx * s - vz * k; return a; }
    const off = wrapPi(Math.atan2(p.x - g.x, p.z - g.z) - this.yaw); this.pace = damp(this.pace, U.pace, 4, dt); if (Math.abs(off) > 1.5 && flat < this.size * 3) a.boost = false; // swing wide rather than circling the goal
    a.x = clamp(off * -2.4, -1, 1); a.y = this.form === 'octopus' ? clamp((g.y - p.y) * 0.5, -1, 1) : clamp((clamp(Math.atan2(g.y - p.y, flat + this.size * 0.3), -0.85, 0.7) - this.pitch) * 2.6, -1, 1); return this.avoidShore(a, e);
  }
  private scuttle(a: Ctl, t: number) {
    const p = this.pos, d = Math.hypot(this.anchor.x - p.x, this.anchor.z - p.z); a.boost = false; if (Math.sin(t * 0.5 + this.id * 2.1) > 0.25) { a.x = a.y = 0; return a; } a.x = this.wx > 0 ? 0.8 : -0.8; a.y = this.wy * 3;
    if (d > this.orbit) { const s = Math.sin(this.yaw), k = Math.cos(this.yaw), vx = (this.anchor.x - p.x) / d, vz = (this.anchor.z - p.z) / d; a.x = vx * k - vz * s; a.y = -vx * s - vz * k; } return a;
  }
  /** Hold a place beside the leader, throttling rather than darting. */
  private formation(dt: number, a: Ctl, e: Env) {
    const L = this.pod!, p = this.pos, s = Math.sin(L.yaw), k = Math.cos(L.yaw), S = this.slot, gx = L.pos.x + k * S.x + s * S.z, gz = L.pos.z - s * S.x + k * S.z, gy = Math.min(-1.2, L.pos.y + S.y); this.leapT -= dt;
    const along = -(gx - p.x) * s - (gz - p.z) * k, lead = 5 + this.size; const tx = gx - s * lead, tz = gz - k * lead; this.pace = damp(this.pace, clamp((L.speed / this.m.cruise) * (1 + along * 0.13), 0.4, 2.7), 3, dt);
    a.boost = false; a.x = clamp(wrapPi(Math.atan2(p.x - tx, p.z - tz) - this.yaw) * -1.9, -1, 1); a.y = clamp((clamp((gy + Math.sin(e.t * 0.5 + this.id * 1.7) * 0.25 - p.y) / 6, -0.6, 0.6) - this.pitch) * 2.4, -1, 1); return this.avoidShore(a, e);
  }
  private avoidShore(a: Ctl, e: Env) { return skirt(this, this.offShore(a, e), e, LEAPERS.includes(this.form)); }
  private offShore(a: Ctl, e: Env) {
    const p = this.pos, look = this.size * 1.5 + this.speed * 1.8, x = p.x - Math.sin(this.yaw) * look, z = p.z - Math.cos(this.yaw) * look; if (e.ter.height(x, z) < -(this.m.clear + this.m.radius) * this.scale - 1.6) return a;
    const up = e.ter.slope(x, z, G1, 5); if (up.lengthSq() > 1e-4) a.x = clamp(wrapPi(Math.atan2(up.x, up.z) - this.yaw) * -2, -1, 1); a.boost = false; return a;
  }
  /** One breath of trailing bubbles when due. */
  exhale(dt: number, rate: number) { this.breath += dt * rate; if (this.breath < 1) return false; this.breath -= 1; return true; }

  // ------------------------------------------------------------ pose
  pose(dt: number) {
    const o = this.skin.mesh, s = this.skin; o.position.copy(this.pos);
    if (this.gait === 'crab') { o.scale.setScalar(this.unitScale); s.dir.z = damp(s.dir.z, this.paddling ? 1 : 0, 9, dt); QU.setFromUnitVectors(UP, this.normal); o.quaternion.copy(QU).multiply(QY.setFromAxisAngle(UP, this.yaw)).multiply(QX.setFromAxisAngle(ZZ, -s.dir.x * Math.min(1, this.speed * 0.7) * 0.17)); if (this.buried > 0.001) o.position.addScaledVector(this.normal, -0.085 * this.buried * this.unitScale); s.swim.set(this.phase, 0, 0, 0); s.act.set(this.act, this.snapK, this.glow, damp(s.act.w, this.grounded ? Math.min(1, this.speed * 2.6) : 0.5, 12, dt)); return; }
    if (this.soft) {
      o.scale.setScalar(this.scale * this.unit); o.rotation.set(this.pitch, this.yaw, this.roll); if (this.stance > 0.001) { QU.setFromUnitVectors(UP, this.normal).multiply(QY.setFromAxisAngle(UP, this.yaw)).multiply(QX.setFromAxisAngle(XX, Math.PI / 2)); o.quaternion.slerp(QU, smooth(0, 1, this.stance)); }
      s.swim.set(this.phase, this.pulse, damp(s.swim.z, clamp(this.turnV / this.m.turn, -1.3, 1.3), 4, dt), this.roll); s.act.set(this.act, this.stance, this.glow, damp(s.act.w, clamp(this.speed * 1.4, 0, 1), 8, dt)); s.dir.x = damp(s.dir.x, clamp(this.speed / this.m.cruise, 0, 1.6), 4, dt); return;
    }
    if (this.form === 'custom') { this.poseCustom(dt); return; } const fresh = this.young || !!this.stage?.body; if (fresh && (this.afoot || this.gait === 'drift')) { poseLimbs(this, dt); return; }
    o.scale.setScalar(this.scale * this.unit); o.rotation.set(this.pitch, this.yaw + this.whirl, this.roll + this.barrel); o.quaternion.multiply(this.tricks.q); const wild = this.player ? this.bite : Math.max(this.bite, this.mind.roused * 0.45), flex = damp(s.swim.z, clamp(this.turnV / this.m.turn, -1.6, 1.6) + Math.sin(this.phase * 2.3) * this.bite * 0.7, 4 + 14 * this.bite, dt);
    if (this.flyer) { s.swim.set(this.phase, this.beat, flex, this.roll); s.act.set(this.act, this.tuck, this.glow, 0); return; }
    const k = clamp((this.speed - this.m.cruise) / (this.m.boost - this.m.cruise), 0, 1.3); const creeping = this.mind.state === 'stalking' && !this.player ? 0.55 : 1; s.swim.set(this.phase, this.m.amp * (this.air ? 0.5 : 0.8 + 0.75 * k) * creeping * (1 - 0.6 * this.still) * (1 + 0.4 * wild), flex, this.roll); s.act.set(this.act, this.bite, this.glow, this.wet); if (fresh) poseLimbs(this, dt); else s.dir.z = this.isCalf ? 1 : 0;
  }
  /** Lab creatures share the land animals' skeleton: a spine wave for swimmers, a paddling gait for legs, a stroke for wings. */
  private poseCustom(dt: number) {
    const o = this.skin.mesh, s = this.skin, foot = this.ashore, wings = this.flyer && !foot, k = clamp((this.speed - this.m.cruise) / Math.max(0.1, this.m.boost - this.m.cruise), 0, 1.3), swims = (this.m.leap > 0 || (this.sub && CUSTOM.swims)) && !foot; o.scale.setScalar(this.scale); o.rotation.set(this.pitch, this.yaw, this.roll); o.quaternion.multiply(this.tricks.q);
    if (foot) { QU.setFromUnitVectors(UP, G1.copy(this.normal).lerp(UP, 0.35).normalize()); o.quaternion.copy(QU).multiply(QY.setFromAxisAngle(UP, this.yaw)); const run = clamp(this.speed / 7, 0, 1); s.swim.set(this.phase, 0, damp(s.swim.z, clamp(this.turnV / this.m.turn, -1.3, 1.3), 5, dt), this.flyer ? 0.06 : 0.05); s.act.set(this.act, clamp(Math.max(this.act * 1.1, this.bite) + 0.06, 0, 1.2), this.glow, 0); s.dir.set(damp(s.dir.x, clamp(this.speed * 1.2, 0, 1), 8, dt), damp(s.dir.y, 0, 6, dt), run, this.flyer ? this.tuck : 0.3); }
    else { s.swim.set(this.phase, wings && !swims ? 0 : swims ? 0.05 + 0.045 * k : 0.012, damp(s.swim.z, clamp(this.turnV / this.m.turn, -1.3, 1.3), 5, dt), wings ? this.beat : this.air && CUSTOM.glides ? 0.05 : 0.16); s.act.set(this.act, clamp(Math.max(this.act * 1.1, this.bite) + 0.06, 0, 1.2), this.glow, 0); s.dir.set(damp(s.dir.x, wings ? 0 : swims ? 0.35 : 0.8, 6, dt), 0, wings || swims ? 0 : 0.5 * k, wings ? this.tuck : this.air && CUSTOM.glides ? 0 : 0.3); }
    if (CUSTOM.camo) s.veil.x = Math.max(s.veil.x * Math.exp(-6 * dt), this.hush * 0.72);
  }
}
