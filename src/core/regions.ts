import type { Climate } from './countries';
import type { OceanForm } from './forms';

export const REGION_IDS = ['caribbean', 'chesapeake', 'mediterranean', 'pacific', 'antarctica', 'arctic', 'great-barrier-reef', 'mariana-trench'] as const;
/** The water between them: no place on the list, and nowhere to be found or finished, but a sea to swim in like the rest. */ export const OPEN = 'open-ocean';
export type SeaId = (typeof REGION_IDS)[number]; export type RegionId = SeaId | typeof OPEN;
export type Compass = 'N' | 'E' | 'S' | 'W';
export const isRegion = (s: unknown): s is SeaId => typeof s === 'string' && (REGION_IDS as readonly string[]).includes(s);
/** The reef the game has always begun on. Its ground, animals and light are its own; the other seven replace them. */
export const HOME_REGION = 'caribbean' satisfies SeaId;
/** The middle of every region, and how far from it the next sea begins, metres. */
export const CENTRE = { x: 14, z: -22 } as const, BORDER = 108;

export interface Region {
  id: RegionId; name: string; /** Fits the pill on a phone. */ short: string; lat: number; lon: number; blurb: string; color: string;
  /** Metres from the shallowest ground to the deepest. */ depths: readonly [number, number];
  /** Which sea lies over each edge. */ next: Record<Compass, SeaId>;
  /** Where fast travel puts you, from the middle: x, y, z, heading. */ arrive: readonly [number, number, number, number];
  /** Light, water and sky. The home reef uses its country's. */ climate: Climate | null;
  /** Colour the seabed is dyed, linear, and how strongly. */ ground: readonly [number, number, number, number];
  /** Standing weather, 0..1. */ aurora?: number; ice?: number;
  /** Animals that would not be here. */ absent?: readonly OceanForm[];
}
const land = (sand: [number, number, number], rock: [number, number, number]): Climate['land'] => ({ sand, rock, veg: [0.14, 0.22, 0.08], snowline: 999, stackWide: 1, stackTall: 0.01 });

