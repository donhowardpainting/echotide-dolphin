import { smooth } from './math';

export type BiomeId = 'shallows' | 'kelp' | 'abyss' | 'wreck';
type RGB = [number, number, number];
/** What a biome does to the light and water of whatever country it lies off. */
export interface Tint { surf: string; pelagic: string; abyss: string; absorb: RGB; mood: [beams: number, caustics: number, plankton: number, clarity: number]; beam: RGB; /** Living light, and how far the day is shut out. */ bio: number; night: number; /** How completely it replaces the country's own water. */ hold: number }
export interface BiomeDef {
  id: BiomeId; name: string; /** Fits a pill on a phone. */ short: string; blurb: string; color: string;
  /** Centre and radius of the ground it covers. The shallows are everything else. */ x: number; z: number; r: number;
  /** Where fast travel puts you: a place and a heading. */ warp: [x: number, y: number, z: number, yaw: number]; tint: Tint | null;
}
export const BIOMES: Record<BiomeId, BiomeDef> = {
  shallows: { id: 'shallows', name: 'Sunlit Coral Shallows', short: 'Coral Shallows', blurb: 'Bright water, branching coral and drifting schools', color: '#6CF6FF', x: 0, z: 0, r: 0, warp: [1.5, -5.6, 17, 0.02], tint: null },
  kelp: { id: 'kelp', name: 'Kelp Forest Canyon', short: 'Kelp Canyon', blurb: 'Ride the green current between the walls', color: '#7BE0A8', x: 14, z: 90, r: 38, warp: [13, -11, 66, Math.PI],
    tint: { surf: '#35B98A', pelagic: '#0C5A48', abyss: '#052C26', absorb: [0.056, 0.0225, 0.034], mood: [1.35, 0.85, 1.6, 0.95], beam: [0.78, 1.0, 0.55], bio: 0, night: 0, hold: 0.94 } },
  abyss: { id: 'abyss', name: 'Bioluminescent Abyss', short: 'Glowing Abyss', blurb: 'Living light. Ride the vents to rise and recover', color: '#C79BFF', x: 132, z: -20, r: 52, warp: [112, -40, -6, -1.1],
    tint: { surf: '#2A4BC0', pelagic: '#0D1B5E', abyss: '#050728', absorb: [0.034, 0.028, 0.013], mood: [0.12, 0.1, 2.2, 0.62], beam: [0.4, 0.5, 1.0], bio: 0.42, night: 0.62, hold: 0.97 } },
  wreck: { id: 'wreck', name: 'Sunken Shipwreck Trench', short: 'Shipwreck Trench', blurb: 'Break crates and crystals open with your abilities', color: '#FFB84D', x: 20, z: -150, r: 48, warp: [20, -24, -119, 0.02],
    tint: { surf: '#6F9FB4', pelagic: '#2A4E66', abyss: '#0C1E2E', absorb: [0.040, 0.029, 0.024], mood: [1.05, 0.55, 1.2, 1.0], beam: [0.78, 0.90, 1.0], bio: 0, night: 0, hold: 0.9 } },
};
export const BIOME_IDS = Object.keys(BIOMES) as BiomeId[];
/** The three places away from the reef. */
export const SITES = [BIOMES.kelp, BIOMES.abyss, BIOMES.wreck] as const;
export const isBiome = (s: unknown): s is BiomeId => typeof s === 'string' && s in BIOMES;

/** 0 outside, 1 well inside. */
export const presence = (b: BiomeDef, x: number, z: number) => (b.r ? 1 - smooth(b.r * 0.7, b.r * 1.12, Math.hypot(x - b.x, z - b.z)) : 0);
/** Which biome this ground belongs to. */
export function biomeAt(x: number, z: number): BiomeId { for (const b of SITES) if (presence(b, x, z) > 0.5) return b.id; return 'shallows'; }
/** Where the kelp canyon runs. */
export const canyonX = (z: number) => 14 + 6 * Math.sin((z - 90) * 0.07);
/** Ground that has been dug away since the reef was planted, where nothing older may stand. */
export const dug = (x: number, z: number) => presence(BIOMES.kelp, x, z) > 0.02 || presence(BIOMES.wreck, x, z) > 0.02;
