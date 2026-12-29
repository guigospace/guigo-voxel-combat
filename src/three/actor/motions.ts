/**
 * How people stand and strike. Positions of hands are in arm lengths from the middle of the shoulders, seen from the
 * character: x left, y up, z ahead. `tip` is where the weapon points and `edge` where its edge goes.
 */
import { carryPose, GUN_POSES, gunShoot, holdPose, isGun } from './guns.js';
import type { MotionKey, PoseSpec, V3 } from './pose.js';

export type Style = 'empty' | 'one' | 'dagger' | 'two' | 'axe' | 'spear' | 'staff' | 'wand' | 'bow' | 'crossbow' | 'shield' | 'gun';
export const styleOf = (archetype: string | undefined): Style => isGun(archetype) ? 'gun' : (({ sword1H: 'one', dagger: 'dagger', sword2H: 'two', axe2H: 'axe', spear: 'spear', staff: 'staff', wand: 'wand', bow: 'bow', crossbow: 'crossbow', shield: 'shield' }) as Record<string, Style>)[archetype ?? ''] ?? (archetype ? 'one' : 'empty');
/** Voxels along the weapon where the second hand goes. */
export const SECOND: Partial<Record<Style, V3>> = { two: [0, -4, 0], axe: [0, -4, 0], spear: [0, 11, 0], crossbow: [0, 4, -1], bow: [0, 0, -5] };

const SHIELD_REST: PoseSpec = { L: [0.8, -0.45, 0.42], tipL: [0, 1, 0.1], edgeL: [0.75, 0, 0.65] };
/** Free left hand: ready, not hanging. */
const FREE: PoseSpec = { L: [0.68, -0.62, 0.42] };

export const STANCES: Record<Style, PoseSpec> = {
  empty: { chest: [3, -8, 0], R: [-0.62, -0.55, 0.5], L: [0.6, -0.5, 0.6], footR: [-1, 0, -2], footL: [1, 0, 2] },
  one: { chest: [3, -6, 0], R: [-0.78, -0.66, 0.46], tipR: [-0.05, 0.36, 1], edgeR: [0, -1, 0.36], ...FREE, footR: [-1.2, 0, -2.5], footL: [1.2, 0, 2.5], hip: [0, -0.6, 0] },
  dagger: { chest: [8, -20, 0], R: [-0.55, -0.42, 0.68], tipR: [0.35, 0.45, 0.85], edgeR: [0.3, -1, 0.3], L: [0.55, -0.35, 0.75], footR: [-1.5, 0, -3], footL: [1.5, 0, 3], hip: [0, -1.4, 0] },
  two: { chest: [3, -8, 0], R: [-0.24, -0.6, 0.68], tipR: [-0.62, 0.7, 0.36], edgeR: [0.45, -0.05, 0.9], L: [0, -0.8, 0.6], grip: 1, footR: [-1.5, 0, -2.5], footL: [1.5, 0, 2.5], hip: [0, -0.8, 0] },
  axe: { chest: [4, -8, 0], R: [-0.26, -0.58, 0.68], tipR: [-0.78, 0.55, 0.22], edgeR: [0.25, 0, 0.95], L: [0, -0.8, 0.6], grip: 1, footR: [-1.6, 0, -2.5], footL: [1.6, 0, 2.5], hip: [0, -1, 0] },
  spear: { chest: [3, -14, 0], R: [-0.68, -0.72, 0.16], tipR: [0.42, 0.42, 0.9], edgeR: [0, -1, 0.4], L: [0.2, -0.5, 0.7], grip: 1, footR: [-1.5, 0, -2.8], footL: [1.5, 0, 2.8], hip: [0, -0.8, 0] },
  staff: { chest: [2, -10, 0], R: [-0.95, -0.42, 0.45], tipR: [-0.1, 1, 0.14], edgeR: [0, -0.1, 1], ...FREE, footR: [-1, 0, -2], footL: [1, 0, 2] },
  wand: { chest: [2, -14, 0], R: [-0.6, -0.4, 0.66], tipR: [0.15, 0.65, 0.8], edgeR: [0, -1, 0.6], ...FREE, footR: [-1, 0, -2], footL: [1, 0, 2] },
  // upright beside the body, the string towards it
  bow: { chest: [2, -4, 0], L: [0.78, -0.58, 0.42], tipL: [0, 1, 0.1], edgeL: [0, -0.1, 1], R: [-0.68, -0.72, 0.32], grip: 0, footR: [-1.3, 0, -2], footL: [1.3, 0, 2] },
  crossbow: { chest: [3, -8, 0], R: [-0.36, -0.5, 0.52], tipR: [0.82, -0.16, 0.5], edgeR: [0.15, 0.98, 0.06], grip: 1, footR: [-1.5, 0, -2], footL: [1.5, 0, 2] },
  gun: carryPose(GUN_POSES['rifle']!.carry),
  shield: { chest: [4, 18, 0], R: [-0.65, -0.5, 0.45], footR: [-1, 0, -2.5], footL: [1, 0, 2.5], hip: [0, -0.8, 0] },
};
/** Running: what changes from the stance. The weapon stays still in front or beside the body, in as many hands as before. */
export const RUNS: Partial<Record<Style, PoseSpec>> = {
  one: { chest: [3, 0, 0], R: [-0.82, -0.6, 0.38], tipR: [-0.1, 0.3, 1], edgeR: [0, -1, 0.3] },
  dagger: { chest: [4, 0, 0], R: [-0.79, -0.58, 0.5], tipR: [0, 0.48, 0.92], edgeR: [0, -0.92, 0.48] },
  two: { chest: [3, 0, 0], R: [-0.24, -0.52, 0.7], tipR: [-0.95, 0.3, 0.1], edgeR: [0.1, 0, 1] },
  axe: { chest: [3, 0, 0], R: [-0.24, -0.52, 0.7], tipR: [-0.95, 0.3, 0.1], edgeR: [0.1, 0, 1] },
  spear: { chest: [3, -6, 0] },
  bow: { chest: [3, 0, 0], L: [0.8, -0.55, 0.4], tipL: [0, 1, 0.3], edgeL: [0, -0.3, 1] },
  crossbow: { chest: [3, 0, 0], tipR: [0.88, -0.12, 0.4], edgeR: [0.12, 0.99, 0.04] },
};
export const withShield = (s: PoseSpec): PoseSpec => ({ ...s, ...SHIELD_REST });