export const REGIONS: Record<RegionId, Region> = {
  caribbean: {
    id: 'caribbean', name: 'Caribbean Reef', short: 'Caribbean', lat: 18, lon: -66, color: '#3FE0D0', depths: [0, 52], blurb: 'Turquoise shallows over a living coral reef, warm light, and Spanish gold beyond the drop-off.',
    next: { N: 'chesapeake', E: 'mediterranean', S: 'antarctica', W: 'pacific' }, arrive: [-12.5, -5.6, 39, 0.02], climate: null, ground: [1, 1, 1, 0],
  },
  chesapeake: {
    id: 'chesapeake', name: 'Chesapeake Bay', short: 'Chesapeake', lat: 38, lon: -76, color: '#4FCB9B', depths: [6, 25], blurb: 'Emerald estuary water, oyster reefs and working-boat history below the fossil-packed Calvert Cliffs.',
    next: { N: 'arctic', E: 'mediterranean', S: 'caribbean', W: 'pacific' }, arrive: [0, -8, 34, 0], ground: [0.52, 0.47, 0.30, 0.55], absent: ['whale', 'giant-squid', 'manta'],
    climate: { water: { surf: '#2FAE8C', pelagic: '#0C5A50', abyss: '#06302C', absorb: [0.052, 0.024, 0.034] }, light: { beam: [0.86, 1.0, 0.66], mood: [1.05, 0.8, 1.5, 0.9] }, sky: { zenith: [0.13, 0.34, 0.6], horizon: [0.72, 0.84, 0.86], haze: [0.98, 0.86, 0.68], light: [1.5, 1.36, 1.1], sun: [0.42, 0.7, -0.56], cloud: 0.04 }, land: land([0.72, 0.62, 0.42], [0.5, 0.42, 0.3]) },
  },
  mediterranean: {
    id: 'mediterranean', name: 'Mediterranean Sea', short: 'Mediterranean', lat: 36, lon: 18, color: '#4A8DFF', depths: [12, 42], blurb: 'Cobalt water and limestone arches, with the marble of an older world scattered beneath.',
    next: { N: 'arctic', E: 'mariana-trench', S: 'antarctica', W: 'caribbean' }, arrive: [6, -13, 40, 0], ground: [0.84, 0.78, 0.64, 0.6], absent: ['giant-squid'],
    climate: { water: { surf: '#1F8FD0', pelagic: '#0B3F86', abyss: '#071C4A', absorb: [0.040, 0.021, 0.0135] }, light: { beam: [0.86, 0.96, 1.0], mood: [1.3, 1.15, 0.7, 1.3] }, sky: { zenith: [0.08, 0.28, 0.66], horizon: [0.66, 0.82, 0.94], haze: [1.0, 0.88, 0.7], light: [1.68, 1.5, 1.22], sun: [0.36, 0.8, -0.48], cloud: -0.02 }, land: land([0.9, 0.82, 0.62], [0.74, 0.68, 0.56]) },
  },
  pacific: {
    id: 'pacific', name: 'Pacific Open Ocean', short: 'Pacific', lat: 24, lon: 140, color: '#3C6BFF', depths: [28, 135], blurb: 'Sapphire open water, canyons of giant kelp and a stepped pyramid nobody can quite explain.',
    next: { N: 'arctic', E: 'caribbean', S: 'great-barrier-reef', W: 'mariana-trench' }, arrive: [-12, -17, 8, 0.1], ground: [0.44, 0.48, 0.5, 0.45], absent: [],
    climate: { water: { surf: '#1C7CC4', pelagic: '#08357A', abyss: '#04143C', absorb: [0.044, 0.0205, 0.0125] }, light: { beam: [0.72, 0.94, 1.0], mood: [1.4, 1.0, 0.9, 1.3] }, sky: { zenith: [0.07, 0.26, 0.6], horizon: [0.6, 0.8, 0.92], haze: [0.96, 0.86, 0.74], light: [1.6, 1.44, 1.2], sun: [0.4, 0.78, -0.48], cloud: 0.02 }, land: land([0.6, 0.62, 0.58], [0.26, 0.28, 0.3]) },
  },
  antarctica: {
    id: 'antarctica', name: 'Antarctica', short: 'Antarctica', lat: -74, lon: -62, color: '#8FE9FF', depths: [22, 125], blurb: 'Icebergs overhead, a ceiling of glowing ice, and a frozen seabed that remembers sea dragons.',
    next: { N: 'caribbean', E: 'great-barrier-reef', S: 'pacific', W: 'mediterranean' }, arrive: [6, -13, 44, 0.12], ground: [0.50, 0.60, 0.68, 0.72], ice: 0.35, absent: ['turtle', 'manta'],
    climate: { water: { surf: '#48C4DA', pelagic: '#124E8C', abyss: '#0A2354', absorb: [0.046, 0.0215, 0.0145] }, light: { beam: [0.66, 0.96, 1.0], mood: [1.5, 0.7, 1.1, 1.15] }, sky: { zenith: [0.26, 0.46, 0.74], horizon: [0.84, 0.92, 0.98], haze: [1.02, 0.95, 0.92], light: [1.5, 1.46, 1.46], sun: [0.5, 0.6, -0.62], cloud: 0.05 }, land: land([0.76, 0.82, 0.88], [0.3, 0.34, 0.4]) },
  },
  arctic: {
    id: 'arctic', name: 'Arctic Ocean', short: 'Arctic', lat: 79, lon: 15, color: '#7BE8C4', depths: [10, 60], blurb: 'Pack ice, crystal arches and the aurora pouring green light through the floes.',
    next: { N: 'pacific', E: 'mariana-trench', S: 'mediterranean', W: 'chesapeake' }, arrive: [2, -12, 42, 0], ground: [0.30, 0.38, 0.46, 0.7], aurora: 0.42, ice: 0.25, absent: ['turtle', 'manta', 'squid'],
    climate: { water: { surf: '#3A9CC8', pelagic: '#0E3F7C', abyss: '#071A44', absorb: [0.048, 0.022, 0.0155] }, light: { beam: [0.62, 1.0, 0.88], mood: [1.2, 0.7, 1.2, 1.05] }, sky: { zenith: [0.12, 0.24, 0.48], horizon: [0.62, 0.72, 0.84], haze: [0.96, 0.72, 0.66], light: [1.36, 1.3, 1.32], sun: [0.58, 0.44, -0.68], cloud: 0.02 }, land: land([0.5, 0.56, 0.64], [0.16, 0.18, 0.22]) },
  },
  'great-barrier-reef': {
    id: 'great-barrier-reef', name: 'Great Barrier Reef', short: 'Barrier Reef', lat: -18, lon: 147, color: '#FF8FC0', depths: [8, 32], blurb: 'Crystal cyan water and towers of living coral, arched like the nave of a cathedral.',
    next: { N: 'mariana-trench', E: 'pacific', S: 'antarctica', W: 'mediterranean' }, arrive: [4, -9, 40, 0], ground: [0.92, 0.84, 0.68, 0.5], absent: ['giant-squid'],
    climate: { water: { surf: '#25C4D6', pelagic: '#0A6494', abyss: '#07304F', absorb: [0.034, 0.0165, 0.0135] }, light: { beam: [0.94, 1.0, 0.86], mood: [1.25, 1.3, 0.7, 1.35] }, sky: { zenith: [0.08, 0.34, 0.72], horizon: [0.66, 0.86, 0.94], haze: [1.0, 0.9, 0.7], light: [1.7, 1.52, 1.22], sun: [0.38, 0.8, -0.46], cloud: -0.02 }, land: land([0.96, 0.84, 0.6], [0.56, 0.42, 0.34]) },
  },
  'mariana-trench': {
    id: 'mariana-trench', name: 'Mariana Abyssal Trench', short: 'Mariana Trench', lat: 11, lon: 142, color: '#FF9A4A', depths: [30, 162], blurb: 'Volcanic walls fall away past every kind of darkness, to chimneys that burn at the bottom.',
    next: { N: 'arctic', E: 'pacific', S: 'great-barrier-reef', W: 'mediterranean' }, arrive: [2, -14, 44, 0], ground: [0.17, 0.155, 0.17, 0.86], absent: ['turtle', 'manta'],
    climate: { water: { surf: '#1B74BC', pelagic: '#092E70', abyss: '#040F30', absorb: [0.046, 0.0215, 0.013] }, light: { beam: [0.7, 0.92, 1.0], mood: [1.3, 0.9, 1.3, 1.2] }, sky: { zenith: [0.07, 0.25, 0.58], horizon: [0.6, 0.79, 0.9], haze: [0.94, 0.84, 0.74], light: [1.56, 1.42, 1.2], sun: [0.34, 0.84, -0.42], cloud: 0.04 }, land: land([0.3, 0.28, 0.28], [0.12, 0.11, 0.12]) },
  },
  /* Its own light is only the blue of the middle of a crossing; at either end it takes that of the sea nearby. See Voyage. */
  [OPEN]: {
    id: OPEN, name: 'Open Ocean', short: 'Open Ocean', lat: 0, lon: -30, color: '#5FA8FF', depths: [16, 125], blurb: 'Blue water from one horizon to the other, and the great currents that run through it.',
    next: { N: 'arctic', E: 'mediterranean', S: 'antarctica', W: 'pacific' }, arrive: [0, -6, 0, 0], ground: [0.30, 0.36, 0.44, 0.55], absent: ['fish', 'octopus', 'sea-lion', 'human'],
    climate: { water: { surf: '#1B86D2', pelagic: '#07397F', abyss: '#04163F', absorb: [0.040, 0.0185, 0.0112] }, light: { beam: [0.74, 0.95, 1.0], mood: [1.5, 1.05, 0.9, 1.4] }, sky: { zenith: [0.07, 0.27, 0.64], horizon: [0.62, 0.81, 0.94], haze: [1.0, 0.86, 0.72], light: [1.66, 1.48, 1.2], sun: [0.38, 0.74, -0.55], cloud: 0.02 }, land: land([0.6, 0.62, 0.58], [0.26, 0.28, 0.3]) },
  },
};

