import { Vector3 } from 'three';
import type { OceanForm } from '../core/forms';
import type { Creature } from './Creature';

/** Everything a wild animal can be busy with. */
export type AIState = 'cruising' | 'foraging' | 'schooling' | 'stalking' | 'hunting' | 'scattering' | 'fleeing' | 'defending' | 'counter-attacking';
export const AI_STATES: readonly AIState[] = ['cruising', 'foraging', 'schooling', 'stalking', 'hunting', 'scattering', 'fleeing', 'defending', 'counter-attacking'];

/** What each animal does when nothing has caught its attention. */
const REST: Record<OceanForm, AIState> = {
  whale: 'cruising', dolphin: 'cruising', orca: 'cruising', shark: 'cruising', manta: 'foraging', turtle: 'foraging', fish: 'schooling', crab: 'foraging',
  bird: 'cruising', butterfly: 'foraging', dragonfly: 'foraging', octopus: 'foraging', squid: 'schooling', 'giant-squid': 'cruising', urchin: 'foraging', 'sea-lion': 'cruising', sardine: 'schooling', chicken: 'foraging', human: 'cruising', jellyfish: 'cruising', frog: 'foraging', custom: 'cruising',
};

/**
 * One animal's attention. The ecosystem writes it; the body reads `urge`, `goal`, `pace`, `boost` and `keen` and swims there
 * with the same muscles it always uses. With no urge it follows its ordinary instincts.
 */
export class Mind {
  state: AIState; /** Seconds in this state. */ t = 0; /** Seconds left of whatever has a time limit. */ left = 0;
  /** Seconds until it is hungry again, until it can ink again, and until it can strike again. */ hunger = 0; ink = 0; wound = 0;
  prey: Creature | null = null; /** Hunting the bait ball rather than one body. */ ball = false; foe: Creature | null = null;
  urge = false; readonly goal = new Vector3(); pace = 1; boost = false; /** Multiplies how tightly the body turns. */ keen = 1;

  constructor(readonly form: OceanForm) { this.state = REST[form]; }
  become(s: AIState) { if (s === this.state) return false; this.state = s; this.t = 0; return true; }
  /** Let go of everything and return to ordinary life. */
  rest() { this.become(REST[this.form]); this.prey = this.foe = null; this.ball = this.urge = this.boost = false; this.pace = this.keen = 1; this.left = 0; }
  reset(hunger: number) { this.rest(); this.t = 0; this.hunger = hunger; this.ink = this.wound = 0; }
  /** Alert enough to show it in the body: a faster beat and a harder thrash. */
  get roused() { return this.state === 'hunting' || this.state === 'counter-attacking' ? 1 : this.state === 'fleeing' || this.state === 'defending' ? 0.6 : 0; }
}
