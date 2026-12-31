import { clamp, lerp, smooth } from '../core/math';
import { getScaleSpec, isScaleId } from '../creatures/ScaleTable';
import { strikeFactor } from '../progression/stats';
import { TUNING, type Difficulty } from './Difficulty';
import { appetite, predatorSpec, TIPS, type TipId } from './FoodChain';

export type PredatorState = 'unnoticed' | 'curious' | 'stalking' | 'striking';

/** Everything one predator can weigh up about one meal. Shares are 0..1; whatever is left out counts neither way. */
export interface PredationContext {
  /** Ids in the food chain. */ predator: string; prey: string; predatorName?: string;
  /** Between the two bodies, metres. */ distance: number;
  /** Metres from the surface: above is positive, below is negative. */ altitude: number;
  /** How hungry it is. */ hunger: number;
  /** Real lengths in metres. A smaller life stage is simply a smaller `preySize`. */ predatorSize?: number; preySize?: number;
  /** How fast the prey is moving, of the fastest it can. */ speed?: number;
  /** Hidden among coral, rock or kelp. */ cover?: number;
  /** Lost in a school of others. */ schooling?: number;
  /** 1 is perfectly blended in, and very nearly invisible. */ camouflageFactor?: number;
  /** Whether this body can blend in at all, so that it is only suggested to those who can. */ canCamouflage?: boolean;
  /** Is there a school near enough to join? */ schoolNear?: boolean;
  /** Above 1 for a hatchling, a larva or a juvenile. Counts in full against medium predators, and by half against tiny and giant ones. */ lifeStageMultiplier?: number;
  /** Times the odds, for a body that is harder or easier to bring down than most: what the Creature Lab makes of armor and speed. 1 if left out. */ guard?: number;
  /** In a dash, or only just out of one. */ evading?: boolean;
  /** Seconds of safety left after arriving or changing body. */ grace?: number;
  /** 1 to 100, and 1 if nobody says. What training has done for each of them; see progression/stats.ts. */ predatorLevel?: number; preyLevel?: number;
  difficulty?: Difficulty;
}
export interface PredationFactors { hunger: number; sizeRatio: number; visibility: number; distance: number; altitudeOrDepth: number; speciesPreference: number; camouflageFactor: number }
export interface PredationRisk {
  /** Odds that a strike made now would land, 0..100. It is what is shown, and what is rolled. */ chance: number;
  state: PredatorState; factors: PredationFactors; predatorName: string; escapeTip: string;
  /** What it wants to do, 0..100, before difficulty and levels have their say. */ intent: number;
  /** Times the odds, for how strong each of the two has grown. 1 when both are at level 1. */ powerFactor: number;
}

/** Interest at which each state begins. */
export const NOTICE = { curious: 14, stalking: 34, striking: 60 } as const;
/** No strike is ever quite certain. */ const SURE = 97;
/** Share of a predator's interest that perfect camouflage takes away. */ const VEIL = 0.93;

export const stateOf = (intent: number): PredatorState => (intent >= NOTICE.striking ? 'striking' : intent >= NOTICE.stalking ? 'stalking' : intent >= NOTICE.curious ? 'curious' : 'unnoticed');
const share = (v: number | undefined, or = 0) => (v === undefined || !Number.isFinite(v) ? or : clamp(v, 0, 1));
const length = (id: string, given: number | undefined, or: number) => (given !== undefined && given > 0 ? given : isScaleId(id) ? getScaleSpec(id).metres : or);

/** Worth the trouble: too small a mouthful is hardly noticed, and too big a one is left alone. */
const sizing = (ratio: number, most: number) => lerp(0.45, 1, smooth(0.01, 0.07, ratio)) * (1 - smooth(most * 0.7, most, ratio));
/** How well it can get at that height. */
const height = (y: number, [low, high, fade]: readonly [number, number, number]) => 1 - clamp(Math.max(low - y, y - high) / fade, 0, 1);

/**
 * Would this predator eat you, and would it manage to? Pure: the same circumstances always give the same answer, and every factor
 * can be read back. Each one multiplies the rest, so getting any single one of them right is enough to get away.
 */
export function evaluatePredationRisk(ctx: PredationContext): PredationRisk {
  const spec = predatorSpec(ctx.predator), name = ctx.predatorName ?? spec?.name ?? ctx.predator, camouflage = share(ctx.camouflageFactor), hunger = share(ctx.hunger, 1);
  const big = length(ctx.predator, ctx.predatorSize, spec?.metres ?? 1), small = length(ctx.prey, ctx.preySize, 1), sizeRatio = small / big;
  const evading = !!ctx.evading, cover = share(ctx.cover), school = share(ctx.schooling); /* a dash is a blur: it hides how fast you are going */
  const visibility = lerp(0.42, 1, evading ? Math.min(0.35, share(ctx.speed)) : share(ctx.speed)) * (1 - 0.75 * cover) * (1 - 0.6 * school);
  const near = big * 0.5 + small * 0.5 + 0.5, distance = spec ? Math.pow(1 - clamp((ctx.distance - near) / Math.max(1, spec.sense - near), 0, 1), 0.8) : 0;
  const altitudeOrDepth = spec ? height(ctx.altitude, spec.reach) : 0, speciesPreference = appetite(ctx.predator, ctx.prey), fit = spec ? sizing(sizeRatio, spec.most) : 0;
  const raw = Math.max(0, ctx.lifeStageMultiplier ?? 1), stage = 1 + (raw - 1) * (big >= 0.3 && big <= 6 ? 1 : 0.5);
  const intent = (ctx.grace ?? 0) > 0 ? 0 : clamp(126 * speciesPreference * fit * lerp(0.45, 1, hunger) * visibility * distance * altitudeOrDepth * (1 - VEIL * camouflage) * stage * (evading ? 0.5 : 1), 0, 100);
  const powerFactor = strikeFactor({ predator: ctx.predator, predatorLevel: ctx.predatorLevel, prey: ctx.prey, preyLevel: ctx.preyLevel, hidden: Math.max(camouflage, cover, school), evading });
  return {
    chance: Math.min(SURE, Math.round(intent * TUNING[ctx.difficulty ?? 'normal'].odds * powerFactor * clamp(ctx.guard ?? 1, 0.3, 2))), state: stateOf(intent), intent, powerFactor, predatorName: name, escapeTip: advise(ctx, spec?.tips ?? ['dash']),
    factors: { hunger, sizeRatio, visibility, distance, altitudeOrDepth, speciesPreference, camouflageFactor: camouflage },
  };
}

/** The first way out that is open to this body and not already being used. */
function advise(c: PredationContext, tips: readonly TipId[]): string {
  const small = length(c.prey, c.preySize, 1) <= 1.3, open: Record<TipId, boolean> = {
    climb: c.altitude > -0.5, dive: c.altitude > -7, rise: c.altitude < -15, school: small && !!c.schoolNear && share(c.schooling) < 0.6, reef: length(c.prey, c.preySize, 1) < 4 && share(c.cover) < 0.6,
    camouflage: !!c.canCamouflage && share(c.camouflageFactor) < 0.7, dash: !c.evading, run: !c.evading,
  };
  const t = tips.find((k) => open[k]); return t ? TIPS[t] : 'Hold on, it is losing you';
}
