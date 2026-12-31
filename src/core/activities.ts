import type { BiomeId } from './biomes';
import type { FormId } from './forms';

const KEY = 'echotide.activities';
/** What the body is doing and what is near it, boiled down to numbers so a rule can be one line. Distances are in metres and very large when there is nothing there. */
export interface Sense {
  /** Speed as a share of the best this body can do, and in its own lengths a second. */ pace: number; lengths: number; boost: number; air: boolean; /** On the ground, or holding on to it. */ down: boolean;
  /** Metres under the surface, above land or sea, and above the ground. */ deep: number; up: number; high: number; /** There is dry land below. */ ashore: boolean; biome: BiomeId | null;
  ride: number; gliding: boolean; soar: number; stoop: number; hush: number; /** Seconds spent buried, and crouched. */ buried: number; low: number;
  /** Nearest hunter, nearest of its own kind, nearest anyone, and the middle of the bait ball. */ hunter: number; kin: number; any: number; school: number; /** Somebody is after you. */ chased: boolean;
  /** Deepest in the last twelve seconds. */ dove: number; /** Tricks in the leap just landed, and how high it went. */ tricks: number; leap: number;
}
export const FAR = 1e3;
export const STILL: Sense = { pace: 0, lengths: 0, boost: 0, air: false, down: false, deep: 0, up: 0, high: 0, ashore: false, biome: null, ride: 0, gliding: false, soar: 0, stoop: 0, hush: 0, buried: 0, low: 0, hunter: FAR, kin: FAR, any: FAR, school: FAR, chased: false, dove: 0, tricks: 0, leap: 0 };
/** Things that happen in an instant. */
export type Beat = 'splash' | 'ability' | 'tactical' | 'ultimate' | 'strike' | 'dash' | 'coast' | 'breath' | 'ambush' | 'plunge' | 'dive' | 'moth' | 'feed' | 'hop' | 'rise';

/** How a run of rings is laid out. */
export type Shape = 'hoops' | 'current' | 'sky' | 'petal' | 'low' | 'jet';
/** What there is to catch, and how it is caught: by touch, by calling near it, or by falling on it out of the sky. */
export type Look = 'fish' | 'bait' | 'shell' | 'pearl' | 'spark' | 'relic' | 'post';
export type Play =
  | { kind: 'rings'; shape: Shape; /** Size of a ring, the gap between two, and height above the ground or the waves, in metres. */ r: number; gap: number; h: number; color: string; /** Each one carries you on to the next. */ push?: boolean }
  | { kind: 'catch'; look: Look; by: 'touch' | 'call' | 'dive'; /** Nearest and farthest they are scattered, how close counts, and how high they float. */ from: number; to: number; r: number; h: number; /** How fast they run, m/s. */ flee?: number; /** Dark until an echo finds them. */ hidden?: boolean; /** Places they always are. */ at?: readonly [number, number][] }
  | { kind: 'hold'; /** How fast it fills, a second; 0 or false for not now. */ on: (s: Sense) => number | boolean; /** Wants a hunter in the neighbourhood. */ lure?: boolean }
  | { kind: 'beat'; on: readonly Beat[]; when?: (s: Sense) => boolean; /** Seconds before it counts again. */ gap?: number; /** Leave it longer than this and the streak starts over. */ within?: number };
export interface Activity { id: string; form: FormId; name: string; /** What to do, short enough for one line. */ hint: string; goal: number; unit: '' | 's' | 'm'; xp: number; play: Play }

