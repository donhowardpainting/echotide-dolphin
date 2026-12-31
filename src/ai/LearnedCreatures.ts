import type { Vector3 } from 'three';
import { settings } from '../core/Settings';
import { isInsect } from '../core/forms';
import { clamp, wrapPi } from '../core/math';
import type { Creature } from '../creatures/Creature';
import type { SchoolGuide } from '../creatures/School';
import { POD_MAX } from '../creatures/OrcaSwarm';
import type { Game } from '../game/Game';
import { learnedAI, MAX_KEY } from './LearnedAIController';
import { NextCreatures } from './NextCreatures';
import { castRays, emptyInput, type Soundings } from './ObservationBuilder';
import type { AIAlly, AISteerOutput, ScenarioName, Vec3Like } from './types';

/** How much of each animal's steering the policy has, once it is fully in hand. The script, the seabed and the surface keep the rest. */
const SAY = { pod: 0.35, swarm: 0.35, chase: 0.35, surface: 0.25, school: 0.6 };
/** Fish of the bait ball that are led, spread evenly through it; the others follow them as they follow any neighbour. */ const LED = 64;
/** Top speed and turn rate the bait ball and the great pod are described with. */ const FISH = { top: 5, turn: 3 }, ORCA = { top: 13, turn: 1.05 };
/** Seconds of its own a body looks ahead when a turn has to be made into a velocity. */ const AHEAD = 0.5;
/** Seconds between one special move and the next, for one animal and for the whole ball. */ const REST = 3, BURST = 7;

/** Everyone in one scenario, laid flat, to find companions among. */
class Company {
  n = 0; private readonly d: Float32Array; private readonly side: Int8Array; private readonly a1: AIAlly = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; private readonly a2: AIAlly = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; private readonly mid: Vec3Like = { x: 0, y: 0, z: 0 };
  constructor(private readonly most: number) { this.d = new Float32Array(most * 6); this.side = new Int8Array(most); }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, side = 0) { if (this.n >= this.most) return; const o = this.n * 6, d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; this.side[this.n++] = side; }
  private at(i: number, o: AIAlly) { const d = this.d, j = i * 6; o.x = d[j]; o.y = d[j + 1]; o.z = d[j + 2]; o.vx = d[j + 3]; o.vy = d[j + 4]; o.vz = d[j + 5]; return o; }
  /** Write the i-th one's own motion, its two nearest companions and the middle of them all into `I`. */
  describe(i: number) {
    const d = this.d, j = i * 6, x = d[j], y = d[j + 1], z = d[j + 2]; let b1 = -1, b2 = -1, d1 = 1e9, d2 = 1e9, sx = 0, sy = 0, sz = 0, m = 0;
    for (let k = 0; k < this.n; k++) { if (k === i || this.side[k] !== this.side[i]) continue; const o = k * 6, ex = d[o] - x, ey = d[o + 1] - y, ez = d[o + 2] - z, q = ex * ex + ey * ey + ez * ez; sx += d[o]; sy += d[o + 1]; sz += d[o + 2]; m++; if (q < d1) { b2 = b1; d2 = d1; b1 = k; d1 = q; } else if (q < d2) { b2 = k; d2 = q; } }
    I.x = x; I.y = y; I.z = z; I.vx = d[j + 3]; I.vy = d[j + 4]; I.vz = d[j + 5]; I.ally1 = b1 < 0 ? null : this.at(b1, this.a1); I.ally2 = b2 < 0 ? null : this.at(b2, this.a2); if (m) { this.mid.x = sx / m; this.mid.y = sy / m; this.mid.z = sz / m; } I.centroid = m ? this.mid : null;
  }
}

/** A body of the reef that a policy has a say in, and why. */
interface Charge { c: Creature; scene: ScenarioName; key: number; say: number; role: number; target: Vec3Like | null; threat: Vec3Like | null }
const I = emptyInput(), A: AISteerOutput = { turn: 0, pitch: 0, throttle: 0, special: 0 }, W = { x: 0, y: 0, z: 0 };
/** Quarter to full speed; a tired animal does not sprint. */ const pace = (stamina: number) => 0.625 + 0.375 * (stamina > 0.2 ? A.throttle : Math.min(0.7, A.throttle));

