import { clamp } from '../../core/index.js';

/**
 * Attack time → place in the motion. The last stretch of the windup always lasts the same: however long the warning is,
 * the blow itself is fast. After contact, short attacks follow through quickly and long ones hold.
 */
export function attackPhase(time: number, windup: number, active: number, recovery: number): number {
  if (time < 0) { const strike = Math.min(0.15, windup * 0.5); return time < -strike ? -0.35 - 0.65 * (1 - outCubic(clamp((time + windup) / Math.min(windup - strike, 0.42), 0, 1))) : -0.35 * (-time / strike); }
  const follow = Math.min(active <= 0.3 ? Math.max(active, 0.1) + 0.03 : active, (active + recovery) * 0.6);
  return time < follow ? time / follow : 1 + clamp((time - follow) / Math.max(0.05, active + recovery - follow), 0, 1);
}
export const outCubic = (u: number): number => 1 - (1 - u) ** 3;
