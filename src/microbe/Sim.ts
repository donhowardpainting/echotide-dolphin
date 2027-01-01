import { Vector3 } from 'three';
import { clamp, damp, rng, smooth, TAU, wrapPi, type Rng } from '../core/math';
import { microbe, QUEST, stepsFor, type FactId, type Host, type Microbe, type MicrobeId, type StepId, type ZoneId } from './forms';
import { ENTRY, EXIT, lap, Vessel, ZONES, type Place } from './Vessel';

/** One stick and one held button, whatever they came from. x right, y up. */ export interface Steer { x: number; y: number; push: boolean }
export type Food = 'glucose' | 'oxygen' | 'iron' | 'atp';
export interface Mote { kind: Food; p: Vector3; /** Where it belongs. */ home: Vector3; /** Seconds until it is back, once eaten. */ gone: number; /** Lit by a glow for this long. ATP cannot be seen without. */ lit: number; h: number }
export type Mood = 'patrol' | 'stalk' | 'windup' | 'lunge' | 'rest' | 'dazed';
export interface Hunter { p: Vector3; q: Place; v: Vector3; home: number; r: number; mood: Mood; t: number; h: number }
export interface Seeker { p: Vector3; q: Place; v: Vector3; /** Stuck to you, for this long. */ stuck: number; gone: number; dazed: number; h: number }
export interface Germ { p: Vector3; q: Place; v: Vector3; gone: number; lit: number; h: number }
export interface Cell { u: number; a: number; k: number; push: Vector3; p: Vector3; h: number; size: number }
/** What happens, for whoever makes the noise and writes the words. */
export interface Events { ate(kind: Food, from: Vector3): void; ready(): void; divided(n: number): void; hit(left: 'colony' | 'heart'): void; washed(): void; tagged(n: number): void; swallowed(n: number): void; dashed(): void; pulsed(hit: number, found: number): void; zone(z: ZoneId, first: boolean): void; stepped(s: StepId): void; met(f: FactId): void; out(): void; hunted(): void; beat(k: number): void }
const quiet = () => {}; const SILENT: Events = { ate: quiet, ready: quiet, divided: quiet, hit: quiet, washed: quiet, tagged: quiet, swallowed: quiet, dashed: quiet, pulsed: quiet, zone: quiet, stepped: quiet, met: quiet, out: quiet, hunted: quiet, beat: quiet };
/** Seconds a new one takes to pinch off and drift into place, and a lost one to shrink away. */ export const GROW = 1.1, FADE = 0.7;
/** Most followers. */ export const COLONY = 7;
const place = (): Place => ({ u: 0, d: 0, a: 0, i: 0 }), V = new Vector3(), W = new Vector3(), F = new Vector3(), L0 = new Vector3();
export const heading = (yaw: number, pitch: number, out: Vector3) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

