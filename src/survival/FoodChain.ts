/**
 * Who eats whom, and how. Data only: a new predator or a new kind of prey is a row here, and nothing else has to change.
 * Names are form ids in the sea and species ids in the other eras.
 */
export type TipId = 'climb' | 'dive' | 'school' | 'reef' | 'camouflage' | 'dash' | 'rise' | 'run';
export const TIPS: Record<TipId, string> = {
  climb: 'Gain altitude', dive: 'Dive deep', school: 'Blend into the school', reef: 'Hide in the reef', camouflage: 'Hold still to camouflage', dash: 'Dash clear', rise: 'Rise toward the light', run: 'Keep your distance',
};

export interface PredatorSpec {
  /** What the badge calls it. */ name: string;
  /** Nose to tail, metres, when nobody has measured the animal itself. */ metres: number;
  /** How much it likes each kind of prey, 0..1. Anything unlisted is never food. */ prey: Readonly<Record<string, number>>;
  /** How far away it can notice anything, metres. */ sense: number;
  /** From how far off it commits to a strike, metres. */ lunge: number;
  /** Heights it can strike at, in metres from the surface (positive is air), and how far past them its chances take to reach nothing. */ reach: readonly [low: number, high: number, fade: number];
  /** Prey longer than this share of its own length is too big for it. */ most: number;
  /** Health a landed strike costs. */ damage: number;
  /** What gets you away from it, best first. */ tips: readonly TipId[];
  /** How the run summary puts it. */ death: string;
}

const SEA = -400;
const chain: Record<string, PredatorSpec> = {
  fish: { name: 'Leaping Fish', metres: 0.4, prey: { butterfly: 1, dragonfly: 0.92 }, sense: 14, lunge: 4, reach: [-6, 0.6, 2.6], most: 0.9, damage: 55, tips: ['climb', 'dash'], death: 'Snatched by a leaping reef fish while skimming the surface' },
  bird: { name: 'Seabird', metres: 1.5, prey: { fish: 1, squid: 0.75, octopus: 0.4, crab: 0.35 }, sense: 60, lunge: 24, reach: [-1.3, 60, 5.5], most: 0.95, damage: 48, tips: ['dive', 'camouflage', 'school', 'reef'], death: 'Plucked from the shallows by a diving seabird' },
  shark: { name: 'Shark', metres: 5.5, prey: { turtle: 0.85, dolphin: 0.85, squid: 0.75, octopus: 0.75, manta: 0.65, fish: 0.6, custom: 0.7, whale: 0.3, 'giant-squid': 0.3, bird: 0.3, crab: 0.1 }, sense: 34, lunge: 13, reach: [SEA, 0.2, 1.4], most: 1.6, damage: 38, tips: ['camouflage', 'school', 'reef', 'dash'], death: 'Run down by a shark in open water' },
  orca: { name: 'Orca', metres: 7, prey: { shark: 0.85, manta: 0.75, dolphin: 0.7, turtle: 0.65, whale: 0.6, 'giant-squid': 0.6, squid: 0.6, custom: 0.6, octopus: 0.4, fish: 0.4, bird: 0.3 }, sense: 40, lunge: 15, reach: [SEA, 0.8, 2], most: 2.6, damage: 46, tips: ['camouflage', 'reef', 'dash', 'dive'], death: 'Taken by an orca pod working together' },
  'giant-squid': { name: 'Giant Squid', metres: 12, prey: { squid: 0.8, octopus: 0.6, shark: 0.5, dolphin: 0.5, fish: 0.5, turtle: 0.4, manta: 0.5, custom: 0.5, whale: 0.3 }, sense: 38, lunge: 14, reach: [SEA, -20, 12], most: 1.4, damage: 44, tips: ['camouflage', 'rise', 'dash'], death: 'Dragged into the dark by a giant squid' },
  octopus: { name: 'Octopus', metres: 1, prey: { crab: 1, fish: 0.6 }, sense: 8, lunge: 3, reach: [SEA, -0.3, 0.6], most: 0.8, damage: 36, tips: ['camouflage', 'dash'], death: 'Folded into the arms of an octopus' },
  dolphin: { name: 'Dolphin', metres: 2.8, prey: { fish: 0.8, squid: 0.8, octopus: 0.35 }, sense: 24, lunge: 9, reach: [SEA, 0.2, 1.2], most: 0.7, damage: 40, tips: ['camouflage', 'school', 'reef', 'dash'], death: 'Found by a dolphin’s sonar' },
  squid: { name: 'Squid', metres: 1, prey: { fish: 0.6 }, sense: 14, lunge: 5, reach: [SEA, -0.3, 0.6], most: 0.7, damage: 26, tips: ['school', 'reef', 'dash'], death: 'Caught by a hunting squid' },
  // The other eras. Heights there are measured from the water or the ground, whichever is underfoot.
  lion: { name: 'Lion', metres: 2.5, prey: { custom: 0.4, bat: 0.2 }, sense: 24, lunge: 8, reach: [-1, 1.5, 1.2], most: 1.3, damage: 40, tips: ['run', 'dash'], death: 'Brought down by a lion' },
  hyena: { name: 'Hyena', metres: 1.4, prey: { lion: 0.4, custom: 0.5 }, sense: 22, lunge: 6, reach: [-1, 1.5, 1.2], most: 2.2, damage: 22, tips: ['run', 'dash'], death: 'Mobbed by hyenas' },
  trex: { name: 'T-Rex', metres: 12, prey: { velociraptor: 0.85, custom: 0.7, trex: 0.35, pteranodon: 0.5 }, sense: 46, lunge: 13, reach: [-2, 4.5, 2], most: 1.3, damage: 60, tips: ['run', 'dash'], death: 'Crushed in the jaws of a T-Rex' },
  velociraptor: { name: 'Raptor', metres: 2, prey: { custom: 0.6, pteranodon: 0.5 }, sense: 28, lunge: 7, reach: [-1, 1.8, 1.2], most: 3.2, damage: 26, tips: ['climb', 'run', 'dash'], death: 'Surrounded by a raptor pack' },
  mosasaurus: { name: 'Mosasaur', metres: 12.5, prey: { pteranodon: 0.9, mosasaurus: 0.35, custom: 0.7, trex: 0.2 }, sense: 44, lunge: 15, reach: [SEA, 2.5, 4], most: 1.2, damage: 58, tips: ['climb', 'dash'], death: 'Taken from below by a mosasaur' },
};
export const FOOD_CHAIN: Readonly<Record<string, PredatorSpec>> = chain;
/** Add a predator, or change what one eats. For animals that arrive with other features. */
export function registerPredator(id: string, spec: PredatorSpec) { chain[id] = spec; }
export const predatorSpec = (id: string): PredatorSpec | undefined => (Object.hasOwn(chain, id) ? chain[id] : undefined);
/** How much this predator fancies this prey, 0 for not at all. */
export const appetite = (predator: string, prey: string) => { const p = predatorSpec(predator)?.prey; return p && Object.hasOwn(p, prey) ? p[prey] : 0; };
/** Everything with a taste for this animal. */
export const hunters = (prey: string) => Object.keys(chain).filter((id) => appetite(id, prey) > 0);
