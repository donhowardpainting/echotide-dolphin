import { clamp } from './math';

export type Plan = 'swimmer' | 'quadruped' | 'flyer' | 'biped';
export type Limb = 'fins' | 'claws' | 'wings' | 'tail';
export type Coat = 'armor' | 'stripes' | 'glow' | 'scales';
export type Sense = 'echolocation' | 'electroreception' | 'ink' | 'roar' | 'venom' | 'dash';
export type Biome = 'modern-ocean' | 'savanna' | 'cretaceous';

/** Everything the player decides in the Creature Lab. */
export interface Genome { name: string; plan: Plan; limbs: Limb; coat: Coat[]; ability: Sense; color: string; size: number }
export interface Choice<T extends string> { id: T; name: string; why: string }

export const PLANS: Choice<Plan>[] = [
  { id: 'swimmer', name: 'Swimmer', why: 'A streamlined spindle. Superb in water, helpless on land.' },
  { id: 'quadruped', name: 'Quadruped Hunter', why: 'Four legs share the load and a flexing spine lengthens each stride.' },
  { id: 'flyer', name: 'Winged Flyer', why: 'Hollow and light. Every gram costs energy to lift.' },
  { id: 'biped', name: 'Biped Apex', why: 'Two legs under a balanced beam. The jaws do the work.' },
];
export const LIMBS: Choice<Limb>[] = [
  { id: 'fins', name: 'Fins & Flukes', why: 'Thrust and steering in water, dead weight on land.' },
  { id: 'claws', name: 'Claws & Legs', why: 'Grip for the ground and weapons for the hunt.' },
  { id: 'wings', name: 'Broad Wings', why: 'Lift, at the price of drag and a big appetite.' },
  { id: 'tail', name: 'Powerful Tail', why: 'A counterweight for tight turns and an engine in water.' },
];
export const COATS: Choice<Coat>[] = [
  { id: 'armor', name: 'Armor Plates', why: 'Bone in the skin. Safe, slow and heavy.' },
  { id: 'stripes', name: 'Camouflage Stripes', why: 'Breaks up the outline, so prey sees you late.' },
  { id: 'glow', name: 'Bioluminescent Glow', why: 'A lure in the dark, a giveaway in the open.' },
  { id: 'scales', name: 'Scales / Fur', why: 'Insulation and light protection.' },
];
export const SENSES: (Choice<Sense> & { action: string })[] = [
  { id: 'echolocation', name: 'Echolocation Pulse', action: 'Echo pulse', why: 'See with sound, in water or in the dark.' },
  { id: 'electroreception', name: 'Electroreception', action: 'Electro-sense', why: 'Feel heartbeats. Water conducts them, air does not.' },
  { id: 'ink', name: 'Ink Cloud', action: 'Ink cloud', why: 'Vanish behind a smokescreen.' },
  { id: 'roar', name: 'Pack Roar', action: 'Pack roar', why: 'One sound that scatters prey and summons allies.' },
  { id: 'venom', name: 'Venomous Strike', action: 'Venom strike', why: 'Small bite, large consequences.' },
  { id: 'dash', name: 'Hyper-Dash', action: 'Hyper-dash', why: 'Fast-twitch muscle for one huge burst.' },
];
export const COLORS: { hex: string; name: string }[] = [
  { hex: '#E8743B', name: 'Ember' }, { hex: '#E2B23C', name: 'Solar' }, { hex: '#4FA06A', name: 'Fern' }, { hex: '#1FA9B5', name: 'Reef' },
  { hex: '#3E5FC4', name: 'Pelagic' }, { hex: '#8A56C9', name: 'Twilight' }, { hex: '#C9405F', name: 'Coral' }, { hex: '#C8BBA4', name: 'Bone' }, { hex: '#3A3F4B', name: 'Basalt' },
];
export const SIZE = { min: 0.6, max: 2 } as const;
export const DEFAULT_GENOME: Genome = { name: '', plan: 'quadruped', limbs: 'claws', coat: ['stripes'], ability: 'dash', color: '#E8743B', size: 1 };