/** Everything that moves inside an animal, and the rules it moves by. It draws nothing, so it can be stepped as fast as anybody likes. */
export class Sim {
  readonly vessel = new Vessel(); readonly pos = new Vector3(); readonly vel = new Vector3(); readonly at = place(); yaw = 0; pitch = 0; roll = 0; readonly colony: Vector3[] = []; /** How long each of them has been alive. */ readonly ages: number[] = []; /** Those just lost, still shrinking. */ readonly lost: { p: Vector3; t: number; i: number }[] = []; /** Seconds since you last split. */ splitT = 99; /** The way out has been seen. */ spotted = false; who: Microbe; on: Events = SILENT;
  energy = 0; hearts = 3; /** Seconds nothing can hurt you. */ safe = 0; dashT = 0; dashRest = 0; glowRest = 0; /** Seconds since the last pulse, and where it began. */ pulseT = 99; readonly pulseAt = new Vector3(); /** Drawn into the light of things that were near. */ shine = 0;
  readonly motes: Mote[] = []; readonly hunters: Hunter[] = []; readonly seekers: Seeker[] = []; readonly germs: Germ[] = []; readonly cells: Cell[] = []; readonly door = new Vector3(); readonly done = new Set<StepId>(); absorbed = 0; cleared = 0; zone: ZoneId = 'vessel'; time = 0; private readonly back = place(); private readonly R: Rng; private armed = false; private thump = 0; private readonly met = new Set<FactId>(); private wasReady = false; private idle = 9; private green = 0; /** Pressed against the wall, 0..1. */ rub = 0;
  constructor(readonly host: Host, form: MicrobeId, seed: number, /** How many red cells to draw. */ cells: number, calm = false) {
    this.R = rng(seed); this.who = microbe(form); this.hearts = this.who.hearts; const L = this.vessel; L.bpm = host.bpm; L.calm = calm; L.point(EXIT.u, L.radius(EXIT.u) - 1.5, EXIT.a, this.door); this.stock(); for (let i = 0; i < cells; i++) this.cells.push({ u: this.R(), a: this.R() * TAU, k: 0.2 + 0.7 * Math.sqrt(this.R()), push: new Vector3(), p: new Vector3(), h: this.R(), size: 0.85 + this.R() * 0.3 }); this.start(ENTRY);
  }
  /** Lay out the food, and everybody who lives here. The same seed is always the same body. */
  private stock() {
    const R = this.R, L = this.vessel, food = (kind: Food, u: number, k: number, a = R() * TAU) => { const p = L.point(u, k * (L.radius(u) - 1.8), a, new Vector3()); this.motes.push({ kind, p, home: p.clone(), gone: 0, lit: 0, h: R() }); };
    /* a trail to follow straight away */ for (let i = 0; i < 7; i++) food('glucose', ENTRY + 0.024 + i * 0.013, 0.16 + 0.12 * Math.sin(i), i * 0.7); const inside = (z: keyof typeof ZONES) => ZONES[z].at + (R() - 0.5) * 1.7 * ZONES[z].half;
    for (let i = 0; i < 24; i++) food('glucose', inside('gut'), 0.25 + 0.6 * R()); for (let i = 0; i < 18; i++) food('oxygen', inside('gills'), 0.2 + 0.6 * R()); for (let i = 0; i < 12; i++) food('iron', inside('heart'), 0.2 + 0.6 * R()); for (let i = 0; i < 16; i++) food((['glucose', 'iron', 'oxygen'] as const)[i % 3], [0.36, 0.64, 0.88][i % 3] + (R() - 0.5) * 0.08, 0.7 * R()); for (const u of [0.13, 0.2, 0.29, 0.44, 0.55, 0.65, 0.74, 0.81]) food('atp', u, 0.82);
    const spot = (u: number, k: number) => { const p = L.point(u, k * L.radius(u), R() * TAU, new Vector3()); return { p, q: L.find(p, place(), true) }; };
    for (const [u, r] of [[0.265, 2.3], [0.395, 1.9], [0.515, 2.3], [0.655, 1.9], [0.785, 2.6]]) this.hunters.push({ ...spot(u, 0.5), v: new Vector3(), home: u, r, mood: 'patrol', t: R() * 3, h: R() });
    for (let i = 0; i < 14; i++) this.seekers.push({ ...spot(0.17 + 0.72 * ((i + R() * 0.6) / 14), 0.7 * R()), v: new Vector3(), stuck: 0, gone: 0, dazed: 0, h: R() });
    for (let i = 0; i < 12; i++) this.germs.push({ ...spot(0.08 + 0.8 * ((i + R() * 0.5) / 12), 0.2 + 0.5 * R()), v: new Vector3(), gone: 0, lit: 0, h: R() });
  }
  /** Stand in the middle of the stream here, facing the way it goes. */
  start(u: number) { const L = this.vessel; L.point(u, 0.4, -1.2, this.pos); L.find(this.pos, this.at, true); const t = L.t[this.at.i]; this.yaw = Math.atan2(t.x, t.z); this.pitch = Math.asin(clamp(t.y, -1, 1)); this.vel.copy(t).multiplyScalar(4); this.armed = false; this.zone = L.zone(this.at.u); this.safe = 2.5; this.dashT = 0; for (let i = 0; i < this.colony.length; i++) this.colony[i].copy(this.pos).addScaledVector(t, -1 - i * 0.6); }
  become(id: MicrobeId) { if (this.who.id === id) return; const k = this.hearts / this.who.hearts; this.who = microbe(id); this.hearts = Math.max(1, Math.round(k * this.who.hearts)); for (const s of this.seekers) s.stuck = 0; this.safe = Math.max(this.safe, 2); for (const h of this.hunters) if (this.who.friend) h.mood = 'patrol'; }

