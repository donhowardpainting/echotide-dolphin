import { FORMS, type OceanForm } from './forms';

export type Habitat = 'seabed' | 'reef' | 'open-water' | 'deep' | 'shore' | 'land' | 'air';
export interface FoodLink {
  /** 1 makes its own food, 2 grazes, 3 and up eats those below it. Halves are for mixed diets. */ trophicLevel: number; /** Where it is most often met, home first. */ habitat: readonly Habitat[];
  /** How it gets away with it. */ defense: string; /** Which of the animals here would eat it, and which it would eat. */ predators: readonly OceanForm[]; prey: readonly OceanForm[]; /** What it eats that is nobody you can be. */ eats: string;
}
const L = (trophicLevel: number, habitat: readonly Habitat[], defense: string, prey: readonly OceanForm[], eats: string) => ({ trophicLevel, habitat, defense, prey, eats });
/** Who eats whom. Only the eating is written down; being eaten follows from it, so the two can never disagree. */
const WEB: Record<OceanForm, Omit<FoodLink, 'predators'>> = {
  whale: L(3.2, ['open-water'], 'Sheer size', ['sardine'], 'Krill and small schooling fish'), dolphin: L(4.2, ['open-water', 'reef'], 'Speed, sonar and company', ['fish', 'sardine', 'squid'], 'Fish and squid'),
  orca: L(5, ['open-water'], 'Nothing hunts it', ['whale', 'dolphin', 'shark', 'manta', 'turtle', 'sea-lion', 'squid', 'bird'], 'Whatever its pod has learned to hunt'), shark: L(4.6, ['open-water', 'reef'], 'Teeth, and skin like armour', ['dolphin', 'manta', 'turtle', 'fish', 'sardine', 'octopus', 'squid', 'crab', 'sea-lion'], 'Fish, rays and turtles'),
  manta: L(3, ['open-water'], 'Speed and size', [], 'Plankton'), turtle: L(2.6, ['reef', 'open-water'], 'Shell', ['jellyfish', 'crab', 'urchin'], 'Seagrass, sponges and jellies'),
  fish: L(2.8, ['reef'], 'Quick turns, and coral to hide in', ['crab'], 'Algae and small reef life'), sardine: L(2.7, ['open-water'], 'A school that turns as one', [], 'Plankton'),
  crab: L(3, ['seabed', 'open-water'], 'Claws, sand to dig into, and paddles', ['urchin', 'fish'], 'Clams, snails and scraps'), octopus: L(3.9, ['reef', 'seabed'], 'Camouflage and ink', ['crab', 'fish'], 'Crabs and shellfish'),
  squid: L(3.8, ['open-water'], 'Jets and ink', ['fish', 'sardine'], 'Small fish and shrimp'), 'giant-squid': L(4.5, ['deep'], 'Depth and darkness', ['squid', 'fish'], 'Deep-sea fish and squid'),
  bird: L(4, ['air', 'shore'], 'Wings', ['fish', 'sardine', 'crab', 'frog', 'urchin'], 'Fish near the surface'), butterfly: L(2, ['land', 'air'], 'Erratic flight', [], 'Nectar'), dragonfly: L(3.2, ['land', 'air'], 'Turning on the spot', ['butterfly'], 'Flies and midges'),
  urchin: L(2, ['seabed', 'reef'], 'A coat of spines', [], 'Kelp and algae'), 'sea-lion': L(4.3, ['open-water', 'shore'], 'Agility, and rocks to climb out on', ['fish', 'sardine', 'squid', 'octopus'], 'Fish and squid'),
  chicken: L(2.6, ['land', 'shore'], 'A short, loud flutter', ['butterfly', 'dragonfly', 'frog'], 'Seeds, grubs and sandhoppers'), human: L(3, ['open-water', 'shore'], 'Good manners, and a way back to the surface', [], 'Lunch, back on the boat. A diver here only looks'),
  jellyfish: L(2.8, ['open-water'], 'Stinging cells, and being mostly water', [], 'Plankton'), frog: L(3.2, ['shore', 'land'], 'A long jump', ['butterfly', 'dragonfly'], 'Insects and worms'), custom: L(3, ['reef', 'open-water'], 'Whatever you gave it', [], 'Whatever it was designed to'),
};
const IDS = Object.keys(WEB) as OceanForm[];
export const FOOD_CHAIN = Object.fromEntries(IDS.map((id) => [id, { ...WEB[id], predators: IDS.filter((k) => WEB[k].prey.includes(id)) }])) as unknown as Record<OceanForm, FoodLink>;
export const foodOf = (f: string): FoodLink | null => FOOD_CHAIN[f as OceanForm] ?? null;
export const eats = (hunter: OceanForm, prey: OceanForm) => FOOD_CHAIN[hunter].prey.includes(prey);
/** Both ends of it in a sentence, for the field guide. */
export function foodLine(f: string): string | null { const k = foodOf(f); if (!k) return null; const by = k.predators.map((p) => FORMS[p].name.toLowerCase()); return `Eats: ${k.eats.toLowerCase()}. ${by.length ? `Watches out for: ${by.slice(0, 4).join(', ')}.` : 'Nothing here hunts it.'}`; }
