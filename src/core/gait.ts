/**
 * How four legs share the ground. One clock per mount, moved by the distance it covers: the body, the dust and the sound
 * of the hooves all read it, so a hoof is heard exactly when it is seen to land.
 */
import { clamp } from './types.js';

export interface Gait {
  /** Metres per full cycle. */
  stride: number;
  /** Part of the cycle each foot stays on the ground. */
  duty: number;
  /** When each foot lands, in cycles: left hind, left fore, right hind, right fore. */
  lands: readonly [number, number, number, number];
}
/** Walk (four even beats), trot (two diagonal pairs) and gallop (hinds, fores, and a moment in the air). In between, a mix. */
export const GAITS: readonly [Gait, Gait, Gait] = [
  { stride: 1.35, duty: 0.62, lands: [0, 0.25, 0.5, 0.75] },
  { stride: 2.35, duty: 0.38, lands: [0, 0.5, 0.5, 1] },
  { stride: 3.7, duty: 0.24, lands: [0, 0.46, 0.15, 0.62] },
];
/** Value at `gait`: 0 walk, 1 trot, 2 gallop. */
export const gaitMix = (gait: number, walk: number, trot: number, gallop: number): number => (gait <= 1 ? walk + (trot - walk) * gait : trot + (gallop - trot) * (gait - 1));
export const strideOf = (gait: number): number => gaitMix(gait, GAITS[0].stride, GAITS[1].stride, GAITS[2].stride);
export const dutyOf = (gait: number): number => gaitMix(gait, GAITS[0].duty, GAITS[1].duty, GAITS[2].duty);
/** 0 when the foot lands, `dutyOf(gait)` when it leaves the ground, 1 when it lands again. */
export function legPhase(phase: number, gait: number, leg: number): number { const p = phase - gaitMix(gait, GAITS[0].lands[leg]!, GAITS[1].lands[leg]!, GAITS[2].lands[leg]!); return p - Math.floor(p); }

export interface GaitClock {
  /** Cycles, 0 to 1. */
  phase: number;
  /** 0 walk, 1 trot, 2 gallop. Changes little by little. */
  gait: number;
  /** Cycles per second now. */
  rate: number;
}
export const newClock = (): GaitClock => ({ phase: 0, gait: 0, rate: 0 });
/** Moves the clock by `metres` (steps in place count too). Calls `land` for each foot that touches the ground. */
export function advanceGait(g: GaitClock, metres: number, wanted: number, dt: number, land: (leg: number) => void): void {
  const before = [0, 1, 2, 3].map((leg) => legPhase(g.phase, g.gait, leg));
  g.gait += clamp(wanted - g.gait, -dt * 2.6, dt * 2.6);
  // short steps when it is slow
  const speed = metres / dt, stride = strideOf(g.gait) * clamp(0.45 + speed / 2.6, 0.45, 1); g.rate = speed / stride;
  g.phase = (g.phase + g.rate * dt) % 1;
  for (let leg = 0; leg < 4; leg++) { const now = legPhase(g.phase, g.gait, leg); if (before[leg]! > 0.6 && now < 0.4) land(leg); }
}