  // ------------------------------------------------------------ what you can do
  /** Food it takes to split once more. */ get need() { return Math.min(8, 5 + Math.floor(this.colony.length / 2)); } get canDivide() { return this.energy >= this.need && this.colony.length < COLONY; } get tags() { let n = 0; for (const s of this.seekers) if (s.stuck > 0) n++; return n; }
  /** Followers still growing. */ get growing() { return this.ages.filter((a) => a < GROW).length; } /** How much of this animal has been seen, in hundredths: its three organs and the way out. */ get explored() { return 25 * ((['gut', 'gills', 'heart'] as const).filter((z) => this.done.has(z)).length + Number(this.spotted)); }
  get steps() { return stepsFor(this.who); } get next(): StepId { return this.steps.find((s) => !this.done.has(s)) ?? 'exit'; } /** All but leaving. */ get won() { return this.steps.every((s) => s === 'exit' || this.done.has(s)); }
  dash() { if (this.dashRest > 0) return false; this.dashT = 0.42; this.dashRest = this.who.rest; this.safe = Math.max(this.safe, 0.35); this.on.dashed(); return true; }
  /** Light that runs outward: it dazzles what is hunting you, shakes off antibodies and shows what is hidden. A colony glows further. */
  glow() {
    if (this.glowRest > 0) return false; this.glowRest = 3.2; this.pulseT = 0; this.pulseAt.copy(this.pos); this.shine = 1; const far = this.reach; let hit = 0, found = 0; for (const s of this.seekers) if (s.stuck > 0 || s.p.distanceTo(this.pos) < far) { if (s.stuck > 0) { s.stuck = 0; s.v.copy(s.p).sub(this.pos).setLength(6); } s.dazed = 4.5; hit++; }
    if (!this.who.friend) for (const h of this.hunters) if (h.p.distanceTo(this.pos) < far * 0.7) { h.mood = 'dazed'; h.t = 2.8; hit++; } for (const m of this.motes) if (m.gone <= 0 && m.home.distanceTo(this.pos) < far) { if (m.kind === 'atp' && m.lit <= 0) found++; m.lit = 12; } for (const g of this.germs) if (g.p.distanceTo(this.pos) < far) g.lit = 8;
    if (this.colony.length) this.meet('quorum'); if (found) this.meet('atp'); this.on.pulsed(hit, found); return true;
  }
  get reach() { return this.who.light + this.colony.length * 0.9; }
  divide() { if (!this.canDivide) return false; this.energy -= this.need; this.wasReady = false; this.colony.push(this.pos.clone().addScaledVector(heading(this.yaw, this.pitch, V), -0.15)); this.ages.push(0); this.splitT = 0; this.hearts = Math.min(this.who.hearts, this.hearts + 1); this.finish('divide'); this.meet('divide'); this.on.divided(this.colony.length); return true; }
  private meet(f: FactId) { if (this.met.has(f)) return; this.met.add(f); this.on.met(f); }
  finish(s: StepId) { if (this.done.has(s)) return; this.done.add(s); if (this.steps.includes(s)) this.on.stepped(s); }