/** Turn a decision into a velocity, for bodies that are only points with a direction. */
function aim(vx: number, vy: number, vz: number, turn: number, top: number) {
  const yaw = Math.atan2(-vx, -vz) + A.turn * turn * AHEAD, p = clamp(Math.atan2(vy, Math.hypot(vx, vz) + 0.01) + A.pitch * AHEAD, -0.9, 0.9), v = pace(1) * top, k = Math.cos(p) * v; W.x = -Math.sin(yaw) * k; W.y = Math.sin(p) * v; W.z = -Math.cos(yaw) * k;
}

/**
 * Between the policies and the sea. Fifteen times a second it describes everybody who is hunting, being hunted or schooling; every step it
 * leans them toward what they were told, after the scripted AI has had its turn. Nothing here decides who eats whom, and the player, and
 * anything fighting the player, is never touched. Switch it off and there is nothing left behind but where the animals happen to be.
 */
export class LearnedCreatures {
  /** The five newer policies, and the animals they are for. */ readonly next: NextCreatures; private readonly sea: Soundings; private readonly guide: SchoolGuide; private charges: Charge[] = []; private readonly crowd = new Company(400); private readonly rest = new Float32Array(MAX_KEY); private ballRest = 0; private near: Creature | null = null; private leading = false;

  constructor(private readonly g: Game) {
    this.next = new NextCreatures(g); const R = g.reef; this.sea = { ground: (x, z) => R.groundAt(x, z), surf: (x, z) => R.ter.surf(x, z, R.t) }; this.guide = { want: new Float32Array(R.school.n * 3), say: new Float32Array(R.school.n) };
    const know = () => { learnedAI.context.mode = settings.gameMode; learnedAI.context.difficulty = settings.difficulty; }; settings.onChange(know); know(); /* whoever left it on last time: once the sea is up, not before */ setTimeout(() => void learnedAI.start(), 0);
  }

  /** Once a step, after everything has moved. */
  step(dt: number) {
    const w = this.g.dir.world; if (w !== 'ocean') this.release(); if (!learnedAI.active || (w !== 'ocean' && w !== 'cretaceous')) { this.release(); this.next.release(); return; }
    try { learnedAI.step(dt, () => { this.next.gather(); if (w === 'ocean') this.gather(); }); if (!learnedAI.active) { this.release(); this.next.release(); return; } this.next.step(dt); if (w !== 'ocean') return; this.leading = true; this.ballRest -= dt; this.bodies(dt); this.swarm(dt); this.school(); } catch (e) { this.release(); this.next.release(); learnedAI.fail(e); }
  }
  private release() { if (!this.leading) return; this.leading = false; this.g.reef.school.guide = null; this.charges = []; this.near = null; }

  // ------------------------------------------------------------ telling
  private gather() { I.skill = learnedAI.skill; this.pickBodies(); this.tellBodies('orca_pod'); this.tellBodies('predator_prey'); this.tellSchool(); }

