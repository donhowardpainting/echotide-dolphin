/** Fixed-timestep accumulator with a tab-suspension clamp. */
export class FixedClock {
  readonly dt: number; private acc = 0;
  constructor(hz: number, private maxFrame = 0.1) { this.dt = 1 / hz; }
  advance(seconds: number, step: (dt: number) => void) {
    this.acc += Math.min(seconds, this.maxFrame);
    while (this.acc >= this.dt) { step(this.dt); this.acc -= this.dt; }
    return this.acc / this.dt;
  }
  reset() { this.acc = 0; }
}
