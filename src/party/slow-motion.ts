/** Seconds of slow motion in a full bar, how slow, how much comes back per second, and how fast time changes. */
export const SLOW_RULES = { seconds: 5, speed: 0.15, recharge: 0.4, ease: 14 };

/** Slow motion with a bar. In real seconds: `world.update(dt * slow.update(dt, wanted))`. */
export class SlowMotion {
  /** Seconds left. */
  left = SLOW_RULES.seconds;
  scale = 1; active = false;
  private spent = false;
  /** Part of the bar, 0 to 1. */
  get share(): number { return this.left / SLOW_RULES.seconds; }
  update(dt: number, wanted: boolean): number {
    if (!wanted) this.spent = false;
    this.active = wanted && !this.spent && this.left > 0;
    // once empty, it only comes back when asked again
    if (this.active) { if ((this.left -= dt) <= 0) { this.left = 0; this.spent = true; } } else if (!wanted) this.left = Math.min(SLOW_RULES.seconds, this.left + dt * SLOW_RULES.recharge);
    const to = this.active ? SLOW_RULES.speed : 1; this.scale += (to - this.scale) * Math.min(1, dt * SLOW_RULES.ease); if (Math.abs(to - this.scale) < 0.01) this.scale = to;
    return this.scale;
  }
}