/** Raised guard. */
export const GUARDS: Record<Style, PoseSpec> = {
  empty: { chest: [10, 0, 0], R: [-0.3, -0.05, 0.8], L: [0.3, -0.05, 0.8], hip: [0, -2.4, -0.6], elbowR: 0.2, elbowL: 0.2 },
  one: { chest: [8, -22, 0], R: [-0.32, -0.12, 0.88], tipR: [0.85, 0.5, 0.12], edgeR: [0.1, 0.1, 1], L: [0.5, -0.3, 0.7], hip: [0, -2.6, -0.8], footR: [-1.5, 0, -4], footL: [1.5, 0, 3] },
  dagger: { chest: [10, -26, 0], R: [-0.2, -0.08, 0.86], tipR: [0.85, 0.45, 0.1], edgeR: [0, 0.1, 1], L: [0.4, -0.35, 0.75], hip: [0, -3, -0.8], footR: [-1.5, 0, -4], footL: [1.5, 0, 3] },
  two: { chest: [7, -14, 0], R: [-0.42, -0.1, 0.78], tipR: [0.75, 0.62, 0.16], edgeR: [0.1, 0.1, 1], grip: 1, hip: [0, -2.6, -0.8], footR: [-2, 0, -4], footL: [2, 0, 3] },
  axe: { chest: [7, -14, 0], R: [-0.42, -0.16, 0.78], tipR: [0.75, 0.6, 0.16], edgeR: [0.1, 0.1, 1], grip: 1, hip: [0, -2.8, -0.8], footR: [-2, 0, -4], footL: [2, 0, 3] },
  // the shaft across the body, both thumbs up
  spear: { chest: [8, -12, 0], R: [-0.42, -0.66, 0.62], tipR: [0.36, 0.92, 0.16], edgeR: [0, -0.16, 1], grip: 1, hip: [0, -2.6, -0.8], footR: [-2, 0, -4], footL: [2, 0, 3] },
  staff: { chest: [6, -14, 0], R: [-0.3, -0.2, 0.9], tipR: [0.5, 0.86, 0.1], edgeR: [0, 0, 1], L: [0.5, -0.35, 0.7], hip: [0, -2.4, -0.8], footR: [-1.5, 0, -4], footL: [1.5, 0, 3] },
  wand: { chest: [8, -20, 0], R: [-0.25, -0.1, 0.88], tipR: [0.8, 0.55, 0.2], edgeR: [0, 0, 1], L: [0.5, -0.3, 0.7], hip: [0, -2.4, -0.8], footR: [-1.5, 0, -4], footL: [1.5, 0, 3] },
  bow: { chest: [0, -62, 0], head: [0, 0, 0], L: [-0.36, -0.14, 0.98], tipL: [-0.12, 1, 0], edgeL: [0, 0, 1], grip: 1, draw: 0.85, footR: [-2, 0, -4], footL: [2, 0, 3], hipRot: [0, -30, 0] },
  crossbow: { chest: [0, -42, 0], R: [-0.32, -0.16, 0.62], tipR: [0.12, 0, 1], edgeR: [0, 1, 0], grip: 1, footR: [-2, 0, -4], footL: [2, 0, 3], hipRot: [0, -20, 0] },
  gun: holdPose(GUN_POSES['rifle']!.aim),
  shield: { chest: [10, 16, 0], L: [0.1, -0.12, 0.92], tipL: [0, 1, 0.05], edgeL: [0.05, 0, 1], hip: [0, -3, -0.8], footR: [-1.5, 0, -4], footL: [1.5, 0, 3] },
};
/** The shield covers the front of the body. */
export const SHIELD_RUN: PoseSpec = { L: [0.42, -0.36, 0.72], tipL: [0, 1, 0.12], edgeL: [0.4, -0.05, 0.9] };
export const SHIELD_GUARD: PoseSpec = { chest: [10, 20, 0], L: [0.12, -0.12, 0.92], tipL: [0, 1, 0.05], edgeL: [0.05, 0, 1], R: [-0.95, -0.35, 0.25], hip: [0, -3, -0.8], footR: [-1.5, 0, -4], footL: [1.5, 0, 3] };

// ---- building blocks for the body: every strike starts in the feet and the hips ------------------------------------
const windR = (k = 1): PoseSpec => ({ hip: [-1.2 * k, -1.6 * k, -2 * k], hipRot: [0, -28 * k, 0], chest: [-3 * k, -52 * k, 0], head: [0, -6, 0], footR: [-1.5, 0, -4], footL: [1, 0.6, 1], cape: 4 });
const hitR = (k = 1): PoseSpec => ({ hip: [0.6, -2.2 * k, 2.6 * k], hipRot: [6, 10 * k, 0], chest: [12 * k, 14 * k, 0], head: [2, 4, 0], footR: [-1, 0.4, 3.5 * k], footL: [1.5, 0, -2.5 * k], cape: 26 });
const endR = (k = 1): PoseSpec => ({ hip: [1.4, -2.6 * k, 3 * k], hipRot: [7, 26 * k, 0], chest: [13 * k, 46 * k, 4], head: [3, 10, 0], footR: [-0.5, 0, 5 * k], footL: [1.8, 0, -4 * k], cape: 34 });
const windL = (k = 1): PoseSpec => ({ hip: [1.2 * k, -1.8 * k, -1.4 * k], hipRot: [0, 26 * k, 0], chest: [4 * k, 50 * k, 0], head: [0, 6, 0], footR: [-1.5, 0.6, 1], footL: [1.5, 0, -3], cape: 6 });
const hitL = (k = 1): PoseSpec => ({ hip: [-0.6, -2.2 * k, 2.6 * k], hipRot: [6, -8 * k, 0], chest: [11 * k, -10 * k, 0], head: [2, -3, 0], footR: [-1.5, 0, -2.5 * k], footL: [1.2, 0.4, 3.5 * k], cape: 26 });
const endL = (k = 1): PoseSpec => ({ hip: [-1.4, -2.4 * k, 3 * k], hipRot: [6, -24 * k, 0], chest: [9 * k, -48 * k, -3], head: [2, -8, 0], footR: [-1.8, 0, -4 * k], footL: [1.2, 0, 5 * k], cape: 34 });
const downWind = (k = 1): PoseSpec => ({ hip: [-0.6, 0.6 * k, -2.4 * k], hipRot: [-6, -14, 0], chest: [-14 * k, -26, 0], head: [-4, 0, 0], footR: [-1.5, 0, -4], footL: [1.2, 2.2, 2], cape: 2 });
const downHit = (k = 1): PoseSpec => ({ hip: [0, -3 * k, 3 * k], hipRot: [12, 4, 0], chest: [24 * k, 6, 0], head: [4, 0, 0], footR: [-1.8, 0, -4.5], footL: [1.6, 0, 5], cape: 30 });
const downEnd = (k = 1): PoseSpec => ({ hip: [0, -4.4 * k, 3.4 * k], hipRot: [16, 6, 0], chest: [34 * k, 10, 0], head: [6, 0, 0], footR: [-1.8, 0, -5], footL: [1.6, 0, 5.4], cape: 40 });
const poke = { wind: { hip: [-0.8, -2, -2.8], hipRot: [0, -34, 0], chest: [2, -58, 0], head: [0, -4, 0], footR: [-1.6, 0, -4.5], footL: [1, 0.8, 1.5], cape: 4 }, hit: { hip: [0.4, -3, 4.6], hipRot: [8, 14, 0], chest: [16, 30, 0], head: [2, 4, 0], footR: [-1.4, 0, -7], footL: [1.4, 0, 6.5], cape: 34 } } satisfies Record<string, PoseSpec>;
const mirror = (v: V3 | undefined): V3 | undefined => v && [-v[0], v[1], v[2]];

type Motions = Record<string, readonly MotionKey[]>;
const key = (at: number, body: PoseSpec, rest: PoseSpec = {}, hold = false): MotionKey => ({ at, ...body, ...rest, ...(hold ? { hold } : {}) });
/** Balance of a free left arm: opposite to the weapon. */
const back: PoseSpec = { L: [0.95, -0.45, -0.25] }, front: PoseSpec = { L: [0.55, -0.3, 0.72] };

