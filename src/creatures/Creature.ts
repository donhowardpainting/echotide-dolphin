import { Quaternion, Vector3 } from 'three';
import type { Ctl } from '../core/Input';
import type { Rig } from '../core/ChaseCamera';
import { Spring } from '../core/ChaseCamera';
import type { OceanForm } from '../core/forms';
import { clamp, damp, lerp, smooth, TAU, wrapPi, type Rng } from '../core/math';
import type { Arch, Flora } from '../worlds/Flora';
import { REEF_C, REEF_R, type Terrain } from '../worlds/Terrain';
import { waveHeight } from '../worlds/Waves';
import { makeSkin, type Skin } from './models';

interface Motion { cruise: number; boost: number; accel: number; turn: number; pitch: number; bank: number; beat: number; amp: number; radius: number; leap: boolean; clear: number }
export const MOTION: Record<OceanForm, Motion> = {
  whale:   { cruise: 3.6, boost: 9.5, accel: 0.7, turn: 0.42, pitch: 0.42, bank: 0.42, beat: 0.62, amp: 0.085, radius: 2.0, leap: true,  clear: 3.6 },
  dolphin: { cruise: 5.4, boost: 14.5, accel: 2.6, turn: 1.75, pitch: 1.65, bank: 0.95, beat: 1.05, amp: 0.105, radius: 0.42, leap: true, clear: 0.75 },
  manta:   { cruise: 3.4, boost: 8.5, accel: 1.4, turn: 1.0, pitch: 0.95, bank: 0.85, beat: 0.75, amp: 0.13, radius: 0.8, leap: true,    clear: 1.1 },
  turtle:  { cruise: 1.5, boost: 4.2, accel: 1.8, turn: 1.25, pitch: 1.05, bank: 0.6, beat: 1.4, amp: 0.13, radius: 0.42, leap: false,   clear: 0.55 },
  fish:    { cruise: 1.7, boost: 5.6, accel: 6, turn: 3.0, pitch: 2.2, bank: 0.35, beat: 7, amp: 0.10, radius: 0.1, leap: false,          clear: 0.22 },
  crab:    { cruise: 0.62, boost: 1.35, accel: 11, turn: 1.0, pitch: 0, bank: 0, beat: 26, amp: 0, radius: 0.05, leap: false,              clear: 0 },
};
export const RIGS: Record<OceanForm, Rig> = {
  whale:   { back: 21, up: 4.6, tilt: -0.10, fov: 60, follow: 1.7, near: 0.4, cine: 0.78 },
  dolphin: { back: 4.1, up: 1.15, tilt: -0.08, fov: 62, follow: 3.6, near: 0.08, cine: 0.62 },
  manta:   { back: 7.4, up: 2.1, tilt: -0.14, fov: 62, follow: 2.5, near: 0.12, cine: 0.7 },
  turtle:  { back: 2.7, up: 0.72, tilt: -0.10, fov: 60, follow: 2.8, near: 0.05, cine: 0.7 },
  fish:    { back: 0.98, up: 0.20, tilt: -0.05, fov: 64, follow: 4.6, near: 0.03, cine: 0.7 },
  crab:    { back: 0.70, up: 0.150, tilt: 0.12, fov: 66, follow: 5, near: 0.02, cine: 0 },
};
/** What a body needs to know about the sea around it. */
export interface Env { t: number; ter: Terrain; flora: Flora; rnd: Rng; splash(c: Creature, speed: number, out: boolean): void; landed(c: Creature, spins: number, height: number): void; thread(c: Creature, a: Arch): void }

const F = new Vector3(), D = new Vector3(), G1 = new Vector3(), G2 = new Vector3(), QU = new Quaternion(), UP = new Vector3(0, 1, 0), QY = new Quaternion();

