import { FUNGI, HOLLOW } from '../fungi/fungi';
import { NEW_WONDERS } from '../wonders/wondersData';
import { zoneAt } from './depthZones';
import { REGIONS, type RegionId, type WorldSave } from './regions';

export type DiscoveryCategory = 'ruin' | 'fossil' | 'wreck' | 'wonder' | 'fungus';
export const CATEGORIES: Record<DiscoveryCategory, { one: string; many: string; color: string; icon: string }> = {
  ruin: { one: 'Ruin', many: 'Ruins', color: '#FFD27A', icon: '<path d="M4 20h16M6 20V9M10 20V9M14 20V9M18 20V9M4 9h16L12 4z"/>' },
  fossil: { one: 'Fossil', many: 'Fossils', color: '#E9C9A2', icon: '<path d="M12 21a9 9 0 1 1 9-9c0 4-3 6.500-6.500 6.500S8.500 16 8.500 12.500 11 8 13 8s3.500 1.500 3.500 3.500-1 2.500-2.500 2.500"/>' },
  wreck: { one: 'Wreck', many: 'Wrecks', color: '#FF9F7A', icon: '<path d="M3 14h18l-3 6H7zM11 14V3l7 8h-7M8 14V7"/>' },
  wonder: { one: 'Wonder', many: 'Wonders', color: '#7CF0FF', icon: '<path d="M4 20V12a8 8 0 0 1 16 0v8M8.500 20v-7a3.500 3.500 0 0 1 7 0v7M2.500 20h19"/>' },
  fungus: { one: 'Fungus', many: 'Fungi & Slime Molds', color: '#B6FF8A', icon: '<path d="M3 12c0-5 4-8.500 9-8.500s9 3.500 9 8.500c-3 1.200-15 1.200-18 0M10 12.800V20h4v-7.200"/>' },
};
export const isCategory = (s: unknown): s is DiscoveryCategory => typeof s === 'string' && s in CATEGORIES;

