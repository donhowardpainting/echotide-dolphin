import { Vector3 } from 'three';
import { CUSTOM, isInsect } from '../core/forms';
import { boostOf, type Ctl } from '../core/Input';
import { clamp, damp, lerp } from '../core/math';
import { still } from '../core/motion';
import type { Creature, Env } from './Creature';
import { steer } from './Flight';

/** Seconds of air a bird takes down with it, how deep it is let go, and the slowest it comes back up, m/s. */
export const DIVE = { seconds: 8, deep: 6, rise: 2.6 };
/** Share of the escape meter filled each second: by holding still, by struggling with everything, and by a dash while it lasts. */
export const ESCAPE = { idle: 0.07, struggle: 0.17, dash: 0.5 };
/** Seconds after coming out before the water will have it again. */ const SHAKE = { bird: 0.9, insect: 1.5 };
const D = new Vector3();
/** What a bird would do, unless it was built in the Lab for longer and deeper than that. */
const lungs = (c: Creature) => (c.form === 'custom' ? { seconds: CUSTOM.water, deep: CUSTOM.swims ? 40 : DIVE.deep, rise: CUSTOM.swims ? Math.max(DIVE.rise, CUSTOM.stroke[0]) : DIVE.rise, swims: CUSTOM.swims } : { ...DIVE, swims: false });

/** Open water below and just ahead, deep enough to go into, with no ice or rock over it. */
function open(c: Creature, e: Env, need: number) {
  const p = c.pos, v = c.vel, S = e.solids(); for (const k of [0, 0.35]) { const x = p.x + v.x * k, z = p.z + v.z * k, y = e.surf(x, z); if (e.ground(x, z) > y - need || (!S.paved && Math.max(S.deck(x, z, 1e9), S.shelf?.(x, z) ?? -1e9) > y - need)) return false; } return true;
}
/** Is this one on its way in? A committed dive goes through the surface; anything shallower is still held off it. An insect knocked silly just above the water falls. */
export function dips(c: Creature, dt: number, ctl: Ctl, e: Env) {
  c.shakeT = Math.max(0, c.shakeT - dt); if (c.shakeT > 0) return false; const p = c.pos, bug = isInsect(c.form), up = p.y - e.surf(p.x, p.z); if (up > (bug ? 1 : 12)) return false;
  const fell = bug && c.player && c.stun > 0 && up < 0.3, pulling = ctl.y > 0.1 || (c.helm.on && c.helm.pitch > -0.2), wants = c.player ? c.pitch < -0.42 && !pulling : !bug && c.leapT < 0 && !c.mind.urge && !c.follow && !c.yours && c.pitch < -0.12;
  if (!(fell || wants) || !open(c, e, bug ? 0.5 : c.player ? 1.4 : 4)) return false; if (fell) p.y -= 1.5 * dt; if (p.y < e.surf(p.x, p.z) - (bug ? 0.02 : 0.1)) enter(c, e, bug); return true;
}
function enter(c: Creature, e: Env, bug: boolean) {
  const hit = c.speed; c.sub = true; c.subT = c.escape = c.stoop = c.soar = c.pull = 0; c.o2 = 1; c.rising = false; c.perch = null; c.sit = 0; e.splash(c, bug ? 2 : clamp(hit * 0.5, 4, 14), false); if (c.player) e.moment(c, 'plunge', hit / c.m.boost);
}
function leave(c: Creature, e: Env, bug: boolean) {
  const p = c.pos, spent = 1 - c.o2; c.sub = c.rising = false; c.o2 = 1; c.escape = 0; c.shakeT = bug ? SHAKE.insect : SHAKE.bird; c.pull = bug ? 0.9 : 0.7; c.pitch = Math.max(c.pitch, bug ? 0.6 : 0.4); c.pitV = 0; c.dash = Math.max(c.dash, 0.8); c.speed = Math.max(c.speed, bug ? c.m.boost * 0.7 : c.m.cruise * 0.8);
  p.y = Math.max(p.y, e.surf(p.x, p.z) + (bug ? 0.05 : 0.1)); c.forward(c.vel).multiplyScalar(c.speed); if (!c.player) c.leapT = 12 + e.rnd() * 14; e.splash(c, bug ? 2 : 6, true); if (c.player) e.moment(c, bug ? 'free' : 'air', spent);
}

