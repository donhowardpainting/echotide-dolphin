import { Vector3 } from 'three';
import { isInsect } from '../core/forms';
import { STEEP } from '../core/Helm';
import { boostOf, type Ctl } from '../core/Input';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math';
import { afar, LEE, range, REEF_C, REEF_R, TIDE } from '../worlds/Terrain';
import type { Creature, Env } from './Creature';
import { FEEL } from './Feel';
import { roost } from '../animals/Solidity';

const D = new Vector3(), HUB = { x: 0, z: 0 }, SKY_R = 175;
/** Steering shared by everything with wings: smoothed turn and pitch rates, and a wind that leans you home. */
function steer(c: Creature, dt: number, ctl: Ctl, boost: number, level: number) {
  const m = c.m, p = c.pos; let x = ctl.x, y = ctl.y; if (ctl.direct && c.helm.take(ctl.aim, c.yaw, c.pitch, Math.hypot(x, y) > 0.05)) { x = clamp(wrapPi(c.helm.yaw - c.yaw) * -4 / m.turn, -1, 1); y = clamp(((c.helm.pitch - c.pitch) * 5) / m.pitch, -1, 1); } /* the player goes by the same edges as a swimmer, and is let through them; the smallest wings cannot make the crossing, so a breeze brings them round */ const mine = c.player, dx = p.x - (mine ? REEF_C.x : REEF_C.x - 60), dz = p.z - REEF_C.z, from = mine ? REEF_R : SKY_R, far = !mine ? Math.hypot(dx, dz) : TIDE.open ? 0 : afar(p.x, p.z) - (isInsect(c.form) ? 0 : LEE);
  if (c.player && c.roam !== null) x = clamp(wrapPi(c.roam - c.yaw) * -1.4, -1, 1); else if (far > from) x = lerp(x, clamp(wrapPi(Math.atan2(dx, dz) - c.yaw) * -1.4, -1, 1), smooth(from, from + 30, far));
  const K = FEEL[c.form], fast = clamp((c.speed - m.cruise) / (m.boost - m.cruise), 0, 1); c.turnV = damp(c.turnV, -x * m.turn * (1 + boost * 0.12) * (c.player ? lerp(1.08, K.hold, fast) : 1), 5, dt); c.yaw += c.turnV * dt;
  const against = y * c.pitch < 0 ? 1 + Math.min(1.2, Math.abs(c.pitch) * 1.8) : 1; // pushing over from a climb, or pulling out of a dive, bites harder
  c.pitV = damp(c.pitV, y * m.pitch * against, 11, dt); c.pitch = clamp(c.pitch + c.pitV * dt, ctl.direct ? -STEEP : -1.2, ctl.direct ? STEEP : 1.0); if (Math.abs(y) < 0.05) c.pitch = damp(c.pitch, level, 1.3, dt);
  c.roll = damp(c.roll, clamp(c.turnV / m.turn, -1, 1) * m.bank * (c.player ? lerp(1, K.lean, fast) : 1), c.player ? K.roll : 4, dt);
}
/** Keep above water and ground, easing the nose up before contact rather than bouncing off it. */
function cushion(c: Creature, dt: number, e: Env, gap: number, look: number) {
  const p = c.pos, v = c.vel, S = e.solids(), ice = (x: number, z: number, y: number) => (S.paved ? -1e9 : Math.max(S.deck(x, z, y), S.shelf?.(x, z) ?? -1e9)), floor = (x: number, z: number, y: number) => Math.max(e.ground(x, z), e.surf(x, z), ice(x, z, y)) + gap, here = floor(p.x, p.z, p.y + 0.6), ahead = floor(p.x + v.x * look, p.z + v.z * look, 1e9), soft = Math.max(here, ahead);
  const room = p.y - soft; if (room < gap * 3 && c.pitch < 0.5) { const k = 1 - smooth(0, gap * 3, room); c.pitch = damp(c.pitch, ahead > p.y ? 0.85 : 0.12, 7 * k, dt); }
  if (p.y < here) { /* over a cliff's edge the ground leaps up; the bird climbs to it */ p.y = Math.min(Math.max(damp(p.y, here, 16, dt), here - gap * 0.7), p.y + (8 + 2 * c.speed) * dt); if (v.y < 0) v.y = 0; } return room;
}

