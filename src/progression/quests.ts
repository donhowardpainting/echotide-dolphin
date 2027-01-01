import { rng } from '../core/math';

/** Everything that is counted. Some count things done; `landmark`, `micro`, `be` and `find` count different ones. */
export type Metric = 'swim' | 'landmark' | 'survive' | 'eat' | 'ability' | 'micro' | 'evolve' | 'be' | 'find' | 'daily' | 'creature' | 'player' | 'den' | 'absorb' | 'host' | 'microbe';
export const METRICS: readonly Metric[] = ['swim', 'landmark', 'survive', 'eat', 'ability', 'micro', 'evolve', 'be', 'find', 'daily', 'creature', 'player', 'den', 'absorb', 'host', 'microbe'];
/** Counted from what is there, and never kept as a number of their own. */ export const DERIVED = new Set<Metric>(['creature', 'player', 'den']);
export interface Quest { id: string; metric: Metric; goal: number; name: string; how: string; /** For you and for the animal you are. */ xp: number }
const Q = (id: string, metric: Metric, goal: number, name: string, how: string, xp: number): Quest => ({ id, metric, goal, name, how, xp });

/** One from each row every day: somewhere to go, something to be good at, and something to wonder at. */
const DAILY: readonly (readonly Quest[])[] = [
  [Q('d-swim-400', 'swim', 400, 'Stretch Your Fins', 'Swim, fly or walk 400 metres', 60), Q('d-swim-900', 'swim', 900, 'Long Haul', 'Swim, fly or walk 900 metres', 90), Q('d-landmark-2', 'landmark', 2, 'Sightseeing', 'Visit 2 landmarks. The arrow under your name leads to one', 90)],
  [Q('d-survive-2', 'survive', 2, 'Not Today!', 'Get away from 2 strikes. Try Survival, or dash at the last moment', 90), Q('d-eat-3', 'eat', 3, 'Snack Time', 'Catch 3 meals as a hunter, like a shark or a dolphin', 70), Q('d-ability-8', 'ability', 8, 'Show Off', 'Use your abilities 8 times', 60)],
  [Q('d-micro-3', 'micro', 3, 'Look Closer', 'Visit 3 different Micro-Lens levels', 80), Q('d-evolve-1', 'evolve', 1, 'Growing Up', 'Start a young animal and help it grow a stage', 90), Q('d-be-3', 'be', 3, 'Shape Shifter', 'Be 3 different animals', 60)],
];
export const ALL_DAILY = DAILY.flat();
/** The same three for everybody on the same day. */
export function dailyQuests(day: string): Quest[] { let h = 7; for (const c of day) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; const r = rng(h); r(); return DAILY.map((row) => row[Math.floor(r() * row.length)]); }
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);

const ladder = (metric: Metric, name: string, how: (n: string) => string, steps: [number, number][]) => steps.map(([goal, xp], i) => Q(`${metric}-${goal}`, metric, goal, steps.length > 1 ? `${name} ${['I', 'II', 'III', 'IV', 'V'][i]}` : name, how(goal.toLocaleString('en')), xp));
/** Adventures that wait as long as you like. Only the next step of each is on the board. */
export const LADDERS: readonly (readonly Quest[])[] = [
  ladder('landmark', 'Landmark Hunter', (n) => `Discover ${n} ${n === '1' ? 'landmark' : 'landmarks'}`, [[1, 60], [4, 120], [8, 200], [14, 400]]), ladder('swim', 'Ocean Traveller', (n) => `Travel ${n} metres`, [[500, 50], [3000, 120], [10000, 250], [40000, 600]]),
  ladder('survive', 'Great Escape', (n) => `Get away from predators ${n} ${n === '1' ? 'time' : 'times'}`, [[1, 60], [5, 150], [20, 350], [60, 800]]), ladder('evolve', 'New Life', (n) => `Grow up ${n} ${n === '1' ? 'stage' : 'stages'}. Animals, then Start young`, [[1, 80], [4, 200], [8, 400]]),
  ladder('micro', 'Tiny Explorer', (n) => (n === '1' ? 'Open the Micro-Lens and look around' : `Visit ${n} Micro-Lens levels, all the way to atoms`), [[1, 50], [5, 200]]), ladder('be', 'Many Lives', (n) => `Be ${n} different animals`, [[3, 60], [10, 180], [20, 400]]),
  ladder('find', 'Treasure Bag', (n) => `Find ${n} hidden ${n === '1' ? 'treasure' : 'treasures'} for your den`, [[1, 60], [6, 150], [15, 350], [30, 700]]), ladder('creature', 'Star Trainer', (n) => `Train one animal to level ${n}`, [[5, 60], [15, 150], [40, 400], [100, 1000]]), ladder('den', 'Decorator', (n) => `Put ${n} things in your Home Den`, [[3, 50], [10, 150]]),
  ladder('absorb', 'Tiny Appetite', (n) => `Eat ${n} nutrients as a microbe, inside an animal`, [[5, 60], [40, 160], [150, 400]]), ladder('microbe', 'Inner Space', (n) => `Finish ${n === '1' ? 'a microbe quest' : `${n} microbe quests`} and swim out again`, [[1, 120], [4, 300]]),
];
export const LADDER_QUESTS = LADDERS.flat();
export const questById = (id: string) => LADDER_QUESTS.find((q) => q.id === id) ?? ALL_DAILY.find((q) => q.id === id);

