import { CUSTOM, FORMS, type WorldId } from '../core/forms';
import { nameFor, profile, SENSES, SPECIMEN, type Genome, type Profile } from '../core/genome';
import { clamp } from '../core/math';
import { MOTION, RIGS } from './Creature';
import { DASHES } from './Dash';

const MOVE = { swimmer: 'swim', quadruped: 'prowl', flyer: 'fly', biped: 'stride' } as const;
/** Rewrite every table that describes the `custom` form, so the next body made of it is this design. */
export function equip(g: Genome, world: WorldId): Profile {
  const p = profile(g), s = g.size, fly = g.plan === 'flyer', swims = g.plan === 'swimmer', unit = p.metres / s, v = p.stats.speed / 60, a = p.stats.agility / 60, wet = swims || fly ? 1 : 0.66, hyper = g.ability === 'dash' ? 1.25 : 1; SPECIMEN.genome = { ...g, coat: [...g.coat] };
  Object.assign(CUSTOM, { flies: fly, predator: p.predator, threat: p.threat });
  Object.assign(MOTION.custom, { size: unit, cruise: (fly ? 9 : 4.8 * wet) * v, boost: (fly ? 17 : 13 * wet) * v, accel: 2.8 * a, turn: (fly ? 1.5 : 1.8) * a, pitch: 1.4 * a, bank: 0.9, beat: fly ? 5 / s : 1, amp: 0.1, radius: 0.15 * unit, leap: swims ? 9.5 : 0, flip: 0.6 + 0.25 * s, clear: 0.3 * unit, mass: clamp((s - 0.8) * 0.4, 0, 0.6) });
  const back = unit * { swimmer: 1.45, quadruped: 1.75, flyer: 1.05, biped: 1.55 }[g.plan] + 0.6; Object.assign(RIGS.custom, { back, up: back * 0.27, tilt: -0.1, fov: 62, follow: 3, near: 0.06, cine: 0.62 });
  Object.assign(DASHES.custom, { burst: (fly ? 24 : 18 * wet) * v * hyper, time: 0.4 * hyper, cool: 1.5 / hyper });
  Object.assign(FORMS.custom, { name: g.name.trim() || nameFor(g), metres: p.metres, scale: `${p.metres} m${fly ? ' wingspan' : ''}`, world, ability: SENSES.find((c) => c.id === g.ability)!.action, move: MOVE[g.plan], rung: p.metres > 5 ? 'whale' : 'dolphin' }); return p;
}
