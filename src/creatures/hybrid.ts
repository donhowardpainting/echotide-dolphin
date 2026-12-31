import { walk } from '../animals/Locomotion';
import { alight } from '../animals/Solidity';
import { CUSTOM } from '../core/forms';
import { boostOf, type Ctl } from '../core/Input';
import { damp } from '../core/math';
import type { Creature, Env } from './Creature';
import { flyBird } from './Flight';

/** Seconds after setting foot down before it will leave again, and after leaving before it will come down. */ const PAUSE = 0.6;
/** Leave the ground on wings: a kick, a few hard beats, and away. */
export function takeWing(b: Creature, e: Env) { if (!b.flyer || !b.ashore) return false; b.ashore = false; b.landT = PAUSE * 2; b.pos.y += 0.25; b.pitch = 0.5; b.pitV = 0; b.pull = 0.6; b.dash = Math.max(b.dash, 0.7); b.speed = Math.max(b.speed, b.m.cruise * 0.7); b.forward(b.vel).multiplyScalar(b.speed); if (b.player) e.moment(b, 'launch', 1); return true; }
/** Something from the Lab with wings: in the air, in the water, or, if it was given legs, on the ground. */
export function winged(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  const p = b.pos; if (b.ashore) {
    b.landT = Math.max(0, b.landT - dt); b.held = 0; b.beat = damp(b.beat, 0, 6, dt); b.tuck = damp(b.tuck, 0.9, 5, dt); const wet = e.ground(p.x, p.z, p.y) < e.surf(p.x, p.z) - 0.35 * b.scale; walk(b, dt, c, e, mine);
    if (wet || (b.landT <= 0 && (mine ? (c.lift ?? 0) > 0.3 || (boostOf(c) > 0.5 && b.speed > b.m.boost * 0.2 && c.y > 0.3) : b.mind.urge || Math.sin(e.t * 0.11 + b.id) > 0.2))) takeWing(b, e); return;
  }
  flyBird(b, dt, c, e); if (b.sub) return; alight(b, dt, c, e, mine); if (!CUSTOM.walks || !mine || b.perched || b.landT > 0 || boostOf(c) > 0.5) return;
  const g = e.ground(p.x, p.z, p.y), down = c.y < -0.2 || (c.lift ?? 0) < -0.2 || (c.slow ?? 0) > 0.5 || (b.helm.on && b.helm.pitch < -0.15); if (!down || g < e.surf(p.x, p.z) - 0.1 || p.y - g > 1.1 + 0.36 * b.scale) return;
  b.ashore = true; b.grounded = false; b.vy = -0.5; b.landT = PAUSE; b.pitch = b.pitV = b.turnV = 0; b.speed *= 0.3; b.vel.multiplyScalar(0.3); e.moment(b, 'settle', 1);
}