export interface Badge { id: string; name: string; how: string; metric: Metric; goal: number; color: string }
const B = (id: string, name: string, how: string, metric: Metric, goal: number, color: string): Badge => ({ id, name, how, metric, goal, color });
export const BADGES: readonly Badge[] = [
  B('explorer', 'Explorer', 'Discover 5 landmarks', 'landmark', 5, '#6cf6ff'), B('globetrotter', 'Globetrotter', 'Discover 12 landmarks', 'landmark', 12, '#4fb3ff'), B('marathon', 'Marathon Swimmer', 'Travel 5,000 metres', 'swim', 5000, '#7be0a8'), B('migrator', 'Great Migrator', 'Travel 25,000 metres', 'swim', 25000, '#3fcf8e'),
  B('slippery', 'Slippery', 'Get away 3 times', 'survive', 3, '#ffb84d'), B('untouchable', 'Untouchable', 'Get away 25 times', 'survive', 25, '#ff7a5c'), B('grownup', 'All Grown Up', 'Grow 2 life stages', 'evolve', 2, '#c9f07a'), B('atomic', 'Down to the Atoms', 'Visit all 5 Micro-Lens levels', 'micro', 5, '#b78cff'),
  B('shifter', 'Shape Shifter', 'Be 8 different animals', 'be', 8, '#ff8be4'), B('collector', 'Collector', 'Find 10 treasures', 'find', 10, '#ffd75e'), B('trainer', 'Trainer', 'An animal at level 10', 'creature', 10, '#8fd8ff'), B('champion', 'Champion', 'An animal at level 50', 'creature', 50, '#ff9a2e'),
  B('legend', 'Living Legend', 'An animal at level 100', 'creature', 100, '#fff3c4'), B('rising', 'Rising Star', 'Reach player level 10', 'player', 10, '#ffe08a'), B('helper', 'Daily Hero', 'Finish 7 daily quests', 'daily', 7, '#59e8a6'), B('cosy', 'Cosy Home', 'Put 8 things in your den', 'den', 8, '#ff9a8a'), B('inner', 'Inner Explorer', 'Go inside 3 different animals as a microbe', 'host', 3, '#5dffc8'),
];

export type Gate = { by: 'player' | 'creature' | 'badges' | 'quests'; n: number } | null;
export const gateText = (g: Gate) => (!g ? 'Yours from the start' : g.by === 'player' ? `Player level ${g.n}` : g.by === 'creature' ? `Any animal at level ${g.n}` : g.by === 'badges' ? `Earn ${g.n} badges` : `Finish ${g.n} quests`);
export interface Unlock { id: string; name: string; gate: Gate; swatch: string }
const U = (id: string, name: string, gate: Gate, swatch: string): Unlock => ({ id, name, gate, swatch });
/** Colours for the whole body, and wakes. The numbers the shader knows skins by are their places in this list. */
export const SKINS: readonly Unlock[] = [U('natural', 'Natural', null, 'linear-gradient(120deg,#9fdfe8,#2c7d92)'), U('coral', 'Coral Blush', { by: 'player', n: 2 }, 'linear-gradient(120deg,#ffb3a1,#e8506a)'), U('midnight', 'Midnight', { by: 'quests', n: 5 }, 'linear-gradient(120deg,#3a4ba8,#0b1033)'), U('pearl', 'Pearl', { by: 'badges', n: 4 }, 'linear-gradient(120deg,#fff,#d8c4ff,#b9e8ff)'), U('gold', 'Solid Gold', { by: 'creature', n: 25 }, 'linear-gradient(120deg,#fff0a8,#e8a11e)')];
export const TRAILS: readonly Unlock[] = [U('reef', 'Trophy Reef pick', null, 'linear-gradient(120deg,#6cf6ff,#0a6f8c)'), U('seafoam', 'Sea Foam', { by: 'player', n: 3 }, 'linear-gradient(120deg,#e8fff6,#59e8a6)'), U('lava', 'Lava', { by: 'player', n: 8 }, 'linear-gradient(120deg,#ffd04a,#ff3b1e)'), U('aurora', 'Aurora', { by: 'badges', n: 8 }, 'linear-gradient(120deg,#59e8a6,#6c8bff,#e07bff)')];
