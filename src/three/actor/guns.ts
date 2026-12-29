/** Poses of firearms, one set per archetype. The numbers of the hands come from guigo-voxel-character-creator, turned to the frame of the character. */
import type { MotionKey, PoseSpec, V3 } from './pose.js';

export type Hold = readonly [hand: V3, yaw: number, up?: number, lean?: number];
/** Hand from the middle of the shoulders, where the barrel points and where its top looks; `free`: the left hand lets go. */
export type Carry = readonly [hand: V3, tip: V3, top: V3, free?: boolean];
export interface GunPose {
  /** Standing, walking and running: the body straight ahead and the gun low, across the chest. */
  carry: Carry;
  ready: Hold; aim: Hold; reload: Hold;
  /** Lying: right hand from the middle of the shoulders, seen from the ground, and how much the chest rises. */
  prone: readonly [hand: V3, chest: number];
  /** Where the left hand holds, in voxels of the weapon, and from where it brings the ammunition. */
  second: V3; pouch: V3;
  /** Recoil: arm lengths backwards, degrees up, seconds of the pump or the bolt after the shot. */
  back: number; up: number; cycle?: readonly [from: number, to: number];
  /** Arm lengths higher on a mount, over its neck. */
  saddle?: number;
}
const BELT: V3 = [0.42, -1.05, 0.28], BACK: V3 = [0.85, 0.1, -0.2];
export const GUN_POSES: Record<string, GunPose> = {
  pistol: { carry: [[-0.8, -0.77, 0.4], [-0.05, -0.6, 1], [0, 1, 0.6], true], ready: [[0.03, -0.53, 0.64], 0, -38], aim: [[-0.05, 0.02, 0.86], 0, 0, 4], reload: [[-0.05, -0.18, 0.66], 0, 32], prone: [[0.05, -0.32, 0.72], 31], second: [-1.5, 0, -1.5], pouch: BELT, back: 0.06, up: 11 },
  smg: { carry: [[-0.18, -0.49, 0.62], [0.96, -0.21, 0.2], [0.19, 0.98, 0.1]], ready: [[0.05, -0.28, 0.7], -55, -25], aim: [[0.15, -0.12, 0.76], -63, 0, 3], reload: [[-0.05, -0.3, 0.8], -58, 30], prone: [[-0.12, -0.42, 0.5], 32], second: [0, 6, 0], pouch: BELT, back: 0.05, up: 2.5 },
  rifle: { carry: [[-0.33, -0.46, 0.61], [0.96, -0.14, 0.25], [0.15, 0.99, -0.04]], ready: [[0.14, -0.29, 0.74], -55, -22], aim: [[0.09, -0.2, 0.85], -62, 0, 4], reload: [[0.03, -0.19, 0.85], -62, 30], prone: [[-0.14, -0.4, 0.42], 30], second: [0, 6.5, 1], pouch: BELT, back: 0.07, up: 3 },
  shotgun: { carry: [[-0.31, -0.49, 0.64], [0.97, -0.16, 0.2], [0.19, 0.97, -0.14]], ready: [[0.33, -0.18, 0.81], -63, -22], aim: [[0.39, -0.14, 0.96], -63, 0, 5], reload: [[0.09, -0.18, 0.79], -66, 24], prone: [[-0.14, -0.42, 0.4], 30], second: [0, 7, 1], pouch: BELT, back: 0.18, up: 14, cycle: [0.3, 0.62] },
  sniper: { carry: [[-0.35, -0.53, 0.63], [0.98, -0.17, 0.13], [0.19, 0.97, -0.14]], ready: [[0.14, -0.27, 0.7], -65, -13], aim: [[0.08, -0.2, 0.8], -65, 0, 4], reload: [[-0.02, -0.4, 0.8], -60, 28], prone: [[-0.14, -0.4, 0.36], 31], second: [0, 6.5, 1], pouch: BELT, back: 0.14, up: 8, cycle: [0.35, 0.8] },
  rocketLauncher: { carry: [[-0.85, -0.12, 0.5], [0, 0.12, 1], [0, 1, -0.12], true], ready: [[-0.31, -0.34, 0.71], -73, 12], aim: [[-0.16, -0.36, 0.78], -83], reload: [[-0.3, -0.25, 0.9], -80, 20], prone: [[-0.62, 0.1, 0.46], 26], second: [0, 7, 0], pouch: BACK, back: 0.12, up: 8 },
  minigun: { carry: [[-0.33, -0.82, 0.55], [0.68, 0, 0.73], [0.29, 0.92, -0.27]], ready: [[-0.2, -0.76, 0.54], -56, -10], aim: [[-0.31, -0.8, 0.53], -53, 0, -3], reload: [[-0.27, -0.69, 0.62], -60, 14], prone: [[-0.2, -0.04, 0.43], 34], second: [0, 6, 6], pouch: BELT, back: 0.04, up: 1.2, saddle: 0.34 },
};
export const isGun = (archetype: string | undefined): boolean => Boolean(archetype && GUN_POSES[archetype]);