const ONE: Motions = {
  slashRight: [
    key(-0.35, windR(), { R: [-1.28, 0.12, -0.12], tipR: [-0.5, 0.7, -0.55], edgeR: [-0.75, -0.1, 0.55], ...front }, true),
    key(-0.12, windR(0.4), { R: [-1.22, -0.02, 0.5], tipR: [-0.95, 0.35, 0.05], edgeR: [0.05, -0.1, 1], ...front }),
    key(0, hitR(), { R: [-0.5, -0.22, 0.96], tipR: [-0.45, 0.08, 0.9], edgeR: [0.9, -0.15, 0.45], ...front }),
    key(0.45, endR(0.9), { R: [0.12, -0.36, 0.92], tipR: [0.72, -0.12, 0.68], edgeR: [0.68, -0.1, -0.72], ...back }),
    key(1, endR(), { R: [0.32, -0.44, 0.74], tipR: [0.98, -0.18, -0.12], edgeR: [-0.1, -0.1, -1], ...back }, true),
    key(1.35, endR(0.75), { R: [0.12, -0.52, 0.78], tipR: [0.85, 0.05, 0.4], edgeR: [0.4, -0.4, -0.8], L: [0.85, -0.5, 0.05] }),
  ],
  slashLeft: [
    key(-0.35, windL(), { R: [0.38, -0.12, 0.72], tipR: [0.8, 0.55, -0.3], edgeR: [0.35, 0.1, 0.9], ...back }, true),
    key(-0.12, windL(0.4), { R: [0.15, -0.18, 0.92], tipR: [0.9, 0.3, 0.35], edgeR: [-0.35, 0, 0.95], ...back }),
    key(0, hitL(), { R: [-0.35, -0.2, 0.98], tipR: [0.25, 0.1, 0.97], edgeR: [-0.97, 0, 0.25], ...back }),
    key(0.45, endL(0.9), { R: [-1.0, -0.18, 0.75], tipR: [-0.8, 0.05, 0.6], edgeR: [-0.6, 0, -0.8], ...front }),
    key(1, endL(), { R: [-1.35, -0.14, 0.12], tipR: [-0.9, 0.15, -0.45], edgeR: [0.45, 0, -0.9], ...front }, true),
    key(1.35, endL(0.7), { R: [-1.15, -0.4, 0.3], tipR: [-0.7, 0.3, 0.45], edgeR: [-0.3, -0.7, 0.2], ...front }),
  ],
  overhead: [
    key(-0.35, downWind(), { R: [-0.95, 0.72, 0.05], tipR: [-0.12, 0.75, -0.65], edgeR: [0, 0.65, 0.75], L: [0.5, 0.1, 0.8] }, true),
    key(-0.12, downWind(0.2), { R: [-0.8, 0.62, 0.55], tipR: [-0.1, 0.98, 0.15], edgeR: [0, -0.15, 1], L: [0.6, -0.1, 0.7] }),
    key(0, downHit(), { R: [-0.45, 0.02, 1.0], tipR: [0, 0.45, 0.9], edgeR: [0, -0.9, 0.45], L: [0.9, -0.4, 0.2] }),
    key(0.45, downEnd(0.9), { R: [-0.28, -0.42, 0.95], tipR: [0.08, -0.25, 0.97], edgeR: [0, -0.97, -0.25], ...back }),
    key(1, downEnd(), { R: [-0.2, -0.62, 0.8], tipR: [0.12, -0.42, 0.9], edgeR: [0, -0.9, -0.42], ...back }, true),
    key(1.4, downEnd(0.6), { R: [-0.35, -0.58, 0.75], tipR: [0.12, 0, 1], edgeR: [0, -1, 0], L: [0.85, -0.5, 0.05] }),
  ],
  uppercut: [
    key(-0.35, { ...windR(1.1), hip: [-1.4, -4.6, -1], chest: [18, -48, -6] }, { R: [-1.05, -0.78, -0.3], tipR: [-0.5, -0.45, -0.75], edgeR: [-0.2, -0.8, 0.6], ...front }, true),
    key(-0.12, { ...windR(0.5), hip: [-0.6, -3.6, 1], chest: [16, -20, 0] }, { R: [-0.85, -0.85, 0.42], tipR: [-0.3, -0.75, 0.6], edgeR: [0.1, 0.6, 0.8], ...front }),
    key(0, hitR(0.8), { R: [-0.5, -0.4, 1.0], tipR: [-0.05, 0.15, 1], edgeR: [0.1, 1, -0.15], ...front }),
    key(0.45, { ...endR(0.6), hip: [0.6, 0.4, 3], chest: [-8, 20, 0] }, { R: [-0.45, 0.35, 0.98], tipR: [0.1, 0.92, 0.4], edgeR: [0.1, 0.4, -0.92], ...back }),
    key(1, { ...endR(0.6), hip: [0.8, 1.4, 2.6], chest: [-14, 28, 0], head: [-6, 6, 0] }, { R: [-0.55, 0.68, 0.72], tipR: [0.15, 0.9, -0.42], edgeR: [0.1, -0.4, -0.9], ...back }, true),
  ],
  thrust: [
    key(-0.35, poke.wind, { R: [-1.0, -0.28, -0.42], tipR: [0.12, 0.05, 1], edgeR: [0, -1, 0], L: [0.4, -0.15, 0.88] }, true),
    key(-0.1, poke.wind, { R: [-0.85, -0.3, 0.05], tipR: [0.08, 0.02, 1], edgeR: [0, -1, 0], L: [0.6, -0.3, 0.6] }),
    key(0, poke.hit, { R: [-0.3, -0.2, 1.05], tipR: [0.02, 0.04, 1], edgeR: [0, -1, 0], ...back }),
    key(0.6, { ...poke.hit, chest: [18, 38, 0] }, { R: [-0.2, -0.2, 1.1], tipR: [0, 0.02, 1], edgeR: [0, -1, 0], ...back }, true),
    key(1.2, { ...poke.hit, chest: [10, 8, 0], hip: [0, -2, 2] }, { R: [-0.6, -0.42, 0.6], tipR: [0.1, 0.2, 1], edgeR: [0, -1, 0], L: [0.85, -0.5, 0.1] }),
  ],
  spin: [
    key(-0.35, windR(1.15), { R: [-1.25, -0.2, -0.25], tipR: [-0.85, 0.05, -0.55], edgeR: [-0.5, 0, 0.85], ...front, spin: -30 }, true),
    key(0, { ...hitR(0.6), hip: [0, 1.4, 0], footR: [-0.5, 2, 1], footL: [0.5, 1.2, -1], chest: [6, 0, 0] }, { R: [-0.9, -0.2, 0.82], tipR: [-0.72, 0, 0.7], edgeR: [0.7, 0, 0.72], L: [0.95, -0.2, -0.2], spin: 70 }),
    key(0.55, { ...hitR(0.6), hip: [0, 1, 0], footR: [-0.5, 1.2, 1], footL: [0.5, 1.6, -1], chest: [6, 8, 0] }, { R: [-0.85, -0.22, 0.86], tipR: [-0.6, 0, 0.8], edgeR: [0.8, 0, 0.6], L: [0.95, -0.2, -0.2], spin: 250 }),
    key(1, endR(0.9), { R: [0.05, -0.36, 0.92], tipR: [0.8, -0.15, 0.55], edgeR: [0.55, 0, -0.8], ...back, spin: 360 }, true),
  ],
  heavySlash: [
    key(-0.35, { ...windR(1.25), hip: [-1.6, -2.8, -3] }, { R: [-1.05, 0.78, -0.24], tipR: [-0.12, 0.72, -0.72], edgeR: [-0.6, 0.5, 0.6], L: [0.35, -0.05, 0.85] }, true),
    key(-0.12, windR(0.4), { R: [-1, 0.66, 0.44], tipR: [-0.55, 0.85, 0], edgeR: [0.1, -0.1, 1], ...front }),
    key(0, hitR(1.2), { R: [-0.5, 0, 1], tipR: [-0.25, 0.34, 0.92], edgeR: [0.65, -0.75, 0.4], ...front }),
    key(0.45, endR(1.1), { R: [0.1, -0.5, 0.88], tipR: [0.7, -0.4, 0.6], edgeR: [0.5, -0.6, -0.6], ...back }),
    key(1, endR(1.2), { R: [0.24, -0.8, 0.56], tipR: [0.76, -0.64, -0.12], edgeR: [-0.1, -0.5, -0.85], ...back }, true),
    key(1.4, endR(0.8), { R: [0.05, -0.62, 0.7], tipR: [0.85, 0, 0.45], edgeR: [0.4, -0.5, -0.75], L: [0.85, -0.5, 0] }),
  ],
  dashSlash: [
    key(-0.35, { ...windL(1), hip: [0, -4, 1], chest: [22, 46, 0] }, { R: [0.38, -0.32, 0.68], tipR: [0.75, 0.3, -0.55], edgeR: [0.5, 0, 0.8], ...back }, true),
    key(0, { ...hitL(1.2), hip: [-0.6, -3.8, 4], chest: [18, -8, 0] }, { R: [-0.35, -0.28, 0.98], tipR: [0.3, 0.02, 0.95], edgeR: [-0.95, 0, 0.3], ...back }),
    key(0.5, endL(1), { R: [-1.08, -0.2, 0.65], tipR: [-0.9, 0.05, 0.4], edgeR: [-0.4, 0, -0.9], ...front }),
    key(1, endL(1.2), { R: [-1.36, -0.08, 0], tipR: [-0.8, 0.3, -0.52], edgeR: [0.5, 0, -0.85], ...front }, true),
  ],
  airSlash: [
    key(-0.35, { ...windR(1), footR: [-1, 5, -4], footL: [1, 8, 2], hip: [0, 0, 0] }, { R: [-1.1, 0.62, -0.05], tipR: [-0.45, 0.8, -0.45], edgeR: [-0.7, -0.1, 0.55], ...front }, true),
    key(0, { ...hitR(1), footR: [-1, 6, 1], footL: [1, 4, -5], hip: [0, 0, 1] }, { R: [-0.45, -0.18, 0.98], tipR: [-0.35, 0.05, 0.94], edgeR: [0.94, -0.15, 0.35], ...front }),
    key(1, { ...endR(1.1), footR: [-1, 7, 3], footL: [1, 3, -7], hip: [0, 0, 1] }, { R: [0.26, -0.7, 0.66], tipR: [0.8, -0.55, -0.05], edgeR: [-0.1, -0.2, -0.95], ...back }, true),
  ],
  plunge: [
    key(-0.35, { ...downWind(1.2), footR: [-1, 6, -5], footL: [1, 9, 1], hip: [0, 0, 0] }, { R: [-0.85, 0.72, 0.25], tipR: [-0.05, 0.85, -0.5], edgeR: [0, 0.5, 0.85], L: [0.55, 0.25, 0.75] }, true),
    key(-0.05, { ...downWind(0.4), footR: [-1, 5, -5], footL: [1, 8, 1], chest: [16, -10, 0], hip: [0, 0, 0] }, { R: [-0.6, 0.35, 0.88], tipR: [0, 0.55, 0.8], edgeR: [0, -0.8, 0.55], L: [0.9, 0, 0.2] }),
    key(0.15, { ...downEnd(1.5), hip: [0, -7.5, 2] }, { R: [-0.3, -0.5, 0.9], tipR: [0.05, -0.4, 0.92], edgeR: [0, -0.92, -0.4], L: [0.95, -0.2, -0.35] }),
    key(1, { ...downEnd(1.45), hip: [0, -7, 2] }, { R: [-0.25, -0.55, 0.85], tipR: [0.08, -0.4, 0.92], edgeR: [0, -0.92, -0.4], L: [0.95, -0.2, -0.35] }, true),
  ],
  finisher: [
    key(-0.6, { ...windR(1.2), hip: [-1, -4, -3] }, { R: [-1.02, -0.4, -0.45], tipR: [0.1, 0.1, 1], edgeR: [0, -1, 0], L: [0.35, -0.1, 0.9] }, true),
    key(-0.35, { ...windR(1.3), hip: [-1.2, -4.6, -3.6] }, { R: [-1.02, -0.4, -0.52], tipR: [0.1, 0.08, 1], edgeR: [0, -1, 0], L: [0.35, -0.1, 0.9] }, true),
    key(0, { ...poke.hit, hip: [0.4, -4, 6] }, { R: [-0.3, -0.2, 1.05], tipR: [0, 0.08, 1], edgeR: [0, -1, 0], ...back }),
    key(0.7, { ...poke.hit, hip: [0.4, -4.4, 6.4], chest: [22, 36, 0] }, { R: [-0.2, -0.2, 1.1], tipR: [0, 0.1, 1], edgeR: [0, -1, 0], ...back }, true),
    key(1.15, { ...endL(1), hip: [-0.6, -2, 1] }, { R: [-0.9, -0.1, 0.72], tipR: [-0.7, 0.4, 0.55], edgeR: [-0.5, -0.4, -0.6], ...front }),
  ],
  kick: [
    key(-0.35, { hip: [0.6, -1, -2], hipRot: [-4, -24, 0], chest: [-6, -26, 0], footR: [-1, 11, 2], footL: [1, 0, -1] }, front, true),
    key(0, { hip: [0.6, 0, 2.4], hipRot: [-14, 16, 0], chest: [-18, 10, 0], footR: [1, 19, 24], footL: [1, 0, -1], cape: 26 }, back),
    key(1, { hip: [0.6, 0, 2.2], hipRot: [-14, 18, 0], chest: [-16, 12, 0], footR: [1, 18, 23], footL: [1, 0, -1], cape: 26 }, back, true),
    key(1.45, { hip: [0.3, -1, 1], chest: [0, 0, 0], footR: [0, 7, 5], footL: [1, 0, -1] }),
  ],
  throw: [
    key(-0.35, windR(1.1), { R: [-1.1, 0.5, -0.3], ...front, tipR: [-0.2, 0.8, -0.5], edgeR: [0, 0.5, 0.8] }, true),
    key(0, hitR(1.1), { R: [-0.45, 0.1, 1.02], tipR: [0, 0.3, 1], edgeR: [0, -1, 0.3], ...back }),
    key(1, endR(1), { R: [0.1, -0.5, 0.85], tipR: [0.4, -0.5, 0.75], edgeR: [0, -0.8, -0.5], ...back }, true),
  ],
  grab: [
    key(-0.35, { hip: [0, -2, -2], chest: [-8, 0, 0], cape: 4 }, { R: [-1.15, 0, 0.4], L: [1.15, 0, 0.4] }, true),
    key(0, { hip: [0, -2.6, 4], chest: [20, 0, 0], footR: [-1.5, 0, -5], footL: [1.5, 0, 5], cape: 28 }, { R: [-0.3, -0.15, 1.05], L: [0.3, -0.15, 1.05] }),
    key(1, { hip: [0, -3, 3], chest: [16, 0, 0], footR: [-1.5, 0, -5], footL: [1.5, 0, 5] }, { R: [-0.12, -0.25, 0.9], L: [0.12, -0.25, 0.9] }, true),
  ],
  roar: [
    key(-0.35, { hip: [0, -4, 0], chest: [30, 0, 0], head: [22, 0, 0] }, { R: [-0.5, -0.5, 0.7], L: [0.5, -0.5, 0.7] }, true),
    key(0, { hip: [0, 0.6, 0], chest: [-20, 0, 0], head: [-26, 0, 0], footR: [-3, 0, -1], footL: [3, 0, 1], cape: 24 }, { R: [-1.15, -0.05, 0.05], L: [1.15, -0.05, 0.05] }),
    key(1.4, { hip: [0, 0.2, 0], chest: [-17, 0, 0], head: [-24, 0, 0], footR: [-3, 0, -1], footL: [3, 0, 1] }, { R: [-1.12, -0.1, 0.1], L: [1.12, -0.1, 0.1] }, true),
  ],
  charge: [
    key(-0.35, { hip: [0, -5, -3], chest: [30, -30, 0], head: [-4, 0, 0], footR: [-1.5, 0, -6], footL: [1.5, 0, 3], cape: 6 }, { R: [-1.05, -0.4, -0.2], tipR: [0.1, 0.1, 1], L: [0.4, -0.25, 0.85] }, true),
    key(0, { hip: [0, -3, 3], chest: [32, -10, 0], head: [2, 0, 0], cape: 60 }, { R: [-0.75, -0.3, 0.7], tipR: [0.1, 0.05, 1], edgeR: [0, -1, 0], L: [0.4, -0.2, 0.88] }),
    key(1, { hip: [0, -3, 3], chest: [30, -6, 0], head: [2, 0, 0], cape: 60 }, { R: [-0.7, -0.3, 0.75], tipR: [0.1, 0.05, 1], edgeR: [0, -1, 0], L: [0.4, -0.2, 0.88] }, true),
  ],
  pounce: [
    key(-0.35, { ...downWind(1.2), footR: [-1, 6, -5], footL: [1, 9, 1] }, { R: [-0.95, 0.6, 0.1], tipR: [-0.1, 0.8, -0.6], edgeR: [0, 0.6, 0.8], L: [0.95, 0.5, 0.2] }, true),
    key(0, { ...downHit(1.2), hip: [0, -5, 2] }, { R: [-0.4, -0.05, 1], tipR: [0, 0.2, 1], edgeR: [0, -1, 0.2], L: [0.6, -0.2, 0.85] }),
    key(1, { ...downEnd(1.3), hip: [0, -6, 2] }, { R: [-0.25, -0.55, 0.85], tipR: [0.05, -0.35, 0.95], edgeR: [0, -0.95, -0.35], L: [0.85, -0.4, 0.3] }, true),
  ],
  stomp: [
    key(-0.35, { hip: [0.8, 0.6, -1], hipRot: [-4, 0, 0], chest: [-12, -6, 0], footR: [-1.5, 11, 4], footL: [1.2, 0, 0] }, { R: [-1.1, 0, 0.2], L: [1.1, 0, 0.2] }, true),
    key(0, { hip: [-0.4, -4, 2], hipRot: [8, 0, 0], chest: [22, 4, 0], footR: [-1.8, 0, 5], footL: [1.6, 0, -3], cape: 30 }, { R: [-0.95, -0.6, 0.2], L: [0.95, -0.6, 0.2] }),
    key(1, { hip: [-0.4, -4.4, 2], hipRot: [8, 0, 0], chest: [24, 4, 0], footR: [-1.8, 0, 5], footL: [1.6, 0, -3], cape: 30 }, { R: [-0.95, -0.62, 0.2], L: [0.95, -0.62, 0.2] }, true),
  ],
  bash: [
    key(-0.35, { hip: [0.6, -2.4, -2.6], hipRot: [0, 26, 0], chest: [4, 50, 0], footR: [-1.4, 0, 1.5], footL: [1.6, 0, -4], cape: 4 }, { L: [0.75, -0.18, 0.4], tipL: [0, 1, 0.1], edgeL: [0.5, 0, 0.85], R: [-0.7, -0.4, 0.6] }, true),
    key(0, { hip: [0, -3, 4.2], hipRot: [8, -14, 0], chest: [16, -28, 0], footR: [-1.4, 0, -6], footL: [1.6, 0, 6], cape: 32 }, { L: [0.15, -0.05, 1.1], tipL: [0, 1, 0.12], edgeL: [0, -0.1, 1], R: [-1.05, -0.4, -0.2] }),
    key(1, { hip: [0, -3, 4.4], hipRot: [8, -16, 0], chest: [17, -32, 0], footR: [-1.4, 0, -6], footL: [1.6, 0, 6], cape: 32 }, { L: [0.08, -0.05, 1.12], tipL: [0, 1, 0.12], edgeL: [0, -0.1, 1], R: [-1.05, -0.4, -0.25] }, true),
  ],
  cast: [
    key(-0.35, { hip: [0, -0.4, -1.6], chest: [-8, 18, 0], head: [-3, 0, 0], cape: 8 }, { L: [0.75, 0.25, 0.45], R: [-0.95, -0.3, 0.3] }, true),
    key(0, { hip: [0, -2, 2.4], chest: [12, -26, 0], footR: [-1.4, 0, -4], footL: [1.4, 0, 4.5], cape: 28 }, { L: [0.22, 0, 1.12] }),
    key(1, { hip: [0, -2, 2.2], chest: [10, -22, 0], footR: [-1.4, 0, -4], footL: [1.4, 0, 4.5], cape: 20 }, { L: [0.2, 0, 1.1] }, true),
  ],
  castHeavy: [
    key(-0.35, { hip: [0, 1, -1], chest: [-14, 0, 0], head: [-14, 0, 0], cape: 14 }, { L: [0.95, 0.72, 0.25], R: [-0.98, 0.62, 0.25], tipR: [-0.05, 1, 0.1], edgeR: [0, 0, 1] }, true),
    key(0, { hip: [0, -4.4, 2], chest: [26, 0, 0], footR: [-2, 0, -4], footL: [2, 0, 4], cape: 34 }, { L: [0.55, -0.45, 0.92], R: [-0.6, -0.3, 0.92], tipR: [0, 0.75, 0.6], edgeR: [0, -0.6, 0.75] }),
    key(1, { hip: [0, -4.4, 2], chest: [26, 0, 0], footR: [-2, 0, -4], footL: [2, 0, 4], cape: 34 }, { L: [0.6, -0.5, 0.88], R: [-0.62, -0.35, 0.9], tipR: [0, 0.75, 0.6], edgeR: [0, -0.6, 0.75] }, true),
  ],
};
// ---- diagonals: from high to low and back up, each one starting where the other ends ----
Object.assign(ONE, {
  diagonalRight: [
    key(-0.35, { ...windR(1.1), chest: [-12, -52, -6] }, { R: [-1.08, 0.72, -0.1], tipR: [-0.3, 0.85, -0.5], edgeR: [-0.6, 0.35, 0.75], ...front }, true),
    key(-0.12, windR(0.4), { R: [-1.02, 0.58, 0.5], tipR: [-0.62, 0.8, 0.12], edgeR: [0.25, -0.1, 1], ...front }),
    key(0, hitR(1.1), { R: [-0.5, 0, 1], tipR: [-0.28, 0.32, 0.92], edgeR: [0.68, -0.72, 0.4], ...front }),
    key(0.45, { ...endR(1), chest: [20, 38, 6] }, { R: [0.06, -0.52, 0.88], tipR: [0.56, -0.56, 0.62], edgeR: [0.5, -0.65, -0.55], ...back }),
    key(1, { ...endR(1.1), chest: [24, 46, 8] }, { R: [0.24, -0.78, 0.56], tipR: [0.76, -0.66, -0.08], edgeR: [-0.1, -0.2, -0.95], ...back }, true),
    key(1.4, endR(0.7), { R: [0, -0.62, 0.74], tipR: [0.7, 0, 0.6], edgeR: [0.4, -0.6, -0.6], L: [0.85, -0.5, 0.05] }),
  ],
  diagonalLeft: [
    key(-0.35, { ...windL(1.1), chest: [-8, 48, 6] }, { R: [0.24, 0.5, 0.66], tipR: [0.52, 0.8, -0.35], edgeR: [0.3, 0.3, 0.9], ...back }, true),
    key(-0.12, windL(0.4), { R: [0.06, 0.42, 0.88], tipR: [0.62, 0.78, 0.18], edgeR: [-0.25, -0.1, 1], ...back }),
    key(0, hitL(1.1), { R: [-0.36, -0.02, 1], tipR: [0.24, 0.3, 0.93], edgeR: [-0.7, -0.7, 0.4], ...back }),
    key(0.45, { ...endL(0.9), chest: [18, -38, -6] }, { R: [-0.9, -0.5, 0.72], tipR: [-0.58, -0.52, 0.62], edgeR: [-0.5, -0.65, -0.55], ...front }),
    key(1, { ...endL(1), chest: [20, -46, -8] }, { R: [-1.15, -0.76, 0.08], tipR: [-0.76, -0.6, -0.2], edgeR: [0.1, -0.2, -0.95], ...front }, true),
    key(1.4, endL(0.6), { R: [-1, -0.62, 0.35], tipR: [-0.5, 0.1, 0.75], edgeR: [-0.3, -0.8, 0.1], ...front }),
  ],
  risingRight: [
    key(-0.35, { ...windR(1), hip: [-1.2, -4.2, -1.4], chest: [18, -46, -6] }, { R: [-1.08, -0.76, -0.1], tipR: [-0.62, -0.55, -0.5], edgeR: [-0.4, -0.1, 0.9], ...front }, true),
    key(-0.12, { ...windR(0.4), hip: [-0.5, -3.6, 0.6], chest: [16, -20, 0] }, { R: [-0.95, -0.7, 0.5], tipR: [-0.76, -0.56, 0.3], edgeR: [0.3, 0.2, 0.95], ...front }),
    key(0, hitR(0.9), { R: [-0.5, -0.3, 1], tipR: [-0.32, 0, 0.95], edgeR: [0.7, 0.7, 0.25], ...front }),
    key(0.45, { ...endR(0.8), chest: [-4, 30, 0] }, { R: [0, 0.28, 0.94], tipR: [0.54, 0.6, 0.58], edgeR: [0.5, 0.5, -0.7], ...back }),
    key(1, { ...endR(0.9), hip: [1, 0.4, 2.6], chest: [-10, 42, -4] }, { R: [0.16, 0.56, 0.68], tipR: [0.62, 0.76, -0.2], edgeR: [-0.1, 0.2, -0.95], ...back }, true),
  ],
  risingLeft: [
    key(-0.35, { ...windL(1), hip: [1, -4, -1], chest: [20, 44, 6] }, { R: [0.26, -0.72, 0.56], tipR: [0.76, -0.55, -0.32], edgeR: [0.3, 0, 0.95], ...back }, true),
    key(-0.12, { ...windL(0.4), hip: [0.4, -3.4, 0.6], chest: [16, 18, 0] }, { R: [0.06, -0.64, 0.82], tipR: [0.78, -0.5, 0.36], edgeR: [-0.3, 0.2, 0.95], ...back }),
    key(0, hitL(0.9), { R: [-0.36, -0.26, 1], tipR: [0.28, 0, 0.95], edgeR: [-0.7, 0.7, 0.25], ...back }),
    key(0.45, { ...endL(0.8), chest: [-4, -30, 0] }, { R: [-0.92, 0.32, 0.76], tipR: [-0.54, 0.62, 0.56], edgeR: [-0.5, 0.5, -0.65], ...front }),
    key(1, { ...endL(0.9), hip: [-1, 0.4, 2.4], chest: [-10, -44, 4] }, { R: [-1.14, 0.62, 0.16], tipR: [-0.56, 0.78, -0.28], edgeR: [0.3, 0.1, -0.95], ...front }, true),
    key(1.4, endL(0.6), { R: [-1, 0, 0.5], tipR: [-0.35, 0.65, 0.55], edgeR: [-0.2, -0.7, 0.6], ...front }),
  ],
  spinDown: [
    key(-0.35, { ...windR(1.15), chest: [-10, -56, -6] }, { R: [-1.08, 0.66, -0.12], tipR: [-0.5, 0.75, -0.42], edgeR: [-0.55, 0.1, 0.8], ...front, spin: -30 }, true),
    key(0, { ...hitR(0.6), hip: [0, 1.4, 0], footR: [-0.5, 2, 1], footL: [0.5, 1.2, -1], chest: [2, 0, -6] }, { R: [-0.86, 0.3, 0.8], tipR: [-0.62, 0.42, 0.66], edgeR: [0.65, -0.35, 0.65], L: [0.95, -0.2, -0.2], spin: 70 }),
    key(0.55, { ...hitR(0.7), hip: [0, 0.4, 0], footR: [-0.5, 1.2, 1], footL: [0.5, 1.6, -1], chest: [12, 6, 2] }, { R: [-0.76, -0.14, 0.9], tipR: [-0.5, 0, 0.86], edgeR: [0.75, -0.5, 0.45], L: [0.95, -0.2, -0.2], spin: 250 }),
    key(1, { ...endR(1.1), chest: [24, 40, 6] }, { R: [0.08, -0.72, 0.76], tipR: [0.66, -0.62, 0.42], edgeR: [0.4, -0.5, -0.75], ...back, spin: 360 }, true),
  ],
} satisfies Motions);
ONE['heavyThrust'] = ONE['thrust']!.map((k) => (k.hip ? { ...k, hip: [k.hip[0], k.hip[1] * 1.5, k.hip[2] * 1.4] as V3 } : k));

