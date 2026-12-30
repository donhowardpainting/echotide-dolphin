/**
 * How big everything in the sea really is. This is the one place sizes come from: the ladder's labels, collision, how far apart animals
 * are put down, how far the lens stands back, and how much a blow moves them. It imports nothing, so anything may import it.
 */
export type ScaleId = 'dolphin' | 'shark' | 'orca' | 'megalodon' | 'blue-whale' | 'whale' | 'manta' | 'turtle' | 'giant-squid' | 'squid' | 'octopus' | 'crab' | 'fish' | 'bird' | 'butterfly' | 'dragonfly' | 'urchin' | 'sea-lion' | 'sardine' | 'chicken' | 'human' | 'jellyfish' | 'frog' | 'kraken' | 'leviathan';
export interface ScaleSpec {
  /** Nose to tail; a wingspan for wings, the shell for a crab. */ metres: number;
  /** Half the thickness of the trunk: what bumps into rock. */ bodyRadius: number;
  /** How near a blow has to land to count. */ hitboxRadius: number;
  /** Clear water it wants round it, from its middle. */ spawnSpacing: number;
  /** Extra metres the lens stands back when it is right beside you; 0 for anything that is not a giant. */ cameraPullback: number;
  /** Tonnes. */ mass: number;
  /** Tempo of the body against a dolphin's: the big ones are slow to do anything. */ speedScale: number;
}
const S = (metres: number, bodyRadius: number, hitboxRadius: number, spawnSpacing: number, cameraPullback: number, mass: number, speedScale: number): ScaleSpec => Object.freeze({ metres, bodyRadius, hitboxRadius, spawnSpacing, cameraPullback, mass, speedScale });
export const SCALE_TABLE: Readonly<Record<ScaleId, ScaleSpec>> = Object.freeze({
  dragonfly:     S(0.09, 0.04,  0.05,  0.12, 0,  1e-6,  1.4),
  butterfly:     S(0.10, 0.04,  0.055, 0.14, 0,  5e-7,  0.8),
  crab:          S(0.12, 0.05,  0.06,  0.16, 0,  0.0004, 0.5),
  urchin:        S(0.10, 0.045, 0.05,  0.14, 0,  0.0003, 0.2),
  frog:          S(0.10, 0.035, 0.05,  0.14, 0,  0.00008, 1),
  sardine:       S(0.20, 0.045, 0.08,  0.24, 0,  0.0001, 1.4),
  jellyfish:     S(0.35, 0.14,  0.17,  0.5,  0,  0.002, 0.3),
  chicken:       S(0.40, 0.13,  0.17,  0.5,  0,  0.002, 0.9),
  human:         S(1.75, 0.22,  0.45,  2.1,  0,  0.075, 0.5),
  'sea-lion':    S(2.2,  0.30,  0.60,  2.7,  0,  0.2,   1.05),
  fish:          S(0.40, 0.13,  0.16,  0.5,  0,  0.001, 1.3),
  squid:         S(1.0,  0.15,  0.34,  1.2,  0,  0.012, 1.1),
  octopus:       S(1.0,  0.17,  0.34,  1.2,  0,  0.01,  0.7),
  turtle:        S(1.2,  0.39,  0.42,  1.5,  0,  0.15,  0.45),
  bird:          S(1.5,  0.28,  0.50,  2.0,  0,  0.002, 1.5),
  dolphin:       S(2.8,  0.47,  0.80,  3.4,  0,  0.2,   1),
  manta:         S(5.0,  0.80,  1.25,  6.0,  0,  1.4,   0.7),
  shark:         S(5.5,  0.80,  1.35,  6.6,  0,  1.5,   0.92),
  orca:          S(7.0,  1.02,  1.70,  8.4,  0,  5.5,   0.95),
  'giant-squid': S(12.0, 1.10,  2.40,  14,   2,  0.27,  0.9),
  whale:         S(15.0, 2.00,  3.10,  18,   4,  30,    0.62),
  megalodon:     S(17.0, 1.95,  3.60,  20.5, 5,  50,    0.85),
  kraken:        S(18.0, 2.90,  3.70,  21.5, 5,  40,    0.7),
  leviathan:     S(24.0, 1.60,  4.30,  29,   7,  60,    0.75),
  'blue-whale':  S(28.0, 2.05,  5.20,  34,   9,  140,   0.42),
});
export const SCALE_IDS = Object.keys(SCALE_TABLE) as ScaleId[];
export const isScaleId = (id: string): id is ScaleId => Object.prototype.hasOwnProperty.call(SCALE_TABLE, id);
/** The numbers for one animal. Anything unlisted, such as something out of the Creature Lab, is treated as a dolphin. */
export const getScaleSpec = (id: string): ScaleSpec => (isScaleId(id) ? SCALE_TABLE[id] : SCALE_TABLE.dolphin);
export const computeHitboxRadius = (id: string) => getScaleSpec(id).hitboxRadius;
/** How far apart the middles of two animals have to be put down so that neither starts inside the other. */
export const computeSpawnSpacing = (a: string, b: string) => getScaleSpec(a).spawnSpacing * 0.5 + getScaleSpec(b).spawnSpacing * 0.5;

export interface Point { x: number; y: number; z: number }
export interface GiantAt { id: string; pos: Point }
/**
 * Metres to stand back so that a giant fits in the picture: all of its share when you are alongside, easing to nothing about three of its
 * lengths away. Two giants do not add up; the one that needs most room decides.
 */
export function computeGiantCameraPullback(player: Point, giants: readonly GiantAt[]): number {
  let most = 0; for (const g of giants) { const s = getScaleSpec(g.id); if (s.cameraPullback <= 0) continue; const d = Math.hypot(g.pos.x - player.x, g.pos.y - player.y, g.pos.z - player.z), k = Math.min(1, Math.max(0, 1 - (d - s.metres * 0.5) / (s.metres * 2.5))); most = Math.max(most, s.cameraPullback * k * k * (3 - 2 * k)); }
  return most;
}
/** The size as a label: "28 m", "40 cm". */
export const sizeLabel = (m: number) => (m < 1 ? `${+(m * 100).toFixed(0)} cm` : `${+m.toFixed(1)} m`);
