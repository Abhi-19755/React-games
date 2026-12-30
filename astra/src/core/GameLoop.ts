export const TICK_RATE = 60;
export const TICK = 1 / TICK_RATE;

/** Turns uneven frames into even simulation ticks, with slow motion that never changes the length of a tick. */
export class GameLoop {
  private accumulator = 0;
  private slowScale = 1;
  private slowTicks = 0;
  /** 0..1 progress from the last tick to the next, for interpolation. */
  alpha = 0;
  constructor(private readonly step: () => void, private readonly maxSteps = 5) {}

  slow(scale: number, realTicks: number) { if (scale <= this.slowScale || this.slowTicks <= 0) this.slowScale = scale; this.slowTicks = Math.max(this.slowTicks, realTicks); }
  get timeScale() { return this.slowTicks > 0 ? this.slowScale : 1; }

  advance(frameSeconds: number): number {
    const real = Math.min(frameSeconds, 0.1);
    this.accumulator += real * this.timeScale;
    this.slowTicks = Math.max(0, this.slowTicks - real * TICK_RATE); if (!this.slowTicks) this.slowScale = 1;
    let steps = 0;
    while (this.accumulator >= TICK && steps < this.maxSteps) { this.step(); this.accumulator -= TICK; steps++; }
    // A machine that cannot keep up slows down instead of falling ever further behind.
    if (steps === this.maxSteps) this.accumulator = Math.min(this.accumulator, TICK);
    this.alpha = Math.min(1, this.accumulator / TICK);
    return steps;
  }
  reset() { this.accumulator = 0; this.alpha = 0; this.slowTicks = 0; this.slowScale = 1; }
}