/** The design currently alive as the `custom` form. */
export const SPECIMEN: { genome: Genome } = { genome: DEFAULT_GENOME };

export interface Stats { speed: number; agility: number; armor: number; energy: number }
export interface Profile {
  stats: Stats; fit: Record<Biome, number>; niche: string; /** Metres, nose to tail or wing to wing. */ metres: number;
  /** 0..100: how dangerous it looks to everything else. */ threat: number; predator: boolean; /** The clearest cost of this design. */ tradeoff: string;
}

const pct = (v: number) => Math.round(clamp(v, 2, 100));
type Row<K extends string> = Record<K, number>;
const SPEED: Row<Plan> = { swimmer: 62, quadruped: 62, flyer: 68, biped: 56 }, AGILE: Row<Plan> = { swimmer: 60, quadruped: 62, flyer: 74, biped: 50 };
const LIMB_SPEED: Record<Limb, Row<Plan>> = { fins: { swimmer: 16, quadruped: -14, flyer: -8, biped: -14 }, claws: { swimmer: -8, quadruped: 9, flyer: 0, biped: 9 }, wings: { swimmer: -12, quadruped: -6, flyer: 13, biped: -6 }, tail: { swimmer: 12, quadruped: 4, flyer: -3, biped: 6 } };
const LIMB_AGILE: Record<Limb, number> = { fins: 6, claws: 8, wings: 7, tail: 13 };
const OCEAN: Row<Plan> = { swimmer: 72, quadruped: 24, flyer: 50, biped: 16 }, LAND: Row<Plan> = { swimmer: 6, quadruped: 72, flyer: 60, biped: 60 }, DINO: Row<Plan> = { swimmer: 54, quadruped: 56, flyer: 62, biped: 70 };
const LENGTH: Row<Plan> = { swimmer: 3.4, quadruped: 2.5, flyer: 3.2, biped: 4.2 };

/** The whole trade-off model: every gain is paid for somewhere. */
export function profile(g: Genome): Profile {
  const s = g.size, has = (c: Coat) => g.coat.includes(c), on = (b: boolean, v: number) => (b ? v : 0), swim = g.plan === 'swimmer', fly = g.plan === 'flyer';
  const speed = SPEED[g.plan] + LIMB_SPEED[g.limbs][g.plan] - on(has('armor'), 17) + on(g.ability === 'dash', 9) - 15 * Math.abs(s - 1.15);
  const agility = AGILE[g.plan] + LIMB_AGILE[g.limbs] - on(has('armor'), 20) - (s - 1) * 40;
  const armor = 12 + on(has('armor'), 48) + on(has('scales'), 14) + (s - 1) * 24 + on(g.plan === 'biped', 6) + on(g.plan === 'quadruped', 5) - on(fly, 6);
  const energy = 14 + 24 * Math.pow(s, 1.7) + on(has('armor'), 16) + on(has('glow'), 9) + on(has('scales'), 3) + on(fly, 14) + on(g.limbs === 'wings', 9) + { echolocation: 6, electroreception: 3, ink: 5, roar: 4, venom: 6, dash: 12 }[g.ability];
  const hungry = Math.max(0, energy - 72) * 0.55;
  const ocean = OCEAN[g.plan] + { fins: 18, claws: -8, wings: fly ? 4 : -12, tail: swim ? 10 : 4 }[g.limbs] + on(has('glow'), 4) + on(has('stripes'), 3) - on(has('armor'), swim ? 5 : 11) + { echolocation: 8, electroreception: 9, ink: 8, roar: -3, venom: 4, dash: 4 }[g.ability] - hungry;
  const land = LAND[g.plan] + { fins: -20, claws: 13, wings: fly ? 10 : -4, tail: 5 }[g.limbs] + on(has('stripes'), 8) - on(has('glow'), 6) - on(has('armor'), 4) + on(has('scales'), 4) + { echolocation: fly ? 11 : 3, electroreception: -7, ink: -7, roar: 8, venom: 4, dash: 7 }[g.ability] - Math.max(0, s - 1.4) * 18 - hungry;
  const dino = DINO[g.plan] + { fins: swim ? 12 : -14, claws: swim ? -8 : 11, wings: fly ? 9 : -6, tail: 8 }[g.limbs] + on(has('armor'), 11) + on(has('stripes'), 5) + on(has('scales'), 4) - on(has('glow'), 3) + { echolocation: 4, electroreception: swim ? 7 : -5, ink: swim ? 5 : -4, roar: 7, venom: 6, dash: 4 }[g.ability] + (s - 1) * 13 - hungry;
  const threat = pct(8 + s * 24 + armor * 0.16 + { biped: 20, quadruped: 13, swimmer: 10, flyer: 0 }[g.plan] + on(g.limbs === 'claws', 9) + { echolocation: 0, electroreception: 0, ink: -3, roar: 9, venom: 9, dash: 3 }[g.ability] - on(has('stripes'), 4));
  const stats = { speed: pct(speed), agility: pct(agility), armor: pct(armor), energy: pct(energy) }, fit = { 'modern-ocean': pct(ocean), savanna: pct(land), cretaceous: pct(dino) };
  return { stats, fit, threat, predator: threat >= 44, metres: +(LENGTH[g.plan] * s).toFixed(1), niche: niche(g, stats, threat), tradeoff: tradeoff(g, stats) };
}

