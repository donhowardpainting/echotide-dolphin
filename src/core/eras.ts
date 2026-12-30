import type { Climate } from './countries';
import type { EraWorldId, FormId, WorldId } from './forms';

export type EraId = 'modern-ocean' | EraWorldId;
type RGB = [number, number, number];

export interface EraDef {
  id: EraId; name: string; short: string; time: string; blurb: string;
  /** Where the lens opens. */ world: WorldId; /** Who you arrive as. */ lead: FormId; forms: FormId[];
  /** CSS gradient for its card. */ swatch: string;
}

export const ERAS: Record<EraId, EraDef> = {
  'modern-ocean': {
    id: 'modern-ocean', name: 'Modern Ocean & Coast', short: 'Ocean', time: 'Today', blurb: 'Five coasts, twenty-five forms, star to atom', world: 'ocean', lead: 'dolphin',
    forms: ['dolphin', 'whale', 'orca', 'shark', 'manta', 'turtle', 'fish', 'crab', 'octopus', 'squid', 'giant-squid', 'bird', 'butterfly', 'dragonfly', 'urchin', 'sea-lion', 'sardine', 'chicken', 'human', 'jellyfish', 'frog', 'star', 'planet', 'micro', 'atom'],
    swatch: 'linear-gradient(#8fd8e8 0 30%, #1fb6c1 48%, #0b4b64)',
  },
  savanna: {
    id: 'savanna', name: 'Savanna & Twilight Forest', short: 'Savanna', time: 'Today, on land', blurb: 'Lead a pride, or hunt by sound in the dusk', world: 'savanna', lead: 'lion', forms: ['lion', 'bat'],
    swatch: 'linear-gradient(#5b4a86 0 18%, #f0a35a 46%, #d99a3a 58%, #5a4218)',
  },
  cretaceous: {
    id: 'cretaceous', name: 'Late Cretaceous', short: 'Cretaceous', time: '66 million years ago', blurb: 'Volcanoes, giant ferns and the last dinosaurs', world: 'cretaceous', lead: 'trex', forms: ['trex', 'velociraptor', 'pteranodon', 'mosasaurus'],
    swatch: 'linear-gradient(#6b4a3a 0 20%, #f08a4a 44%, #3f6b32 56%, #123420)',
  },
};
export const ERA_IDS = Object.keys(ERAS) as EraId[];
export const isEra = (s: string | null | undefined): s is EraId => !!s && s in ERAS;
export const eraOfWorld = (w: WorldId): EraId => (w === 'savanna' || w === 'cretaceous' ? w : 'modern-ocean');

/** Everything the shared shaders need to light an era, plus its haze and, where there is one, its dusk. */
export interface EraClimate extends Climate {
  air: [r: number, g: number, b: number, perMetre: number];
  /** Ground under foot: dry, lush, rock. */ soil: [RGB, RGB, RGB];
  /** Ground cover: root, tip. */ blade: [RGB, RGB];
  leaf: RGB; dusk?: { zenith: RGB; horizon: RGB; haze: RGB; light: RGB; air: [number, number, number, number] };
}

export const CLIMATES: Record<EraWorldId, EraClimate> = {
  savanna: {
    water: { surf: '#5E8F84', pelagic: '#2A4A48', abyss: '#101C20', absorb: [0.05, 0.03, 0.03] }, light: { beam: [1, 0.86, 0.6], mood: [1, 0.6, 1, 0.8] },
    sky: { zenith: [0.17, 0.30, 0.52], horizon: [0.98, 0.66, 0.36], haze: [1.25, 0.70, 0.30], light: [2.35, 1.52, 0.80], sun: [-0.52, 0.40, -0.76], cloud: 0.02 },
    land: { sand: [0.55, 0.34, 0.15], rock: [0.30, 0.19, 0.12], veg: [0.17, 0.20, 0.05], snowline: 999, stackWide: 1, stackTall: 0.6 },
    air: [1.02, 0.62, 0.30, 0.0052], soil: [[0.40, 0.235, 0.095], [0.115, 0.105, 0.045], [0.30, 0.205, 0.14]], blade: [[0.20, 0.13, 0.035], [0.86, 0.60, 0.22]], leaf: [0.16, 0.205, 0.045],
    dusk: { zenith: [0.035, 0.045, 0.14], horizon: [0.34, 0.19, 0.36], haze: [0.62, 0.26, 0.28], light: [0.62, 0.50, 0.74], air: [0.16, 0.13, 0.27, 0.0115] },
  },
  cretaceous: {
    water: { surf: '#2FBFA0', pelagic: '#12605A', abyss: '#0A2A2C', absorb: [0.042, 0.021, 0.027] }, light: { beam: [1, 0.88, 0.58], mood: [1.35, 1.15, 1.5, 1.0] },
    sky: { zenith: [0.20, 0.25, 0.36], horizon: [1.02, 0.60, 0.33], haze: [1.18, 0.62, 0.28], light: [2.05, 1.38, 0.80], sun: [0.46, 0.50, -0.66], cloud: 0.05 },
    land: { sand: [0.66, 0.44, 0.24], rock: [0.10, 0.085, 0.08], veg: [0.07, 0.19, 0.035], snowline: 999, stackWide: 1.2, stackTall: 1.6 },
    air: [0.86, 0.50, 0.27, 0.0046], soil: [[0.20, 0.125, 0.065], [0.055, 0.095, 0.028], [0.105, 0.085, 0.078]], blade: [[0.025, 0.060, 0.016], [0.17, 0.34, 0.065]], leaf: [0.065, 0.185, 0.035],
  },
};