const STAB: readonly MotionKey[] = [
  key(-0.35, { ...windR(0.8), chest: [8, -44, 0] }, { R: [-0.88, -0.28, 0.05], tipR: [0.15, 0.1, 1], edgeR: [0.3, -1, 0], ...front }, true),
  key(0, { ...hitR(1), chest: [14, 24, 0] }, { R: [-0.22, -0.16, 1.05], tipR: [0.02, 0.06, 1], edgeR: [0.3, -1, 0], ...back }),
  key(0.6, { ...hitR(1), chest: [15, 30, 0] }, { R: [-0.15, -0.16, 1.08], tipR: [0, 0.04, 1], edgeR: [0.3, -1, 0], ...back }, true),
  key(1.1, hitR(0.6), { R: [-0.5, -0.36, 0.7], tipR: [0.2, 0.25, 1], edgeR: [0.3, -1, 0], L: [0.8, -0.45, 0.2] }),
];
const DAGGER: Motions = {
  ...ONE, stab: STAB,
  // the other hand: a dagger in it, or a punch
  stabLeft: STAB.map((k) => { const { R, tipR, edgeR, L, chest, hipRot, footR, footL, ...o } = k, m: MotionKey = { ...o }; Object.assign(m, { ...(R ? { L: mirror(R), tipL: mirror(tipR), edgeL: mirror(edgeR) } : {}), ...(L ? { R: mirror(L) } : {}), ...(chest ? { chest: [chest[0], -chest[1], 0] } : {}), ...(hipRot ? { hipRot: [hipRot[0], -hipRot[1], 0] } : {}), ...(footL ? { footR: mirror(footL) } : {}), ...(footR ? { footL: mirror(footR) } : {}) }); return m; }),
  sneak: [
    key(-0.35, { hip: [-0.6, -5, -1], chest: [22, -40, 0], head: [0, 0, 0], footR: [-1.5, 0, -5], footL: [1.5, 0, 3] }, { R: [-1.0, 0.3, 0.2], tipR: [0.15, -0.5, 0.85], edgeR: [0, -0.85, -0.5], L: [0.35, -0.1, 0.9] }, true),
    key(0, { ...poke.hit, hip: [0.4, -4, 5] }, { R: [-0.2, -0.12, 1.08], tipR: [0.05, -0.25, 1], edgeR: [0, -1, -0.25], L: [0.35, 0.05, 0.9] }),
    key(0.6, { ...poke.hit, hip: [0.4, -4.4, 5] }, { R: [-0.12, -0.25, 1.05], tipR: [0.05, -0.1, 1], edgeR: [0, -1, -0.1], L: [0.4, 0.05, 0.88] }, true),
    key(1.1, { ...endL(0.6) }, { R: [-0.8, -0.25, 0.7], tipR: [-0.5, 0.2, 0.8], edgeR: [-0.5, -0.8, 0], ...front }),
  ],
};
for (const n of ['diagonalRight', 'diagonalLeft', 'risingRight', 'risingLeft', 'spinDown']) DAGGER[n] = ONE[n]!;
ONE['stab'] = STAB; ONE['stabLeft'] = DAGGER['stabLeft']!; ONE['sneak'] = DAGGER['sneak']!;

