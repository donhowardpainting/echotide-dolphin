import { BIOMES, canyonX, type BiomeId } from './biomes';
import type { WorldId } from './forms';

const KEY = 'echotide.collection';
/** The six regions the log is sorted by: four of the sea, and two of the past and the plains. */
export type Region = BiomeId | 'savanna' | 'cretaceous';
export type HomeWorld = Extract<WorldId, 'ocean' | 'savanna' | 'cretaceous'>;
export const REGIONS: Record<Region, { name: string; short: string; color: string; world: HomeWorld }> = {
  shallows: { name: BIOMES.shallows.name, short: 'Shallows', color: BIOMES.shallows.color, world: 'ocean' }, kelp: { name: BIOMES.kelp.name, short: 'Kelp', color: BIOMES.kelp.color, world: 'ocean' },
  abyss: { name: BIOMES.abyss.name, short: 'Abyss', color: BIOMES.abyss.color, world: 'ocean' }, wreck: { name: BIOMES.wreck.name, short: 'Shipwreck', color: BIOMES.wreck.color, world: 'ocean' },
  savanna: { name: 'Golden Savanna', short: 'Savanna', color: '#F2C14E', world: 'savanna' }, cretaceous: { name: 'Cretaceous Coast', short: 'Cretaceous', color: '#FF9A6E', world: 'cretaceous' },
};
export const REGION_IDS = Object.keys(REGIONS) as Region[];

export type Category = 'shell' | 'treasure' | 'fossil' | 'feather' | 'creature';
export const CATEGORIES: Record<Category, string> = { shell: 'Shell or pearl', treasure: 'Shipwreck treasure', fossil: 'Fossil or amber', feather: 'Feather or sky charm', creature: 'Glowing creature' };
/** What a piece looks like in the world; see `sculpt` in worlds/Collectibles.ts. */
export type Shape = 'conch' | 'scallop' | 'pearl' | 'urchin' | 'coin' | 'astrolabe' | 'compass' | 'crown' | 'bell' | 'ammonite' | 'tooth' | 'amber' | 'trilobite' | 'stone' | 'feather' | 'charm' | 'fish' | 'jelly' | 'moth' | 'dragon';
/** How its height is found once the ground is known: so far above the ground, at a depth in open water, or so far above land and sea alike. */
export type Rest = 'ground' | 'water' | 'sky';
interface Place { x: number; z: number; rest: Rest; h: number }
export interface Collectible extends Place { id: string; name: string; category: Category; region: Region; shape: Shape; color: string; /** What it turns out to be. */ about: string; /** Said while it is still out there. */ hint: string }
const I = (region: Region, category: Category, id: string, name: string, shape: Shape, color: string, [x, z, rest, h]: [number, number, Rest, number], about: string, hint: string): Collectible => ({ id, name, category, region, shape, color, x, z, rest, h, about, hint });