  // ------------------------------------------------------------ time
  step(dt: number, c: Steer) {
    this.time += dt; const L = this.vessel; L.step(dt); if (L.beat > 0.75 && !this.thump) { this.thump = 1; this.on.beat(0.25 + 0.75 * L.weight('heart', this.at.u)); } else if (L.beat < 0.3) this.thump = 0;
    this.safe -= dt; this.dashT -= dt; this.dashRest -= dt; this.glowRest -= dt; this.pulseT += dt; this.shine = damp(this.shine, 0, 1.1, dt); this.swim(dt, c); this.feed(dt); this.hunt(dt); this.seek(dt); this.prey(dt); this.stream(dt); this.follow(dt); this.look();
  }
  private swim(dt: number, c: Steer) {
    const L = this.vessel, P = this.who, q = this.at, x = clamp(c.x, -1, 1), y = clamp(c.y, -1, 1), hand = Math.hypot(x, y), room = Math.max(L.weight('gut', q.u), L.weight('gills', q.u), L.weight('heart', q.u)); this.idle = hand > 0.08 || c.push ? 0 : this.idle + dt;
    this.yaw -= x * 2.5 * dt; this.pitch = clamp(this.pitch + y * 2.1 * dt, -1.25, 1.25); this.roll = damp(this.roll, -x * 0.7, 6, dt);
    /* let go, and it settles along the vessel, whichever way it was already going */ const t = L.t[q.i], along = heading(this.yaw, this.pitch, F).dot(t) >= -0.25 ? 1 : -1, ease = 1 - 0.65 * room; if (Math.abs(x) < 0.1) this.yaw += clamp(wrapPi(Math.atan2(t.x * along, t.z * along) - this.yaw), -1, 1) * (1 - Math.exp(-1.7 * ease * dt)); if (Math.abs(y) < 0.1) this.pitch = damp(this.pitch, Math.asin(clamp(t.y * along, -1, 1)), 1.7 * ease, dt);
    const slow = 1 - 0.16 * Math.min(3, this.tags), drive = this.idle > 0.5 ? 0.3 : c.push ? 1.35 : 1, f = heading(this.yaw, this.pitch, F), burst = this.dashT > 0 ? P.dash * smooth(0, 0.16, this.dashT) : 0; L.flow(q, V); V.addScaledVector(f, (P.speed * drive + burst) * slow); const k = 1 - Math.exp(-(this.dashT > 0 ? 14 : 4.5) * dt); this.vel.lerp(V, k); this.pos.addScaledVector(this.vel, dt); L.find(this.pos, q);
    const touch = L.hold(this.pos, q, 0.5); this.rub = damp(this.rub, touch ? 1 : 0, 8, dt); if (touch) { /* slide along the wall, and turn gently off it */ L.point(q.u, 0, 0, W); W.sub(this.pos).normalize(); const into = -this.vel.dot(W); if (into > 0) this.vel.addScaledVector(W, into); const turn = 1 - Math.exp(-2.6 * dt); if (f.dot(W) < 0) { f.addScaledVector(W, turn * 0.9).normalize(); this.yaw = Math.atan2(f.x, f.z); this.pitch = clamp(Math.asin(clamp(f.y, -1, 1)), -1.25, 1.25); } }
    if (P.green) { this.green += dt * (L.weight('gills', q.u) > 0.5 ? 0.35 : 0.12) * (1 + this.shine); if (this.green >= 1) { this.green = 0; this.gain(1); } }
  }
  private gain(n: number) { this.energy = Math.min(this.energy + n, this.need + 3); if (this.canDivide && !this.wasReady) { this.wasReady = true; this.on.ready(); } }
  private feed(dt: number) {
    for (const m of this.motes) {
      m.lit -= dt; if (m.gone > 0) { m.gone -= dt; if (m.gone <= 0) m.p.copy(m.home); continue; } const d = m.p.distanceTo(this.pos), hidden = m.kind === 'atp' && m.lit <= 0; if (!hidden && d < 3.4) m.p.lerp(this.pos, 1 - Math.exp(-(d < 2 ? 9 : 3.5) * dt)); else { m.p.lerp(m.home, 1 - Math.exp(-dt)); }
      if (hidden || d > 1.15) continue; m.gone = 14 + m.h * 10; m.lit = 0; this.absorbed++; this.gain(m.kind === 'atp' ? 3 : 1); this.on.ate(m.kind, m.p); if (m.kind !== 'atp') this.meet(m.kind); if (this.absorbed >= QUEST.absorb) this.finish('absorb');
    }
  }
  /** Something has got hold of you. A follower goes first, then a heart; with none left the current carries you somewhere quiet, and nothing you have done is lost. */
  hurt(from: Vector3) {
    if (this.safe > 0) return false; this.safe = 2.6; V.copy(this.pos).sub(from); if (V.lengthSq() < 0.01) V.copy(this.vessel.t[this.at.i]); this.vel.copy(V.setLength(15)); if (this.colony.length) { this.lost.push({ p: this.colony.pop()!, t: 0, i: this.colony.length }); this.ages.pop(); this.on.hit('colony'); return true; } this.hearts--; if (this.hearts > 0) { this.on.hit('heart'); return true; }
    this.hearts = this.who.hearts; for (const s of this.seekers) s.stuck = 0; for (const h of this.hunters) { h.mood = 'rest'; h.t = 2; } /* back to the pipe before this place */ const u = this.at.u; this.start([0.88, 0.605, 0.35, ENTRY].find((k) => k < u && Math.abs(lap(k, u)) > 0.02) ?? ENTRY); this.safe = 4; this.on.washed(); return true;
  }
  private hunt(dt: number) {
    const L = this.vessel, friend = !!this.who.friend; for (const h of this.hunters) {
      const d = h.p.distanceTo(this.pos), sense = 12 + this.tags * 3 + this.colony.length * 0.4; h.t -= dt; let go = 0; switch (h.mood) {
        case 'patrol': { const wander = h.home + 0.028 * Math.sin(this.time * 0.13 + h.h * 40); L.point(wander, L.radius(h.home) * 0.55, h.h * TAU + this.time * 0.16, V); go = 1.7; V.sub(h.p); if (!friend && d < sense && h.t <= 0 && this.safe <= 0) { h.mood = 'stalk'; h.t = 9; this.on.hunted(); } break; }
        case 'stalk': V.copy(this.pos).sub(h.p); go = 5.6; if (friend || d > sense * 1.7 || Math.abs(lap(h.q.u, h.home)) > 0.1 || h.t <= 0) { h.mood = 'patrol'; h.t = 3; } else if (d < h.r + 3.4) { h.mood = 'windup'; h.t = 0.55; } break;
        /* it swells before it strikes, so there is time to dash */ case 'windup': V.copy(this.pos).sub(h.p); go = 1; if (h.t <= 0) { h.mood = 'lunge'; h.t = 0.42; h.v.copy(V).setLength(14); } break; case 'lunge': V.copy(h.v); go = 13; if (h.t <= 0) { h.mood = 'rest'; h.t = 2.4; } break;
        case 'rest': V.set(0, 0, 0); if (h.t <= 0) { h.mood = 'patrol'; h.t = 0.4; } break; case 'dazed': L.point(h.home, 2, h.h * TAU, V).sub(h.p); go = 1.4; if (h.t <= 0) { h.mood = 'patrol'; h.t = 1.5; } break; }
      if (V.lengthSq() > 1e-4) V.normalize(); h.v.lerp(V.multiplyScalar(go), 1 - Math.exp(-(h.mood === 'lunge' ? 12 : 3) * dt)); h.p.addScaledVector(h.v, dt); L.find(h.p, h.q); L.hold(h.p, h.q, h.r * 0.7); if (d < 13) this.meet('macrophage');
      if (!friend && d < h.r + 0.55 && h.mood !== 'dazed' && h.mood !== 'rest' && this.hurt(h.p)) { h.mood = 'rest'; h.t = 2.6; }
    }
  }
  private seek(dt: number) {
    const L = this.vessel, friend = !!this.who.friend; for (const s of this.seekers) {
      if (s.gone > 0) { s.gone -= dt; if (s.gone <= 0) { L.point((this.at.u + 0.3 + 0.4 * s.h) % 1, 1.5, s.h * TAU, s.p); L.find(s.p, s.q, true); } continue; } if (s.stuck > 0) { s.stuck -= dt; const a = s.h * TAU + this.time * 0.8; s.p.set(Math.cos(a), Math.sin(a), Math.sin(a * 2)).multiplyScalar(0.62).add(this.pos); L.find(s.p, s.q); if (s.stuck <= 0) s.gone = 5; continue; }
      const d = s.p.distanceTo(this.pos); L.flow(s.q, V).multiplyScalar(0.3); s.dazed -= dt; if (d < 9) this.meet('antibody'); if (s.dazed > 0) V.multiplyScalar(1.6); else if (!friend && d < 8.5 && this.safe <= 0) { W.copy(this.pos).sub(s.p).setLength(6.2); V.add(W); }
      s.v.lerp(V, 1 - Math.exp(-2.6 * dt)); s.p.addScaledVector(s.v, dt); L.find(s.p, s.q); L.hold(s.p, s.q, 0.4); if (!friend && s.dazed <= 0 && d < 0.95 && this.dashT <= 0 && this.safe <= 0 && this.tags < 3) { s.stuck = 7; this.on.tagged(this.tags); }
    }
  }
  /** Germs: company for a bacterium, and dinner for a white blood cell. */
  private prey(dt: number) {
    const L = this.vessel, friend = !!this.who.friend; for (const g of this.germs) {
      if (g.gone > 0) { g.gone -= dt; if (g.gone <= 0) { L.point((this.at.u + 0.35 + 0.3 * g.h) % 1, 2, g.h * TAU, g.p); L.find(g.p, g.q, true); } continue; } g.lit -= dt; const d = g.p.distanceTo(this.pos); L.flow(g.q, V).multiplyScalar(0.22); const a = this.time * 0.7 + g.h * 50; V.x += Math.sin(a); V.y += Math.sin(a * 1.3); V.z += Math.cos(a); if (friend && d < 7.5) { W.copy(g.p).sub(this.pos).setLength(g.lit > 0 ? 1.4 : 3.4); V.add(W); }
      g.v.lerp(V, 1 - Math.exp(-3 * dt)); g.p.addScaledVector(g.v, dt); L.find(g.p, g.q); L.hold(g.p, g.q, 0.6); if (friend && d < 1.7) { g.gone = 11; this.cleared++; this.gain(2); this.meet('germ'); this.on.swallowed(this.cleared); if (this.cleared >= QUEST.clear) this.finish('clear'); }
    }
  }
  /** Red cells ride the current, tumble, and give way when you push through them. */
  private stream(dt: number) {
    const L = this.vessel, q = this.back; let near = false; for (const c of this.cells) { q.u = c.u; q.d = c.k * L.radius(c.u); q.i = Math.floor(c.u * L.n) % L.n; const v = L.current(c.u) * Math.max(0.2, 1 - c.k * c.k); c.u = (c.u + (v * dt) / L.length) % 1; c.a += dt * 0.12 * Math.sin(this.time * 0.3 + c.h * 30); L.point(c.u, c.k * (L.now(c.u) - 1.5), c.a, c.p).add(c.push); V.copy(c.p).sub(this.pos); const d = V.length(); if (d < 2.3 && d > 0.01) c.push.addScaledVector(V, ((2.3 - d) / d) * Math.min(1, 9 * dt)); c.push.multiplyScalar(Math.exp(-1.3 * dt)); if (d < 8) near = true; } if (near && this.time > 4) this.meet('red');
  }
  private follow(dt: number) {
    this.splitT += dt; for (let i = this.lost.length - 1; i >= 0; i--) { const g = this.lost[i]; g.t += dt; g.p.addScaledVector(L0.copy(this.vel), 0.35 * dt); if (g.t > FADE) this.lost.splice(i, 1); }
    const f = heading(this.yaw, this.pitch, F); this.colony.forEach((p, i) => { const age = (this.ages[i] += dt), free = smooth(0.4, GROW, age); const a = this.time * 1.4 + i * 2.4, r = 0.75 + 0.12 * i; W.set(-f.z, 0, f.x).normalize().multiplyScalar(Math.cos(a)); W.y += Math.sin(a) * 0.8; V.copy(this.pos).addScaledVector(f, -1.2 - i * 0.55).addScaledVector(W, r); /* a new one bulges out of its parent's side at first, and is let go a little at a time */ if (free < 1) V.lerp(L0.copy(this.pos).addScaledVector(f, -0.15).addScaledVector(W, 0.16 + 0.44 * smooth(0, 0.5, age)), 1 - free); p.lerp(V, 1 - Math.exp(-(6.5 - i * 0.45 + 22 * (1 - free)) * dt)); });
  }
  private look() {
    const L = this.vessel, z = L.zone(this.at.u); if (z !== this.zone) { this.zone = z; const first = z !== 'vessel' && !this.done.has(z as StepId); this.on.zone(z, first); if (z !== 'vessel') this.finish(z); } if (z === 'gut') this.meet('villi'); else if (z === 'gills') this.meet(this.host.breath === 'Gills' ? 'gills' : 'lungs'); else if (z === 'heart') this.meet('heart');
    const d = this.pos.distanceTo(this.door); if (d < 15) this.spotted = true; if (d > 9) this.armed = true; else if (this.armed && d < 2.4) { this.armed = false; this.on.out(); }
  }
  /** For review: be here, in the middle of a room or a pipe. */ put(z: ZoneId | 'exit' | 'entry') { this.start(z === 'vessel' ? 0.36 : z === 'entry' ? ENTRY : z === 'exit' ? EXIT.u - 0.03 : ZONES[z].at - ZONES[z].half * 0.6); this.zone = 'vessel'; this.look(); this.armed = true; }
}