/** Warm air under the wings, and the fold and fall. Only the player is lifted, so the wild flocks keep to their own heights. @returns extra speed from a stoop, 0..1. */
function ride(c: Creature, dt: number, e: Env, light: number) {
  if (!c.player) return 0; const up = e.lift(c.pos) * light; c.pull = Math.max(0, c.pull - dt); c.stoop = damp(c.stoop, c.pull > 0 ? 0 : smooth(0.52, 0.95, -c.pitch) * smooth(0.6, 1, c.speed / c.m.cruise), 5, dt);
  c.soar = damp(c.soar, smooth(0.25, 1.4, up / light) * (1 - c.stoop), 2.4, dt); c.pos.y += up * (1 - c.stoop) * dt; if (c.pull > 0) c.pitch = damp(c.pitch, 0.72, 5, dt);
  if (c.soar > 0.5 !== c.soared) { if (!c.soared) { c.soared = true; e.moment(c, 'soar', 1); } else if (c.soar < 0.25) c.soared = false; } if (c.stoop > 0.6 !== c.stooped) { if (!c.stooped) { c.stooped = true; e.moment(c, 'dive', 1); } else if (c.stoop < 0.3) c.stooped = false; } return c.stoop;
}
/** Out of a stoop and into the water by a wing's breadth: a splash, whatever was there, and all that speed turned back into height. */
function plunge(c: Creature, e: Env, gap: number, kick: number) {
  const p = c.pos, sea = e.surf(p.x, p.z); if (!c.player || c.stoop < 0.45 || p.y - sea > gap || c.vel.y > -c.m.cruise * 0.5 || e.ground(p.x, p.z) > sea - 0.3) return; const hit = c.speed;
  c.stoop = 0; c.pull = 0.85; c.pitch = 0.4; c.pitV = 0; c.dash = Math.max(c.dash, kick); p.y = Math.max(p.y, sea + gap * 0.3); c.forward(D).multiplyScalar(hit * 0.85); c.vel.lerp(D, 0.8); e.splash(c, Math.min(14, hit * 0.5), false); e.moment(c, 'plunge', hit / c.m.boost);
}

/** Dive to gather speed, flare to spend it on height, and flap when neither is enough. */
export function flyBird(c: Creature, dt: number, ctl: Ctl, e: Env) {
  const m = c.m, p = c.pos, boost = boostOf(ctl); c.boostK = damp(c.boostK, boost, 4, dt); steer(c, dt, ctl, boost, 0.03);
  if (p.y > 58) c.pitch = damp(c.pitch, Math.min(c.pitch, -0.05), 2 * smooth(58, 74, p.y), dt);
  const fold = ride(c, dt, e, 1), sink = -Math.sin(c.pitch), top = Math.max(5.5, lerp(m.cruise, m.boost, boost) * (1 - 0.5 * (ctl.slow ?? 0)) + sink * (sink > 0 ? 15 : 4) + c.dash * 11 + fold * 7); c.speed = damp(c.speed, top, c.speed > top ? 0.55 : m.accel, dt);
  c.forward(D).multiplyScalar(c.speed); c.vel.lerp(D, 1 - Math.exp(-5.5 * dt)); p.addScaledVector(c.vel, dt); plunge(c, e, 1.6, 1.15); cushion(c, dt, e, 0.5, 0.75);
  // Glide by default; the wings only work when they are needed.
  const lazy = Math.sin(e.t * 0.55 + c.id * 1.9) > 0.35 ? 0.42 : 0.045, climb = smooth(0.12, 0.5, c.pitch), tuck = smooth(0.42, 0.95, -c.pitch);
  c.beat = damp(c.beat, Math.max(boost * 0.78, c.dash, climb * 0.62 * (1 - 0.8 * c.soar), lazy * (1 - c.soar)) * (1 - tuck), 5, dt); c.tuck = damp(c.tuck, Math.max(tuck, fold), 5, dt); c.phase += dt * (m.beat + 7 * Math.max(boost * 0.6, c.dash, climb * 0.5));
}

