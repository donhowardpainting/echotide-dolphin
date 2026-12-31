import { getScaleSpec, sizeLabel, type ScaleId } from '../creatures/ScaleTable';

export type RungId = 'star' | 'planet' | 'whale' | 'dolphin' | 'crab' | 'micro' | 'atom';
/** Other times and places. They sit beside the scale ladder rather than on it. */
export type EraWorldId = 'savanna' | 'cretaceous';
export type WorldId = 'star' | 'planet' | 'ocean' | 'micro' | 'atom' | EraWorldId;
/** Every body that shares the living world of sea, sky and shore. `custom` is whatever was last built in the Creature Lab. */
export type OceanForm = 'whale' | 'dolphin' | 'crab' | 'manta' | 'turtle' | 'fish' | 'orca' | 'shark' | 'bird' | 'butterfly' | 'dragonfly' | 'octopus' | 'squid' | 'giant-squid' | 'urchin' | 'sea-lion' | 'sardine' | 'chicken' | 'human' | 'jellyfish' | 'frog' | 'custom';
/** Bodies that live in the other eras. */
export type EraForm = 'lion' | 'bat' | 'trex' | 'velociraptor' | 'pteranodon' | 'mosasaurus';
export type FormId = 'star' | 'planet' | 'micro' | 'atom' | OceanForm | EraForm;

export interface FormDef { name: string; metres: number; scale: string; world: WorldId; rung: RungId; ability: string; move: string; in: RungId | null; out: RungId | null }

/** True size, from the scale table. */
const real = (id: ScaleId, what = '') => { const m = getScaleSpec(id).metres; return { metres: m, scale: sizeLabel(m) + what }; };