/** Every hidden thing there is to find. Ids are saved, so they never change. */
export const COLLECTIBLES: readonly Collectible[] = [
  I('shallows', 'shell', 'queen-conch', 'Queen Conch', 'conch', '#FF9A8A', [-7, 40, 'ground', 0.6], 'Hold it to your ear and you hear your own blood, not the sea.', 'Pink lips on open sand, south of where you began'),
  I('shallows', 'shell', 'moon-pearl', 'Moon Pearl', 'pearl', '#EAF4FF', [26, -16, 'ground', 0.7], 'Years of nacre laid over one grain of grit.', 'Something round gleams on the eastern reef'),
  I('shallows', 'shell', 'sunset-scallop', 'Sunset Scallop', 'scallop', '#FFB067', [3, -64, 'ground', 0.6], 'It swims by clapping, and watches you with two hundred eyes.', 'The far northern sand hides an evening colour'),
  I('shallows', 'shell', 'tiger-nautilus', 'Tiger Nautilus', 'ammonite', '#F4D9B8', [24, -78, 'ground', 0.7], 'Its kind has drifted these seas for 500 million years.', 'Stripes in a spiral, near the drop-off to the north'),
  I('shallows', 'feather', 'frigate-plume', 'Frigatebird Plume', 'feather', '#7F8CFF', [-100, -16, 'sky', 34], 'Dropped by a bird that can stay up for two months.', 'High over the middle of the island'),
  I('shallows', 'feather', 'thermal-charm', 'Thermal Glass Charm', 'charm', '#8FF3FF', [-46, 6, 'sky', 30], 'Sea glass, polished by wind and spinning on warm air.', 'It turns at the top of a column of warm air off the island’s eastern shore'),
  I('shallows', 'feather', 'tern-quill', 'Arctic Tern Quill', 'feather', '#F7FBF9', [44, -46, 'sky', 32], 'This feather has seen both poles in one year.', 'Riding warm air where the reef drops away'),

  I('kelp', 'shell', 'kelp-cowrie', 'Kelp Cowrie', 'conch', '#C98BFF', [canyonX(62), 62, 'ground', 0.7], 'Polished by its own mantle, which wraps the whole shell.', 'At the mouth of the green canyon'),
  I('kelp', 'shell', 'emerald-abalone', 'Emerald Abalone', 'scallop', '#59E8A6', [canyonX(80), 80, 'ground', 0.7], 'Otters crack these with a stone they keep up their sleeve.', 'Green on green, down among the holdfasts'),
  I('kelp', 'shell', 'canopy-pearl', 'Canopy Pearl', 'pearl', '#B8FFD6', [canyonX(98), 98, 'water', -6], 'It hung in the fronds and turned gold-green in the light.', 'Look up: something hangs in the fronds'),
  I('kelp', 'shell', 'violet-urchin', 'Violet Urchin Star', 'urchin', '#A76BFF', [canyonX(114), 114, 'ground', 0.8], 'Leave too many of these and there is no forest.', 'A violet star on the floor at the far end of the canyon'),
  I('kelp', 'creature', 'leafy-dragon', 'Leafy Sea Dragon', 'dragon', '#F4D35E', [canyonX(88) - 4, 88, 'water', -10], 'Not a leaf in sight that is really a leaf.', 'One of the fronds is swimming'),

  I('abyss', 'fossil', 'giant-ammonite', 'Giant Ammonite', 'ammonite', '#C9A7FF', [122, -28, 'ground', 1.0], 'A shell as wide as a table, older than flowers.', 'A great spiral lies on the abyssal floor'),
  I('abyss', 'fossil', 'megalodon-tooth', 'Megalodon Tooth', 'tooth', '#E8E2D0', [142, -26, 'ground', 0.9], 'As long as a hand. It had 275 more.', 'Something lost by a very large shark, past the second vent'),
  I('abyss', 'creature', 'lanternfish', 'Bioluminescent Lanternfish', 'fish', '#6CF6FF', [118, -4, 'water', -38], 'It hides its own shadow by glowing from below.', 'A blue light that is not a vent'),
  I('abyss', 'creature', 'ghost-jelly', 'Ghost Jelly', 'jelly', '#FFB8F0', [136, -8, 'water', -32], 'Ten metres of drifting arms, seen a little over a hundred times.', 'Pale skirts, drifting above the vents'),
  I('abyss', 'creature', 'glass-octopus', 'Glass Octopus', 'jelly', '#9FE0FF', [130, 14, 'water', -36], 'Only its eyes and its last meal give it away.', 'You can see straight through it, at the southern end of the dark'),

  I('wreck', 'treasure', 'gold-doubloons', 'Gold Doubloons', 'coin', '#FFD04A', [6, -136, 'ground', 0.8], 'Eight escudos each, and nobody left to spend them.', 'Gold does not rust. South-west of the ship'),
  I('wreck', 'treasure', 'brass-astrolabe', 'Brass Astrolabe', 'astrolabe', '#E8B45A', [36, -142, 'ground', 0.9], 'It found latitude from the sun, on days there was one.', 'A navigator’s ring, thrown clear to the east'),
  I('wreck', 'treasure', 'captains-compass', 'Captain’s Compass', 'compass', '#FFB84D', [34, -164, 'ground', 0.9], 'Still pointing north. It was never the compass’s fault.', 'It knows the way. North-east of the ship'),
  I('wreck', 'treasure', 'sunken-crown', 'Sunken Crown', 'crown', '#FFE07A', [2, -166, 'ground', 1.0], 'On its way to a coronation that went ahead without it.', 'Someone is still waiting for it. North-west of the ship'),
  I('wreck', 'treasure', 'ships-bell', 'Ship’s Bell', 'bell', '#D99A4A', [14, -122, 'ground', 0.9], 'Rung every half hour for eleven years, then once more.', 'On the trench floor, on your way in from the reef'),

  I('savanna', 'creature', 'firefly-moth', 'Cave Firefly Moth', 'moth', '#9FFFE0', [6, -166, 'ground', 2.2], 'It lights up only when it is sung to.', 'At the very back of the echo cave'),
  I('savanna', 'fossil', 'cave-amber', 'Cavern Amber', 'amber', '#FFA63D', [-5, -152, 'ground', 1.1], 'Tree resin, carried in by water that no longer runs here.', 'A warm glow against the cave wall'),
  I('savanna', 'feather', 'roller-feather', 'Lilac Roller Feather', 'feather', '#C08BFF', [24, -34, 'ground', 1.3], 'Fourteen colours, and it is not showing you all of them.', 'It came down beside the tall rocks'),
  I('savanna', 'fossil', 'hand-axe', 'First Hand Axe', 'stone', '#E0C39A', [-10, -30, 'ground', 1.0], 'Somebody made this a million years before there were people.', 'Someone put it down near the water, a very long time ago'),
  I('savanna', 'feather', 'ostrich-charm', 'Plains Wind Charm', 'charm', '#FFD98A', [-34, 26, 'ground', 1.3], 'Seed, shell and feather, tied by the wind.', 'Out in the long grass to the south-west'),

  I('cretaceous', 'fossil', 'amber-trilobite', 'Amber Trilobite', 'trilobite', '#FFB347', [-26, 12, 'ground', 1.2], 'Already 200 million years old when the first T-Rex saw it.', 'Something with too many legs, west of the fern plain'),
  I('cretaceous', 'fossil', 'rex-tooth', 'Shed T-Rex Tooth', 'tooth', '#F2E6C8', [-30, -44, 'ground', 1.2], 'They grew a new one every two years, and left the old ones about.', 'Lost during a meal, toward the canyon'),
  I('cretaceous', 'fossil', 'feather-amber', 'Feather in Amber', 'amber', '#FF9A2E', [18, -30, 'ground', 1.1], 'Proof, the size of a thumb, that they had feathers.', 'A golden drop among the ferns, inland of the beach'),
  I('cretaceous', 'feather', 'crest-charm', 'Pteranodon Crest Charm', 'charm', '#FFE2B0', [-62, -24, 'sky', 30], 'It rides the same warm air the wings do.', 'High in the warm air to the west'),
  I('cretaceous', 'creature', 'abyss-ammonite', 'Living Ammonite', 'ammonite', '#7BE8FF', [92, -12, 'water', -9], 'Everywhere, then nowhere, in one bad afternoon.', 'A spiral that swims, out past the breakers'),
];

