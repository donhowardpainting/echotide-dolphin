import type { FormId } from '../core/forms';

/** The five stops on the way down. `t` runs 0 (organism) to 4 (atoms) and everything is mixed in between. */
export interface Level { id: string; name: string; range: string; /** Metres across the middle of the picture, unless the subject says otherwise. */ span: number }
export const LEVELS: readonly Level[] = [
  { id: 'organism', name: 'Organism', range: '1 m to 10 cm', span: 1 },
  { id: 'tissue', name: 'Tissue', range: '10 mm to 100 µm', span: 3e-3 },
  { id: 'cells', name: 'Cells', range: '100 µm to 1 µm', span: 4e-5 },
  { id: 'molecules', name: 'Molecules', range: '100 nm to 0.5 nm', span: 5e-9 },
  { id: 'atoms', name: 'Atoms', range: '5 Å to 0.5 Å', span: 4e-10 },
];
export const DEEPEST_LEVEL = LEVELS.length - 1;

export type SubjectId = 'coral' | 'kelp' | 'mushroom' | 'whale' | 'dolphin' | 'fish' | 'shark' | 'octopus' | 'crab' | 'turtle' | 'bird' | 'insect' | 'fur' | 'water' | 'sand';
export type TissueKind = 'polyps' | 'blade' | 'scute' | 'hyphae' | 'dermis' | 'hair' | 'plankton' | 'scales' | 'denticles' | 'wing' | 'chromatophores' | 'cuticle' | 'feather' | 'grains';
export type MoleculeKind = 'chlorophyll' | 'dna' | 'chitin' | 'myoglobin' | 'collagen' | 'beta' | 'alpha' | 'water' | 'quartz';
export type ElementId = 'C' | 'N' | 'O' | 'Mg' | 'Si' | 'S' | 'Ca' | 'Fe' | 'Cu';
export interface CellPlan { /** What to call it. */ name: string; body: string; /** Stiff wall outside the membrane. */ wall?: 'algae' | 'fungus' | 'glass'; chloroplasts?: string; /** Algae living inside it. */ guests?: boolean; vacuole?: boolean; twin?: boolean; melanin?: boolean }
export interface Subject {
  id: SubjectId; name: string; color: string; /** Whose body stands for it, if it is an animal. */ form?: FormId; coat?: [back: string, belly: string, mark: string];
  /** Metres across at each stop; 0 takes the level's own. */ span: readonly [number, number, number, number, number];
  tissue: TissueKind; cell: CellPlan; molecule: MoleculeKind; element: ElementId; /** One line for each level. */ says: readonly [string, string, string, string, string];
}
const CHITIN = 'Chitin: chains of sugar rings lying side by side, tied together by hydrogen bonds. Light, tough, and found from mushrooms to crabs.';
export const SUBJECTS: readonly Subject[] = [
  { id: 'coral', name: 'Staghorn Coral', color: '#ff9a7a', span: [0.9, 5e-3, 3e-5, 2.3e-9, 0], tissue: 'polyps', cell: { name: 'Coral gut cell', body: '#ff9d86', guests: true }, molecule: 'chlorophyll', element: 'Ca', says: [
    'A staghorn colony. Every bump on a branch is a separate animal, a polyp, and all of them are clones.', 'Polyps sit in cups of aragonite they build themselves. Twelve tentacles each sweep the water for plankton.', 'A cell from the lining of a polyp’s gut. The golden balls are algae living inside it, and they feed it sugar.', 'Chlorophyll a, from those algae: a flat ring round one magnesium atom, with a long oily tail.', 'Calcium. Corals take it from sea water to grow their skeletons of calcium carbonate.'] },
  { id: 'kelp', name: 'Giant Kelp', color: '#b8c94a', span: [1.6, 1e-3, 5e-5, 2.3e-9, 0], tissue: 'blade', cell: { name: 'Kelp cortex cell', body: '#a9c24e', wall: 'algae', chloroplasts: '#8aa82a', vacuole: true }, molecule: 'chlorophyll', element: 'Mg', says: [
    'Blades held up by gas-filled floats. Kelp is a brown alga, not a plant, and can grow half a metre in a day.', 'A slice through a blade: small dark cells on the outside, big clear ones below, and threads that carry sugar in the core.', 'A cell with a stiff wall. Chloroplasts crowd the edge for light, and a vacuole fills much of the middle.', 'Chlorophyll a. Its ring catches red and blue light; kelp adds a brown pigment to use green light as well.', 'Magnesium. One sits at the centre of every chlorophyll ring, held by four nitrogens.'] },
  { id: 'mushroom', name: 'Fly Agaric', color: '#ff6f5a', span: [0.4, 3e-4, 2e-5, 3e-9, 0], tissue: 'hyphae', cell: { name: 'Hypha cell', body: '#e8d9b0', wall: 'fungus', vacuole: true, twin: true }, molecule: 'chitin', element: 'N', says: [
    'A mushroom is only the fruit. The fungus itself is a web of threads, mostly out of sight.', 'Hyphae: branching threads a few thousandths of a millimetre wide that grow only at their tips.', 'One compartment of a hypha, inside its stiff wall. Cells in a mushroom usually hold two nuclei.', CHITIN, 'Nitrogen. There is one on every sugar ring of chitin, which sets it apart from the cellulose of plants.'] },
  { id: 'whale', name: 'Whale Skin', color: '#7fb4d8', form: 'whale', coat: ['#26323f', '#b9c6cc', '#8d9aa2'], span: [6, 2e-3, 0, 0, 0], tissue: 'dermis', cell: { name: 'Skin cell', body: '#f0a9a0', melanin: true }, molecule: 'myoglobin', element: 'Fe', says: [
    'Smooth skin with no fur, over a coat of blubber that can be 15 cm thick.', 'Dark outer cells, then papillae that peg the skin to what lies below, then the round fat cells of blubber.', 'A skin cell. Mitochondria release its energy, and grains of melanin shade the nucleus from sunlight.', 'Myoglobin stores oxygen in whale muscle for long dives. A whale’s was the first protein shape ever solved, in 1958.', 'Iron, from the heart of myoglobin. It is what the oxygen holds on to.'] },
  { id: 'dolphin', name: 'Dolphin', color: '#8fd0e8', form: 'dolphin', coat: ['#4f6473', '#dfe7e8', '#7d909c'], span: [2.3, 2e-3, 0, 0, 0], tissue: 'dermis', cell: { name: 'Skin cell', body: '#f2b3ad', melanin: true }, molecule: 'dna', element: 'C', says: [
    'Skin like wet rubber. A bottlenose dolphin sheds and replaces its outer layer about every two hours.', 'A thick, hairless outer skin stands on tall papillae full of blood vessels, with blubber beneath.', 'A skin cell getting ready to divide. The nucleus of a bottlenose dolphin holds 44 chromosomes.', 'DNA: two strands wound together, about ten pairs of bases to a turn. A always meets T, and G meets C.', 'Carbon. Four outer electrons make four bonds, so it is the frame of DNA, fat and protein alike.'] },
  { id: 'fish', name: 'Reef Fish', color: '#ffc05a', form: 'fish', coat: ['#f08a2a', '#ffe2a8', '#2f6fd0'], span: [0.2, 8e-3, 0, 3.4e-9, 0], tissue: 'scales', cell: { name: 'Fish skin cell', body: '#ffc9a0' }, molecule: 'collagen', element: 'O', says: [
    'A fish is covered twice: in scales, and over them a thin living skin with a coat of slime.', 'Scales overlap like roof tiles. The rings in them mark growth, as they do in a tree.', 'A skin cell. Its neighbours make the slime that keeps a fish slippery and guards it from germs.', 'Collagen: three chains twisted into a rope. It toughens scales, skin and bone.', 'Oxygen. Gills draw it from sea water, which holds about thirty times less of it than air does.'] },
  { id: 'shark', name: 'Shark Skin', color: '#9fb2c4', form: 'shark', coat: ['#5c6b78', '#dfe4e4', '#7b8994'], span: [2.8, 8e-4, 0, 3.4e-9, 0], tissue: 'denticles', cell: { name: 'Shark skin cell', body: '#d9b7b4' }, molecule: 'collagen', element: 'Ca', says: [
    'Stroke a shark from nose to tail and it feels smooth. The other way, it is like sandpaper.', 'Dermal denticles: tiny teeth with pulp inside and a hard, enamel-like coat. Their ridges help cut drag.', 'A skin cell from between the denticles. Sharks have a skeleton of cartilage, with no true bone.', 'Collagen from deep in the skin, where crossed layers of it hold a shark in shape as it bends.', 'Calcium, part of the mineral that hardens denticles and teeth.'] },
  { id: 'octopus', name: 'Octopus', color: '#ff8a6e', form: 'octopus', coat: ['#a8432f', '#f0b594', '#6b2318'], span: [1, 3e-3, 0, 0, 0], tissue: 'chromatophores', cell: { name: 'Octopus skin cell', body: '#ffb09a' }, molecule: 'dna', element: 'Cu', says: [
    'An animal that can change its colour, and even its texture, in less than a second.', 'Chromatophores: bags of pigment that tiny muscles pull open and let shut, all run by nerves.', 'A skin cell. About two thirds of an octopus’s 500 million nerve cells are out in its arms.', 'DNA. Octopuses also edit the RNA copies made from it, far more than most animals do.', 'Copper. An octopus carries oxygen on copper instead of iron, so its blood is blue.'] },
  { id: 'crab', name: 'Crab Shell', color: '#ff7f50', form: 'crab', coat: ['#c8502c', '#f3d3b0', '#7c2415'], span: [0.2, 3e-4, 0, 3e-9, 0], tissue: 'cuticle', cell: { name: 'Shell-making cell', body: '#ffb98e' }, molecule: 'chitin', element: 'Ca', says: [
    'A suit of armour that cannot grow. To get bigger, a crab has to climb out of it.', 'Sheets of chitin fibres, each turned a little from the last like twisted plywood, set hard with minerals.', 'A cell of the skin under the shell. It lays down the new one before the old is shed.', CHITIN, 'Calcium hardens the shell. After a moult the crab takes up more of it from the sea.'] },
  { id: 'turtle', name: 'Turtle Shell', color: '#a9b86a', form: 'turtle', coat: ['#5b5a2a', '#e8dcae', '#2f3517'], span: [0.95, 6e-4, 0, 3.4e-9, 0], tissue: 'scute', cell: { name: 'Keratin-making cell', body: '#e6cf9a' }, molecule: 'beta', element: 'S', says: [
    'Reptile scales are keratin, the stuff of your own nails. A turtle wears its own over living bone.', 'Flat layers of keratin, pushed up by the living cells at the bottom.', 'This cell fills itself with keratin, then dies and becomes part of the armour.', 'Beta-keratin: chains folded into flat, pleated sheets. Only reptiles and birds make it.', 'Sulfur. Two of them bond to lock one keratin chain to the next.'] },
  { id: 'bird', name: 'Feather', color: '#e6eef2', form: 'bird', coat: ['#8f9aa3', '#f7f9f8', '#33393f'], span: [0.95, 2e-3, 0, 3.4e-9, 0], tissue: 'feather', cell: { name: 'Feather cell', body: '#f0d8c8' }, molecule: 'beta', element: 'S', says: [
    'Thousands of feathers, each light, stiff, and waterproof with oil from a gland by the tail.', 'Barbs run off the central shaft, and hooked barbules zip each one to the next.', 'A feather cell fills with keratin and dies, so a finished feather is no longer alive.', 'Beta-keratin: chains folded into flat, pleated sheets, very strong for their weight.', 'Sulfur. Two of them bond to lock one keratin chain to the next.'] },
  { id: 'insect', name: 'Insect Wing', color: '#ffb0e0', form: 'butterfly', coat: ['#f07a2a', '#f8c04a', '#20140f'], span: [0.1, 4e-4, 3e-5, 3e-9, 0], tissue: 'wing', cell: { name: 'Wing cell', body: '#e9b8e0' }, molecule: 'chitin', element: 'C', says: [
    'A wing is two thin sheets of cuticle pressed together, stiffened by veins.', 'Wing scales, laid like roof tiles. Each one was made by a single cell; fine ridges give some their shimmer.', 'A cell from a growing wing. By the time the insect flies, most of these have died away.', CHITIN, 'Carbon. Four outer electrons make four bonds, so it is the frame of chitin and protein alike.'] },
  { id: 'fur', name: 'Fur', color: '#e8b878', form: 'lion', coat: ['#c08a48', '#ecd6ab', '#5a3a1c'], span: [2.2, 1e-3, 0, 3.6e-9, 0], tissue: 'hair', cell: { name: 'Skin cell', body: '#f3b8a2', melanin: true }, molecule: 'alpha', element: 'S', says: [
    'Fur traps a layer of still air, which is what really keeps a mammal warm.', 'Hairs rise from deep pits in the skin. The outside of each is covered in tiny overlapping plates.', 'A skin cell. Grains of melanin give fur and skin their colour, and screen out ultraviolet light.', 'Alpha-keratin: two coils wound round each other, like strands in a rope. Hair, horn and claw are made of it.', 'Sulfur. Two of them bond to lock keratin together. More of these bonds make a harder horn.'] },
  { id: 'water', name: 'Sea Water', color: '#6cf6ff', span: [0.4, 0, 6e-5, 1.7e-9, 0], tissue: 'plankton', cell: { name: 'Diatom', body: '#bfe8d8', wall: 'glass', chloroplasts: '#c79a2a', vacuole: true }, molecule: 'water', element: 'O', says: [
    'A litre of sea water holds about 35 grams of salt, and roughly a billion bacteria.', 'Plankton turning in tiny eddies: diatoms, a copepod, and drifting flakes called marine snow.', 'A diatom, one cell in a box of glass. Diatoms make about a fifth of the oxygen produced on Earth each year.', 'Water. Each molecule can hold four neighbours by hydrogen bonds, which break and re-form in trillionths of a second.', 'Oxygen pulls on electrons harder than hydrogen does. That lopsided pull is what makes water stick together.'] },
  { id: 'sand', name: 'Sand and Rock', color: '#f2dfb6', span: [0.6, 0, 6e-5, 1.9e-9, 0], tissue: 'grains', cell: { name: 'Diatom on a grain', body: '#d8e6c0', wall: 'glass', chloroplasts: '#c79a2a', vacuole: true }, molecule: 'quartz', element: 'Si', says: [
    'Ripples combed by the waves. Every handful is ground-up mountain, shell and coral.', 'Grains of clear quartz, chips of shell and coral, and a few dark volcanic ones.', 'Even sand is lived on: one grain can carry 100,000 microbes. This is a diatom, in its box of glass.', 'Quartz: every silicon holds four oxygens, and every oxygen joins two silicons, on and on.', 'Silicon. After oxygen, it is the commonest element in the Earth’s crust.'] },
];
export const subject = (id: string) => SUBJECTS.find((s) => s.id === id);

