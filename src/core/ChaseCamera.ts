import { motion } from './motion';
import { Euler, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, wrapPi } from './math';
import { settings } from './Settings';

/** Critically damped spring. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, w: number, dt: number) { const e = this.x - target, k = this.v + w * e, ex = Math.exp(-w * dt); this.x = target + (e + k * dt) * ex; this.v = (this.v - w * k * dt) * ex; return this.x; }
  set(x: number) { this.x = x; this.v = 0; }
}
export interface Rig { back: number; up: number; tilt: number; fov: number; follow: number; near: number; /** Three-quarter angle the camera drifts to when nobody is steering. */ cine: number }
/** What the orbiting camera needs to know about the body and the thumb steering it. */
export interface OrbitInput { /** Where the body is actually going. */ heading: number; pitch: number; roll: number; boost: number; steer: boolean; /** -1..1, how far the stick points to the left of the picture. */ side: number; /** -1..1, how much of the stick points away from the camera. */ away: number; /** View drag for this step, radians. */ turn: { x: number; y: number }; held: boolean; /** How eagerly the view comes round behind the body, rad/s. */ rate: number; /** Drift back behind an idle body. */ recentre: boolean }
const Y = new Vector3(0, 1, 0);

/**
 * Works in body-relative space, so a 12 cm crab and a 15 m whale use the same springs
 * and world velocity never stretches the rig.
 */
export class ChaseCamera {
  yaw = new Spring(); pitch = new Spring(); roll = new Spring(); back = new Spring(5); up = new Spring(1); tilt = new Spring(0); side = new Spring();
  fov = 60; cine = 0; private cv = 0; portrait = 0; shake = 0; private t = 0; private e = new Euler(0, 0, 0, 'YXZ'); private arm = new Euler(0, 0, 0, 'YXZ');
  /** Pitch the player has chosen to look, and so to swim, along. */ aim = 0; private swingV = 0; private lookT = 9;
  /** Extra glance while a finger drags the view, radians. */ lookX = 0; lookY = 0;
  /** 0..1: room to see a fight all the way round. */ brawl = 0;
  /** -1..1.4: how the moment feels. Dives and leaps open the lens beyond what a sprint does; a calm glide or a stalk closes it a little. */ pace = 0; private mood = 0;
  /** How fast the body is turning, rad/s: the lens looks a little way into the arc. */ lead = 0; private glance = new Spring();
  /** 0..1: down in the grass with a stalking animal. */ low = 0;
  /** Height of whatever must not be flown through, and how far to stay above it. */ floor: ((x: number, z: number) => number) | null = null; gap = 0.42; private rise = new Spring(); private readonly focus = new Vector3();
  /** Extra metres of room for a giant close by; the lens eases back and opens a little. See `computeGiantCameraPullback`. */ giant = 0; private readonly room = new Spring(); /** What a landed blow does to the lens: sharp, and over in a fifth of a second. */ private jab = 0; private jabT = 0;
  /** Knock the lens. `k` about 1 for a ram, 2 for a whole body coming down. */
  punch(k: number) { this.jab = Math.min(2.4, Math.max(this.jab, k)); this.jabT = 0; }
  readonly offset = new Vector3(); readonly quat = new Quaternion();