/** A place worth a name. `tall` counts at any height above it. */
export interface Landmark extends Place { id: string; name: string; region: Region; r: number; tall?: boolean; about: string; hint: string }
const L = (region: Region, id: string, name: string, [x, z, rest, h, r]: [number, number, Rest, number, number], about: string, hint: string, tall = false): Landmark => ({ id, name, region, x, z, rest, h, r, tall, about, hint });
export const LANDMARKS: readonly Landmark[] = [
  L('shallows', 'cathedral-arch', 'Sunken Cathedral Arch', [14, -34, 'ground', 4, 8], 'Coral has been building this vault since before there were cathedrals.', 'The tallest ribs of the northern reef'),
  L('shallows', 'tidepool-hollow', 'Coral Tidepool Hollow', [-22, 14, 'ground', 3, 8], 'A pocket of still water where everything small grows up.', 'A sheltered arch on the island side'),
  L('shallows', 'sky-spire', 'Thermal Sky Spire', [-76, -34, 'sky', 36, 15], 'A pillar of warm air that every wing on this coast knows.', 'Warm air climbs over the island. Follow it up'),
  L('kelp', 'canopy-sanctum', 'Kelp Canopy Sanctum', [14, 90, 'water', -10, 10], 'Where the current slows and the light comes down green.', 'The heart of the green canyon'),
  L('abyss', 'biolume-grotto', 'Bioluminescent Grotto', [134, -20, 'ground', 7, 13], 'No sun has ever reached this floor. It made its own light.', 'The middle of the glowing dark'),
  L('abyss', 'vent-garden', 'Vent Garden', [122, 8, 'ground', 8, 9], 'Life that eats the heat of the planet instead of the sun.', 'Heat rises where the dark meets the south'),
  L('wreck', 'captains-vault', 'Shipwreck Captain’s Vault', [20, -150, 'ground', 6, 12], 'The door was locked from the inside.', 'The ship herself, down in the trench'),
  L('savanna', 'echo-cavern', 'Savanna Echo Cavern', [6, -158, 'ground', 5, 16], 'Shout, and the hill tells you its shape.', 'A dark mouth in the hill to the north'),
  L('savanna', 'pride-rocks', 'Pride Lookout', [34, -24, 'ground', 3, 15], 'Every lion here has been small on this rock.', 'The tall rocks east of the waterhole'),
  L('cretaceous', 'caldera-ridge', 'Cretaceous Caldera Ridge', [-95, -165, 'ground', 4, 44], 'It has been asleep for a thousand years. It is a light sleeper.', 'Follow the smoke', true),
  L('cretaceous', 'fern-canyon', 'Fern Canyon', [-30, -98, 'ground', 4, 15], 'Warm air pours up these walls, and so does everything that flies.', 'A green cut in the land, on the way to the volcano', true),
];

