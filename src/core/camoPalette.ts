/** The colours and patterns of living skin. The octopus wears them, and the Creature Lab paints with them. */
export type CamoPattern = 'solid' | 'mottled' | 'striped' | 'disruptive' | 'bioluminescent';
type RGB = [number, number, number];
export const PATTERNS: readonly [CamoPattern, string][] = [['solid', 'Solid'], ['mottled', 'Mottled'], ['striped', 'Striped'], ['disruptive', 'Disruptive'], ['bioluminescent', 'Bio flash']];
/** Colours to choose from by hand: a name, how it looks on the button, and the pair of skins it stands for. */
export const COLOURS: readonly { id: string; name: string; chip: string; a: RGB; b: RGB }[] = [
  { id: 'sand', name: 'Sand', chip: '#D9BE8C', a: [0.66, 0.52, 0.32], b: [0.40, 0.29, 0.17] }, { id: 'coral', name: 'Coral', chip: '#E0796B', a: [0.60, 0.20, 0.17], b: [0.78, 0.50, 0.30] },
  { id: 'kelp', name: 'Kelp', chip: '#7C8A3A', a: [0.20, 0.23, 0.06], b: [0.40, 0.33, 0.08] }, { id: 'rock', name: 'Dark rock', chip: '#6B655C', a: [0.20, 0.18, 0.15], b: [0.36, 0.30, 0.25] },
  { id: 'blue', name: 'Open water', chip: '#3E9FC0', a: [0.05, 0.28, 0.42], b: [0.12, 0.46, 0.58] }, { id: 'violet', name: 'Violet', chip: '#8B62D6', a: [0.24, 0.10, 0.46], b: [0.55, 0.26, 0.62] },
  { id: 'ember', name: 'Ember red', chip: '#C23A2B', a: [0.46, 0.05, 0.03], b: [0.72, 0.24, 0.08] }, { id: 'pearl', name: 'Pearl', chip: '#EDE8DD', a: [0.78, 0.74, 0.68], b: [0.52, 0.50, 0.50] },
];