  /** Who, of the reef's own animals, is busy with something a policy knows about. */
  private pickBodies() {
    const R = this.g.reef, E = R.eco, ring = E.ring, ball = R.school.centre, L: Charge[] = (this.charges = []), add = (c: Creature, scene: ScenarioName, say: number, role: number, target: Vec3Like | null, threat: Vec3Like | null) => { const key = scene === 'orca_pod' ? POD_MAX + c.id : c.id; if (key < MAX_KEY) L.push({ c, scene, key, say, role, target, threat }); };
    const quarry = ring.active ? (ring.ball ? ball : ring.prey?.pos ?? null) : null;
    for (const c of R.creatures) {
      if (!this.free(c) || this.next.claims(c)) continue; const m = c.mind, s = m.state; if (quarry && ring.has(c)) { add(c, 'orca_pod', SAY.pod, 1, quarry, null); continue; } if (c.form === 'crab' || c.form === 'octopus') continue;
      if (s === 'hunting' || s === 'stalking') { const q = m.ball ? ball : m.prey?.player ? null : m.prey?.pos; if (q) add(c, 'predator_prey', SAY.chase, 1, q, this.bigger(c)); }
      else if (s === 'fleeing' || s === 'scattering') { if (m.foe) add(c, 'predator_prey', SAY.chase, -1, c.anchor, m.foe.pos); }
      else if (c.form === 'fish' && c.pos.y > -4) { /* something is skating about on the roof */ const b = this.insect(c.pos); if (b) { add(c, 'predator_prey', SAY.surface, 1, b.pos, this.bigger(c)); if (this.free(b) && !L.some((k) => k.c === b)) add(b, 'predator_prey', SAY.surface, -1, b.anchor, c.pos); } }
    }
  }
  private free(c: Creature) { return !c.player && !c.yours && !c.follow && c.away <= 0 && !c.air && c.stun <= 0 && c.sit <= 0; }
  private insect(p: Vector3) { for (const b of this.g.reef.creatures) if (isInsect(b.form) && b.away <= 0 && b.sit <= 0 && b.pos.y < 2.5 && b.pos.distanceToSquared(p) < 49) return b; return null; }
  /** The nearest thing in the water big enough to worry this one. */
  private bigger(c: Creature) { let best: Vector3 | null = null, d = 3600; for (const o of this.g.reef.creatures) { if (o === c || o.away > 0 || o.size < c.size * 1.25 || (c.podId && o.podId === c.podId)) continue; const q = o.pos.distanceToSquared(c.pos); if (q < d) { d = q; best = o.pos; } } return best; }

  private tellBodies(scene: ScenarioName) {
    const C = this.crowd, S = scene === 'orca_pod' ? this.quarry() : null, s = this.g.pod.swarm; C.n = 0; /* the great pod first, so that a place in it is a place in the batch */ const orcas = S && s ? s.count : 0; if (S && s) { const V = velocity(s); for (let i = 0; i < orcas; i++) C.add(s.x[i], s.y[i], s.z[i], V.vx[i], V.vy[i], V.vz[i]); }
    for (const k of this.charges) if (k.scene === scene) C.add(k.c.pos.x, k.c.pos.y, k.c.pos.z, k.c.vel.x, k.c.vel.y, k.c.vel.z, k.scene === 'orca_pod' ? 1 : k.role);
    for (let i = 0; i < orcas; i++) { C.describe(i); I.yaw = Math.atan2(-I.vx, -I.vz); I.maxSpeed = ORCA.top; I.stamina = 1; I.role = i ? 1 : 0; I.target = S; I.threat = null; castRays(I, this.sea, false); learnedAI.observe(scene, i, I); }
    let i = orcas; for (const k of this.charges) if (k.scene === scene) { const c = k.c; C.describe(i++); I.yaw = c.yaw; I.maxSpeed = c.m.boost; I.stamina = c.vigor; I.role = k.role; I.target = k.target; I.threat = k.threat; castRays(I, this.sea, c.flyer); learnedAI.observe(scene, k.key, I); }
  }
  /** What the great pod is after, unless it has been told to stand off or is celebrating. */
  private quarry(): Vec3Like | null { const P = this.g.pod; return P.engaged && P.swarm?.count && P.core?.command !== 'fallback' ? (P.target === 'megalodon' ? this.g.quest.hunt.pos : P.whale.pos) : null; }

  private tellSchool() {
    const R = this.g.reef, S = R.school, C = this.crowd, p = S.pos, v = S.vel; C.n = 0; this.near = null; let d = 3600; for (const c of R.creatures) { if (c.size <= 1.2 || c.air || c.flyer || c.away > 0) continue; const q = c.pos.distanceToSquared(S.centre); if (q < d) { d = q; this.near = c; } }
    for (let i = 0; i < S.n; i++) { const j = i * 3; C.add(p[j], p[j + 1], p[j + 2], v[j], v[j + 1], v[j + 2], S.alive(i) ? 0 : 1); }
    const every = Math.max(1, Math.floor(S.n / LED)); I.maxSpeed = FISH.top; I.stamina = 1; I.role = -1;
    for (let i = 0, k = 0; i < S.n && k < LED; i += every) { if (!S.alive(i)) continue; k++; C.describe(i); I.yaw = Math.atan2(-I.vx, -I.vz); I.target = S.centre; I.threat = this.near?.pos ?? null; castRays(I, this.sea, false); learnedAI.observe('fish_schooling', i, I); }
  }