export function flyInsect(c: Creature, dt: number, ctl: Ctl, e: Env) {
  const m = c.m, p = c.pos, boost = boostOf(ctl); c.boostK = damp(c.boostK, boost, 6, dt); c.tuck = damp(c.tuck, c.sit > 0 ? 1 : 0, 6, dt);
  if (c.sit > 0) { c.sit -= dt; c.speed = damp(c.speed, 0, 9, dt); c.vel.multiplyScalar(Math.exp(-9 * dt)); if (c.perch) p.lerp(c.perch, 1 - Math.exp(-7 * dt)); c.pitch = damp(c.pitch, 0.12, 5, dt); c.roll = damp(c.roll, 0, 5, dt); c.beat = damp(c.beat, 0.04, 6, dt); c.phase += dt * 3; return; }
  steer(c, dt, ctl, boost, 0.02); const fold = ride(c, dt, e, 0.2), top = lerp(m.cruise, m.boost, boost) * (1 - 0.7 * (ctl.slow ?? 0)) + c.dash * m.boost * 1.2 + fold * m.boost * 0.7; c.speed = damp(c.speed, top, c.speed > top ? (c.player ? FEEL[c.form].drag : 1.6) : m.accel, dt);
  c.forward(D).multiplyScalar(c.speed); c.vel.lerp(D, 1 - Math.exp(-9 * dt)); p.addScaledVector(c.vel, dt);
  if (c.form === 'butterfly') { p.y += Math.sin(c.phase) * 0.16 * dt; p.x += Math.sin(c.phase * 0.31 + c.id) * 0.10 * dt; } plunge(c, e, 0.2, 0.7); cushion(c, dt, e, 0.07, 0.25);
  c.beat = damp(c.beat, (c.form === 'butterfly' ? 0.92 : 0.5) * (1 - 0.75 * Math.max(c.soar, fold)), 6, dt); c.phase += dt * m.beat * (1 - 0.6 * c.soar) * (1 + 0.35 * boost + c.dash * 0.5);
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
  const ice = roost(c, e); if (ice) { D.set(ice.x, ice.peak + 0.9, ice.z); a.slow = Math.hypot(c.pos.x - ice.x, c.pos.z - ice.z) < 26 ? 1 : 0; return aim(c, a, D, 2.4); } a.slow = 0;
  if (c.follow) { c.anchor.lerp(c.follow.pos, 1 - Math.exp(-0.6 * dt)); }
  c.leapT -= dt; if (c.leapT < -4) c.leapT = 12 + e.rnd() * 14; const swoop = c.leapT < 0, dir = c.id % 2 ? 1 : -1, { x: hx, z: hz } = TIDE.abroad ? range(c.anchor, c.orbit, HUB) : c.anchor, an = Math.atan2(p.z - hz, p.x - hx) + dir * 0.7; D.set(hx + Math.cos(an) * c.orbit, 0, hz + Math.sin(an) * c.orbit);
  const low = Math.max(e.ground(D.x, D.z), 0); D.y = swoop ? low + 1.6 : Math.max(c.depth + 3 * Math.sin(e.t * 0.2 + c.id * 2), low + 5); return aim(c, a, D, 1.5);
}
/** Steer a winged body toward a point; the ecosystem uses it for hunting dives. */
export function flyTo(c: Creature, a: Ctl, q: Vector3, gain: number) { return aim(c, a, q, gain); }
function aim(c: Creature, a: Ctl, q: Vector3, gain: number) {
  const p = c.pos, flat = Math.hypot(q.x - p.x, q.z - p.z); a.x = clamp(wrapPi(Math.atan2(p.x - q.x, p.z - q.z) - c.yaw) * -gain, -1, 1); a.y = clamp((Math.atan2(q.y - p.y, flat + 0.05) - c.pitch) * 2, -1, 1); return a;
}