/** Two hands on the handle: the hands stay near the middle, the chest and the blade do the travelling. */
const TWO: Motions = {
  slashRight: [
    key(-0.35, windR(1.1), { R: [-0.88, 0.02, 0.22], tipR: [-0.55, 0.62, -0.56], edgeR: [-0.7, 0.05, 0.6] }, true),
    key(-0.12, windR(0.55), { R: [-0.82, -0.12, 0.58], tipR: [-0.92, 0.38, 0.1], edgeR: [0.05, -0.1, 1] }),
    key(0, hitR(1.1), { R: [-0.28, -0.3, 0.92], tipR: [-0.5, 0.1, 0.86], edgeR: [0.86, -0.15, 0.5] }),
    key(0.45, endR(1), { R: [0.18, -0.42, 0.86], tipR: [0.66, -0.1, 0.74], edgeR: [0.74, -0.1, -0.66] }),
    key(1, endR(1.15), { R: [0.42, -0.42, 0.62], tipR: [0.98, 0.02, -0.18], edgeR: [-0.18, -0.1, -0.98] }, true),
    key(1.4, endR(0.7), { R: [0.12, -0.55, 0.75], tipR: [0.72, 0.45, 0.5], edgeR: [0.5, -0.4, -0.6] }),
  ],
  slashLeft: [
    key(-0.35, windL(1.1), { R: [0.32, -0.1, 0.62], tipR: [0.62, 0.62, -0.5], edgeR: [0.55, 0.05, 0.8] }, true),
    key(-0.12, windL(0.55), { R: [0.22, -0.2, 0.82], tipR: [0.9, 0.35, 0.3], edgeR: [-0.3, 0, 0.95] }),
    key(0, hitL(1.1), { R: [-0.12, -0.3, 0.94], tipR: [0.42, 0.1, 0.9], edgeR: [-0.9, 0, 0.42] }),
    key(0.45, endL(1), { R: [-0.58, -0.32, 0.78], tipR: [-0.72, 0.05, 0.7], edgeR: [-0.7, 0, -0.72] }),
    key(1, endL(1.2), { R: [-0.92, -0.2, 0.34], tipR: [-0.94, 0.25, -0.3], edgeR: [0.3, 0, -0.94] }, true),
    key(1.4, endL(0.7), { R: [-0.66, -0.45, 0.55], tipR: [-0.7, 0.62, 0.3], edgeR: [-0.1, -0.4, 0.5] }),
  ],
  overhead: [
    key(-0.35, downWind(1.2), { R: [-0.5, 0.42, 0.72], tipR: [-0.42, 0.72, -0.5], edgeR: [-0.1, 0.55, 0.8] }, true),
    key(-0.12, downWind(0.2), { R: [-0.35, 0.36, 0.86], tipR: [-0.16, 0.98, 0.1], edgeR: [0, -0.1, 1] }),
    key(0, downHit(1.1), { R: [-0.12, -0.08, 0.98], tipR: [0, 0.45, 0.9], edgeR: [0, -0.9, 0.45] }),
    key(0.45, downEnd(1), { R: [-0.08, -0.5, 0.88], tipR: [0.02, -0.3, 0.95], edgeR: [0, -0.95, -0.3] }),
    key(1, downEnd(1.15), { R: [-0.06, -0.66, 0.74], tipR: [0.03, -0.46, 0.88], edgeR: [0, -0.88, -0.46] }, true),
    key(1.45, downEnd(0.7), { R: [-0.2, -0.62, 0.72], tipR: [-0.2, 0.2, 0.95], edgeR: [0.2, -0.95, 0.2] }),
  ],
  uppercut: [
    key(-0.35, { ...windR(1.2), hip: [-1.4, -5, -1], chest: [18, -50, -6] }, { R: [-0.72, -0.75, 0.3], tipR: [-0.72, -0.35, -0.6], edgeR: [-0.4, -0.5, 0.75] }, true),
    key(-0.12, { ...windR(0.5), hip: [-0.6, -4, 1], chest: [18, -24, 0] }, { R: [-0.55, -0.78, 0.6], tipR: [-0.55, -0.55, 0.6], edgeR: [0.3, 0.5, 0.75] }),
    key(0, hitR(0.9), { R: [-0.2, -0.45, 0.92], tipR: [-0.1, 0.1, 1], edgeR: [0.2, 1, -0.1] }),
    key(0.45, { ...endR(0.7), hip: [0.6, 0.4, 3], chest: [-8, 22, 0] }, { R: [0, 0.12, 0.95], tipR: [0.3, 0.88, 0.36], edgeR: [0.2, 0.36, -0.9] }),
    key(1, { ...endR(0.7), hip: [0.8, 1.2, 2.4], chest: [-14, 34, 0], head: [-6, 6, 0] }, { R: [0.12, 0.36, 0.76], tipR: [0.5, 0.78, -0.36], edgeR: [0.1, -0.4, -0.9] }, true),
  ],
  spin: [
    key(-0.35, windR(1.2), { R: [-0.88, -0.24, 0.3], tipR: [-0.9, 0.1, -0.4], edgeR: [-0.4, 0, 0.9], spin: -35 }, true),
    key(0, { ...hitR(0.6), hip: [0, 1.4, 0], footR: [-0.5, 2, 1], footL: [0.5, 1.2, -1], chest: [6, -10, 0] }, { R: [-0.5, -0.28, 0.86], tipR: [-0.7, 0, 0.72], edgeR: [0.72, 0, 0.7], spin: 70 }),
    key(0.55, { ...hitR(0.6), hip: [0, 1, 0], footR: [-0.5, 1.2, 1], footL: [0.5, 1.6, -1], chest: [6, 0, 0] }, { R: [-0.4, -0.3, 0.9], tipR: [-0.6, 0, 0.8], edgeR: [0.8, 0, 0.6], spin: 250 }),
    key(1, endR(1), { R: [0.2, -0.42, 0.85], tipR: [0.75, -0.1, 0.65], edgeR: [0.65, 0, -0.75], spin: 360 }, true),
  ],
  heavyThrust: [
    key(-0.35, poke.wind, { R: [-0.72, -0.4, 0.05], tipR: [0.25, 0.05, 1], edgeR: [0, -1, 0] }, true),
    key(0, poke.hit, { R: [-0.05, -0.24, 1.0], tipR: [0, 0.04, 1], edgeR: [0, -1, 0] }),
    key(0.7, { ...poke.hit, chest: [18, 34, 0] }, { R: [0, -0.24, 1.02], tipR: [0, 0.02, 1], edgeR: [0, -1, 0] }, true),
  ],
};
TWO['thrust'] = TWO['stab'] = TWO['stabLeft'] = TWO['sneak'] = TWO['finisher'] = TWO['charge'] = TWO['heavyThrust']!;
TWO['heavySlash'] = TWO['slashRight']!.map((k, i) => (i === 0 ? { ...k, R: [-0.72, 0.34, 0.42] as V3, tipR: [-0.42, 0.55, -0.72] as V3, edgeR: [-0.6, 0.5, 0.6] as V3 } : i === 1 ? { ...k, R: [-0.68, 0.2, 0.68] as V3, tipR: [-0.7, 0.7, 0.1] as V3 } : i >= 3 && k.at <= 1 && k.R ? { ...k, R: [k.R[0], k.R[1] - 0.16, k.R[2]] as V3, tipR: [k.tipR![0], -0.32, k.tipR![2]] as V3 } : k));
// the same diagonals, with both hands near the middle
for (const n of ['diagonalRight', 'diagonalLeft', 'risingRight', 'risingLeft', 'spinDown']) TWO[n] = ONE[n]!.map(({ L: _, ...k }) => (k.R ? { ...k, R: [Math.max(-0.86, Math.min(0.42, k.R[0] * 0.74 + 0.08)), k.R[1] * 0.66 - 0.06, Math.max(0.36, k.R[2] * 0.92)] as V3 } : k));
TWO['dashSlash'] = TWO['slashLeft']!.map((k) => (k.at < 0 && k.hip ? { ...k, hip: [0, -4, 1] as V3, chest: [20, 44, 0] as V3 } : k));
const airborne = (keys: readonly MotionKey[]): MotionKey[] => keys.map((k) => (k.at < 1.1 ? { ...k, hip: [0, 0, 1] as V3, footR: [-1, 6, k.at < 0 ? -4 : 3] as V3, footL: [1, k.at < 0 ? 8 : 4, k.at < 0 ? 2 : -6] as V3 } : k));
TWO['airSlash'] = airborne(TWO['slashRight']!);
TWO['plunge'] = TWO['overhead']!.map((k) => (k.at < 0 ? { ...k, hip: [0, 0, 0] as V3, footR: [-1, 6, -5] as V3, footL: [1, 9, 1] as V3 } : { ...k, hip: [0, -7, 2] as V3 }));
TWO['pounce'] = TWO['plunge'];
const two = (): Motions => ({ ...ONE, ...TWO, bash: [
  key(-0.35, { hip: [-0.6, -2.4, -2.6], chest: [4, -40, 0], footR: [-1.6, 0, -4], footL: [1.4, 0, 1.5] }, { R: [-0.72, -0.3, 0.45], tipR: [0.6, 0.75, 0.1], edgeR: [0, 0, 1] }, true),
  key(0, { hip: [0, -3, 4.2], hipRot: [8, 0, 0], chest: [16, 0, 0], footR: [-1.4, 0, -6], footL: [1.6, 0, 6], cape: 32 }, { R: [-0.3, -0.15, 0.96], tipR: [0.85, 0.5, 0.1], edgeR: [0, 0, 1] }),
  key(1, { hip: [0, -3, 4.4], hipRot: [8, 0, 0], chest: [17, 4, 0], footR: [-1.4, 0, -6], footL: [1.6, 0, 6], cape: 32 }, { R: [-0.28, -0.15, 0.98], tipR: [0.85, 0.5, 0.1], edgeR: [0, 0, 1] }, true),
] });