/** What a body is made of, for every body there is. */
const OF: Partial<Record<FormId, SubjectId>> = { whale: 'whale', orca: 'dolphin', dolphin: 'dolphin', crab: 'crab', manta: 'shark', shark: 'shark', turtle: 'turtle', fish: 'fish', bird: 'bird', butterfly: 'insect', dragonfly: 'insect', octopus: 'octopus', squid: 'octopus', 'giant-squid': 'octopus', lion: 'fur', bat: 'fur', trex: 'turtle', velociraptor: 'turtle', pteranodon: 'turtle', mosasaurus: 'turtle', custom: 'dolphin' };
export const subjectOf = (f: FormId): SubjectId => OF[f] ?? 'water';
/** Names a reviewer might try. */
const ALIAS: Record<string, SubjectId> = { fungi: 'mushroom', fungus: 'mushroom', 'whale-skin': 'whale', whaleskin: 'whale', seawater: 'water', 'sea-water': 'water', rock: 'sand', butterfly: 'insect', feather: 'bird', lion: 'fur' };
export const findSubject = (id: string) => subject(ALIAS[id] ?? id);

export interface Element { id: ElementId; name: string; z: number; /** Neutrons in the commonest kind. */ n: number; shells: string; color: string; /** The outer orbitals, one shown after another: `c` picks the shape, `r` is where it is densest (1 is the edge of the picture's middle). */ orbitals: { name: string; c: number; r: number }[] }
/** Shapes: 0 s, 1 to 3 p along x, y and z, 4 d in the xy plane, 5 d along z, 6 d in the xz plane, 7 every p of a full shell. */
const P = (n: number, r: number) => [1, 2, 3].map((c) => ({ name: `${n}p`, c, r })), D = (r: number) => [4, 5, 6].map((c) => ({ name: '3d', c, r }));
export const ELEMENTS: Record<ElementId, Element> = {
  C: { id: 'C', name: 'Carbon', z: 6, n: 6, shells: '1s² 2s² 2p²', color: '#9fd8ff', orbitals: [{ name: '2s', c: 0, r: 0.42 }, ...P(2, 0.52)] },
  N: { id: 'N', name: 'Nitrogen', z: 7, n: 7, shells: '1s² 2s² 2p³', color: '#7f9bff', orbitals: [{ name: '2s', c: 0, r: 0.38 }, ...P(2, 0.48)] },
  O: { id: 'O', name: 'Oxygen', z: 8, n: 8, shells: '1s² 2s² 2p⁴', color: '#ff8a7a', orbitals: [{ name: '2s', c: 0, r: 0.35 }, ...P(2, 0.45)] },
  Mg: { id: 'Mg', name: 'Magnesium', z: 12, n: 12, shells: '1s² 2s² 2p⁶ 3s²', color: '#9dffb0', orbitals: [{ name: '3s', c: 0, r: 0.78 }, { name: '2p', c: 7, r: 0.3 }] },
  Si: { id: 'Si', name: 'Silicon', z: 14, n: 14, shells: '[Ne] 3s² 3p²', color: '#ffd9a0', orbitals: [{ name: '3s', c: 0, r: 0.52 }, ...P(3, 0.64)] },
  S: { id: 'S', name: 'Sulfur', z: 16, n: 16, shells: '[Ne] 3s² 3p⁴', color: '#ffe95a', orbitals: [{ name: '3s', c: 0, r: 0.46 }, ...P(3, 0.58)] },
  Ca: { id: 'Ca', name: 'Calcium', z: 20, n: 20, shells: '[Ar] 4s²', color: '#c8ffd8', orbitals: [{ name: '4s', c: 0, r: 0.88 }, { name: '3p', c: 7, r: 0.4 }] },
  Fe: { id: 'Fe', name: 'Iron', z: 26, n: 30, shells: '[Ar] 3d⁶ 4s²', color: '#ffab6e', orbitals: [{ name: '4s', c: 0, r: 0.74 }, ...D(0.42)] },
  Cu: { id: 'Cu', name: 'Copper', z: 29, n: 34, shells: '[Ar] 3d¹⁰ 4s¹', color: '#7fd8ff', orbitals: [{ name: '4s', c: 0, r: 0.74 }, ...D(0.38)] },
};