const A = (form: FormId, id: string, name: string, hint: string, goal: number, play: Play, unit: '' | 's' | 'm' = ''): Activity => ({ id: `${form}-${id}`, form, name, hint, goal, unit, xp: 18 + (play.kind === 'rings' || play.kind === 'catch' ? 8 : 0), play });
const hold = (on: (s: Sense) => number | boolean, lure = false): Play => ({ kind: 'hold', on, lure });
const beat = (on: Beat | Beat[], when?: (s: Sense) => boolean, gap = 0.4, within = 0): Play => ({ kind: 'beat', on: Array.isArray(on) ? on : [on], when, gap, within });
const rings = (shape: Shape, r: number, gap: number, h: number, color: string, push = false): Play => ({ kind: 'rings', shape, r, gap, h, color, push });
const grab = (look: Look, from: number, to: number, r: number, h: number, more: { by?: 'touch' | 'call' | 'dive'; flee?: number; hidden?: boolean; at?: readonly [number, number][] } = {}): Play => ({ kind: 'catch', by: 'touch', look, from, to, r, h, ...more });
/** Trenches and drop-offs. */
const dim = (s: Sense) => s.biome === 'abyss' || s.biome === 'wreck' || s.deep > 24;

/** What every animal is good at, made into something to do. Two to four each; ids are saved, so they never change. */
export const ACTIVITIES: readonly Activity[] = [
  A('dolphin', 'rings', 'Ring-Jump Trick Chain', 'Leap through the hoops of spray, one after another', 5, rings('hoops', 2.3, 17, 2.1, '#6CF6FF')),
  A('dolphin', 'surf', 'Wake-Surf Sprint', 'Ride a wave crest or a whale’s bow wave', 8, hold((s) => s.ride > 0.3), 's'),
  A('dolphin', 'sync', 'Pod Breach Sync', 'Breach beside your pod, or chain two flips', 3, beat('splash', (s) => s.kin < 18 || s.tricks > 1)),
  A('shark', 'hunt', 'Reef Hunt Chase', 'Run down the silver darts', 5, grab('fish', 14, 30, 1.5, 3, { flee: 6.5 })),
  A('shark', 'glide', 'Burst-and-Glide Prowl', 'Sprint, let go, and glide in silence', 4, beat('coast', undefined, 1.5)),
  A('shark', 'patrol', 'Deep Trench Patrol', 'Keep moving through the abyss or the wreck', 30, hold((s) => dim(s) && s.pace > 0.15), 's'),
  A('octopus', 'hide', 'Predator Hide-and-Seek', 'Hold still on the bottom as a hunter sweeps past', 10, hold((s) => (s.hush > 0.6 && s.hunter < 34 ? 1 : 0), true), 's'),
  A('octopus', 'ink', 'Ink Escape', 'Ink with a hunter close by', 2, beat(['ability', 'ultimate'], (s) => s.hunter < 26 || s.chased, 2)),
  A('octopus', 'forage', 'Den Shell-Forage', 'Crawl the rocks and gather shells', 6, grab('shell', 3, 13, 0.9, 0.16)),
  A('turtle', 'current', 'Current Migration Route', 'Follow the glowing current to the next biome', 7, rings('current', 1.9, 9, 0, '#7BE0A8', true)),
  A('turtle', 'breath', 'Surface Breath Streak', 'Surface gently for a fresh breath, again and again', 3, beat('breath', undefined, 1, 70)),
  A('turtle', 'canopy', 'Kelp Canopy Glide', 'Drift through Kelp Forest Canyon', 15, hold((s) => s.biome === 'kelp' && s.pace > 0.12 && s.boost < 0.5), 's'),
  A('crab', 'ambush', 'Sand-Burrow Ambush', 'Burrow, wait a moment, then burst out', 3, beat('ambush', (s) => s.buried > 1, 0.8)),
  A('crab', 'pearls', 'Tidepool Pearl-Dash', 'Scuttle sideways from pearl to pearl', 6, grab('pearl', 1.2, 4.5, 0.2, 0.05)),
  A('crab', 'snap', 'Claw-Snap Defense', 'Snap at anything that comes close', 5, beat(['ability', 'ultimate'], (s) => s.any < 7, 1.4)),
  A('bird', 'bomb', 'Fish Dive-Bomb', 'Fold your wings and fall on the bait ball', 3, grab('bait', 26, 60, 9, 0, { by: 'dive' })),
  A('bird', 'rings', 'Thermal Soar Rings', 'Climb the warm air through the sky rings', 6, rings('sky', 4.2, 17, 4, '#FFE2A0')),
  A('bird', 'peak', 'Island Peak Glide', 'Soar low over the island ridge', 14, hold((s) => s.ashore && s.up < 34 && s.up > 2 && s.boost < 0.5), 's'),
  A('crab', 'swim', 'Beautiful Swimmer', 'Rise off the sand and paddle through the rings', 6, rings('current', 0.5, 2.4, 0.5, '#6FB4FF')),
  A('urchin', 'graze', 'Kelp Grazer', 'Creep to each shell on the rocks', 3, grab('shell', 0.5, 2, 0.25, 0.05)),
  A('urchin', 'guard', 'Spine Guard Drill', 'Bristle, wait, and bristle again', 4, beat('ability', undefined, 2)),
  A('sea-lion', 'bark', 'Beach Chorus', 'Haul out on the shore and bark', 4, beat('ability', (s) => s.ashore && s.down, 1)),
  A('sea-lion', 'rings', 'Kelp-Line Slalom', 'Roll through the current rings', 7, rings('current', 1.7, 8, 0, '#E9D3B0', true)),
  A('sardine', 'ball', 'Bait Ball Drill', 'Stay with the silver school', 20, hold((s) => s.school < 12 && s.pace > 0.1), 's'),
  A('sardine', 'flash', 'Turn as One', 'Call the ball together beside your own kind', 4, beat('ability', (s) => s.kin < 14 || s.school < 14, 1)),
  A('chicken', 'peck', 'Beach Pecking', 'Run down every tidbit in the grass', 6, grab('spark', 1, 6, 0.4, 0.12)),
  A('chicken', 'hop', 'Short-Haul Flights', 'Flutter from place to place', 5, beat('ability', undefined, 0.8)),
  A('human', 'breath', 'One Breath', 'Stay down and keep moving', 25, hold((s) => s.deep > 2 && s.pace > 0.1), 's'),
  A('human', 'rings', 'Free-Dive Line', 'Glide through the rings', 6, rings('current', 1.5, 6, 0, '#BFF6FF')),
  A('jellyfish', 'drift', 'Moonlit Drift', 'Pulse gently through open water', 20, hold((s) => s.high > 0.6 && s.pace > 0.05), 's'),
  A('jellyfish', 'light', 'Living Lantern', 'Pulse with light, slowly', 5, beat('ability', undefined, 1.5)),
  A('frog', 'flies', 'Fly Catcher', 'Leap to each glowing fly', 6, grab('spark', 0.6, 3, 0.3, 0.12)),
  A('frog', 'both', 'Two Worlds', 'Swim under the surface like the tadpole you were', 12, hold((s) => s.deep > 0.1 && s.pace > 0.1), 's'),
  A('butterfly', 'nectar', 'Nectar Trail', 'Visit the glowing blooms', 6, grab('spark', 0.8, 3.2, 0.2, 0.45)),
  A('butterfly', 'breeze', 'Breeze Ribbon', 'Flutter through the petal rings', 6, rings('petal', 0.34, 1.3, 0.55, '#FF9FD8')),
  A('butterfly', 'drift', 'Meadow Drift', 'Stay among the flowers, close to the ground', 20, hold((s) => s.ashore && s.high < 1.6 && s.pace > 0.1), 's'),
  A('dragonfly', 'midges', 'Midge Hawking', 'Snatch the midges out of the air', 5, grab('spark', 1.4, 5, 0.26, 0.8, { flee: 1.3 })),
  A('dragonfly', 'reeds', 'Reed Slalom', 'Thread the rings at speed', 6, rings('petal', 0.4, 2, 0.6, '#FFD75E')),
  A('dragonfly', 'dart', 'Dart and Stop', 'Dash, and dash again', 5, beat('dash', undefined, 0.5)),
  A('whale', 'song', 'Whale Song Resonance', 'Sing, and let it carry before you sing again', 4, beat('ability', undefined, 5)),
  A('whale', 'breach', 'Deep Breach', 'Go down past 10 m, then break the surface', 2, beat('splash', (s) => s.dove > 10)),
  A('orca', 'hunt', 'Pod Wave-Hunt', 'Drive the silver darts together with your pod', 5, grab('fish', 16, 36, 2.6, 4, { flee: 7 })),
  A('orca', 'breach', 'Apex Breach', 'Leap 2 m clear of the water', 3, beat('splash', (s) => s.leap > 2)),
  A('manta', 'sweep', 'Thermal Barrel-Sweep', 'Roll through the plankton blooms', 6, grab('spark', 8, 22, 1.4, 4)),
  A('manta', 'glide', 'Reef Glide', 'Glide low over the coral', 16, hold((s) => s.high < 7 && s.pace > 0.2 && s.boost < 0.5 && !s.air), 's'),
  A('fish', 'school', 'Shoal Together', 'Stay with the bait ball', 15, hold((s) => s.school < 7 || s.kin < 2.5), 's'),
  A('fish', 'crumbs', 'Crumb Rush', 'Dart from morsel to morsel', 6, grab('spark', 2, 7, 0.45, 1.2)),
  A('squid', 'jet', 'Abyssal Jet-Chase', 'Jet through the rings of light', 6, rings('jet', 1.7, 12, 0, '#FF8FCB', true)),
  A('squid', 'veil', 'Ink Veil', 'Use your Ink Decoy and slip away', 2, beat('ultimate', undefined, 1)),
  A('giant-squid', 'chase', 'Abyssal Jet-Chase', 'Seize the pale shapes in the dark', 4, grab('fish', 20, 44, 4.5, 7, { flee: 6 })),
  A('giant-squid', 'veil', 'Lights Out', 'Hang below 20 m, unseen', 20, hold((s) => s.deep > 20 && s.boost < 0.5), 's'),
  A('custom', 'trial', 'Field Trial', 'Cover ground, water or sky in your new body', 120, hold((s) => Math.min(6, s.lengths))),
  A('custom', 'signature', 'Signature Test', 'Use your signature ability', 5, beat('ability', undefined, 1)),
  A('custom', 'sprint', 'Flat Out', 'Hold top speed', 8, hold((s) => s.pace > 0.75), 's'),

  A('lion', 'pounce', 'Stalk and Pounce Hunt', 'Crouch low, creep in, then pounce', 3, beat(['hop', 'strike'], (s) => s.low > 0.8, 1)),
  A('lion', 'roar', 'Pride Territory Roar', 'Roar at each of the waymarks', 3, grab('post', 0, 0, 20, 2.4, { by: 'call', at: [[34, -8], [-10, 0], [6, -126]] })),
  A('lion', 'gallop', 'Golden Plains Sprint', 'Hold a full gallop', 10, hold((s) => s.pace > 0.72), 's'),
  A('bat', 'moths', 'Dusk Moth-Catching Swarm', 'Echo to light up the moths, then swoop', 5, beat('moth', undefined, 0)),
  A('bat', 'relics', 'Sonar Relic Ping', 'Echo to light up relics, then touch them', 4, grab('relic', 0, 0, 1.6, 1.6, { hidden: true, at: [[-6, -118], [18, -112], [6, -146], [14, -156], [-3, -160]] })),
  A('bat', 'slalom', 'Night Swoop Slalom', 'Weave low through the rings', 6, rings('low', 1.7, 10, 2.4, '#B78CFF')),
  A('trex', 'roar', 'Territory Roar', 'Roar at each of the waymarks', 3, grab('post', 34, 62, 26, 3.6, { by: 'call' })),
  A('trex', 'stride', 'Apex Stride', 'Hold a full charge', 12, hold((s) => s.pace > 0.7), 's'),
  A('velociraptor', 'pack', 'Pack Sprint', 'Run flat out beside your pack', 8, hold((s) => s.pace > 0.6 && s.kin < 30), 's'),
  A('velociraptor', 'leap', 'Sickle Leap', 'Leap, claws first', 5, beat(['strike', 'hop'], undefined, 0.9)),
  A('velociraptor', 'weave', 'Fern Slalom', 'Race through the rings', 6, rings('low', 1.9, 12, 1.1, '#7BE0A8')),
  A('pteranodon', 'dive', 'Thermal Dive', 'Fold your wings and pull out low', 3, beat(['dive', 'plunge'], undefined, 3)),
  A('pteranodon', 'rings', 'Sky Rings', 'Circle up through the rings', 6, rings('sky', 6.5, 26, 8, '#FFE2A0')),
  A('mosasaurus', 'ambush', 'Deep Ambush', 'Take the silver prey from below', 4, grab('fish', 20, 42, 4, 6, { flee: 6 })),
  A('mosasaurus', 'breach', 'Surface Breach', 'Charge the surface from 9 m down', 3, beat('rise', undefined, 4)),
];
export const activitiesOf = (f: FormId): readonly Activity[] => ACTIVITIES.filter((a) => a.form === f);
/** Everyone who has something to do, in the order above. */
export const ACTIVE_FORMS: readonly FormId[] = [...new Set(ACTIVITIES.map((a) => a.form))];