  // ------------------------------------------------------------ doing
  /** Reef animals: a nudge to the wheel and the throttle on top of what their own instincts did this step. */
  private bodies(dt: number) {
    for (let i = 0; i < MAX_KEY; i++) if (this.rest[i] > 0) this.rest[i] -= dt;
    for (const { c, scene, key, say, role, target } of this.charges) {
      const s = c.mind.state, busy = role > 0 ? s !== 'fleeing' && s !== 'scattering' : s !== 'hunting' && s !== 'stalking'; if (!this.free(c) || !busy || s === 'defending' || s === 'counter-attacking') continue; const w = learnedAI.steer(scene, key, A) * say; if (w <= 0) continue;
      let climb = A.pitch; if (!c.flyer) { /* never into the sand, and never out through the roof by accident */ const p = c.pos; if (climb > 0 && this.sea.surf(p.x, p.z) - p.y < 1.5 + c.size * 0.3) climb = 0; if (climb < 0 && p.y - this.sea.ground(p.x, p.z) < c.m.clear * c.scale + 1.5) climb = 0; }
      c.yaw = wrapPi(c.yaw + A.turn * c.m.turn * w * dt); if (climb * c.pitch < 0 || Math.abs(c.pitch) < 0.7) c.pitch += climb * c.m.pitch * w * dt; c.speed += (pace(c.vigor) * c.m.boost - c.speed) * (1 - Math.exp(-1.5 * dt)) * w;
      if (w > say * 0.8 && s !== 'stalking' && say >= SAY.chase && (A.special > 0.5 || A.throttle > 0.7) && c.vigor > 0.2 && this.rest[key] <= 0 && c.burst.ready && (role < 0 || (target && Math.hypot(target.x - c.pos.x, target.z - c.pos.z) < 14 + c.size && c.facing(target as Vector3) > 0.6))) { this.rest[key] = REST; c.burst.ask(); if (role > 0 && A.special > 0.5) c.bite = Math.max(c.bite, 0.6); }
    }
  }
  /** The great pod: a pull on where each is going. Keeping off the giant, the seabed and each other stays with the swarm. */
  private swarm(dt: number) {
    const s = this.g.pod.swarm; if (!s || !this.quarry()) return; const V = velocity(s), k = 1 - Math.exp(-2.6 * dt);
    for (let i = 1; i < s.count; i++) { const w = learnedAI.steer('orca_pod', i, A) * SAY.swarm * k * (A.special > 0.5 ? 1.4 : 1); if (w <= 0) continue; aim(V.vx[i], V.vy[i], V.vz[i], ORCA.turn, ORCA.top); if (W.y > 0 && s.y[i] > -3) W.y = 0; V.vx[i] += (W.x - V.vx[i]) * w; V.vy[i] += (W.y - V.vy[i]) * w; V.vz[i] += (W.z - V.vz[i]) * w; }
  }
  /** The bait ball: where its leaders would rather be going, for the school's own step to weigh. */
  private school() {
    const S = this.g.reef.school, v = S.vel, G = this.guide; let led = 0, wild = 0; for (let i = 0; i < S.n; i++) { const w = learnedAI.steer('fish_schooling', i, A); G.say[i] = w * SAY.school; if (w <= 0) continue; const j = i * 3; aim(v[j], v[j + 1], v[j + 2], FISH.turn, FISH.top); G.want[j] = W.x; G.want[j + 1] = W.y; G.want[j + 2] = W.z; led++; if (A.special > 0.5) wild++; }
    S.guide = G; /* most of them want to break, and there is something to break from */ const n = this.near; if (led && wild > led * 0.6 && this.ballRest <= 0 && n && n.pos.distanceTo(S.centre) < 6 + n.size * 0.5) { this.ballRest = BURST; S.scatter(n.vel); }
  }
}

/** The swarm keeps its velocities to itself, and this is the one other thing with any business writing them. */
const velocity = (s: NonNullable<Game['pod']['swarm']>) => ({ vx: s['vx'], vy: s['vy'], vz: s['vz'] });