const spearPoke = (k: number, high = 0): readonly MotionKey[] => [
  key(-0.35, { ...poke.wind, chest: [2, -64, 0], hip: [-0.8, -2.2 * k, -3 * k] }, { R: [-0.98, -0.42 + high, -0.5], tipR: [0.3, 0.06, 1], edgeR: [0, -1, 0] }, true),
  key(0, { ...poke.hit, chest: [14, -14, 0], hip: [0.2, -3 * k, 4.8 * k] }, { R: [-0.5, -0.32 + high, 0.62], tipR: [0.1, 0.06, 1], edgeR: [0, -1, 0], grip: 0.6 }),
  key(0.55, { ...poke.hit, chest: [16, 4, 0], hip: [0.3, -3.2 * k, 5.2 * k] }, { R: [-0.38, -0.28 + high, 0.9], tipR: [0.06, 0.05, 1], edgeR: [0, -1, 0], grip: 0, L: [0.55, -0.3, 0.7] }, true),
  key(1.25, { ...poke.hit, chest: [8, -28, 0], hip: [0, -2, 1.6] }, { R: [-0.72, -0.48, 0.15], tipR: [0.32, 0.12, 1], edgeR: [0, -1, 0], grip: 0.9 }),
];
/** Wide sweeps with a pole: the left hand lets go so the point travels far. */
const pole = (keys: readonly MotionKey[]): MotionKey[] => keys.map((k) => ({ ...k, ...(k.at < 1.2 ? { grip: 0 } : {}) }));
const POLE: Motions = Object.fromEntries(Object.entries(ONE).map(([n, keys]) => [n, pole(keys)]));
const SPEAR: Motions = { ...POLE, thrust: spearPoke(1), stab: spearPoke(0.8), stabLeft: spearPoke(0.8, 0.12), sneak: spearPoke(1.3, -0.1), finisher: spearPoke(1.5), heavyThrust: spearPoke(1.5), charge: ONE['charge']!.map((k) => ({ ...k, R: [-0.72, -0.4, 0.15] as V3, tipR: [0.25, 0.04, 1] as V3, edgeR: [0, -1, 0] as V3, grip: 1, ...(k.chest ? { chest: [k.chest[0], -36, 0] as V3 } : {}) })) };