/** How far along each one is, and how often it has been finished. Only finishing is remembered between visits. */
export class Feats {
  private readonly times: Record<string, number> = {}; private readonly at = new Map<string, number>(); private readonly due = new Map<string, number>(); private readonly last = new Map<string, number>(); private now = 0; version = 0;
  /** One has been finished; `first` if it never had been. */ onDone: (a: Activity, first: boolean, times: number) => void = () => {}; onStep: (a: Activity, at: number) => void = () => {};
  constructor() { try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null; if (o && typeof o === 'object') for (const a of ACTIVITIES) { const n = Number(o[a.id]); if (Number.isFinite(n) && n >= 1) this.times[a.id] = Math.floor(n); } } catch { /* private mode, or somebody else's data */ } }
  /** For a save file. Taking one in keeps the higher count of each. */ get data() { return { ...this.times }; }
  absorb(raw: unknown) { if (!raw || typeof raw !== 'object') return; for (const a of ACTIVITIES) { const n = Number((raw as Record<string, unknown>)[a.id]); if (Number.isFinite(n) && n >= 1) this.times[a.id] = Math.max(this.times[a.id] ?? 0, Math.floor(n)); } this.version++; this.save(); }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.times)); } catch { /* private mode */ } }
  progress(a: Activity) { return this.at.get(a.id) ?? 0; } runs(a: Activity) { return this.times[a.id] ?? 0; } done(a: Activity) { return this.runs(a) > 0; }
  get finished() { return Object.keys(this.times).length; }
  of(f: FormId) { const all = activitiesOf(f), done = all.filter((a) => this.done(a)).length; return { done, total: all.length, pct: all.length ? Math.round((done / all.length) * 100) : 0 }; }
  /** Move one along by hand or by deed. @returns true if that finished it. */
  add(a: Activity, n = 1) {
    if (n <= 0) return false; const was = this.progress(a), v = Math.min(a.goal, was + n); this.at.set(a.id, v); if (Math.floor(v) !== Math.floor(was) || v >= a.goal) this.onStep(a, v); if (v < a.goal - 1e-6) return false;
    this.at.delete(a.id); this.last.delete(a.id); const first = !this.done(a); this.times[a.id] = this.runs(a) + 1; this.version++; this.save(); this.onDone(a, first, this.times[a.id]); return true;
  }
  /** Something has just happened. */
  beat(f: FormId, b: Beat, s: Sense) {
    for (const a of ACTIVITIES) { const p = a.play; if (a.form !== f || p.kind !== 'beat' || !p.on.includes(b) || (p.when && !p.when(s)) || (this.due.get(a.id) ?? -1) > this.now) continue; if (p.within && this.now - (this.last.get(a.id) ?? this.now) > p.within) this.at.delete(a.id); this.due.set(a.id, this.now + (p.gap ?? 0)); this.last.set(a.id, this.now); this.add(a); }
  }
  step(dt: number, f: FormId, s: Sense) { this.now += dt; for (const a of ACTIVITIES) if (a.form === f && a.play.kind === 'hold') { const k = Number(a.play.on(s)); if (k > 0) this.add(a, k * dt); } }
  /** Forget what was under way, but not what has been finished. */ rest() { this.at.clear(); this.due.clear(); this.last.clear(); this.now = 0; }
}