/** A share as a whole percentage. */ export const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
/** What has been found, kept between visits. */
export class Collection {
  private readonly got = new Set<string>(); private readonly been = new Set<string>(); /** Rises with every find, so the log knows when to redraw. */ version = 0;
  constructor() { try { this.take(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* private mode, or somebody else's data */ } }
  /** For a save file. Taking one in only ever adds finds. */ get data() { return { items: [...this.got], places: [...this.been] }; } absorb(raw: unknown) { this.take(raw); this.save(); }
  private take(raw: unknown) { const o = raw as { items?: unknown; places?: unknown } | null, take = (v: unknown, all: readonly { id: string }[], into: Set<string>) => { if (Array.isArray(v)) for (const k of all) if (v.includes(k.id)) into.add(k.id); }; take(o?.items, COLLECTIBLES, this.got); take(o?.places, LANDMARKS, this.been); }
  private save() { this.version++; try { localStorage.setItem(KEY, JSON.stringify({ items: [...this.got], places: [...this.been] })); } catch { /* private mode */ } }
  has(id: string) { return this.got.has(id) || this.been.has(id); }
  /** @returns true the first time. */ find(id: string) { if (this.got.has(id) || !COLLECTIBLES.some((c) => c.id === id)) return false; this.got.add(id); this.save(); return true; }
  /** @returns true the first time. */ reach(id: string) { if (this.been.has(id) || !LANDMARKS.some((l) => l.id === id)) return false; this.been.add(id); this.save(); return true; }
  get found() { return this.got.size; } get reached() { return this.been.size; }
  region(r: Region) { const all = [...COLLECTIBLES, ...LANDMARKS].filter((c) => c.region === r), found = all.filter((c) => this.has(c.id)).length; return { found, total: all.length, pct: share(found, all.length) }; }
}
