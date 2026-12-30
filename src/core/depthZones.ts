import { clamp, lerp, smooth } from './math';

export type ZoneId = 'sunlit' | 'twilight' | 'midnight' | 'abyssal';
export interface DepthZone { id: ZoneId; /** Fits the meter. */ short: string; name: string; from: number; to: number; color: string; about: string }
/** One world unit is one metre, and the surface is at y = 0, so depth is simply how far down you are. */
export const ZONES: readonly DepthZone[] = [
  { id: 'sunlit', short: 'Sunlit', name: 'Sunlit Zone', from: 0, to: 20, color: '#5FE3E6', about: 'Sunbeams, caustics and colour' },
  { id: 'twilight', short: 'Twilight', name: 'Twilight Zone', from: 20, to: 55, color: '#5B7CFA', about: 'The beams fade and the first living lights appear' },
  { id: 'midnight', short: 'Midnight', name: 'Midnight Zone', from: 55, to: 110, color: '#7A5CFF', about: 'No daylight. Everything that glows here is alive' },
  { id: 'abyssal', short: 'Abyssal', name: 'Abyssal Trench', from: 110, to: 165, color: '#FF9A4A', about: 'Black water, crushing pressure and volcanic fire' },
];
/** The bottom of the meter, metres. */
export const DEEPEST = 165;
export const depthOf = (y: number) => Math.max(0, -y);
export const zoneAt = (depth: number): DepthZone => ZONES.find((z) => depth < z.to) ?? ZONES[ZONES.length - 1];

/** What a depth does to the light: all of it continuous, so no zone has an edge you can see. */
export interface DepthMood {
  /** Daylight shut out, 0..1. */ night: number; /** Living light, 0..1. */ bio: number; /** Sunbeams and caustics that still reach here, 0..1. */ beams: number;
  /** How far the water lets you see, against the surface. */ clarity: number; /** How far the water has turned to `water`, 0..1. */ dye: number; water: readonly [surf: RGB, pelagic: RGB, abyss: RGB]; /** The dolphin's own headlamp, 0..1. */ lamp: number;
}
type RGB = readonly [number, number, number];
interface Stop { d: number; night: number; bio: number; beams: number; clarity: number; dye: number; water: readonly [RGB, RGB, RGB] }
/** Water colours in linear light. */
const STOPS: readonly Stop[] = [
  { d: 0, night: 0, bio: 0, beams: 1, clarity: 1, dye: 0, water: [[0.02, 0.11, 0.42], [0.008, 0.030, 0.16], [0.003, 0.009, 0.055]] },
  { d: 20, night: 0, bio: 0, beams: 0.9, clarity: 1, dye: 0.06, water: [[0.02, 0.11, 0.42], [0.008, 0.030, 0.16], [0.003, 0.009, 0.055]] },
  { d: 38, night: 0.2, bio: 0.07, beams: 0.5, clarity: 0.95, dye: 0.5, water: [[0.018, 0.085, 0.36], [0.007, 0.024, 0.14], [0.002, 0.007, 0.045]] },
  { d: 55, night: 0.5, bio: 0.13, beams: 0.16, clarity: 0.86, dye: 0.8, water: [[0.010, 0.045, 0.21], [0.004, 0.014, 0.085], [0.001, 0.004, 0.025]] },
  { d: 85, night: 0.76, bio: 0.17, beams: 0.02, clarity: 0.76, dye: 0.95, water: [[0.004, 0.018, 0.085], [0.002, 0.007, 0.040], [0.0006, 0.002, 0.012]] },
  { d: 110, night: 0.88, bio: 0.2, beams: 0, clarity: 0.72, dye: 1, water: [[0.003, 0.010, 0.042], [0.0014, 0.0045, 0.022], [0.0005, 0.0012, 0.006]] },
  { d: 140, night: 0.92, bio: 0.24, beams: 0, clarity: 0.72, dye: 1, water: [[0.004, 0.006, 0.020], [0.0018, 0.003, 0.012], [0.0005, 0.0008, 0.003]] },
];
const mix3 = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export function moodAt(depth: number): DepthMood {
  const d = clamp(depth, 0, STOPS[STOPS.length - 1].d), i = Math.max(1, STOPS.findIndex((s) => d <= s.d)), a = STOPS[i - 1], b = STOPS[i], k = (d - a.d) / (b.d - a.d), of = (f: 'night' | 'bio' | 'beams' | 'clarity' | 'dye') => lerp(a[f], b[f], k);
  return { night: of('night'), bio: of('bio'), beams: of('beams'), clarity: of('clarity'), dye: of('dye'), water: [mix3(a.water[0], b.water[0], k), mix3(a.water[1], b.water[1], k), mix3(a.water[2], b.water[2], k)], lamp: smooth(36, 80, depth) };
}