function niche(g: Genome, s: Stats, threat: number) {
  const armored = g.coat.includes('armor'), glow = g.coat.includes('glow'), night = glow || g.ability === 'echolocation';
  if (armored && g.size > 1.35) return g.plan === 'swimmer' ? 'Armored Reef Leviathan' : g.plan === 'flyer' ? 'Overbuilt Sky Fortress' : 'Armored Cretaceous Titan';
  if (g.plan === 'swimmer') return glow ? 'Abyssal Ambush Predator' : g.ability === 'electroreception' ? 'Murky-Water Seeker' : threat > 60 ? 'Open-Ocean Apex Hunter' : g.ability === 'ink' ? 'Reef Escape Artist' : 'Pelagic Pursuit Hunter';
  if (g.plan === 'flyer') return night ? 'Twilight Aerial Tracker' : g.size > 1.4 ? 'Canyon Thermal Soarer' : g.ability === 'venom' ? 'Stinging Sky Raider' : 'Daylight Dive Hunter';
  if (g.plan === 'biped') return g.ability === 'roar' ? 'Territorial Apex Bruiser' : threat > 66 ? 'Bone-Crushing Apex' : s.agility > 64 ? 'Agile Pack Skirmisher' : 'Striding Generalist';
  return night ? 'Nocturnal Ground Stalker' : g.ability === 'roar' ? 'Pride-Leading Hunter' : g.coat.includes('stripes') ? 'Tall-Grass Ambusher' : armored ? 'Walking Fortress' : s.speed > 70 ? 'Open-Plains Sprinter' : 'Adaptable Ground Hunter';
}
function tradeoff(g: Genome, s: Stats) {
  if (g.plan === 'swimmer' && g.limbs === 'claws') return 'Legs on a swimmer add drag: some land access, much less speed.';
  if (g.plan !== 'swimmer' && g.limbs === 'fins') return 'Fins steer beautifully in water and trip over themselves on land.';
  if (g.coat.includes('armor') && g.size > 1.3) return 'Nearly untouchable, but this much bone turns slowly and eats constantly.';
  if (g.coat.includes('armor')) return 'Plates stop teeth. They also cost speed, agility and fuel.';
  if (s.energy > 74) return 'A hungry design: it must feed often or it starves first.';
  if (g.size < 0.8) return 'Small and nimble, cheap to feed, and on almost everyone\'s menu.';
  if (g.size > 1.5) return 'Bulk scares off rivals but makes every turn wider.';
  if (g.coat.includes('glow')) return 'Your own light helps in the deep and gives you away in daylight.';
  if (g.limbs === 'wings') return 'Wings open the sky and raise the energy bill.';
  return 'Balanced: no glaring weakness, no overwhelming edge.';
}

