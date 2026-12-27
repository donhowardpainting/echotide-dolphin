import { Vector3 } from 'three';
import { isInsect } from '../core/forms';
import type { Ctl } from '../core/Input';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math';
import { REEF_C } from '../worlds/Terrain';
import type { Creature, Env } from './Creature';

const D = new Vector3(), SKY_R = 175;
/** Steering shared by everything with wings: smoothed turn and pitch rates, and a wind that leans you home. */
function steer(c: Creature, dt: number, ctl: Ctl, boost: number, level: number) {
  const m = c.m, p = c.pos; let x = ctl.x; const dx = p.x - (REEF_C.x - 60), dz = p.z - REEF_C.z, far = Math.hypot(dx, dz);
  if (far > SKY_R) x = lerp(x, clamp(wrapPi(Math.atan2(dx, dz) - c.yaw) * -1.4, -1, 1), smooth(SKY_R, SKY_R + 30, far));
  c.turnV = damp(c.turnV, -x * m.turn * (1 + boost * 0.12), 5, dt); c.yaw += c.turnV * dt;
  const against = ctl.y * c.pitch < 0 ? 1 + Math.min(1.2, Math.abs(c.pitch) * 1.8) : 1; // pushing over from a climb, or pulling out of a dive, bites harder
  c.pitV = damp(c.pitV, ctl.y * m.pitch * against, 11, dt); c.pitch = clamp(c.pitch + c.pitV * dt, -1.2, 1.0); if (Math.abs(ctl.y) < 0.05) c.pitch = damp(c.pitch, level, 1.3, dt);
  c.roll = damp(c.roll, clamp(c.turnV / m.turn, -1, 1) * m.bank, 4, dt);
}
/** Keep above water and ground, easing the nose up before contact rather than bouncing off it. */
function cushion(c: Creature, dt: number, e: Env, gap: number, look: number) {
  const p = c.pos, v = c.vel, floor = (x: number, z: number) => Math.max(e.ground(x, z), e.surf(x, z)) + gap, here = floor(p.x, p.z), ahead = floor(p.x + v.x * look, p.z + v.z * look), soft = Math.max(here, ahead);
  const room = p.y - soft; if (room < gap * 3 && c.pitch < 0.5) { const k = 1 - smooth(0, gap * 3, room); c.pitch = damp(c.pitch, ahead > p.y ? 0.85 : 0.12, 7 * k, dt); }
  if (p.y < here) { p.y = Math.max(damp(p.y, here, 16, dt), here - gap * 0.7); if (v.y < 0) v.y = 0; } return room;
}

/** Dive to gather speed, flare to spend it on height, and flap when neither is enough. */
export function flyBird(c: Creature, dt: number, ctl: Ctl, e: Env) {
  const m = c.m, p = c.pos, boost = ctl.boost ? 1 : 0; c.boostK = damp(c.boostK, boost, 4, dt); steer(c, dt, ctl, boost, 0.03);
  if (p.y > 58) c.pitch = damp(c.pitch, Math.min(c.pitch, -0.05), 2 * smooth(58, 74, p.y), dt);
  const sink = -Math.sin(c.pitch), top = Math.max(5.5, lerp(m.cruise, m.boost, boost) + sink * (sink > 0 ? 15 : 4) + c.dash * 11); c.speed = damp(c.speed, top, c.speed > top ? 0.55 : m.accel, dt);
  c.forward(D).multiplyScalar(c.speed); c.vel.lerp(D, 1 - Math.exp(-5.5 * dt)); p.addScaledVector(c.vel, dt); cushion(c, dt, e, 0.5, 0.75);
  // Glide by default; the wings only work when they are needed.
  const lazy = Math.sin(e.t * 0.55 + c.id * 1.9) > 0.35 ? 0.42 : 0.045, climb = smooth(0.12, 0.5, c.pitch), tuck = smooth(0.42, 0.95, -c.pitch);
  c.beat = damp(c.beat, Math.max(boost * 0.78, c.dash, climb * 0.62, lazy) * (1 - tuck), 5, dt); c.tuck = damp(c.tuck, tuck, 5, dt); c.phase += dt * (m.beat + 7 * Math.max(boost * 0.6, c.dash, climb * 0.5));
}