/** Which edge a point is over: north is -z, east is +x. */
export function compassOf(dx: number, dz: number): Compass { return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'E' : 'W') : dz > 0 ? 'S' : 'N'; }
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
/** Eight points of the compass, for a readout. */
export const bearing = (dx: number, dz: number) => POINTS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];

/** Something that owns GPU memory and can give it all back. */
export interface RegionScene { readonly id: RegionId; dispose(): void }
/** Holds the one region you are in. The next is built beside it and the last is given back a piece at a time (see Crossing), so nothing adds up however far you travel. */
export class RegionStreamer<S extends RegionScene> {
  private held: S | null = null; loads = 0; unloads = 0;
  get scene() { return this.held; } get active(): RegionId | null { return this.held?.id ?? null; } get loaded(): RegionId[] { return this.held ? [this.held.id] : []; }
  /** Put a finished region in place. @returns the one it replaces, to be given back. */ swap(next: S): S | null { const was = this.held; this.held = next; this.loads++; if (was) this.unloads++; return was; }
}

export const WORLD_KEY = 'echotide.world.v1';
export type Quality = 'auto' | 'high' | 'medium' | 'low';
export const QUALITIES: readonly Quality[] = ['auto', 'high', 'medium', 'low'];
/** Where you have been, what you have found and how it should look, kept in this browser. */
export class WorldSave {
  readonly regions = new Set<RegionId>(); readonly found = new Set<string>(); quality: Quality = 'auto';
  constructor() {
    let raw: { regions?: unknown; found?: unknown; quality?: unknown } | null = null; try { raw = JSON.parse(localStorage.getItem(WORLD_KEY) ?? 'null'); } catch { /* private mode, or a damaged save */ }
    if (!raw || typeof raw !== 'object') return; if (Array.isArray(raw.regions)) for (const r of raw.regions) if (isRegion(r)) this.regions.add(r); if (Array.isArray(raw.found)) for (const f of raw.found) if (typeof f === 'string') this.found.add(f); if (QUALITIES.includes(raw.quality as Quality)) this.quality = raw.quality as Quality;
  }
  /** For a save file, and back again: what a save knows is added to what is here, so loading an old one never loses anything. */
  get data() { return { regions: [...this.regions], found: [...this.found] }; }
  absorb(raw: unknown) { const o = (raw && typeof raw === 'object' ? raw : {}) as { regions?: unknown; found?: unknown }; if (Array.isArray(o.regions)) for (const r of o.regions) if (isRegion(r)) this.regions.add(r); if (Array.isArray(o.found)) for (const f of o.found) if (typeof f === 'string') this.found.add(f); this.write(); }
  write() { try { localStorage.setItem(WORLD_KEY, JSON.stringify({ regions: [...this.regions], found: [...this.found], quality: this.quality })); } catch { /* private mode */ } }
  /** @returns true the first time. */ visit(r: RegionId) { if (this.regions.has(r)) return false; this.regions.add(r); this.write(); return true; }
  find(id: string) { if (this.found.has(id)) return false; this.found.add(id); this.write(); return true; }
}