// ------------------------------------------------------------ names
const FIRST: Record<Coat | 'plain', string[]> = { armor: ['Iron', 'Bastion', 'Obsidian'], stripes: ['Shade', 'Dapple', 'Tiger'], glow: ['Lumen', 'Aurora', 'Neon'], scales: ['Apex', 'Amber', 'Velvet'], plain: ['Apex', 'Prime', 'Wild'] };
const MID: Record<Sense, string[]> = { echolocation: ['Echo', 'Ping'], electroreception: ['Volt', 'Pulse'], ink: ['Ink', 'Umbra'], roar: ['Thunder', 'Boom'], venom: ['Venom', 'Fang'], dash: ['Sol', 'Bolt'] };
const LAST: Record<Plan, string[]> = { swimmer: ['Drifter', 'Diver', 'Leviathan'], quadruped: ['Stalker', 'Prowler', 'Runner'], flyer: ['Soarer', 'Glider', 'Wing'], biped: ['Strider', 'Rex', 'Raptor'] };
/** A name that suits the design. `roll` walks through the alternatives. */
export function nameFor(g: Genome, roll = 0) { const pick = (a: string[], k: number) => a[(roll + k) % a.length]; return `${pick(FIRST[g.coat[0] ?? 'plain'], Math.round(g.size * 5))} ${pick(MID[g.ability], roll >> 1)}-${pick(LAST[g.plan], 0)}`; }

// ------------------------------------------------------------ input from outside
const ALIAS: Record<string, string> = {
  quad: 'quadruped', 'quadruped-hunter': 'quadruped', 'winged-flyer': 'flyer', winged: 'flyer', 'biped-apex': 'biped', fin: 'fins', flukes: 'fins', 'fins-flukes': 'fins', legs: 'claws', 'claws-legs': 'claws', 'broad-wings': 'wings', 'powerful-tail': 'tail',
  'armor-plates': 'armor', armour: 'armor', camouflage: 'stripes', camo: 'stripes', 'camouflage-stripes': 'stripes', bioluminescence: 'glow', bioluminescent: 'glow', 'bioluminescent-glow': 'glow', fur: 'scales', 'scales-fur': 'scales',
  echo: 'echolocation', sonar: 'echolocation', 'echolocation-pulse': 'echolocation', electro: 'electroreception', 'ink-cloud': 'ink', 'pack-roar': 'roar', venomous: 'venom', 'venomous-strike': 'venom', hyperdash: 'dash', 'hyper-dash': 'dash',
};
function pick<T extends string>(v: unknown, from: Choice<T>[]): T | null { const k = String(v ?? '').trim().toLowerCase().replace(/[\s/&_]+/g, '-'), id = ALIAS[k] ?? k; return from.find((c) => c.id === id)?.id ?? null; }
export interface GenomeInput { name?: unknown; plan?: unknown; bodyPlan?: unknown; body?: unknown; limbs?: unknown; limb?: unknown; coat?: unknown; defense?: unknown; ability?: unknown; sense?: unknown; color?: unknown; palette?: unknown; size?: unknown }
/** Lay whatever was asked for over an existing design, ignoring anything that makes no sense. */
export function amend(g: Genome, c: GenomeInput): Genome {
  const coat = c.coat ?? c.defense, asked = coat === undefined ? null : (Array.isArray(coat) ? coat : [coat]).map((v) => pick(v, COATS)).filter((v): v is Coat => !!v), size = Number(c.size), color = c.color ?? c.palette, named = typeof color === 'string' ? COLORS.find((k) => k.name.toLowerCase() === color.toLowerCase())?.hex ?? color : '';
  return {
    name: typeof c.name === 'string' ? c.name.slice(0, 28) : g.name, plan: pick(c.plan ?? c.bodyPlan ?? c.body, PLANS) ?? g.plan, limbs: pick(c.limbs ?? c.limb, LIMBS) ?? g.limbs, coat: asked ?? g.coat, ability: pick(c.ability ?? c.sense, SENSES) ?? g.ability,
    color: /^#[0-9a-f]{6}$/i.test(named) ? named : g.color, size: c.size !== undefined && Number.isFinite(size) ? clamp(size, SIZE.min, SIZE.max) : g.size,
  };
}
export const labelOf = <T extends string>(from: Choice<T>[], id: T) => from.find((c) => c.id === id)!.name;