export interface Discovery {
  id: string; name: string; /** For a readout with little room. */ short: string; region: RegionId; /** Metres down to its heart. */ depth: number; category: DiscoveryCategory;
  /** From the middle of the region: x east, z south. */ at: readonly [x: number, z: number]; /** How far its heart stands above the ground it is on. */ rise: number;
  /** How near counts as finding it. */ r: number; /** The best place to see it from: compass angle (0 is north of it, looking south; clockwise) and metres. */ view: readonly [angle: number, metres: number, /** And from how far above its heart. */ up?: number];
  /** Radius of the level ground laid for it, or 0 to stand on the seabed as it is. */ pad: number;
  /** Down in Mycelium Hollow, and not in the sea at all: `at` and `rise` are measured there. */ hollow?: true;
  /** Shown before it is found. */ hint: string; fact: string;
}
const S = Math.PI;
export const DISCOVERIES: readonly Discovery[] = [
  { id: 'yonaguni-pyramid', name: 'Yonaguni Sunken Step Pyramid', short: 'Yonaguni Step Pyramid', region: 'pacific', depth: 28, category: 'ruin', at: [-22, -34], rise: 7, r: 18, view: [S * 0.86, 17.5, 1.5], pad: 26, hint: 'Right angles where the sea never makes any', fact: 'Off Japan’s Yonaguni island, divers found stone terraces with corners so sharp that people still argue whether nature or ancient hands cut them.' },
  { id: 'poseidon-temple', name: 'Sunken Temple of Poseidon', short: 'Temple of Poseidon', region: 'mediterranean', depth: 22, category: 'ruin', at: [-34, -26], rise: 4.5, r: 18, view: [S * 0.84, 16, 1], pad: 22, hint: 'White marble that has not felt the sun for two thousand years', fact: 'Greek sailors promised Poseidon gifts for calm water. Earthquakes and rising seas have since drowned whole harbours, columns and all.' },
  { id: 'atlantean-obelisk', name: 'Caribbean Sunken Obelisk', short: 'Sunken Obelisk', region: 'caribbean', depth: 18, category: 'ruin', at: [36, 70], rise: 5, r: 14, view: [S * 0.8, 11.5, 0.5], pad: 0, hint: 'A lone finger of carved stone in a ring of light', fact: 'Limestone is built from ancient reefs. This obelisk was carved from coral that lived millions of years ago, and now coral lives on it again.' },
  { id: 'megalodon-tooth', name: 'Giant Megalodon Tooth', short: 'Megalodon Tooth', region: 'chesapeake', depth: 14, category: 'fossil', at: [-26, -40], rise: 3, r: 14, view: [S * 0.93, 12, 1], pad: 16, hint: 'Something with a serrated edge is stuck in the cliff', fact: 'Calvert Cliffs in Maryland shed megalodon teeth onto the beach after every storm. They fell to a shallow sea floor here 10 to 20 million years ago.' },
  { id: 'giant-ammonite', name: 'Colossal Ammonite Spiral', short: 'Ammonite Spiral', region: 'mediterranean', depth: 34, category: 'fossil', at: [44, 18], rise: 3.4, r: 14, view: [S * 1.05, 11], pad: 18, hint: 'A coil wound tighter than any rope', fact: 'Ammonites were relatives of squid that lived in the last room of their shell and filled the others with gas to float. The largest were over two metres across.' },
  { id: 'ichthyosaur-skeleton', name: 'Antarctic Ichthyosaur Skeleton', short: 'Ichthyosaur Skeleton', region: 'antarctica', depth: 42, category: 'fossil', at: [46, 14], rise: 2, r: 16, view: [S * 1.1, 10, 1.6], pad: 20, hint: 'Ribs, row upon row, under a dusting of frost', fact: 'Ichthyosaurs were reptiles shaped like dolphins, and some had eyes bigger than dinner plates. They swam here when Antarctica had forests, not ice.' },
  { id: 'trilobite-bed', name: 'Ancient Trilobite Fossil Bed', short: 'Trilobite Bed', region: 'arctic', depth: 30, category: 'fossil', at: [-30, 6], rise: 1.8, r: 14, view: [S * 0.97, 8, 3.6], pad: 18, hint: 'Many-legged shadows pressed into dark slate', fact: 'Trilobites had some of the first real eyes on Earth, with lenses made of crystal. They lasted almost 300 million years, longer than the dinosaurs.' },
  { id: 'spanish-galleon', name: 'Sunken Spanish Galleon', short: 'Spanish Galleon', region: 'caribbean', depth: 24, category: 'wreck', at: [31, -44], rise: 3.6, r: 18, view: [S * 0.44, 15.5, 2.2], pad: 0, hint: 'A glint of gold on the slope beyond the reef', fact: 'Treasure fleets carried New World silver home through hurricane season. A single storm in 1715 sank eleven ships off Florida, and coins still wash up.' },
  { id: 'polar-schooner', name: 'Endurance-Class Polar Schooner', short: 'Polar Schooner', region: 'antarctica', depth: 32, category: 'wreck', at: [-36, 26], rise: 3.4, r: 18, view: [S * 1.13, 15.5, 1.5], pad: 24, hint: 'Timbers the cold has kept almost new', fact: 'Shackleton’s Endurance was found in 2022, 3,008 metres down and barely decayed. The worms that eat wooden ships cannot live in water this cold.' },
  { id: 'chesapeake-skipjack', name: 'Historic Chesapeake Skipjack', short: 'Chesapeake Skipjack', region: 'chesapeake', depth: 12, category: 'wreck', at: [30, 4], rise: 2.6, r: 14, view: [S * 1.24, 10.5, 1.2], pad: 18, hint: 'A sail dredger that went to join the oysters', fact: 'Skipjacks dredged oysters under sail because Maryland law banned engines. Oysters were once so many they could filter the whole Bay in about a week.' },
  { id: 'under-ice-cathedral', name: 'Antarctic Under-Ice Cathedral', short: 'Under-Ice Cathedral', region: 'antarctica', depth: 16, category: 'wonder', at: [-8, -44], rise: 10, r: 18, view: [S, 19], pad: 24, hint: 'Blue light pouring down between pillars of ice', fact: 'Glacier ice looks blue because it is so dense that it swallows red light. Whole communities of algae live upside down on the underside of the shelf.' },
  { id: 'coral-cathedral', name: 'Great Coral Cathedral', short: 'Coral Cathedral', region: 'great-barrier-reef', depth: 15, category: 'wonder', at: [-10, -36], rise: 8, r: 18, view: [S, 19], pad: 24, hint: 'Arches that are still growing', fact: 'The Great Barrier Reef is the largest thing ever built by living creatures, and can be seen from space. Each coral polyp is about the size of a grain of rice.' },
  { id: 'sea-cave-grotto', name: 'Azure Sea Cave Grotto', short: 'Azure Grotto', region: 'mediterranean', depth: 19, category: 'wonder', at: [2, -66], rise: 5, r: 18, view: [S, 18], pad: 24, hint: 'A cave that glows from the inside', fact: 'In a blue grotto sunlight enters through an opening under the water, so it loses its red on the way and the whole cave glows turquoise.' },
  { id: 'kelp-cathedral', name: 'Giant Kelp Cathedral', short: 'Kelp Cathedral', region: 'pacific', depth: 26, category: 'wonder', at: [6, 30], rise: 9, r: 18, view: [S * 0.5, 17], pad: 24, hint: 'Pillars that sway, and reach for the sun', fact: 'Giant kelp can grow more than half a metre in one day. Little gas-filled floats hold each frond up, so it never needs a trunk.' },
  { id: 'hydrothermal-vents', name: 'Abyssal Black Smoker Vents', short: 'Black Smoker Vents', region: 'mariana-trench', depth: 128, category: 'wonder', at: [-10, -34], rise: 5, r: 18, view: [S, 15.5, 0.6], pad: 26, hint: 'Fire where no fire should burn', fact: 'Black smokers pour out water hotter than 350 °C, and the pressure stops it boiling. Giant tube worms, Riftia, crowd vents in the eastern Pacific: over two metres long, with no mouth, they are fed by bacteria inside them.' },
  ...NEW_WONDERS, ...FUNGI,
];
export const isDiscovery = (id: unknown): id is string => DISCOVERIES.some((d) => d.id === id);
export const discovery = (id: string) => DISCOVERIES.find((d) => d.id === id);
export const inRegion = (r: RegionId) => DISCOVERIES.filter((d) => d.region === r && !d.hollow);
/** The name of the place it is in. */ export const placeOf = (d: Discovery) => (d.hollow ? HOLLOW : REGIONS[d.region]);

/** What has been found so far. */
export class Discoveries {
  constructor(private readonly save: WorldSave) { for (const id of [...save.found]) if (!isDiscovery(id)) save.found.delete(id); }
  has(id: string) { return this.save.found.has(id); } find(id: string) { return this.save.find(id); }
  get count() { return this.save.found.size; } get total() { return DISCOVERIES.length; } get ids() { return DISCOVERIES.filter((d) => this.has(d.id)).map((d) => d.id); }
  of(r: RegionId) { const l = inRegion(r); return { found: l.filter((d) => this.has(d.id)).length, total: l.length }; }
  /** What may be said of one: everything once it is found, and only where to look before that. */
  entry(d: Discovery) { const got = this.has(d.id), where = d.hollow ? HOLLOW.name : `${REGIONS[d.region].name} · ${got ? `${d.depth} m` : zoneAt(d.depth).name}`; return { d, got, title: got ? d.name : 'Undiscovered', where, text: got ? d.fact : d.hint }; }
}
