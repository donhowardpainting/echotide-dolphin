import type { FormId } from '../core/forms';
import { clamp } from '../core/math';

/** The five things a body is good or bad at. `power` is all of them in one number, and it is what a hunt is decided by. */
export type Stat = 'attack' | 'defense' | 'speed' | 'stealth' | 'health';
export const STATS: readonly [Stat, string][] = [['attack', 'Attack'], ['defense', 'Defense'], ['speed', 'Speed'], ['stealth', 'Stealth'], ['health', 'Health']];
/** What a signature does as it is trained: hits harder, shrugs off harm, gets away at speed, hides, or tires slowly. */
export type Edge = 'bite' | 'armor' | 'escape' | 'hide' | 'stamina';
export interface Species { power: number; attack: number; defense: number; speed: number; stealth: number; health: number; signature: { name: string; does: string; edge: Edge } }

export const TOP_LEVEL = 100;
/** Share of the base that every level adds. */ export const PER_LEVEL = 0.03;
export const cleanLevel = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.floor(v), 1, TOP_LEVEL) : 1);
/** The one formula everything is scaled by: a tuna (4) at level 100 is worth 16, and so is a shark (10) at level 20. */
export const effectivePower = (base: number, level: number) => base * (1 + PER_LEVEL * level);
/** How much stronger than at level 1. It is exactly 1 there, so nobody starts out ahead or behind. */
export const growth = (level: number) => (1 + PER_LEVEL * cleanLevel(level)) / (1 + PER_LEVEL);
/** Experience from this level to the next. */
export const levelCost = (level: number) => 15 + 3 * level;

const S = (power: number, attack: number, defense: number, speed: number, stealth: number, health: number, edge: Edge, name: string, does: string): Species => ({ power, attack, defense, speed, stealth, health, signature: { name, does, edge } });
export const ROWS: Record<FormId | 'tuna' | 'lioness' | 'hyena', Species> = {
  shark: S(10, 10, 7, 8, 5, 9, 'bite', 'Bite & Blood-Sense', 'Counter-strikes and bites hit harder'), orca: S(12, 11, 9, 8, 4, 12, 'bite', 'Pod Tactics', 'The pod taught you where to hit'),
  octopus: S(5, 4, 3, 4, 10, 4, 'hide', 'Camo, Ink & Escape', 'Hiding fools hunters more often'), tuna: S(4, 3, 3, 10, 4, 4, 'stamina', 'Speed & Stamina', 'Boosting costs less breath'), sardine: S(4, 1, 2, 9, 5, 2, 'stamina', 'Speed & Stamina', 'Boosting costs less breath'),
  bird: S(5, 6, 3, 9, 5, 4, 'bite', 'Dive Strike', 'A stoop from above hits harder'), butterfly: S(2, 1, 1, 7, 8, 1, 'escape', 'Evasion', 'Strikes miss you more when you dash'), dragonfly: S(3, 3, 1, 10, 6, 1, 'escape', 'Evasion', 'Strikes miss you more when you dash'),
  crab: S(4, 4, 10, 3, 6, 5, 'armor', 'Armored Pinch', 'Hits that land hurt you less'), dolphin: S(7, 6, 5, 9, 4, 7, 'escape', 'Sonar Reflexes', 'Strikes miss you more when you dash'), whale: S(12, 8, 11, 5, 1, 12, 'armor', 'Mountain of Blubber', 'Hits that land hurt you less'),
  manta: S(6, 3, 5, 8, 6, 7, 'escape', 'Barrel Glide', 'Strikes miss you more when you dash'), turtle: S(5, 2, 11, 4, 5, 8, 'armor', 'Shell Shield', 'Hits that land hurt you less'), fish: S(3, 2, 2, 7, 7, 2, 'hide', 'Reef Hider', 'Hiding fools hunters more often'),
  squid: S(5, 4, 3, 8, 8, 4, 'escape', 'Jet & Ink', 'Strikes miss you more when you dash'), 'giant-squid': S(9, 9, 6, 7, 7, 10, 'bite', 'Hooked Arms', 'Counter-strikes and bites hit harder'), urchin: S(3, 3, 12, 1, 6, 3, 'armor', 'Wall of Spines', 'Hits that land hurt you less'),
  'sea-lion': S(6, 6, 5, 9, 4, 7, 'stamina', 'Tireless Swimmer', 'Boosting costs less breath'), chicken: S(2, 2, 2, 5, 3, 3, 'escape', 'Panic Flutter', 'Strikes miss you more when you dash'), human: S(4, 3, 3, 4, 5, 6, 'hide', 'Calm Mind', 'Hiding fools hunters more often'),
  jellyfish: S(3, 5, 1, 1, 9, 2, 'hide', 'See-Through', 'Hiding fools hunters more often'), frog: S(3, 2, 2, 7, 8, 2, 'escape', 'Spring Legs', 'Strikes miss you more when you dash'), custom: S(7, 7, 7, 7, 5, 7, 'bite', 'Lab Made', 'Counter-strikes and bites hit harder'),
  lion: S(9, 10, 6, 8, 6, 9, 'bite', 'Pride Pounce', 'Counter-strikes and bites hit harder'), lioness: S(9, 10, 6, 8, 6, 9, 'bite', 'Pride Pounce', 'Counter-strikes and bites hit harder'), hyena: S(6, 7, 5, 7, 4, 7, 'stamina', 'Long Chase', 'Boosting costs less breath'),
  bat: S(3, 2, 1, 8, 9, 2, 'escape', 'Echo Dodge', 'Strikes miss you more when you dash'), trex: S(14, 14, 10, 6, 2, 14, 'bite', 'Bone Crusher', 'Counter-strikes and bites hit harder'), velociraptor: S(7, 8, 4, 10, 6, 5, 'stamina', 'Pack Runner', 'Boosting costs less breath'),
  pteranodon: S(6, 6, 3, 10, 4, 5, 'escape', 'Sky Glider', 'Strikes miss you more when you dash'), mosasaurus: S(13, 13, 9, 8, 4, 13, 'bite', 'Ambush From Below', 'Counter-strikes and bites hit harder'),
  star: S(20, 20, 20, 5, 0, 20, 'armor', 'Solar Heart', 'Burns for billions of years'), planet: S(16, 10, 18, 4, 0, 18, 'armor', 'Tides', 'Holds a whole ocean'), micro: S(1, 1, 1, 2, 9, 1, 'hide', 'Too Small to See', 'Hiding fools hunters more often'), atom: S(1, 1, 8, 10, 10, 1, 'escape', 'Everywhere at Once', 'Hard to pin down'),
};
const PLAIN = S(5, 5, 5, 5, 5, 5, 'escape', 'Quick Thinking', 'Strikes miss you more when you dash');
export const speciesOf = (id: string): Species => (Object.hasOwn(ROWS, id) ? ROWS[id as FormId] : PLAIN);
export const powerOf = (id: string, level: number) => effectivePower(speciesOf(id).power, cleanLevel(level));
export const statsAt = (id: string, level: number): Record<Stat, number> => { const s = speciesOf(id), l = cleanLevel(level); return Object.fromEntries(STATS.map(([k]) => [k, effectivePower(s[k], l)])) as Record<Stat, number>; };
/** How far a signature has been trained: nothing at level 1, 1 at level 100. */
export const training = (level: number) => (cleanLevel(level) - 1) / (TOP_LEVEL - 1);
/** The share this body's signature is worth in what it is good at, 0 to 0.4. */
export const signature = (id: string, level: number, edge: Edge) => (speciesOf(id).signature.edge === edge ? 0.4 * training(level) : 0);

