import type { Discovery } from '../core/discoveries';
import type { RegionId } from '../core/regions';

export type WonderKind = 'glow' | 'cave' | 'ridge' | 'icon';
type RGB = readonly [number, number, number];
/** What the water does to the light near a wonder. Nothing here has an edge you can see. */
export interface WonderMood {
  /** Metres from its heart, across, where it is felt in full and where it is gone. */ within: readonly [number, number]; /** Metres down over which it comes on, if it is only felt below. */ under?: readonly [number, number];
  /** Day shut out, and living light, 0..1. */ night: number; bio: number; /** Water colours in linear light, and how strongly they take over. */ water: readonly [surf: RGB, pelagic: RGB, abyss: RGB]; dye: number; /** Share of the sunbeams that is left. */ beams: number;
}
export interface Wonder {
  /** The same as its entry in the codex. */ id: string; kind: WonderKind; /** Where it is on the real Earth. */ place: string; lat: number; lon: number; /** How deep the real one is, in words. */ real: string;
  /** Moves its mark on the World Map clear of its neighbours, in map units. */ nudge?: readonly [number, number]; /** How near before its fine detail is built, metres. */ reach: number; mood?: WonderMood;
  /** Radius of the water that lights up where something swims, 0 if none does. */ trail?: number;
}
const S = Math.PI;
const NIGHT: WonderMood['water'] = [[0.012, 0.075, 0.20], [0.004, 0.022, 0.075], [0.001, 0.006, 0.026]];

/** Places in the codex that the wonders add. Two of the ten, the vents and the kelp, were in it already and are built on. */
export const NEW_WONDERS: readonly Discovery[] = [
  { id: 'mosquito-bay', name: 'Mosquito Bay, Vieques', short: 'Mosquito Bay', region: 'caribbean', depth: 3, category: 'wonder', at: [-60, 68], rise: 3.4, r: 17, view: [S * 0.32, 8, 0.2], pad: 0, hint: 'A cove ringed with mangroves, where the water answers every movement', fact: 'This bay in Puerto Rico was named the brightest glowing bay on Earth. Each litre can hold over 100,000 dinoflagellates, single cells called Pyrodinium bahamense that flash blue when the water moves.' },
  { id: 'maldives-sea-of-stars', name: 'Maldives Sea of Stars', short: 'Sea of Stars', region: 'great-barrier-reef', depth: 2.4, category: 'wonder', at: [-58, 37], rise: 3, r: 17, view: [S * 1.06, 9, 0.2], pad: 0, hint: 'A sandbank where the night sky seems to have fallen into the surf', fact: 'On some nights the beaches of the Maldives glitter blue. Plankton in the waves flash when the water breaks, and the light may startle small grazers that would eat them.' },
  { id: 'deep-sea-lights', name: 'Lanterns of the Midnight Zone', short: 'Midnight Lanterns', region: 'mariana-trench', depth: 88, category: 'wonder', at: [6, 2], rise: 66, r: 20, view: [S * 0.94, 11, 0.4], pad: 0, hint: 'Something down there is fishing with a light', fact: 'About three quarters of the animals in open water make their own light. A deep-sea anglerfish keeps glowing bacteria in her lure, and lanternfish wear rows of light organs called photophores.' },
  { id: 'yucatan-cenote', name: 'Yucatán Cenote', short: 'Yucatán Cenote', region: 'caribbean', depth: 12, category: 'wonder', at: [-58, -70], rise: 9, r: 14, view: [S * 0.826, 11.5, -1], pad: 0, hint: 'A doorway in the limestone, and daylight falling through the roof', fact: 'Mexico’s Yucatán has thousands of these flooded sinkholes. A ring of them traces the crater of the asteroid that ended the dinosaurs. Fresh water floats on salt below, and the shimmering line where they meet is a halocline.' },
  { id: 'great-blue-hole', name: 'Great Blue Hole, Belize', short: 'Great Blue Hole', region: 'caribbean', depth: 14, category: 'wonder', at: [-12, -72], rise: 34, r: 19, view: [S * 1.5, 17.5, 7.4], pad: 0, hint: 'A perfect circle of darker blue in the shallows', fact: 'About 300 metres across and 125 metres deep. It began as a dry cave in the ice ages, which is why stalactites hang 40 metres down: they can only grow in air. The roof fell in, and then the sea rose over it.' },
  { id: 'mid-atlantic-ridge', name: 'Mid-Atlantic Ridge', short: 'Mid-Atlantic Ridge', region: 'arctic', depth: 45, category: 'wonder', at: [45, -62], rise: 12, r: 24, view: [S, 21, 3.4], pad: 0, hint: 'Two lines of drowned mountains, and a crack of fire between them', fact: 'The longest mountain range on Earth is under water. This part runs some 16,000 km from the Arctic almost to Antarctica. In its rift valley two plates move apart about as fast as fingernails grow, and lava fills the gap.' },
  { id: 'coral-spawning', name: 'Great Barrier Reef Coral Spawning', short: 'Coral Spawning', region: 'great-barrier-reef', depth: 13, category: 'wonder', at: [52, 20], rise: 7.5, r: 17, view: [S * 0.92, 13, 0.4], pad: 20, hint: 'Once a year, on the same few nights, it snows upward', fact: 'A few nights after a full moon in spring, over 100 kinds of coral let go of their eggs and sperm almost at the same time. The pink bundles float to the surface, where they break open and mix.' },
  { id: 'glacial-ice-caves', name: 'Antarctic Glacial Ice Caves', short: 'Glacial Ice Caves', region: 'antarctica', depth: 19, category: 'wonder', at: [-62, -36], rise: 9, r: 16, view: [S, 15, -0.6], pad: 24, hint: 'A blue so deep that it seems to be lit from inside', fact: 'Waves and melting carve caves into tongues of glacier ice that float on the sea. The Erebus tongue near Ross Island reaches 11 km out from the shore. Old ice has had its bubbles squeezed out, so only blue light gets through.' },
];

