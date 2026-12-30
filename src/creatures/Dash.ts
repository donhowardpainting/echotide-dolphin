import type { OceanForm } from '../core/forms';
import { damp } from '../core/math';

/** `burst` is the speed a dash reaches, `time` how long it holds, `cool` seconds until the next one. */
interface DashDef { burst: number; time: number; cool: number; /** Trail colour. */ tint: string }
export const DASHES: Record<OceanForm, DashDef> = {
  dolphin:   { burst: 20,  time: 0.36, cool: 1.3, tint: '#BFF6FF' },
  orca:      { burst: 18,  time: 0.42, cool: 1.6, tint: '#BFF6FF' },
  whale:     { burst: 14,  time: 0.7,  cool: 2.4, tint: '#9FE6EE' },
  shark:     { burst: 18,  time: 0.36, cool: 1.4, tint: '#D8F2F4' },
  manta:     { burst: 13,  time: 0.42, cool: 1.5, tint: '#F2DFB6' },
  turtle:    { burst: 6.6, time: 0.42, cool: 1.5, tint: '#9FF0E0' },
  fish:      { burst: 8.5, time: 0.22, cool: 0.9, tint: '#FFD79A' },
  crab:      { burst: 3.1, time: 0.24, cool: 0.9, tint: '#FFD9B0' },
  octopus:   { burst: 10,  time: 0.38, cool: 1.3, tint: '#FFC4A6' },
  squid:     { burst: 16,  time: 0.36, cool: 1.1, tint: '#FFC9DC' },
  'giant-squid': { burst: 22, time: 0.6, cool: 1.9, tint: '#6CF6FF' },
  bird:      { burst: 27,  time: 0.4,  cool: 1.5, tint: '#F7FBF9' },
  butterfly: { burst: 4,   time: 0.22, cool: 0.9, tint: '#9FE0FF' },
  dragonfly: { burst: 8,   time: 0.2,  cool: 0.8, tint: '#FFD79A' },
  urchin:    { burst: 0.5, time: 0.4,  cool: 1.4, tint: '#C9A2FF' },
  'sea-lion': { burst: 16, time: 0.38, cool: 1.2, tint: '#E9D3B0' },
  sardine:   { burst: 9,   time: 0.2,  cool: 0.8, tint: '#DDF3FF' },
  chicken:   { burst: 4.2, time: 0.24, cool: 1,   tint: '#FFE2B0' },
  human:     { burst: 5.4, time: 0.5,  cool: 1.6, tint: '#BFF6FF' },
  jellyfish: { burst: 2.4, time: 0.4,  cool: 1.2, tint: '#B9C8FF' },
  frog:      { burst: 3.4, time: 0.24, cool: 0.9, tint: '#B8F0A0' },
  custom:    { burst: 16,  time: 0.4,  cool: 1.5, tint: '#FFE2B0' },
};

/** One committed burst of speed, then a recharge. A press that comes slightly early is remembered. */
export class Dash {
  /** Seconds of burst left, and until the next is ready. */ t = 0; wait = 0; /** 0..1, eased, for cameras and trails. */ surge = 0; count = 0; private asked = 0;
  constructor(readonly def: DashDef) {}
  get active() { return this.t > 0; }
  get ready() { return this.wait <= 0; }
  /** 0 = just spent, 1 = ready. */
  get charge() { return this.wait <= 0 ? 1 : 1 - this.wait / this.def.cool; }
  ask() { this.asked = 0.3; }
  /** @returns true on the step a dash begins. */
  step(dt: number, able: boolean) {
    this.t = Math.max(0, this.t - dt); this.wait = Math.max(0, this.wait - dt); this.surge = damp(this.surge, this.t > 0 ? 1 : 0, this.t > 0 ? 16 : 4.5, dt);
    if (this.asked <= 0) return false; if (able && this.ready) { this.asked = 0; this.t = this.def.time; this.wait = this.def.cool; this.count++; return true; } if (able) this.asked -= dt; return false;
  }
  clear() { this.t = this.wait = this.surge = this.asked = 0; }
}
