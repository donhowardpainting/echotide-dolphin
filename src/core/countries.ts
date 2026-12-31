import type { FormId, OceanForm } from './forms';

export type CountryId = 'bahamas' | 'japan' | 'norway' | 'brazil' | 'australia';
export type Landmark = 'lighthouse' | 'torii' | 'cabin' | 'boat' | 'tower';
type RGB = [number, number, number];

/** Everything that makes one coast different from another. The engine only ever reads this. */
export interface Country {
  id: CountryId; name: string; place: string; blurb: string;
  /** Beacon position on the ocean planet, degrees. Artistic: all five share one hemisphere. */
  lat: number; lon: number;
  water: { surf: string; pelagic: string; abyss: string; absorb: RGB };
  /** Underwater daylight. `beam` tints the sunbeams; `mood` is beam strength, caustic strength, plankton and clarity, each about 1. */
  light: { beam: RGB; mood: [beams: number, caustics: number, plankton: number, clarity: number] };
  sky: { zenith: RGB; horizon: RGB; haze: RGB; light: RGB; sun: RGB; cloud: number };
  land: { sand: RGB; rock: RGB; veg: RGB; snowline: number; stackWide: number; stackTall: number };
  island: { rx: number; rz: number; shelf: number; hill: number; from: number; to: number; crag: number; peaks: [x: number, z: number, h: number, r: number][] };
  plants: { palm: number; spruce: number; shrub: number; flower: number; grass: number; rock: number; blooms: string[] };
  landmark: Landmark;
  /** Active bodies of each species; anything omitted uses FAUNA. */
  fauna: Partial<Record<OceanForm, number>>;
  names: Partial<Record<FormId, string>>;
  bird: { body: string; wing: string; tip: string; head: string; beak: string; tail: number };
  butterfly: [deep: string, bright: string];
}

/** The part of a country that light, water and land shaders read. The other eras have one of these too. */
export type Climate = Pick<Country, 'water' | 'light' | 'sky' | 'land'>;

export const FAUNA: Record<OceanForm, number> = { dolphin: 3, whale: 1, manta: 3, turtle: 3, fish: 5, crab: 16, orca: 3, shark: 2, bird: 4, butterfly: 5, dragonfly: 3, octopus: 3, squid: 3, 'giant-squid': 1, custom: 0, /* last, so that the older ones are always born in the same order */ urchin: 4, 'sea-lion': 2, sardine: 6, chicken: 3, human: 1, jellyfish: 4, frog: 3 };