/** The ten, in the order they are listed. */
export const WONDERS: readonly Wonder[] = [
  { id: 'mosquito-bay', kind: 'glow', place: 'Vieques, Puerto Rico', lat: 18.1, lon: -65.44, real: 'About 4 m deep', nudge: [20, -13], reach: 56, trail: 25, mood: { within: [19, 36], night: 0.97, bio: 0.42, water: NIGHT, dye: 0.9, beams: 0.06 } },
  { id: 'maldives-sea-of-stars', kind: 'glow', place: 'Raa Atoll, Maldives', lat: 5.6, lon: 72.9, real: 'The top metre or two', reach: 58, trail: 26, mood: { within: [20, 38], night: 0.97, bio: 0.6, water: NIGHT, dye: 0.9, beams: 0.04 } },
  { id: 'deep-sea-lights', kind: 'glow', place: 'Open ocean, worldwide', lat: 15, lon: 146, real: '200 to 1,000 m and deeper', nudge: [16, -10], reach: 62 },
  { id: 'yucatan-cenote', kind: 'cave', place: 'Quintana Roo, Mexico', lat: 20.4, lon: -87.4, real: 'Many are 10 to over 100 m deep', nudge: [-7, -9], reach: 52, mood: { within: [12, 18], under: [2, 6], night: 0.22, bio: 0, water: [[0.02, 0.36, 0.44], [0.006, 0.10, 0.15], [0.002, 0.03, 0.055]], dye: 0.85, beams: 1.35 } },
  { id: 'great-blue-hole', kind: 'cave', place: 'Lighthouse Reef, Belize', lat: 17.32, lon: -87.53, real: 'About 125 m deep', nudge: [4, 13], reach: 58, mood: { within: [11, 15], under: [10, 26], night: 0.22, bio: 0, water: [[0.02, 0.20, 0.55], [0.006, 0.05, 0.22], [0.002, 0.012, 0.075]], dye: 0.8, beams: 0.7 } },
  { id: 'mid-atlantic-ridge', kind: 'ridge', place: 'North of Iceland, towards the Arctic', lat: 71, lon: -8, real: 'Crest about 2,500 m deep', reach: 66, mood: { within: [22, 52], under: [14, 34], night: 0.42, bio: 0, water: [[0.03, 0.10, 0.17], [0.014, 0.034, 0.062], [0.010, 0.010, 0.020]], dye: 0.85, beams: 0.35 } },
  { id: 'hydrothermal-vents', kind: 'ridge', place: 'Mariana Arc, western Pacific', lat: 18, lon: 145, real: 'Up to about 5,000 m deep', nudge: [-26, -5], reach: 60 },
  { id: 'kelp-cathedral', kind: 'icon', place: 'Channel Islands, California', lat: 34, lon: -119.8, real: 'Grows from 5 to 30 m or more', nudge: [-8, 4], reach: 58 },
  { id: 'coral-spawning', kind: 'icon', place: 'Great Barrier Reef, Australia', lat: -16.5, lon: 146, real: 'Most of it above 20 m', nudge: [27, -13], reach: 56, mood: { within: [16, 34], night: 0.5, bio: 0.12, water: [[0.02, 0.12, 0.28], [0.007, 0.040, 0.12], [0.002, 0.012, 0.045]], dye: 0.75, beams: 0.35 } },
  { id: 'glacial-ice-caves', kind: 'icon', place: 'Erebus Ice Tongue, Antarctica', lat: -77.7, lon: 166.7, real: 'From the surface to about 300 m', reach: 56, mood: { within: [10, 20], under: [4, 8], night: 0, bio: 0, water: [[0.014, 0.12, 0.50], [0.004, 0.032, 0.20], [0.001, 0.010, 0.075]], dye: 0.85, beams: 1.1 } },
];
const BY = new Map(WONDERS.map((w) => [w.id, w]));
export const wonder = (id: string) => BY.get(id);
export const isWonder = (id: unknown): id is string => typeof id === 'string' && BY.has(id);

/** The living lights are met wherever a sea is deep enough, not only at the place in the codex: x east and z south of the middle, and metres down. */
export const HAUNTS: readonly { of: string; region: RegionId; at: readonly [number, number]; depth: number }[] = [
  { of: 'deep-sea-lights', region: 'pacific', at: [84, -8], depth: 96 }, { of: 'deep-sea-lights', region: 'antarctica', at: [2, 88], depth: 90 },
];