const STAFF: Motions = { ...ONE,
  cast: [
    key(-0.35, { hip: [0, 0.4, -1.4], chest: [-8, -18, 0], head: [-4, 0, 0], cape: 8 }, { R: [-1.0, 0.4, 0.25], tipR: [-0.1, 1, -0.1], edgeR: [0, 0, 1], L: [0.6, -0.1, 0.75] }, true),
    key(0, { hip: [0, -2.4, 3], chest: [14, 14, 0], footR: [-1.4, 0, -5], footL: [1.4, 0, 5], cape: 28 }, { R: [-0.55, -0.12, 0.98], tipR: [0.05, 0.55, 0.85], edgeR: [0, -0.85, 0.55], ...back }),
    key(1, { hip: [0, -2.4, 3], chest: [14, 16, 0], footR: [-1.4, 0, -5], footL: [1.4, 0, 5], cape: 22 }, { R: [-0.5, -0.12, 1], tipR: [0.05, 0.5, 0.88], edgeR: [0, -0.88, 0.5], ...back }, true),
  ],
};
const WAND: Motions = { ...ONE,
  cast: [
    key(-0.35, { hip: [0, -0.6, -1.4], chest: [-4, -34, 0], cape: 6 }, { R: [-1.08, 0.3, 0.3], tipR: [-0.2, 0.9, -0.35], edgeR: [0, 0.3, 0.9], L: [0.5, -0.3, 0.75] }, true),
    key(0, { hip: [0, -2, 2.8], chest: [12, 18, 0], footR: [-1.2, 0, 3], footL: [1.4, 0, -3], cape: 26 }, { R: [-0.35, -0.08, 1.05], tipR: [0, 0.2, 1], edgeR: [0, -1, 0.2], ...back }),
    key(0.6, { hip: [0, -2, 2.8], chest: [12, 24, 0], footR: [-1.2, 0, 3], footL: [1.4, 0, -3], cape: 26 }, { R: [-0.25, -0.12, 1.08], tipR: [0, 0.05, 1], edgeR: [0, -1, 0], ...back }, true),
  ],
};
const DRAWN = GUARDS.bow;
const BOW: Motions = { ...ONE,
  shoot: [
    key(-0.95, { ...DRAWN, draw: 0, grip: 0, chest: [2, -44, 0] }, { R: [-0.3, -0.3, 0.7], L: [0.45, -0.2, 0.95] }),
    key(-0.7, { ...DRAWN, draw: 0.05 }),
    key(-0.35, { ...DRAWN, draw: 1.05 }, {}, true),
    key(-0.04, { ...DRAWN, draw: 1.1 }, {}, true),
    key(0.1, { ...DRAWN, draw: 0, grip: 0, chest: [-3, -70, 0], hip: [0, -0.6, -1.2] }, { R: [-1.05, 0.02, -0.1], L: [-0.3, -0.1, 1.02], tipL: [-0.05, 1, 0.25], edgeL: [0, -0.25, 1] }),
    key(0.9, { ...DRAWN, draw: 0, grip: 0, chest: [0, -62, 0] }, { R: [-1.1, -0.1, -0.15] }, true),
  ],
  bash: ONE['bash']!.map((k) => ({ ...k, tipL: [0.85, 0.5, 0.1] as V3, edgeL: [0, 0, 1] as V3 })),
};
BOW['shootAir'] = airborne(BOW['shoot']!);
const CROSS_AIM = GUARDS.crossbow;
const CROSSBOW: Motions = { ...two(),
  shoot: [
    key(-0.35, CROSS_AIM, {}, true), key(-0.03, CROSS_AIM, {}, true),
    key(0.12, { ...CROSS_AIM, chest: [-9, -46, 0], hip: [0, -0.4, -1.6], head: [-4, 0, 0] }, { R: [-0.34, -0.06, 0.46], tipR: [0.12, 0.32, 1], edgeR: [0, 1, -0.32] }),
    key(0.7, { ...CROSS_AIM, chest: [-1, -42, 0] }, { R: [-0.32, -0.18, 0.6] }),
    key(1.2, { ...CROSS_AIM, chest: [12, -30, 0], head: [16, -10, 0] }, { R: [-0.3, -0.55, 0.55], tipR: [0.45, -0.45, 0.8], edgeR: [0, 0.85, 0.5] }, true),
  ],
};
CROSSBOW['shootAir'] = airborne(CROSSBOW['shoot']!);
const SHOOT_ONE: Motions = { shoot: ONE['throw']!, shootAir: airborne(ONE['throw']!) };
const FISTS: Motions = { ...ONE, slashRight: STAB, slashLeft: DAGGER['stabLeft']!, bash: ONE['grab']! };

