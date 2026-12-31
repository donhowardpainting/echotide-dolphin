import type { OceanForm } from '../core/forms';

/**
 * What the size table cannot say: how a body carries itself. `Motion` is how fast and how sharp; this is how the speed arrives, how it
 * leaves again, and what happens to a turn on the way.
 */
export interface Feel {
  /** Share of its turning rate left at full speed: a fish keeps it all, a whale swings wide. */ hold: number;
  /** How hard the first strokes pull compared with the last: over 1 snaps off the mark, under 1 gathers way. */ kick: number;
  /** How fast speed is lost once it is asked for less, per second. */ drag: number;
  /** After a sprint or a dash: seconds of long glide, how fast that bleeds away, and the share of a turn it allows. */ coast: number; slip: number; sweep: number;
  /** Extra bank at speed, and how quickly it rolls into it. */ lean: number; roll: number;
  /** Push given back on splashing down from a leap, 0..1. */ surge: number;
}
const feel = (hold: number, kick: number, drag: number, lean: number, roll: number, glide: [coast: number, slip: number, sweep: number] = [0, 1, 1], surge = 0): Feel => ({ hold, kick, drag, lean, roll, coast: glide[0], slip: glide[1], sweep: glide[2], surge });
export const FEEL: Record<OceanForm, Feel> = {
  whale:     feel(0.66, 0.55, 0.62, 1.35, 1.7, [4.5, 0.30, 0.85], 0.16),
  orca:      feel(0.80, 1.05, 1.15, 1.25, 3.4, [1.6, 0.60, 0.9], 0.38),
  dolphin:   feel(0.94, 1.35, 1.9,  1.2,  6.2, [0, 1, 1], 0.5),
  shark:     feel(0.62, 1.9,  0.8,  1.55, 3.0, [3.8, 0.26, 0.68]),
  manta:     feel(0.78, 0.9,  0.9,  1.3,  2.8, [3, 0.42, 0.9], 0.24),
  turtle:    feel(0.84, 0.75, 0.55, 1.4,  2.4, [4.5, 0.26, 0.9]),
  fish:      feel(1,    1.7,  3.4,  1.6,  9),
  crab:      feel(1,    1,    10,   1,    8),
  bird:      feel(0.86, 1,    0.55, 1.15, 3.4),
  butterfly: feel(1,    1,    1.6,  1,    5),
  dragonfly: feel(1,    1.5,  2.2,  1.25, 8),
  octopus:   feel(0.72, 1.5,  1.4,  1.2,  4.5),
  squid:     feel(0.64, 1.6,  1.5,  1.3,  5.5),
  'giant-squid': feel(0.58, 0.8, 0.75, 1.3, 2.4, [2, 0.5, 0.9]),
  urchin:    feel(1,    1,    8,    1,    8),
  'sea-lion': feel(0.95, 1.5, 1.7,  1.5,  7, [1.4, 0.5, 1], 0.4),
  sardine:   feel(1,    1.9,  3.6,  1.6,  9),
  chicken:   feel(1,    1,    10,   1,    8),
  human:     feel(0.84, 0.8,  0.7,  1.2,  3, [3.2, 0.3, 0.9]),
  jellyfish: feel(1,    0.6,  0.5,  1,    2),
  frog:      feel(1,    1.6,  1.4,  1.2,  7, [0.8, 0.8, 1]),
  custom:    feel(0.85, 1.1,  1.7,  1.2,  4.8, [0, 1, 1], 0.3),
};

/** What a body is doing with itself, in a word: for tests, and for anyone who wants to say it aloud. */
export type Verb = 'swim' | 'glide' | 'burst' | 'porpoise' | 'breach' | 'wake-surf' | 'crawl' | 'jet' | 'camouflage' | 'paddle' | 'fresh-breath' | 'scuttle' | 'burrow' | 'ambush' | 'fly' | 'flap' | 'soar' | 'dive-bomb' | 'plunge-dive' | 'struggle' | 'pull-up' | 'perch' | 'hop' | 'walk' | 'run' | 'stalk' | 'pounce' | 'swoop' | 'drift' | 'flutter' | 'haul-out' | 'crab-swim' | 'creep' | 'cocoon' | 'climb' | 'rest';
/** Things the player's own body does that the water, the lens and the ear should answer. */
export type Moment = 'leap' | 'splashdown' | 'ride' | 'coast' | 'jet' | 'vanish' | 'breath' | 'burrow' | 'ambush' | 'soar' | 'dive' | 'plunge' | 'haul-out' | 'launch' | 'paddle' | 'settle' | 'low-breath' | 'air' | 'free';