/** Wings half shut and rowing. The water is always pushing it back up, and it turns for the light while there is still air enough to get there. */
export function swimBird(c: Creature, dt: number, ctl: Ctl, e: Env) {
  const L = lungs(c), slow = c.form === 'custom' ? CUSTOM.stroke : [3.4, 5.6], p = c.pos, deep = e.surf(p.x, p.z) - p.y; c.subT += dt; const boost = c.rising ? 0 : boostOf(ctl); c.boostK = damp(c.boostK, boost, 4, dt); c.o2 = Math.max(0, c.o2 - (dt / L.seconds) * (1 + 0.4 * c.boostK));
  if (!c.rising && c.o2 < (c.player ? 0.16 + Math.max(0, deep) / L.rise / L.seconds : L.swims ? 0.3 : 0.6)) { c.rising = true; if (c.player) e.moment(c, 'low-breath', 1); }
  const y = c.rising ? 1 : deep > L.deep ? Math.max(ctl.y, Math.min(1, deep - L.deep)) : ctl.y; steer(c, dt, c.rising || deep > L.deep ? { ...ctl, x: ctl.x * 0.6, y, aim: undefined } : ctl, boost, 0.25); if (c.rising) c.pitch = damp(c.pitch, 0.95, 5, dt);
  const top = lerp(slow[0], slow[1], boost) + c.dash * 2.5; c.speed = Math.min(damp(c.speed, top, c.speed > top ? 2.6 : 3, dt), 8 + 12 * Math.exp(-3 * c.subT));
  c.forward(D).multiplyScalar(c.speed); D.y += (L.swims ? 0 : 0.5 + 0.2 * Math.max(0, deep)) + (c.rising ? 0.9 : 0); c.vel.lerp(D, 1 - Math.exp(-4.5 * dt)); p.addScaledVector(c.vel, dt);
  const floor = e.ground(p.x, p.z) + 0.35; if (p.y < floor) { p.y = Math.min(damp(p.y, floor, 14, dt), p.y + 10 * dt); if (c.vel.y < 0) c.vel.y = 0; if (c.pitch < 0.3) c.pitch = damp(c.pitch, 0.35, 6, dt); }
  c.beat = damp(c.beat, 0.3 + 0.35 * boost + 0.2 * Number(c.rising), 5, dt); c.tuck = damp(c.tuck, 0.55, 5, dt); c.phase += dt * (3 + 0.6 * c.speed);
  let up = p.y - e.surf(p.x, p.z); if (L.swims && up > -0.3 && !c.rising && c.player && c.pitch < 0.3 && boost < 0.5) { /* a swimmer can stay in, and breathe where it is */ c.o2 = 1; if (up > -0.12) { p.y -= up + 0.12; up = -0.12; c.vel.y = Math.min(0, c.vel.y); c.pitch = Math.min(c.pitch, 0.05); } return; }
  if ((c.subT > 0.3 && up > -0.05 && c.vel.y > 0) || up > 0.3) leave(c, e, false);
}

/** Wet wings: it hangs under the surface and fights its way up to it. The harder it struggles the sooner it is out, and the easier it is to see. */
export function swimInsect(c: Creature, dt: number, ctl: Ctl, e: Env) {
  const p = c.pos, v = c.vel, surf = e.surf(p.x, p.z), aim = ctl.aim ? Math.min(1, Math.hypot(ctl.aim.x, ctl.aim.y) * 20) : 0, fight = c.player ? clamp(Math.hypot(ctl.x, ctl.y) + Math.abs(ctl.lift ?? 0) + boostOf(ctl) * 0.6 + aim, 0, 1) : 0.5, calm = still() ? 0.25 : 1; c.subT += dt; c.boostK = damp(c.boostK, 0, 6, dt);
  c.escape = Math.min(1, c.escape + dt * (ESCAPE.idle + ESCAPE.struggle * fight + (c.burst.active ? ESCAPE.dash : 0)));
  c.speed = damp(c.speed, c.m.boost * 0.65 * fight, 6, dt); c.turnV = damp(c.turnV, -ctl.x * 1.8, 5, dt); c.yaw += c.turnV * dt; c.pitch = damp(c.pitch, 0.2 + 0.45 * c.escape + 0.18 * calm * Math.sin(c.subT * 7), 5, dt); c.roll = damp(c.roll, (0.12 + 0.3 * fight) * calm * Math.sin(c.subT * 9 + c.id), 7, dt);
  const room = surf - e.ground(p.x, p.z), hang = Math.min(lerp(0.3, 0.06, c.escape), Math.max(0.03, room * 0.6)), k = 1 - Math.exp(-4 * dt); c.forward(D).multiplyScalar(0.16 * fight); v.x += (D.x - v.x) * k; v.z += (D.z - v.z) * k; v.y = Math.max(-1.2, v.y + ((surf - hang - p.y) * 5 - v.y) * k); p.addScaledVector(v, dt); p.y = Math.max(p.y, e.ground(p.x, p.z) + 0.04);
  c.tuck = damp(c.tuck, 0, 6, dt); c.beat = damp(c.beat, 0.25 + 0.5 * fight, 6, dt); c.phase += dt * lerp(5, 16, fight); if (c.escape >= 1 || p.y > surf + 0.2) leave(c, e, true);
}