/** A living body. Whoever holds it, the player or its own instincts, drives it through the same controls. */
export class Creature {
  pos = new Vector3(); vel = new Vector3(); yaw = 0; pitch = 0; roll = 0; speed = 0; air = false; airT = 0; peak = 0; spin = 0; spinV = 0; barrel = 0; dash = 0; phase: number; turnV = 0; glow = 0; act = 0; snapK = 0; player = false; yours = false; boostK = 0;
  anchor = new Vector3(); orbit = 6; depth = -5; follow: Creature | null = null; leapT = 6; private whim = 0; private wx = 0; private wy = 0; private vy = 0; grounded = true; readonly normal = new Vector3(0, 1, 0); private gy = new Spring(); private breath = 0;
  readonly skin: Skin; readonly m: Motion;
  constructor(readonly form: OceanForm, readonly id: number, rnd: Rng) { this.skin = makeSkin(form); this.m = MOTION[form]; this.phase = rnd() * TAU; this.whim = rnd() * 3; }
  get size() { return this.form === 'whale' ? 15 : this.form === 'manta' ? 5 : this.form === 'dolphin' ? 2.5 : this.form === 'turtle' ? 1.3 : this.form === 'fish' ? 0.31 : 0.22; }
  forward(o = F) { const c = Math.cos(this.pitch); return o.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  place(x: number, y: number, z: number, yaw: number) { this.pos.set(x, y, z); this.yaw = yaw; this.pitch = 0; this.roll = 0; this.air = false; this.spin = this.spinV = this.barrel = this.dash = 0; this.speed = this.form === 'crab' ? 0 : this.m.cruise; this.forward(this.vel).multiplyScalar(this.speed); this.gy.set(y); this.vy = 0; return this; }

  step(dt: number, ctl: Ctl | null, e: Env) {
    const c = ctl ?? this.instinct(dt, e); this.act = damp(this.act, 0, 2.2, dt); this.snapK = damp(this.snapK, 0, 9, dt); this.dash = damp(this.dash, 0, 1.7, dt); this.glow = Math.max(0, this.glow - dt / 28);
    if (this.form === 'crab') this.crawl(dt, c, e); else this.swim(dt, c, e); this.pose(dt);
  }

  private swim(dt: number, c: Ctl, e: Env) {
    const m = this.m, p = this.pos, surf = waveHeight(p.x, p.z, e.t), boost = c.boost ? 1 : 0; this.boostK = damp(this.boostK, boost, 4, dt);
    if (this.air) {
      this.airT += dt; this.vel.y -= 9.8 * dt; this.spinV = damp(this.spinV, c.x * 8.5, 5, dt); this.spin += this.spinV * dt; this.peak = Math.max(this.peak, p.y - surf); this.speed = this.vel.length();
      const want = Math.atan2(this.vel.y, Math.hypot(this.vel.x, this.vel.z)); this.pitch = damp(this.pitch, want + c.y * 0.25, 5, dt); p.addScaledVector(this.vel, dt); this.phase += dt * 5;
      if (p.y < surf - m.radius * 0.3 && this.vel.y < 0) { this.air = false; e.splash(this, this.vel.length(), false); if (this.airT > 0.35) e.landed(this, Math.round(Math.abs(this.spin) / TAU + 0.12), this.peak); this.speed = Math.min(this.speed, m.boost * 1.05); }
      return;
    }
    if (this.spin) { const n = Math.round(this.spin / TAU) * TAU; this.spin = damp(this.spin, n, 6, dt); if (Math.abs(this.spin - n) < 0.01) this.spin = 0; }
    let x = c.x, y = c.y; const dx = p.x - REEF_C.x, dz = p.z - REEF_C.z, far = Math.hypot(dx, dz);
    if (far > REEF_R) { const home = wrapPi(Math.atan2(dx, dz) - this.yaw), k = smooth(REEF_R, REEF_R + 22, far); x = lerp(x, clamp(-home * 1.4, -1, 1), k); } // the current leans you home
    this.turnV = damp(this.turnV, -x * m.turn * (1 + boost * 0.15), this.form === 'whale' ? 1.5 : 5.5, dt); this.yaw += this.turnV * dt;
    const maxP = this.form === 'whale' ? 0.95 : 1.32; this.pitch = clamp(this.pitch + y * m.pitch * dt, -maxP, maxP); if (Math.abs(y) < 0.05) this.pitch = damp(this.pitch, 0, this.form === 'whale' ? 0.35 : 0.9, dt);
    const top = lerp(m.cruise, m.boost, boost) + this.dash * m.boost * 1.1; this.speed = damp(this.speed, top, this.speed > top ? 0.8 : m.accel, dt);
    const under = surf - m.radius * 0.8 - p.y, leap = m.leap && this.speed > m.cruise * 1.35; if (!leap && under < 0.9) { this.pitch = Math.min(this.pitch, lerp(-0.04, 0.6, clamp(under / 0.9, 0, 1))); if (under < 0) p.y += under * Math.min(1, dt * 5); }
    this.forward(D).multiplyScalar(this.speed); const g = 1 - Math.exp(-(this.form === 'whale' ? 1.6 : 6.5) * dt); this.vel.lerp(D, g); p.addScaledVector(this.vel, dt);
    this.roll = damp(this.roll, clamp(this.turnV / m.turn, -1, 1) * m.bank, 3.6, dt); if (this.barrel) { const s = Math.sign(this.barrel) * Math.min(Math.abs(this.barrel), dt * 5.4); this.barrel -= s; }
    this.phase += dt * m.beat * (2.2 + this.speed * (this.form === 'fish' ? 0.9 : this.form === 'whale' ? 0.42 : 0.95));
    this.collide(dt, e, surf);
    if (m.leap && p.y > surf + m.radius * 0.15) { this.air = true; this.airT = 0; this.peak = 0; this.spin = 0; this.spinV = 0; e.splash(this, this.speed, true); }
    for (const a of e.flora.arches) if (e.t - a.done > 6 && G1.copy(p).sub(a.mid).lengthSq() < 7 && Math.abs(G1.dot(a.dir)) < 0.7) { a.done = e.t; e.thread(this, a); }
  }
  private collide(dt: number, e: Env, _s: number) {
    const p = this.pos, m = this.m, nose = this.forward(G2).multiplyScalar(this.size * 0.34), fl = e.ter.height(p.x + nose.x, p.z + nose.z) + m.clear, f2 = e.ter.height(p.x, p.z) + m.clear, need = Math.max(fl, f2) - p.y;
    if (need > 0) { p.y += need * Math.min(1, dt * 7); if (this.pitch < 0.35) this.pitch = damp(this.pitch, 0.4, 3.5, dt); if (this.vel.y < 0) this.vel.y *= Math.exp(-8 * dt); }
    const push = (x: number, y: number, z: number, r: number) => { G1.set(p.x - x, p.y - y, p.z - z); const R = r + m.radius, l = G1.length(); if (l < R && l > 1e-3) { G1.multiplyScalar(1 / l); p.addScaledVector(G1, (R - l) * Math.min(1, dt * 14)); const vn = this.vel.dot(G1); if (vn < 0) this.vel.addScaledVector(G1, -vn); } };
    const n = e.flora.near(p.x, p.z); if (n) for (const d of n) push(d.x, d.y, d.z, d.r);
    for (const a of e.flora.arches) if (G1.copy(p).sub(a.mid).lengthSq() < 140) for (let i = 0; i < a.pts.length - 1; i++) { const A = a.pts[i], B = a.pts[i + 1]; G2.copy(B).sub(A); const t = clamp(G1.copy(p).sub(A).dot(G2) / G2.lengthSq(), 0, 1); push(A.x + G2.x * t, A.y + G2.y * t, A.z + G2.z * t, a.r); }
  }

  /** Highest walkable surface: sand, boulders and coral heads. */
  static ground(x: number, z: number, e: Env) { let y = e.ter.height(x, z); const n = e.flora.near(x, z); if (n) for (const d of n) { const q = d.r * d.r - (x - d.x) ** 2 - (z - d.z) ** 2; if (q > 0) y = Math.max(y, d.y + Math.sqrt(q) * 0.86); } return y; }
  private crawl(dt: number, c: Ctl, e: Env) {
    const m = this.m, p = this.pos, run = c.boost ? m.boost : m.cruise; this.boostK = damp(this.boostK, c.boost ? 1 : 0, 6, dt); this.yaw += -c.x * m.turn * dt * (this.player ? 1 : 0.9); this.turnV = -c.x;
    const s = Math.sin(this.yaw), k = Math.cos(this.yaw), fx = -s * c.y + k * c.x, fz = -k * c.y - s * c.x, l = Math.max(1, Math.hypot(fx, fz)), gr = 1 - Math.exp(-(this.grounded ? m.accel : 1.5) * dt);
    this.vel.x += ((fx / l) * run - this.vel.x) * gr; this.vel.z += ((fz / l) * run - this.vel.z) * gr; const nx = p.x + this.vel.x * dt, nz = p.z + this.vel.z * dt, g0 = Creature.ground(p.x, p.z, e), g1 = Creature.ground(nx, nz, e), far = Math.hypot(nx - REEF_C.x, nz - REEF_C.z);
    const wall = g1 - Math.max(g0, p.y) > 0.10 + Math.hypot(this.vel.x, this.vel.z) * dt * 3.5; if (!wall && far < REEF_R && e.ter.height(nx, nz) > -24) { p.x = nx; p.z = nz; } else { this.vel.x *= 0.5; this.vel.z *= 0.5; }
    this.speed = Math.hypot(this.vel.x, this.vel.z); const h = 0.034, gy = Creature.ground(p.x, p.z, e) + h;
    if (this.grounded) { p.y = gy > p.y ? damp(p.y, gy, 22, dt) : p.y - gy > 0.12 ? p.y : damp(p.y, gy, 22, dt); if (p.y - gy > 0.12) { this.grounded = false; this.vy = 0; } } else { this.vy -= 2.6 * dt; p.y += this.vy * dt; if (p.y <= gy) { p.y = gy; this.grounded = true; e.splash(this, 0.5, false); } }
    const q = 0.05; G1.set(Creature.ground(p.x - q, p.z, e) - Creature.ground(p.x + q, p.z, e), q * 2, Creature.ground(p.x, p.z - q, e) - Creature.ground(p.x, p.z + q, e)).normalize(); this.normal.lerp(this.grounded ? G1 : UP, 1 - Math.exp(-9 * dt)).normalize();
    this.phase += dt * m.beat * Math.min(1.4, this.speed * 1.35); const inv = 1 / Math.max(this.speed, 0.05), lx = (this.vel.x * k - this.vel.z * s) * inv, lz = (-this.vel.x * s - this.vel.z * k) * inv; this.skin.dir.x = damp(this.skin.dir.x, lx, 10, dt); this.skin.dir.y = damp(this.skin.dir.y, lz, 10, dt);
  }
  hop() { if (this.grounded) { this.grounded = false; this.vy = 0.95; return true; } return false; }

  /** Autonomy: circle an anchor, explore, breathe, and now and then leap for no reason at all. */
  private ai: Ctl = { x: 0, y: 0, boost: false };
  private instinct(dt: number, e: Env): Ctl {
    const a = this.ai, p = this.pos; this.whim -= dt; if (this.whim < 0) { this.whim = 1.5 + e.rnd() * 3.5; this.wx = (e.rnd() - 0.5) * 0.5; this.wy = (e.rnd() - 0.5) * 0.24; }
    if (this.follow) { const f = this.follow.pos, k = 1 - Math.exp(-0.9 * dt); this.anchor.x += (f.x - this.anchor.x) * k; this.anchor.z += (f.z - this.anchor.z) * k; const low = this.follow.form === 'crab'; this.depth = clamp(f.y + (low ? 3.0 : this.form === 'whale' ? 1 : 1.4), -40, -2.0); if (this.form === 'crab') this.follow = null; }
    if (this.form === 'crab') { const d = Math.hypot(this.anchor.x - p.x, this.anchor.z - p.z), stop = Math.sin(e.t * 0.5 + this.id * 2.1) > 0.25; if (stop) { a.x = a.y = 0; return a; } a.x = this.wx > 0 ? 0.8 : -0.8; a.y = this.wy * 3; if (d > this.orbit) { const s = Math.sin(this.yaw), k = Math.cos(this.yaw), vx = (this.anchor.x - p.x) / d, vz = (this.anchor.z - p.z) / d; a.x = vx * k - vz * s; a.y = -vx * s - vz * k; } a.boost = false; return a; }
    const dir = this.id % 2 ? 1 : -1, an = Math.atan2(p.z - this.anchor.z, p.x - this.anchor.x) + dir * 0.75, tx = this.anchor.x + Math.cos(an) * this.orbit, tz = this.anchor.z + Math.sin(an) * this.orbit; let ty = this.depth + Math.sin(e.t * 0.23 + this.id) * this.orbit * 0.12;
    if (this.m.leap && this.form === 'dolphin') { this.leapT -= dt; if (this.leapT < 0) ty = 3; if (this.leapT < -2.6 || this.air) this.leapT = 13 + e.rnd() * 16; a.boost = this.leapT < 0; } 
    const want = Math.atan2(-(tx - p.x), -(tz - p.z)), dy = wrapPi(want - this.yaw), wp = clamp((ty - p.y) / (this.orbit * 0.7 + 1), -0.8, 0.85); a.x = clamp(-dy * 1.5, -1, 1) + this.wx * 0.3; a.y = this.leapT < 0 && this.form === 'dolphin' ? 1 : clamp((wp - this.pitch) * 2.2 + this.wy, -1, 1); if (this.leapT < 0 && this.pitch > 0.95) a.y = 0; return a;
  }
  /** One breath of trailing bubbles when due. */
  exhale(dt: number, rate: number) { this.breath += dt * rate; if (this.breath < 1) return false; this.breath -= 1; return true; }

  pose(dt: number) {
    const m = this.skin.mesh, s = this.skin; m.position.copy(this.pos); const still = this.form === 'crab';
    if (still) { QU.setFromUnitVectors(UP, this.normal); m.quaternion.copy(QU).multiply(QY.setFromAxisAngle(UP, this.yaw + this.act * 0)); s.swim.set(this.phase, 0, 0, 0); s.act.set(this.act, this.snapK, this.glow, damp(s.act.w, this.grounded ? Math.min(1, this.speed * 2.6) : 0.5, 12, dt)); }
    else { m.rotation.set(this.pitch, this.yaw, this.roll + this.barrel - this.spin); const k = clamp((this.speed - this.m.cruise) / (this.m.boost - this.m.cruise), 0, 1.3); s.swim.set(this.phase, this.m.amp * (this.air ? 0.5 : 0.8 + 0.75 * k), damp(s.swim.z, this.turnV / this.m.turn, 4, dt), this.roll); s.act.set(this.act, 0, this.glow, 0); }
  }
}