/** `in`/`out` are where Z and X lead. Side forms join the ladder at their nearest rung. */
export const FORMS: Record<FormId, FormDef> = {
  star:    { name: 'Star',          metres: 1.4e9,  scale: '1.4 million km', world: 'star',   rung: 'star',    ability: 'Solar flare', move: 'orbit',   in: 'planet',  out: null },
  planet:  { name: 'Ocean Planet',  metres: 1.27e7, scale: '12,700 km',      world: 'planet', rung: 'planet',  ability: 'Tidal pulse', move: 'spin',    in: 'whale',   out: 'star' },
  whale:   { name: 'Humpback Whale', ...real('whale'), world: 'ocean',  rung: 'whale',   ability: 'Whale song',  move: 'swim',    in: 'dolphin', out: 'planet' },
  dolphin: { name: 'Dolphin',       ...real('dolphin'), world: 'ocean',  rung: 'dolphin', ability: 'Sonar',       move: 'swim',    in: 'crab',    out: 'whale' },
  crab:    { name: 'Blue Crab',     ...real('crab'), world: 'ocean',  rung: 'crab',    ability: 'Claw snap',   move: 'scuttle or swim', in: 'micro',   out: 'dolphin' },
  micro:   { name: 'Plankton Cell', metres: 1e-4,   scale: '100 µm',         world: 'micro',  rung: 'micro',   ability: 'Bio-pulse',   move: 'glide',   in: 'atom',    out: 'crab' },
  atom:    { name: 'Atom',          metres: 3e-10,  scale: '0.3 nm',         world: 'atom',   rung: 'atom',    ability: 'Magnetic pull', move: 'orbit',   in: null,      out: 'micro' },
  manta:   { name: 'Manta Ray',     ...real('manta'), world: 'ocean',  rung: 'dolphin', ability: 'Barrel sweep', move: 'glide',  in: 'dolphin', out: 'whale' },
  turtle:  { name: 'Sea Turtle',    ...real('turtle'), world: 'ocean',  rung: 'dolphin', ability: 'Shell dash',  move: 'paddle',  in: 'crab',    out: 'dolphin' },
  fish:    { name: 'Reef Fish',     ...real('fish'), world: 'ocean',  rung: 'crab',    ability: 'School burst', move: 'dart',   in: 'crab',    out: 'dolphin' },
  orca:    { name: 'Killer Whale',  ...real('orca'), world: 'ocean',  rung: 'dolphin', ability: 'Pod call',    move: 'swim',    in: 'dolphin', out: 'whale' },
  shark:   { name: 'Shark',         ...real('shark'), world: 'ocean',  rung: 'dolphin', ability: 'Hunt burst',  move: 'swim',    in: 'crab',    out: 'whale' },
  bird:    { name: 'Seabird',       ...real('bird', ' wingspan'), world: 'ocean',  rung: 'dolphin', ability: 'Wing boost',  move: 'fly',     in: 'crab',    out: 'whale' },
  butterfly: { name: 'Butterfly',   ...real('butterfly', ' wingspan'), world: 'ocean',  rung: 'crab',    ability: 'Shimmer',     move: 'flutter', in: 'micro',   out: 'dolphin' },
  dragonfly: { name: 'Dragonfly',   ...real('dragonfly'), world: 'ocean',  rung: 'crab',    ability: 'Dart',        move: 'fly',     in: 'micro',   out: 'dolphin' },
  octopus:   { name: 'Octopus',     ...real('octopus'), world: 'ocean',  rung: 'dolphin', ability: 'Ink cloud',   move: 'crawl',   in: 'crab',    out: 'dolphin' },
  squid:     { name: 'Squid',       ...real('squid'), world: 'ocean',  rung: 'dolphin', ability: 'Colour flash', move: 'jet',    in: 'crab',    out: 'dolphin' },
  'giant-squid': { name: 'Giant Squid', ...real('giant-squid'), world: 'ocean',  rung: 'whale',   ability: 'Jet burst',   move: 'jet',     in: 'dolphin', out: 'whale' },
  urchin:     { name: 'Sea Urchin',     ...real('urchin'), world: 'ocean', rung: 'crab',    ability: 'Spine guard', move: 'creep',          in: 'micro', out: 'dolphin' },
  'sea-lion': { name: 'Sea Lion',       ...real('sea-lion'), world: 'ocean', rung: 'dolphin', ability: 'Bark and roll', move: 'swim or haul out', in: 'crab', out: 'whale' },
  sardine:    { name: 'Silver Sardine', ...real('sardine'), world: 'ocean', rung: 'crab',   ability: 'Bait ball',   move: 'dart',           in: 'crab',  out: 'dolphin' },
  chicken:    { name: 'Chicken',        ...real('chicken'), world: 'ocean', rung: 'crab',   ability: 'Short flutter', move: 'strut',        in: 'micro', out: 'dolphin' },
  human:      { name: 'Free Diver',     ...real('human'), world: 'ocean',  rung: 'dolphin', ability: 'Free-dive glide', move: 'swim',       in: 'crab',  out: 'whale' },
  jellyfish:  { name: 'Moon Jellyfish', ...real('jellyfish'), world: 'ocean', rung: 'crab', ability: 'Living light', move: 'pulse and drift', in: 'micro', out: 'dolphin' },
  frog:       { name: 'Frog',           ...real('frog'), world: 'ocean',   rung: 'crab',    ability: 'Tongue flick', move: 'hop or swim',   in: 'micro', out: 'dolphin' },
  lion:         { name: 'Lion',          metres: 2.5,  scale: '2.5 m',          world: 'savanna',    rung: 'dolphin', ability: 'Roar',         move: 'prowl', in: 'micro', out: 'planet' },
  bat:          { name: 'Bat',           metres: 0.35, scale: '35 cm wingspan', world: 'savanna',    rung: 'crab',    ability: 'Echolocation', move: 'fly',   in: 'micro', out: 'planet' },
  trex:         { name: 'T-Rex',         metres: 12,   scale: '12 m',           world: 'cretaceous', rung: 'whale',   ability: 'Ground roar',  move: 'stride', in: 'micro', out: 'planet' },
  velociraptor: { name: 'Velociraptor',  metres: 2,    scale: '2 m',            world: 'cretaceous', rung: 'dolphin', ability: 'Pack call',    move: 'run',   in: 'micro', out: 'planet' },
  pteranodon:   { name: 'Pteranodon',    metres: 6,    scale: '6 m wingspan',   world: 'cretaceous', rung: 'dolphin', ability: 'Dive-swoop',   move: 'soar',  in: 'micro', out: 'planet' },
  mosasaurus:   { name: 'Mosasaurus',    metres: 12.5, scale: '12.5 m',         world: 'cretaceous', rung: 'whale',   ability: 'Ambush surge', move: 'swim',  in: 'micro', out: 'planet' },
  /* rewritten by the Creature Lab each time something is dropped into the wild */
  custom:       { name: 'Lab Creature',  metres: 2.4,  scale: '2.4 m',          world: 'ocean',      rung: 'dolphin', ability: 'Hyper-dash',   move: 'move',  in: 'crab',  out: 'whale' },
};
export const RUNGS: RungId[] = ['star', 'planet', 'whale', 'dolphin', 'crab', 'micro', 'atom'];
export const WORLDS: WorldId[] = ['star', 'planet', 'ocean', 'micro', 'atom'];
export const ALL_FORMS = Object.keys(FORMS) as FormId[];
export const isInsect = (f: FormId) => f === 'butterfly' || f === 'dragonfly';
/** Bodies that live in air and never need the sea. */
export const isFlyer = (f: FormId) => f === 'bird' || isInsect(f) || (f === 'custom' && CUSTOM.flies);
export const isEraWorld = (w: WorldId): w is EraWorldId => w === 'savanna' || w === 'cretaceous';
/** What the rest of the game needs to know about the creature the player engineered. Written by the Lab when it is dropped. */
export const CUSTOM = {
  flies: false, predator: false, /** 0..100: how dangerous it looks to everything else. */ threat: 0,
  /** Ways of getting about besides the one its body plan is best at. */ swims: true, walks: false, glides: false, /** Skin that takes the colour of whatever is behind it while it is slow. */ camo: false,
  /** Seconds it can go without the surface, and without water. Endless for gills in the one and lungs in the other. */ water: Infinity, land: Infinity, /** Under water on wings, m/s: easy and flat out. */ stroke: [3.4, 5.6] as [number, number],
  /** Times the odds of a strike landing, what one costs, the breath a boost takes, and how fast it gets hungry. 1 for an average body. */ guard: 1, harm: 1, effort: 1, hunger: 1,
};
/** Jet-propelled bodies with arms: they swim mantle first and trail everything else. */
export const isCephalopod = (f: FormId) => f === 'octopus' || f === 'squid' || f === 'giant-squid';