const D2R = Math.PI / 180;
/** Hand in the frame of the turned chest → frame of the character, with the barrel always ahead. */
export function holdPose([hand, yaw, up = 0, lean = 0]: Hold): PoseSpec {
  const s = Math.sin(yaw * D2R), c = Math.cos(yaw * D2R), u = up * D2R;
  return { chest: [lean, yaw, 0], R: [hand[0] * c + hand[2] * s, hand[1], -hand[0] * s + hand[2] * c], tipR: [0, Math.sin(u), Math.cos(u)], edgeR: [0, Math.cos(u), -Math.sin(u)], grip: 1, hip: [0, -0.8, 0], hipRot: [0, yaw * 0.32, 0], footR: [-1.5, 0, -3], footL: [1.5, 0, 3] };
}
export const carryPose = ([R, tipR, edgeR, free]: Carry): PoseSpec => ({ chest: [2, 0, 0], R, tipR, edgeR, grip: free ? 0 : 1, L: [0.68, -0.7, 0.32], hip: [0, -0.5, 0], footR: [-1.2, 0, -1.5], footL: [1.2, 0, 1.5] });
/** Hidden: the gun upright against the chest. */
export function coverPose(g: GunPose): PoseSpec { const [hand, yaw] = g.ready; return { ...holdPose([[hand[0] * 0.6, hand[1] + 0.02, hand[2] * 0.82], yaw * 0.6, 58]), grip: 1 }; }
export const PRONE_TILT = 86;
/** Seen from the ground (left, up, ahead) → frame of a body that lies face down. */
const lying = ([x, up, ahead]: V3): V3 => { const s = Math.sin(PRONE_TILT * D2R), c = Math.cos(PRONE_TILT * D2R); return [x, up * c + ahead * s, -up * s + ahead * c]; };
export function pronePose(gun: GunPose | null): PoseSpec {
  const [hand, chest] = gun?.prone ?? [[-0.7, -0.35, 0.75], 24];
  return { hip: [0, 0, 0], hipRot: [0, 0, 0], chest: [-chest, 0, 0], head: [-74, 0, 0], tiltX: PRONE_TILT, lift: 4.5, R: lying(hand), tipR: lying([0, 0, 1]), edgeR: lying([0, 1, 0]), L: lying([0.7, -0.35, 0.75]), grip: gun ? 1 : 0, footR: [-2.4, 0.2, -1], footL: [2.4, 0.2, -1], cape: 3 };
}
/** What enemies do: `shoot` is an attack for them. */
export const gunShoot = (g: GunPose): MotionKey[] => { const aim = { ...holdPose(g.aim), hip: [0, -1.6, -0.6] as V3 }; return [{ at: -0.35, ...aim, hold: true }, { at: 0, ...aim, hold: true }, { at: 1.2, ...aim, hold: true }]; };