/** Who comes out on top, 0..1, when these two powers meet. An even match is a coin toss. */
const contest = (a: number, b: number) => (a * a) / Math.max(1e-6, a * a + b * b);
/**
 * Times the odds of a strike, for two bodies and their levels. Two animals at level 1 give exactly 1: what a shark is to a sardine is already in
 * the food chain, so this is only what training has changed. Growing up always helps the one who did it.
 */
export function strikeFactor(o: { predator: string; predatorLevel?: number; prey: string; preyLevel?: number; hidden?: number; evading?: boolean }) {
  const p = speciesOf(o.predator).power, q = speciesOf(o.prey).power, pl = cleanLevel(o.predatorLevel ?? 1), ql = cleanLevel(o.preyLevel ?? 1);
  const k = contest(effectivePower(p, pl), effectivePower(q, ql)) / contest(p, q), hide = signature(o.prey, ql, 'hide') * clamp(o.hidden ?? 0, 0, 1), dodge = o.evading ? signature(o.prey, ql, 'escape') : 0;
  return k * (1 - hide) * (1 - dodge);
}
/** Times what a landed blow costs: the attack of one against the hide and heart of the other. */
export const harm = (predator: string, pl: number, prey: string, ql: number) => clamp(Math.sqrt(growth(pl) / growth(ql)), 0.4, 2) * (1 - signature(prey, ql, 'armor')) * (1 + 0.5 * signature(predator, pl, 'bite'));
/** Times what a blow of your own does. */
export const might = (id: string, level: number) => Math.sqrt(growth(level)) * (1 + signature(id, level, 'bite'));
/** The level of a wild animal, for a player at this one. The sea grows up with you, but never as fast, so every level you gain is a gain. */
export function wildLevel(player: number, pace: number, id: number) { const l = cleanLevel(player) - 1; return cleanLevel(Math.round(1 + l * pace + (((id * 7) % 5) - 2) * Math.min(1, l / 12))); }
