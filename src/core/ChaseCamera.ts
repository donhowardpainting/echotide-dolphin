import { Euler, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { damp, lerp } from './math';

/** Critically damped spring. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, w: number, dt: number) { const e = this.x - target, k = this.v + w * e, ex = Math.exp(-w * dt); this.x = target + (e + k * dt) * ex; this.v = (this.v - w * k * dt) * ex; return this.x; }
  set(x: number) { this.x = x; this.v = 0; }
}
export interface Rig { back: number; up: number; tilt: number; fov: number; follow: number; near: number; /** Three-quarter angle the camera drifts to when nobody is steering. */ cine: number }
const Y = new Vector3(0, 1, 0);

/**
 * Works in body-relative space, so a 12 cm crab and a 15 m whale use the same springs
 * and world velocity never stretches the rig.
 */
export class ChaseCamera {
  yaw = new Spring(); pitch = new Spring(); roll = new Spring(); back = new Spring(5); up = new Spring(1); tilt = new Spring(0); side = new Spring();
  fov = 60; cine = 0; private cv = 0; portrait = 0; shake = 0; private t = 0; private e = new Euler(0, 0, 0, 'YXZ'); private arm = new Euler(0, 0, 0, 'YXZ');
  /** Extra glance while a finger drags the view, radians. */ lookX = 0; lookY = 0;
  readonly offset = new Vector3(); readonly quat = new Quaternion();

  snap(r: Rig, yaw: number, pitch: number) { this.yaw.set(yaw); this.pitch.set(pitch); this.roll.set(0); this.side.set(0); this.back.set(r.back * (1 + this.portrait * 0.45)); this.up.set(r.up); this.tilt.set(r.tilt); this.fov = r.fov + this.portrait * 12; this.shake = 0; this.cine = this.cv = this.lookX = this.lookY = 0; this.pose(r); }
  /** Swing toward an angle; fast when you take the reins, slow when you let go. */
  swing(dt: number, target: number, rate: number) { this.cv = damp(this.cv, rate, 3, dt); this.cine = damp(this.cine, target, this.cv, dt); }
  step(dt: number, r: Rig, yaw: number, pitch: number, roll: number, boost: number, wide = 0) {
    this.t += dt; const near = this.yaw.x + Math.atan2(Math.sin(yaw - this.yaw.x), Math.cos(yaw - this.yaw.x));
    this.yaw.step(near, r.follow, dt); this.pitch.step(pitch * 0.8, r.follow * 0.9, dt); this.roll.step(roll * 0.16, 4, dt); this.side.step(roll * r.back * 0.09, 3.4, dt);
    this.back.step(r.back * (1 + boost * 0.16 + wide + this.portrait * 0.45), wide ? 5 : 3.6, dt); this.up.step(r.up, 4, dt); this.tilt.step(r.tilt, 4, dt);
    this.fov = damp(this.fov, r.fov + boost * 11 + this.portrait * 12, 4, dt); this.shake = damp(this.shake, 0, 4.5, dt); this.pose(r);
  }
  private pose(r: Rig) {
    const s = this.shake * 0.02, t = this.t;
    this.e.set(this.pitch.x + this.lookY + this.tilt.x + s * Math.sin(t * 61), this.yaw.x + this.cine + this.lookX + s * Math.sin(t * 47 + 1), this.roll.x + s * Math.sin(t * 53)); this.quat.setFromEuler(this.e);
    // The arm swings on pitch alone; tilt only aims the lens, so the body slides down-frame when looking up.
    this.offset.set(this.side.x, 0, this.back.x).applyEuler(this.arm.set(this.pitch.x + this.lookY, this.yaw.x + this.cine + this.lookX, 0)).addScaledVector(Y, this.up.x * lerp(1, 1.1, r.near));
  }
  apply(cam: PerspectiveCamera, focus: Vector3) { cam.position.copy(focus).add(this.offset); cam.quaternion.copy(this.quat); cam.fov = this.fov; }
}
