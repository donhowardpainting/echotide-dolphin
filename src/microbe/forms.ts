import type { FormId } from '../core/forms';

export type MicrobeId = 'bacterium' | 'phytoplankton' | 'leukocyte';
export interface Microbe {
  id: MicrobeId; name: string; kind: string; size: string; say: string; /** How to earn it, while it is locked. */ how: string; color: string; glow: string;
  /** Units a second under its own power, and at the start of a dash. */ speed: number; dash: number; /** Seconds between dashes. */ rest: number; hearts: number;
  /** Reach of its light, in units. */ light: number; verbs: { dash: string; glow: string; divide: string }; /** One of the body's own, which nothing here hunts. */ friend?: boolean; /** Makes a little of its own food. */ green?: boolean;
}
export const MICROBES: readonly Microbe[] = [
  { id: 'bacterium', name: 'Bacterium', kind: 'Vibrio, a glowing sea bacterium', size: '2 µm long', say: 'Fast and bright. Spinning tails called flagella push it along, and it splits in two to grow.', how: 'Yours from the start', color: '#5dffc8', glow: '#6cf6ff', speed: 7.4, dash: 22, rest: 1.0, hearts: 3, light: 17, verbs: { dash: 'Dash', glow: 'Glow', divide: 'Divide' } },
  { id: 'phytoplankton', name: 'Phytoplankton', kind: 'Dinoflagellate, a tiny drifter', size: '20 µm wide', say: 'Slower, but its flash is huge, and it slowly makes food from light all by itself.', how: 'Absorb 15 nutrients', color: '#b6f06a', glow: '#58c8ff', speed: 6.2, dash: 17, rest: 1.4, hearts: 4, light: 25, verbs: { dash: 'Spin', glow: 'Flash', divide: 'Bloom' }, green: true },
  { id: 'leukocyte', name: 'White Blood Cell', kind: 'Neutrophil, a body defender', size: '12 µm wide', say: 'You are on the body’s side now. Immune cells are friends, and you swallow germs.', how: 'Finish a microbe quest', color: '#f3ecff', glow: '#c79bff', speed: 6.4, dash: 18, rest: 1.2, hearts: 4, light: 17, verbs: { dash: 'Lunge', glow: 'Signal', divide: 'Multiply' }, friend: true },
];
export const isMicrobe = (s: unknown): s is MicrobeId => MICROBES.some((m) => m.id === s);
export const microbe = (id: MicrobeId) => MICROBES.find((m) => m.id === id)!;

/** Somebody to go inside: how it breathes, how fast its heart goes in here, and the light that comes through it. */
export interface Host { form: FormId; name: string; breath: 'Gills' | 'Lungs'; bpm: number; tint: string }
const H = (form: FormId, name: string, breath: Host['breath'], bpm: number, tint: string): Host => ({ form, name, breath, bpm, tint });
/** Beats are quicker here than a real whale's, which may be six a minute, and slower than a small fish's. */
export const HOSTS: readonly Host[] = [H('whale', 'Humpback Whale', 'Lungs', 34, '#ff5a6e'), H('dolphin', 'Dolphin', 'Lungs', 56, '#ff6a7c'), H('orca', 'Orca', 'Lungs', 44, '#f0506a'), H('shark', 'Shark', 'Gills', 42, '#e8566a'), H('manta', 'Manta Ray', 'Gills', 40, '#e85a80'), H('turtle', 'Sea Turtle', 'Lungs', 36, '#f0705c'), H('fish', 'Reef Fish', 'Gills', 68, '#ff7a6a'), H('sea-lion', 'Sea Lion', 'Lungs', 60, '#ff6070')];
/** "a dolphin", "an orca". */ export const aHost = (h: Host) => `${/^[AEIOU]/.test(h.name) ? 'an' : 'a'} ${h.name.toLowerCase()}`;
export const hostOf = (f: string | null | undefined) => HOSTS.find((h) => h.form === f) ?? null;

export type ZoneId = 'vessel' | 'gut' | 'gills' | 'heart';
export type StepId = 'absorb' | 'divide' | 'clear' | 'gut' | 'gills' | 'heart' | 'exit';
/** The quest, for a stranger in the body and for one of its defenders. The three places can be reached in any order. */
export const QUEST = { absorb: 5, clear: 3 } as const;
export const stepsFor = (m: Microbe): readonly StepId[] => ['absorb', m.friend ? 'clear' : 'divide', 'gut', 'gills', 'heart', 'exit'];

/** Real things to know about what is floating past. Each is said once, the first time it is met. */
export type FactId = 'red' | 'macrophage' | 'antibody' | 'villi' | 'gills' | 'lungs' | 'heart' | 'glucose' | 'oxygen' | 'iron' | 'divide' | 'quorum' | 'germ' | 'atp';
export const FACTS: Record<FactId, [name: string, fact: string]> = {
  red: ['Red blood cells', 'They carry oxygen all over the body. In fish they keep a nucleus. In whales they lose it.'], macrophage: ['Macrophage', 'Its name means “big eater”. It wraps itself round germs and digests them.'], antibody: ['Antibody', 'A Y-shaped protein. It sticks to germs so that hunters can find them.'],
  villi: ['Villi', 'Tiny fingers in the gut. They give it a huge surface for soaking up food.'], gills: ['Gill lamellae', 'Thin plates where oxygen slips from the sea into the blood.'], lungs: ['Alveoli', 'Tiny air sacs. Oxygen slips through their walls into the blood.'], heart: ['Heart chamber', 'Every squeeze sends blood round the whole body.'],
  glucose: ['Glucose', 'A sugar. Nearly every living cell can use it for energy.'], oxygen: ['Oxygen', 'Cells use it to get much more energy out of sugar.'], iron: ['Iron', 'Red cells need it to hold oxygen, and bacteria want it too.'], divide: ['Binary fission', 'One cell copies its DNA and splits into two. Some bacteria do it every 20 minutes.'],
  quorum: ['Quorum sensing', 'Bacteria count each other with chemical signals. When there are enough, they glow together.'], germ: ['Phagocytosis', 'That is the word for a cell swallowing something whole.'], atp: ['ATP', 'The tiny battery that powers almost everything a cell does.'],
};
