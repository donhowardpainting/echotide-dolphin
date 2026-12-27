export type FormId = 'star' | 'planet' | 'whale' | 'dolphin' | 'crab' | 'micro' | 'atom' | 'manta' | 'turtle' | 'fish';
export type RungId = 'star' | 'planet' | 'whale' | 'dolphin' | 'crab' | 'micro' | 'atom';
export type WorldId = 'star' | 'planet' | 'ocean' | 'micro' | 'atom';
export type OceanForm = 'whale' | 'dolphin' | 'crab' | 'manta' | 'turtle' | 'fish';

export interface FormDef { name: string; metres: number; scale: string; world: WorldId; rung: RungId; ability: string; move: string; in: RungId | null; out: RungId | null }

/** `in`/`out` are where Z and X lead. Side forms (manta, turtle, fish) join the ladder at their nearest rung. */
export const FORMS: Record<FormId, FormDef> = {
  star:    { name: 'Star',          metres: 1.4e9,  scale: '1.4 million km', world: 'star',   rung: 'star',    ability: 'Solar flare', move: 'orbit',   in: 'planet',  out: null },
  planet:  { name: 'Ocean Planet',  metres: 1.27e7, scale: '12,700 km',      world: 'planet', rung: 'planet',  ability: 'Tidal pulse', move: 'spin',    in: 'whale',   out: 'star' },
  whale:   { name: 'Humpback Whale', metres: 15,    scale: '15 m',           world: 'ocean',  rung: 'whale',   ability: 'Whale song',  move: 'swim',    in: 'dolphin', out: 'planet' },
  dolphin: { name: 'Dolphin',       metres: 2.5,    scale: '2.5 m',          world: 'ocean',  rung: 'dolphin', ability: 'Sonar',       move: 'swim',    in: 'crab',    out: 'whale' },
  crab:    { name: 'Reef Crab',     metres: 0.12,   scale: '12 cm',          world: 'ocean',  rung: 'crab',    ability: 'Claw snap',   move: 'scuttle', in: 'micro',   out: 'dolphin' },
  micro:   { name: 'Plankton Cell', metres: 1e-4,   scale: '100 µm',         world: 'micro',  rung: 'micro',   ability: 'Bio-pulse',   move: 'glide',   in: 'atom',    out: 'crab' },
  atom:    { name: 'Atom',          metres: 3e-10,  scale: '0.3 nm',         world: 'atom',   rung: 'atom',    ability: 'Harmonic',    move: 'orbit',   in: null,      out: 'micro' },
  manta:   { name: 'Manta Ray',     metres: 5,      scale: '5 m',            world: 'ocean',  rung: 'dolphin', ability: 'Barrel sweep', move: 'glide',  in: 'dolphin', out: 'whale' },
  turtle:  { name: 'Sea Turtle',    metres: 1.1,    scale: '1.1 m',          world: 'ocean',  rung: 'dolphin', ability: 'Shell dash',  move: 'paddle',  in: 'crab',    out: 'dolphin' },
  fish:    { name: 'Reef Fish',     metres: 0.3,    scale: '30 cm',          world: 'ocean',  rung: 'crab',    ability: 'School burst', move: 'dart',   in: 'crab',    out: 'dolphin' },
};
export const RUNGS: RungId[] = ['star', 'planet', 'whale', 'dolphin', 'crab', 'micro', 'atom'];
export const WORLDS: WorldId[] = ['star', 'planet', 'ocean', 'micro', 'atom'];
export const ALL_FORMS = Object.keys(FORMS) as FormId[];
