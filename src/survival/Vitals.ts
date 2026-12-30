import type { FormId } from '../core/forms';
import { clamp } from '../core/math';

/** All 0..100. Hunger is how well fed you are: it runs down, and at nothing it starts on your health. */
export interface VitalSigns { health: number; hunger: number; stamina: number }
/** What the body has been up to this step. */
export interface Exertion { /** 0..1 of a held boost. */ boost: number; dashes: number; leaps: number; /** Barely moving. */ resting: boolean; /** Food picked up by the way, per second. */ forage: number; /** Times how fast hunger grows. */ drain: number }

export const COST = { dash: 15, leap: 7, boost: 8 } as const;
/** A run begins well fed, but not full. */ export const FRESH: Readonly<VitalSigns> = { health: 100, hunger: 85, stamina: 100 };
/** Hunger lost a second, swimming easily: about six minutes from full to nothing. */ const HUNGER = 0.27;
const RESTORE = 13, /** Seconds after an effort before breath comes back. */ PANT = 0.7, /** Winded: no boost or dash until stamina is back to this. */ WIND = 24;
/** Resting only takes the edge off. */ export const REST_TO = 45;
/** Below this the body has nothing to spare for healing. */ const FED = 55;

/** Health, hunger and stamina, and nothing about where they come from. */
export class Vitals implements VitalSigns {
  health = FRESH.health; hunger = FRESH.hunger; stamina = FRESH.stamina; /** Out of breath. */ winded = false; private pant = 0;
  reset(v: Partial<VitalSigns> = {}) { for (const k of ['health', 'hunger', 'stamina'] as const) { const n = v[k]; this[k] = clamp(typeof n === 'number' && Number.isFinite(n) ? n : FRESH[k], 0, 100); } this.winded = this.stamina <= 0; this.pant = 0; }
  get signs(): VitalSigns { return { health: this.health, hunger: this.hunger, stamina: this.stamina }; }
  /** Enough breath for a burst. */ get able() { return !this.winded && this.stamina >= COST.dash * 0.5; }
  get starving() { return this.hunger <= 0; }
  feed(n: number) { this.hunger = clamp(this.hunger + n, 0, 100); }
  hurt(n: number) { this.health = clamp(this.health - n, 0, 100); return this.health; }
  step(dt: number, e: Exertion) {
    const spent = e.dashes * COST.dash + e.leaps * COST.leap + e.boost * COST.boost * dt; if (spent > 0) { this.stamina = Math.max(0, this.stamina - spent); this.pant = PANT; if (this.stamina <= 0) this.winded = true; }
    else if ((this.pant -= dt) <= 0) this.stamina = Math.min(100, this.stamina + RESTORE * (e.resting ? 1.5 : 1) * (this.starving ? 0.5 : 1) * dt);
    if (this.winded && this.stamina >= WIND) this.winded = false;
    const eats = e.forage + (e.resting && this.hunger < REST_TO ? 0.8 : 0); this.feed((eats - HUNGER * e.drain * (1 + 0.9 * e.boost)) * dt);
    if (this.starving) this.hurt(1.3 * e.drain * dt); else if (this.hunger > FED && this.health > 0) this.health = Math.min(100, this.health + (e.resting ? 1.4 : 0.55) * dt);
  }
}

/** Where a body is, as far as finding something to eat goes. */
export interface Larder { /** Metres above the ground, and below the surface. */ ground: number; deep: number; /** 0..1 of its top speed. */ speed: number; /** Flowers within reach. */ blossom: boolean; /** Coral, rock or weed close by. */ reef: boolean }
export interface Forage { rate: number; what: string }
const NONE: Forage = { rate: 0, what: '' };
/** Food that is not chased: what each body picks up by living where it should. Hunters get theirs by catching it, through the food web. */
export function forage(f: FormId, l: Larder): Forage {
  switch (f) {
    case 'butterfly': return l.blossom ? { rate: 6, what: 'Sipping nectar' } : NONE;
    case 'dragonfly': return l.ground < 5 && l.speed > 0.1 ? { rate: l.ground < 2 ? 3.2 : 1.6, what: 'Catching midges' } : NONE;
    case 'manta': case 'whale': return l.deep > 0.5 && l.speed > 0.15 && l.speed < 0.8 ? { rate: 1.5, what: 'Filtering plankton' } : NONE;
    case 'turtle': return l.ground < 2.6 && l.speed < 0.7 ? { rate: 3, what: 'Grazing seagrass' } : NONE;
    case 'fish': return l.reef && l.ground < 2.5 && l.speed < 0.75 ? { rate: 3, what: 'Nibbling at the reef' } : NONE;
    case 'crab': return l.speed > 0.04 && l.speed < 0.8 ? { rate: 2.2, what: 'Scavenging the sand' } : NONE;
    case 'octopus': return l.ground < 1.6 && l.speed > 0.05 && l.speed < 0.6 ? { rate: 1.6, what: 'Feeling for clams' } : NONE;
    case 'giant-squid': return l.deep > 25 && l.speed > 0.1 ? { rate: 1.1, what: 'Hunting in the dark' } : NONE;
    default: return NONE;
  }
}
/** What a caught meal is worth to a body: the bigger beside it, the more filling. */
export const mealOf = (eater: number, meal: number, n = 1) => clamp(12 + 34 * Math.sqrt(Math.max(0, meal) / Math.max(0.2, eater)), 10, 50) * Math.min(2, 0.7 + 0.3 * n);
