import { Vector3 } from 'three';
import type { Ctl } from '../core/Input';
import { clamp, damp, wrapPi } from '../core/math';
import { afar, LEE, REEF_R } from '../worlds/Terrain';
import type { Creature, Env, Wish } from './Creature';

/** Height of the head above the floor when the arms are spread flat. */
export const REST = 0.2;
const N = new Vector3(), UP = new Vector3(0, 1, 0), Q = 0.22;

/** Whether the arms should hold the ground this step. They let go to jet, to dash and to climb, and take hold again on touching down. */
export function grips(c: Creature, dt: number, w: Wish, boost: boolean, e: Env) {
  const up = w.pitch > 0.3 && w.go > 0.2, away = up || c.burst.active || (boost && w.go > 0.1); c.loose += dt;
  if (c.gripping) { if (away) { c.gripping = false; c.loose = 0; c.pitch = 0.3; c.vel.y = Math.max(c.vel.y, 1.1); } }
  else if (!away && c.loose > 0.45 && c.pos.y - e.ground(c.pos.x, c.pos.z, c.pos.y) - REST < (c.player ? 0.32 : 0.22)) { c.gripping = true; c.pitch = 0; c.pitV = 0; }
  return c.gripping;
}

/** Walking on eight arms: any direction, over anything, at the pace the slope allows. */
export function creep(c: Creature, dt: number, w: Wish, boost: number, e: Env) {
  const p = c.pos, v = c.vel, m = c.m, pace = 1.25 * w.go * (1 + 0.5 * boost); c.steer(dt, w.yaw, w.go > 0.05 ? 1 : 0, 3.4, 5);
  const steep = 1 - c.normal.y, k = 1 - Math.exp(-7 * dt), s = pace / (1 + steep * 1.6), dx = -Math.sin(w.yaw) * s, dz = -Math.cos(w.yaw) * s; v.x += (dx - v.x) * k; v.z += (dz - v.z) * k; v.y = 0;
  const feet = p.y - REST + 0.35; const ok = (x: number, z: number) => { const h = e.ground(x, z, feet); return h < -0.7 && afar(x, z) < REEF_R + (c.player ? LEE : 0); }, nx = p.x + v.x * dt, nz = p.z + v.z * dt;
  if (ok(nx, nz)) { p.x = nx; p.z = nz; } else if (ok(nx, p.z)) { p.x = nx; v.z = 0; } else if (ok(p.x, nz)) { p.z = nz; v.x = 0; } else v.set(0, 0, 0);
  const g = e.ground(p.x, p.z, feet); p.y = damp(p.y, g + REST, p.y < g ? 20 : 8, dt); c.speed = Math.hypot(v.x, v.z); c.pitch = damp(c.pitch, 0, 6, dt); c.roll = damp(c.roll, 0, 6, dt);
  N.set(e.ground(p.x - Q, p.z, feet) - e.ground(p.x + Q, p.z, feet), Q * 2, e.ground(p.x, p.z - Q, feet) - e.ground(p.x, p.z + Q, feet)).normalize(); if (N.y < 0.5) N.lerp(UP, 0.5).normalize(); c.normal.lerp(N, 1 - Math.exp(-6 * dt)).normalize();
  c.pulse = damp(c.pulse, 0.25 + 0.2 * Math.sin(e.t * 1.7 + c.id), 5, dt); c.phase += dt * (0.5 + c.speed * 5.2 / Math.max(0.6, m.size));
}

/** Potter about home, rest a while, and now and then jet to a new spot. */
export function octopusInstinct(c: Creature, e: Env, a: Ctl): Ctl {
  const p = c.pos, far = Math.hypot(c.anchor.x - p.x, c.anchor.z - p.z), home = Math.atan2(p.x - c.anchor.x, p.z - c.anchor.z), beat = Math.sin(e.t * 0.31 + c.id * 2.3); a.boost = false; a.lift = 0;
  if (far > c.orbit) { a.x = clamp(-wrapPi(home - c.yaw) * 1.5, -1, 1); a.y = c.gripping ? 0.8 : clamp(-c.pitch * 2, -1, 1); a.boost = far > c.orbit + 4; return a; }
  if (beat > 0.96) { a.x = 0.1; a.y = 0.5; a.boost = true; return a; } if (beat < -0.1) { a.x = a.y = 0; return a; }
  a.x = Math.sin(e.t * 0.53 + c.id) * 0.6; a.y = c.gripping ? 0.55 : -0.25; return a;
}