export function flyInsect(c: Creature, dt: number, ctl: Ctl, e: Env) {
  const m = c.m, p = c.pos, boost = ctl.boost ? 1 : 0; c.boostK = damp(c.boostK, boost, 6, dt); c.tuck = damp(c.tuck, c.sit > 0 ? 1 : 0, 6, dt);
  if (c.sit > 0) { c.sit -= dt; c.speed = damp(c.speed, 0, 9, dt); c.vel.multiplyScalar(Math.exp(-9 * dt)); if (c.perch) p.lerp(c.perch, 1 - Math.exp(-7 * dt)); c.pitch = damp(c.pitch, 0.12, 5, dt); c.roll = damp(c.roll, 0, 5, dt); c.beat = damp(c.beat, 0.04, 6, dt); c.phase += dt * 3; return; }
  steer(c, dt, ctl, boost, 0.02); const top = lerp(m.cruise, m.boost, boost) + c.dash * m.boost * 1.2; c.speed = damp(c.speed, top, c.speed > top ? 1.6 : m.accel, dt);
  c.forward(D).multiplyScalar(c.speed); c.vel.lerp(D, 1 - Math.exp(-9 * dt)); p.addScaledVector(c.vel, dt);
  if (c.form === 'butterfly') { p.y += Math.sin(c.phase) * 0.16 * dt; p.x += Math.sin(c.phase * 0.31 + c.id) * 0.10 * dt; } cushion(c, dt, e, 0.07, 0.25);
  c.beat = damp(c.beat, c.form === 'butterfly' ? 0.92 : 0.5, 6, dt); c.phase += dt * m.beat * (1 + 0.35 * boost + c.dash * 0.5);
}

/** What a winged thing does when nobody is being it. */
export function flyerInstinct(c: Creature, dt: number, e: Env, a: Ctl): Ctl {
  const p = c.pos; a.boost = false;
  if (isInsect(c.form)) {
    c.perchT -= dt; if (c.sit > 0) { a.x = a.y = 0; return a; }
    if (c.perchT < 0 && !c.perch) { let best = 1e9; for (let i = 0; i < 6 && e.perches().length; i++) { const q = e.perches()[Math.floor(e.rnd() * e.perches().length)], d = q.distanceTo(p); if (d < best) { best = d; c.perch = q; } } }
    if (c.perch && c.perchT < 0) { const d = c.perch.distanceTo(p); if (d < 0.16) { c.sit = 2.2 + e.rnd() * 4; c.perchT = c.sit + 4 + e.rnd() * 9; return a; } aim(c, a, c.perch, d < 0.6 ? 4 : 2); if (c.perchT < -14) { c.perch = null; c.perchT = 3; } return a; }
    if (c.perch && c.perchT > 0) c.perch = null; const an = e.t * (0.25 + 0.05 * (c.id % 3)) * (c.id % 2 ? 1 : -1) + c.id * 2.1; D.set(c.anchor.x + Math.cos(an) * c.orbit, 0, c.anchor.z + Math.sin(an * 1.3) * c.orbit); D.y = e.ground(D.x, D.z) + c.depth + 0.25 * Math.sin(e.t * 0.9 + c.id); return aim(c, a, D, 2);
  }
  if (c.follow) { c.anchor.lerp(c.follow.pos, 1 - Math.exp(-0.6 * dt)); }
  c.leapT -= dt; if (c.leapT < -4) c.leapT = 12 + e.rnd() * 14; const swoop = c.leapT < 0, dir = c.id % 2 ? 1 : -1, an = Math.atan2(p.z - c.anchor.z, p.x - c.anchor.x) + dir * 0.7; D.set(c.anchor.x + Math.cos(an) * c.orbit, 0, c.anchor.z + Math.sin(an) * c.orbit);
  const low = Math.max(e.ground(D.x, D.z), 0); D.y = swoop ? low + 1.6 : Math.max(c.depth + 3 * Math.sin(e.t * 0.2 + c.id * 2), low + 5); return aim(c, a, D, 1.5);
}
/** Steer a winged body toward a point; the ecosystem uses it for hunting dives. */
export function flyTo(c: Creature, a: Ctl, q: Vector3, gain: number) { return aim(c, a, q, gain); }
function aim(c: Creature, a: Ctl, q: Vector3, gain: number) {
  const p = c.pos, flat = Math.hypot(q.x - p.x, q.z - p.z); a.x = clamp(wrapPi(Math.atan2(p.x - q.x, p.z - q.z) - c.yaw) * -gain, -1, 1); a.y = clamp((Math.atan2(q.y - p.y, flat + 0.05) - c.pitch) * 2, -1, 1); return a;
}