export const MOTIONS_BY_STYLE: Record<Style, Motions> = {
  empty: { ...SHOOT_ONE, ...FISTS }, one: { ...SHOOT_ONE, ...ONE }, dagger: { ...SHOOT_ONE, ...DAGGER }, two: { ...SHOOT_ONE, ...two() }, axe: { ...SHOOT_ONE, ...two() }, spear: { ...SHOOT_ONE, ...SPEAR },
  staff: { ...STAFF, shoot: STAFF['cast']!, shootAir: airborne(STAFF['cast']!) }, wand: { ...WAND, shoot: WAND['cast']!, shootAir: airborne(WAND['cast']!) }, bow: BOW, crossbow: CROSSBOW, gun: { ...two(), shoot: gunShoot(GUN_POSES['rifle']!), shootAir: gunShoot(GUN_POSES['rifle']!) },
  shield: { ...SHOOT_ONE, ...FISTS, bash: ONE['bash']!, slashRight: ONE['bash']!, slashLeft: ONE['bash']!, overhead: ONE['bash']! },
};
/** Motions written for creatures, done by a person. */
export const HUMAN_FALLBACK: Record<string, string> = { bite: 'grab', claw: 'slashRight', tail: 'spin', breath: 'castHeavy', lash: 'slashLeft', peck: 'thrust', dive: 'pounce' };