export const COUNTRIES: Record<CountryId, Country> = {
  bahamas: {
    id: 'bahamas', name: 'Bahamas', place: 'Sandy cay', blurb: 'Dolphins and reef sharks in turquoise water', lat: 17, lon: -43,
    water: { surf: '#1FB6C1', pelagic: '#0B4B64', abyss: '#071E2E', absorb: [0.038, 0.0225, 0.02] },
    light: { beam: [0.70, 1.0, 0.96], mood: [1.15, 1.12, 0.8, 1.15] },
    sky: { zenith: [0.105, 0.33, 0.62], horizon: [0.62, 0.84, 0.92], haze: [0.92, 0.88, 0.74], light: [1.55, 1.42, 1.2], sun: [0.4, 0.74, -0.54], cloud: 0 },
    land: { sand: [0.89, 0.735, 0.47], rock: [0.62, 0.57, 0.47], veg: [0.17, 0.27, 0.06], snowline: 999, stackWide: 1, stackTall: 0.62 },
    island: { rx: 40, rz: 52, shelf: 2.1, hill: 2.2, from: 16, to: 34, crag: 0, peaks: [] },
    plants: { palm: 34, spruce: 0, shrub: 60, flower: 190, grass: 900, rock: 34, blooms: ['#FF5D73', '#FFB03A', '#FFF1D6', '#FF7FB0'] },
    landmark: 'lighthouse', fauna: { dolphin: 4, shark: 3 }, names: { bird: 'Laughing Gull', butterfly: 'Morpho Butterfly', shark: 'Reef Shark' },
    bird: { body: '#F4F6F4', wing: '#8E9CA8', tip: '#1B2026', head: '#22262B', beak: '#C8452E', tail: 1 }, butterfly: ['#0B2FD0', '#28C8FF'],
  },
  japan: {
    id: 'japan', name: 'Japan', place: 'Okinawa', blurb: 'Emerald cove, torii gate and dragonflies', lat: 25, lon: 45,
    water: { surf: '#22BE9C', pelagic: '#0A5652', abyss: '#06262A', absorb: [0.044, 0.0195, 0.0235] },
    light: { beam: [0.66, 1.0, 0.74], mood: [1.05, 0.95, 1.1, 0.95] },
    sky: { zenith: [0.13, 0.36, 0.6], horizon: [0.78, 0.87, 0.88], haze: [1.0, 0.84, 0.72], light: [1.58, 1.36, 1.1], sun: [0.5, 0.62, -0.6], cloud: 0.03 },
    land: { sand: [0.78, 0.68, 0.5], rock: [0.135, 0.125, 0.125], veg: [0.10, 0.26, 0.075], snowline: 999, stackWide: 0.95, stackTall: 1.05 },
    island: { rx: 40, rz: 50, shelf: 2.3, hill: 15, from: 17, to: 36, crag: 0.35, peaks: [] },
    plants: { palm: 18, spruce: 26, shrub: 80, flower: 190, grass: 900, rock: 74, blooms: ['#FF9CC2', '#FFD3E2', '#E8455A', '#FFF6EE'] },
    landmark: 'torii', fauna: { dragonfly: 7, turtle: 4 }, names: { bird: 'Osprey', butterfly: 'Purple Emperor', shark: 'Great White', dragonfly: 'Akatombo Dragonfly' },
    bird: { body: '#F2EEE4', wing: '#5B4635', tip: '#2B211B', head: '#F7F3EA', beak: '#2A2C30', tail: 1.05 }, butterfly: ['#3A16B8', '#A46BFF'],
  },
  norway: {
    id: 'norway', name: 'Norway', place: 'Midnight-sun fjord', blurb: 'Orca pods beneath towering cliffs', lat: 50, lon: 6,
    water: { surf: '#3AA5B0', pelagic: '#0B4356', abyss: '#051824', absorb: [0.05, 0.0265, 0.0215] },
    light: { beam: [1.0, 0.86, 0.66], mood: [1.3, 0.72, 1.6, 0.8] },
    sky: { zenith: [0.15, 0.27, 0.5], horizon: [0.92, 0.70, 0.58], haze: [1.12, 0.62, 0.34], light: [1.75, 1.18, 0.78], sun: [0.62, 0.36, -0.7], cloud: 0.05 },
    land: { sand: [0.42, 0.385, 0.34], rock: [0.115, 0.12, 0.135], veg: [0.12, 0.20, 0.055], snowline: 33, stackWide: 1.5, stackTall: 2.3 },
    island: { rx: 44, rz: 58, shelf: 2.4, hill: 50, from: 18, to: 30, crag: 1, peaks: [] },
    plants: { palm: 0, spruce: 90, shrub: 50, flower: 170, grass: 1000, rock: 66, blooms: ['#8E6BE8', '#C46BE0', '#F5F2FF', '#FFD34F'] },
    landmark: 'cabin', fauna: { orca: 4, whale: 2, turtle: 1, manta: 1, dolphin: 2, bird: 5, shark: 2 }, names: { bird: 'Sea Eagle', butterfly: 'Mazarine Blue', shark: 'Porbeagle Shark' },
    bird: { body: '#5A4028', wing: '#4A3522', tip: '#1E1712', head: '#C9B48C', beak: '#F2B632', tail: 0.85 }, butterfly: ['#2E3FC8', '#8FB6FF'],
  },
  brazil: {
    id: 'brazil', name: 'Brazil', place: 'Fernando de Noronha', blurb: 'Lush palms, macaws and morpho butterflies', lat: -21, lon: -25,
    water: { surf: '#1DBB95', pelagic: '#08594F', abyss: '#052A2C', absorb: [0.043, 0.0185, 0.0225] },
    light: { beam: [0.86, 1.0, 0.68], mood: [1.1, 1.05, 1.2, 1.0] },
    sky: { zenith: [0.075, 0.30, 0.66], horizon: [0.58, 0.85, 0.90], haze: [0.96, 0.92, 0.72], light: [1.6, 1.46, 1.16], sun: [0.38, 0.8, -0.46], cloud: 0.02 },
    land: { sand: [0.92, 0.74, 0.44], rock: [0.27, 0.215, 0.17], veg: [0.10, 0.30, 0.045], snowline: 999, stackWide: 0.9, stackTall: 1.25 },
    island: { rx: 42, rz: 54, shelf: 2.3, hill: 9, from: 17, to: 36, crag: 0.2, peaks: [[-112, -40, 27, 11], [-114, -23, 21, 9.5]] },
    plants: { palm: 78, spruce: 0, shrub: 150, flower: 260, grass: 1000, rock: 44, blooms: ['#FF2E4C', '#FF7A1F', '#FFD028', '#FF4FA0'] },
    landmark: 'boat', fauna: { butterfly: 9, bird: 6, dolphin: 4 }, names: { bird: 'Scarlet Macaw', butterfly: 'Morpho Butterfly', shark: 'Reef Shark' },
    bird: { body: '#E02A1E', wing: '#1E62D8', tip: '#143A9A', head: '#E8301F', beak: '#EFE6D2', tail: 2.1 }, butterfly: ['#0A34E0', '#22D6FF'],
  },
  australia: {
    id: 'australia', name: 'Australia', place: 'Great Barrier Reef', blurb: 'Golden lagoon of turtles, mantas and sharks', lat: -25, lon: 34,
    water: { surf: '#2CC6C4', pelagic: '#0D5C7C', abyss: '#082536', absorb: [0.034, 0.019, 0.0185] },
    light: { beam: [1.0, 0.95, 0.74], mood: [1.2, 1.2, 0.7, 1.2] },
    sky: { zenith: [0.09, 0.34, 0.70], horizon: [0.70, 0.86, 0.90], haze: [1.04, 0.86, 0.60], light: [1.68, 1.4, 1.06], sun: [0.42, 0.74, -0.52], cloud: -0.02 },
    land: { sand: [0.95, 0.68, 0.34], rock: [0.50, 0.285, 0.17], veg: [0.22, 0.27, 0.09], snowline: 999, stackWide: 1.25, stackTall: 0.3 },
    island: { rx: 36, rz: 60, shelf: 2.0, hill: 1.8, from: 15, to: 30, crag: 0, peaks: [] },
    plants: { palm: 18, spruce: 0, shrub: 90, flower: 170, grass: 1000, rock: 20, blooms: ['#FFC21F', '#FFE9A8', '#FF6A3C', '#FFFFFF'] },
    landmark: 'tower', fauna: { turtle: 6, manta: 5, shark: 4 }, names: { bird: 'Brahminy Kite', butterfly: 'Ulysses Butterfly', shark: 'Reef Shark' },
    bird: { body: '#F5F1E8', wing: '#A2542A', tip: '#2A1C15', head: '#FBF8F2', beak: '#8FA0A8', tail: 1 }, butterfly: ['#0846C8', '#35B9FF'],
  },
};
export const COUNTRY_IDS = Object.keys(COUNTRIES) as CountryId[];
export const isCountry = (s: string | null | undefined): s is CountryId => !!s && s in COUNTRIES;
