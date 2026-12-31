import { FEET, GAIT } from '../animals/Locomotion';
import { CUSTOM, FORMS, type WorldId } from '../core/forms';
import { profile, SENSES, SPECIMEN, type Genome, type Profile } from '../core/genome';
import { clamp } from '../core/math';
import { titleOf } from '../core/treeOfLife';
import { stanceOf } from '../eras/chimera';
import { ROWS } from '../progression/stats';
import { MOTION, RIGS } from './Creature';
import { DASHES } from './Dash';

const MOVE = { swimmer: 'swim', quadruped: 'prowl', flyer: 'fly', biped: 'stride' } as const;
/** Everything it can do, in the order it is best at it. */
const moveOf = (g: Genome, p: Profile) => { const own = MOVE[g.plan], more = p.modes.filter((m) => (m === 'fly' || m === 'swim' || m === 'glide') && m !== own && !(m === 'glide' && p.modes.includes('fly'))); return g.plan === 'swimmer' && p.modes.includes('walk') ? [own, ...more, 'walk'].join(', ') : [own, ...more.slice(0, 2)].join(', '); };
/** Rewrite every table that describes the `custom` form, so the next body made of it is this design. */
export function equip(g: Genome, world: WorldId): Profile {
  const p = profile(g), s = g.size, can = (m: (typeof p.modes)[number]) => p.modes.includes(m), fly = can('fly'), swims = g.plan === 'swimmer', walks = can('walk'), unit = p.metres / s, v = p.stats.speed / 60, a = p.stats.agility / 60, oars = g.parts.includes('flippers') || g.parts.includes('fins'), wet = swims || fly ? 1 : oars ? 0.8 : 0.66, hyper = g.ability === 'dash' ? 1.25 : 1; SPECIMEN.genome = structuredClone(g);
  const clear = (walks && !fly ? 0.2 : 0.3) * unit, radius = 0.15 * unit, wade = clear + radius * 0.9 + 0.18, stand = stanceOf(g); Object.assign(CUSTOM, { flies: fly, predator: p.predator, threat: p.threat, swims: can('swim'), walks, glides: can('glide'), camo: g.parts.includes('chroma'), water: p.water, land: p.land, guard: p.guard, harm: p.harm, effort: p.effort, hunger: +clamp(0.6 + p.stats.energy / 125, 0.7, 1.4).toFixed(2), stroke: can('swim') ? [4.2 * v, 9.5 * v] : [3.4, 5.6] });
  Object.assign(MOTION.custom, { size: unit, cruise: (fly ? 9 : 4.8 * wet) * v, boost: (fly ? 17 : 13 * wet) * v, accel: 2.8 * a, turn: (fly ? 1.5 : 1.8) * a, pitch: 1.4 * a, bank: 0.9, beat: fly ? 5 / s : 1, amp: 0.1, radius, leap: swims && !fly ? 9.5 : 0, flip: 0.6 + 0.25 * s, clear, mass: clamp((s - 0.8) * 0.4, 0, 0.6) });
  if (walks && !fly) GAIT.custom = 'both'; else delete GAIT.custom; FEET.custom = { h: stand, deep: fly ? -0.3 * s : -(wade * 1.3 + 0.6) * s, wade, step: 0.35 + 0.2 * s, stride: (Math.PI * 2) / (stand * 3.2), pace: fly ? 0.34 : swims ? 0.4 : 0.85 };
  const back = unit * { swimmer: 1.45, quadruped: 1.75, flyer: 1.05, biped: 1.55 }[g.plan] + 0.6; Object.assign(RIGS.custom, { back, up: back * 0.27, tilt: -0.1, fov: 62, follow: 3, near: 0.06, cine: 0.62 });
  Object.assign(DASHES.custom, { burst: (fly ? 24 : 18 * wet) * v * hyper, time: 0.4 * hyper, cool: 1.5 / hyper });
  /* what training makes better is whatever it was built around */ const edge = g.parts.includes('chroma') ? (['hide', 'Living Camouflage', 'Hiding fools hunters more often'] as const) : g.parts.includes('shell') || g.coat.includes('armor') ? (['armor', 'Built Tough', 'Strikes hurt less'] as const) : (['bite', 'Lab Made', 'Counter-strikes and bites hit harder'] as const); Object.assign(ROWS.custom, { ...p.combat, power: p.power, signature: { edge: edge[0], name: edge[1], does: edge[2] } });
  Object.assign(FORMS.custom, { name: titleOf(g), metres: p.metres, scale: `${p.metres} m${g.plan === 'flyer' ? ' wingspan' : ''}`, world, ability: SENSES.find((c) => c.id === g.ability)!.action, move: moveOf(g, p), rung: p.metres > 5 ? 'whale' : 'dolphin' }); return p;
}