// ------------------------------------------------------------ how big it all is
export const spanAt = (s: Subject, i: number) => s.span[i] || LEVELS[i].span;
/** Metres across the middle of the picture at any depth: even steps in `t` are even multiplications. */
export function spanOf(s: Subject, t: number) { const i = Math.min(DEEPEST_LEVEL - 1, Math.max(0, Math.floor(t))), a = Math.log(spanAt(s, i)), b = Math.log(spanAt(s, i + 1)); return Math.exp(a + (b - a) * (t - i)); }
export type Unit = 'm' | 'mm' | 'µm' | 'nm' | 'Å';
const UNITS: [Unit, number][] = [['m', 1], ['mm', 1e-3], ['µm', 1e-6], ['nm', 1e-9], ['Å', 1e-10]];
/** A length in the unit a scientist would use. Tenths of a metre stay in metres. */
export function measure(m: number): { value: number; unit: Unit; text: string } {
  const e = 1 + 1e-9, [unit, size] = m * e >= 0.1 ? UNITS[0] : m * e >= 1e-3 ? UNITS[1] : m * e >= 1e-6 ? UNITS[2] : m * e >= 1e-9 ? UNITS[3] : UNITS[4], value = Number((m / size).toPrecision(2)); return { value, unit, text: `${value} ${unit}` };
}
/** The longest round length that fits in `room` metres: 1, 2 or 5 of something. */
export function roundLength(room: number) { const p = 10 ** Math.floor(Math.log10(room)), k = room / p; return (k >= 5 ? 5 : k >= 2 ? 2 : 1) * p; }
