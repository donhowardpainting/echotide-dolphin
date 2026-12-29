import type { Aim } from './Input';
import { clamp, wrapPi } from './math';

/** As steep as a body may be pointed by hand, up or down: near enough to straight, and never over backwards. */
export const STEEP = 1.18;
/**
 * A heading held for the mouse. A drag moves the heading at once and the body comes round to it as fast as it is able, so a whale and
 * a fish both end up where the hand pointed. Let go and the turn is finished, while the nose comes level.
 */
export class Helm {
  yaw = 0; private tip = 0; on = false; private kept = false;
  /** @param keys the stick is being used, which takes over at once. @returns true while there is a heading to follow. */
  take(a: Aim | undefined, yaw: number, pitch: number, keys: boolean) {
    const moved = !!a && Math.abs(a.x) + Math.abs(a.y) > 1e-5; if (!a || keys || (!this.on && !moved)) return (this.on = false); if (!this.on) { this.on = true; this.yaw = yaw; this.tip = pitch; }
    this.yaw = yaw + clamp(wrapPi(this.yaw + a.x - yaw), -1.7, 1.7); this.tip = clamp(this.tip + a.y, -STEEP, STEEP); this.kept = a.on || moved; if (!this.kept && Math.abs(wrapPi(this.yaw - yaw)) < 0.04) this.on = false; return true;
  }
  get pitch() { return this.kept ? this.tip : 0; }
}