  snap(r: Rig, yaw: number, pitch: number) { this.yaw.set(yaw); this.pitch.set(pitch); this.roll.set(0); this.side.set(0); this.fit(r); this.shake = this.brawl = this.jab = 0; this.room.set(this.giant); this.cine = this.cv = this.lookX = this.lookY = this.aim = this.swingV = this.offY = 0; this.lookT = 9; this.homing = 0; this.mood = this.pace = this.lead = this.low = 0; this.glance.set(0); this.rise.set(0); this.pose(r); }
  /** Stand where this rig stands, at once. */
  fit(r: Rig) { this.back.set(r.back * settings.reach * (1 + this.portrait * 0.45)); this.up.set(r.up); this.tilt.set(r.tilt); this.fov = r.fov + this.portrait * 12; }
  /** Swing toward an angle; fast when you take the reins, slow when you let go. */
  swing(dt: number, target: number, rate: number) { this.cv = damp(this.cv, rate, 3, dt); this.cine = damp(this.cine, target, this.cv, dt); }
  private homing = 0;
  /** Come round behind the body, now. A hand on the view calls it off. */
  centre() { this.absorb(); this.homing = 0.7; }
  /** Make the cinematic angle the real one, so taking the stick never swings the picture. */
  absorb() { this.yaw.x += this.cine; this.cine = this.cv = 0; }
  /**
   * Third-person orbit for swimmers and crawlers. The stick is read in this camera's frame, so the camera must never fight it:
   * it leaves a dragged view alone, comes round only as far as the stick asks for sideways, and lets a body swim straight at the lens.
   */
  orbit(dt: number, r: Rig, o: OrbitInput) {
    this.yaw.x += o.turn.x; this.yaw.v = 0; this.aim = clamp(this.aim + o.turn.y, -0.95, 0.85); this.pitch.x += o.turn.y;
    this.lookT = o.held || Math.abs(o.turn.x) + Math.abs(o.turn.y) > 1e-4 ? 0 : this.lookT + dt; const err = wrapPi(o.heading - this.yaw.x);
    if (this.homing > 0) { this.homing = this.lookT ? this.homing - dt : 0; const k = this.homing > 0 ? 1 - Math.exp(-9 * dt) : 0; this.yaw.x += err * k; this.aim -= this.aim * k; this.pitch.x -= this.pitch.x * k * 0.5; }
    const lag = Math.abs(wrapPi(o.heading - this.yaw.x - Math.atan2(o.side, o.away))), led = clamp(1.35 - lag / 1.2, 0, 1); // the body turns first and the view follows it round
    const want = o.steer ? (this.lookT > 0.5 ? o.side * o.rate * led : 0) : o.recentre && this.lookT > 1.4 ? clamp(err, -1, 1) * 1.1 : 0;
    this.swingV = damp(this.swingV, want, this.lookT ? 5 : 16, dt); this.yaw.x += this.swingV * dt; if (this.lookT > 2.5) this.aim = damp(this.aim, 0, o.steer ? 0.35 : 0.8, dt);
    this.rig(dt, r, this.aim + 0.4 * (o.pitch - this.aim * o.away), 7, o.roll, o.boost, 0);
  }
  step(dt: number, r: Rig, yaw: number, pitch: number, roll: number, boost: number, wide = 0) {
    const near = this.yaw.x + Math.atan2(Math.sin(yaw - this.yaw.x), Math.cos(yaw - this.yaw.x));
    this.yaw.step(near, r.follow, dt); this.swingV = 0; this.rig(dt, r, pitch * 0.8, r.follow * 0.9, roll, boost, wide);
  }
  /** How far round the body the view has been turned by hand, radians. */ private offY = 0;
  /**
   * Behind a body that is steered directly. It follows the heading and most of the slope, softly, so a climb is seen as a climb; the right
   * stick or a thumb turns the view round the body without turning the body, and it comes back when they let go.
   */
  follow(dt: number, r: Rig, o: { yaw: number; pitch: number; roll: number; boost: number; turn: { x: number; y: number }; held: boolean }) {
    const dy = clamp(this.aim + o.turn.y, -0.95, 0.85) - this.aim; this.aim += dy; this.pitch.x += dy; this.offY = wrapPi(this.offY + o.turn.x); this.yaw.x += o.turn.x; this.lookT = o.held || Math.abs(o.turn.x) + Math.abs(o.turn.y) > 1e-4 ? 0 : this.lookT + dt;
    if (this.homing > 0) this.homing = this.lookT ? this.homing - dt : 0; const home = this.homing > 0 ? 9 : this.lookT > 0.7 ? 2.2 : 0; if (home) { const k = Math.exp(-home * dt); this.offY *= k; this.aim *= k; }
    const to = o.yaw + this.offY; this.swingV = 0; this.yaw.step(this.yaw.x + wrapPi(to - this.yaw.x), this.homing > 0 ? 9 : r.follow * 1.9, dt); this.rig(dt, r, clamp(o.pitch * 0.72 + this.aim, -1.25, 1.2), r.follow * 1.15, o.roll, o.boost, 0);
  }
  private rig(dt: number, r: Rig, pitch: number, stiff: number, roll: number, boost: number, wide: number) {
    this.t += dt; this.pitch.step(pitch, stiff, dt); this.roll.step(roll * 0.19, 4, dt); this.glance.step(clamp(this.lead * 0.11, -0.2, 0.2), 3.2, dt); this.mood = damp(this.mood, clamp(this.pace, -1, 1.4), 3.2, dt); this.side.step(roll * r.back * 0.09, 3.4, dt);
    this.room.step(this.giant, 1.5, dt); this.jabT += dt; this.jab = damp(this.jab, 0, 11, dt);
    this.back.step(r.back * settings.reach * (1 + boost * 0.16 + wide + this.brawl * 0.75 + this.portrait * 0.45 - this.low * 0.13) + this.room.x, wide ? 5 : 3.6, dt); this.up.step(r.up * (1 + this.brawl * 0.8) * (1 - this.low * 0.42), 4, dt); this.tilt.step(r.tilt, 4, dt);
    this.fov = damp(this.fov, r.fov + (boost * 11 + this.mood * (this.mood > 0 ? 7 : 4.5)) * motion() + this.portrait * 12 + Math.min(6, this.room.x * 0.7), 4, dt); this.shake = damp(this.shake, 0, 4.5, dt); this.clear(dt); this.pose(r);
  }
  /** Rise over ground that is about to be in the way, quickly, and settle again slowly. The arm is felt at the lens and halfway along. */
  private clear(dt: number) {
    const f = this.floor, o = this.offset, p = this.focus; if (!f) { this.rise.set(0); return; } const y = o.y - this.rise.x; let need = 0;
    for (let i = 0; i < 2; i++) { const k = i ? 0.55 : 1; need = Math.max(need, f(p.x + o.x * k, p.z + o.z * k) + this.gap * (i ? 0.6 : 1.25) - p.y - y * k); }
    need = Math.min(need, this.back.x * 0.9); this.rise.step(need, need > this.rise.x ? 15 : 3.2, dt);
  }
  private pose(r: Rig) {
    const j = this.jab * 0.03 * motion(), kick = j * Math.cos(this.jabT * 78), s = this.shake * 0.02 * motion(), t = this.t, dip = Math.atan2(this.rise.x, Math.max(0.05, this.back.x)) * 0.6;
    this.e.set(this.pitch.x + this.lookY + this.tilt.x - dip + kick + s * Math.sin(t * 61), this.yaw.x + this.cine + this.lookX + this.glance.x * motion() + s * Math.sin(t * 47 + 1), this.roll.x + kick * 0.6 + s * Math.sin(t * 53)); this.quat.setFromEuler(this.e);
    // The arm swings on pitch alone; tilt only aims the lens, so the body slides down-frame when looking up.
    this.offset.set(this.side.x, 0, this.back.x).applyEuler(this.arm.set(this.pitch.x + this.lookY, this.yaw.x + this.cine + this.lookX, 0)).addScaledVector(Y, this.up.x * lerp(1, 1.1, r.near) + this.rise.x);
  }
  apply(cam: PerspectiveCamera, focus: Vector3) { this.focus.copy(focus); cam.position.copy(focus).add(this.offset); cam.quaternion.copy(this.quat); cam.fov = this.fov; }
}
