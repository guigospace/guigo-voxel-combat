/**
 * A pose as a flat list of numbers, and keyframes over it. Everything is written in the frame of a character that looks
 * at +Z (X is its left), so motions read like stage directions; the solver (`humanoid.ts`) turns it into bones.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';

/** Where each value lives. Lengths of the body in voxels, hands in arm lengths from the middle of the shoulders, angles in degrees. */
export const CH = { hip: 0, hipRot: 3, chest: 6, head: 9, handR: 12, turnR: 15, handL: 19, turnL: 22, footR: 26, footL: 29, grip: 32, draw: 33, cape: 34, elbowR: 35, elbowL: 36, spin: 37, tiltX: 38, tiltZ: 39, lift: 40, toeR: 41, toeL: 42 } as const;
export const CHANNELS = 43;
export type Pose = Float64Array;
export type V3 = readonly [number, number, number];
/** Channels that hold the two orientations: blended as rotations. */
const TURNS = [CH.turnR, CH.turnL];
const isTurn = new Uint8Array(CHANNELS); for (const t of TURNS) for (let i = 0; i < 4; i++) isTurn[t + i] = 1;
const isAngle = new Uint8Array(CHANNELS); for (const [c, n] of [[CH.hipRot, 3], [CH.chest, 3], [CH.head, 3], [CH.spin, 1], [CH.tiltX, 2]] as const) for (let i = 0; i < n; i++) isAngle[c + i] = 1;

export interface PoseSpec {
  hip?: V3; hipRot?: V3; chest?: V3; head?: V3;
  /** Hand position; direction of the tip of what it holds; direction of its edge (face, in shields). */
  R?: V3; tipR?: V3; edgeR?: V3; L?: V3; tipL?: V3; edgeL?: V3;
  /** Feet, in voxels from where they stand. */
  footR?: V3; footL?: V3;
  /** Second hand on the weapon, 0 to 1. */
  grip?: number;
  draw?: number; cape?: number; elbowR?: number; elbowL?: number;
  /** Turn of the whole body; the rest are falls. */
  spin?: number; tiltX?: number; tiltZ?: number; lift?: number; toeR?: number; toeL?: number;
}
const FIELDS: readonly (readonly [keyof PoseSpec, number])[] = [
  ['hip', CH.hip], ['hipRot', CH.hipRot], ['chest', CH.chest], ['head', CH.head], ['R', CH.handR], ['L', CH.handL], ['footR', CH.footR], ['footL', CH.footL],
  ['grip', CH.grip], ['draw', CH.draw], ['cape', CH.cape], ['elbowR', CH.elbowR], ['elbowL', CH.elbowL], ['spin', CH.spin], ['tiltX', CH.tiltX], ['tiltZ', CH.tiltZ], ['lift', CH.lift], ['toeR', CH.toeR], ['toeL', CH.toeL],
];
const m4 = new Matrix4(), vx = new Vector3(), vy = new Vector3(), vz = new Vector3(), qa = new Quaternion(), qb = new Quaternion(), ONE = new Quaternion();
/** Rotation whose +Y is `tip` and whose +Z is as close as possible to `edge`. */
export function lookTurn(tip: V3, edge: V3, out: Quaternion): Quaternion {
  vy.set(...tip).normalize(); vz.set(...edge).addScaledVector(vy, -(vy.x * edge[0] + vy.y * edge[1] + vy.z * edge[2]));
  if (vz.lengthSq() < 1e-6) vz.set(0, -vy.z, vy.y);
  vz.normalize(); vx.crossVectors(vy, vz);
  return out.setFromRotationMatrix(m4.makeBasis(vx, vy, vz));
}
/** Writes the fields of `spec` over `base`. */
export function toPose(spec: PoseSpec, base?: Pose): Pose {
  const p = base ? Float64Array.from(base) : new Float64Array(CHANNELS);
  if (!base) { p[CH.turnR + 3] = 1; p[CH.turnL + 3] = 1; }
  for (const [name, at] of FIELDS) { const v = spec[name]; if (v === undefined) continue; if (typeof v === 'number') p[at] = v; else for (let i = 0; i < 3; i++) p[at + i] = v[i]!; }
  if (spec.tipR) lookTurn(spec.tipR, spec.edgeR ?? [0, -1, 0], qa).toArray(p as unknown as number[], CH.turnR);
  if (spec.tipL) lookTurn(spec.tipL, spec.edgeL ?? [0, -1, 0], qa).toArray(p as unknown as number[], CH.turnL);
  return p;
}

/** `at`: -1 start, -0.35 fully wound, 0 contact, 1 end of the follow-through, 2 back to the stance. */
export interface MotionKey extends PoseSpec { at: number; /** Comes to rest here instead of passing through. */ hold?: boolean }
export interface Motion { times: number[]; poses: Pose[]; tangents: Pose[] }

export function compileMotion(keys: readonly MotionKey[], stance: Pose): Motion {
  const all = [...keys]; if (all[0]!.at > -1) all.unshift({ at: -1, hold: true }); if (all[all.length - 1]!.at < 2) all.push({ at: 2, hold: true });
  let last = stance;
  const times = all.map((k) => k.at), poses = all.map((k, i) => { const p = i === 0 || k.at >= 2 ? toPose(k, stance) : toPose(k, last); if (i > 0) align(p, last); last = p; return p; });
  // the end of a full turn is the stance again
  const spin = poses[poses.length - 2]?.[CH.spin] ?? 0; poses[poses.length - 1]![CH.spin] = spin;
  const tangents = poses.map((p, i) => {
    const t = new Float64Array(CHANNELS); if (i === 0 || i === poses.length - 1 || all[i]!.hold) return t;
    const a = poses[i - 1]!, b = poses[i + 1]!, da = times[i]! - times[i - 1]!, db = times[i + 1]! - times[i]!;
    for (let c = 0; c < CHANNELS; c++) {
      const sa = (p[c]! - a[c]!) / da, sb = (b[c]! - p[c]!) / db, m = (sa * db + sb * da) / (da + db);
      // passes through smoothly, without wandering far beyond the keys
      t[c] = sa * sb <= 0 ? m * 0.25 : Math.sign(m) * Math.min(Math.abs(m), 2.6 * Math.min(Math.abs(sa), Math.abs(sb)));
    }
    return t;
  });
  return { times, poses, tangents };
}
/** Picks the sign of the rotations of `p` closest to `to`. */
function align(p: Pose, to: Pose): void { for (const t of TURNS) { let d = 0; for (let i = 0; i < 4; i++) d += p[t + i]! * to[t + i]!; if (d < 0) for (let i = 0; i < 4; i++) p[t + i]! *= -1; } }
function normalize(p: Pose): void { for (const t of TURNS) { const l = Math.hypot(p[t]!, p[t + 1]!, p[t + 2]!, p[t + 3]!) || 1; for (let i = 0; i < 4; i++) p[t + i]! /= l; } }

export function sampleMotion(m: Motion, at: number, out: Pose): Pose {
  const { times, poses, tangents } = m, n = times.length; let i = 0; while (i < n - 2 && at > times[i + 1]!) i++;
  const h = times[i + 1]! - times[i]!, u = Math.min(1, Math.max(0, (at - times[i]!) / h)), u2 = u * u, u3 = u2 * u, a = poses[i]!, b = poses[i + 1]!, ta = tangents[i]!, tb = tangents[i + 1]!;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = (u3 - 2 * u2 + u) * h, h01 = 3 * u2 - 2 * u3, h11 = (u3 - u2) * h;
  for (let c = 0; c < CHANNELS; c++) out[c] = h00 * a[c]! + h10 * ta[c]! + h01 * b[c]! + h11 * tb[c]!;
  normalize(out); return out;
}
export function mixPose(a: Pose, b: Pose, k: number, out: Pose, from = 0, to = CHANNELS): Pose {
  for (let c = from; c < to; c++) if (!isTurn[c]) out[c] = a[c]! + (b[c]! - a[c]!) * k;
  for (const t of TURNS) if (t >= from && t < to) { qa.set(a[t]!, a[t + 1]!, a[t + 2]!, a[t + 3]!); qb.set(b[t]!, b[t + 1]!, b[t + 2]!, b[t + 3]!); qa.slerp(qb, k); out[t] = qa.x; out[t + 1] = qa.y; out[t + 2] = qa.z; out[t + 3] = qa.w; }
  return out;
}

/** Hides changes of animation: remembers how far the old pose was from the new one and lets the difference fade. */
export class Inertia {
  private readonly offset = new Float64Array(CHANNELS); private left = 0; private total = 1;
  /** `shown` is what was on screen; `target` is the first pose of what comes. */
  start(shown: Pose, target: Pose, seconds: number): void {
    for (let c = 0; c < CHANNELS; c++) { let d = shown[c]! - target[c]!; if (isAngle[c]) d -= 360 * Math.round(d / 360); this.offset[c] = d; }
    for (const t of TURNS) {
      qa.set(shown[t]!, shown[t + 1]!, shown[t + 2]!, shown[t + 3]!); qb.set(target[t]!, target[t + 1]!, target[t + 2]!, target[t + 3]!).invert(); qa.multiply(qb); if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w);
      this.offset[t] = qa.x; this.offset[t + 1] = qa.y; this.offset[t + 2] = qa.z; this.offset[t + 3] = qa.w;
    }
    this.left = this.total = seconds;
  }
  apply(p: Pose, dt: number): void {
    if (this.left <= 0) return;
    this.left = Math.max(0, this.left - dt); const u = this.left / this.total, k = u * u * (3 - 2 * u);
    for (let c = 0; c < CHANNELS; c++) if (!isTurn[c]) p[c]! += this.offset[c]! * k;
    for (const t of TURNS) { qa.set(this.offset[t]!, this.offset[t + 1]!, this.offset[t + 2]!, this.offset[t + 3]!); qb.copy(ONE).slerp(qa, k); qa.set(p[t]!, p[t + 1]!, p[t + 2]!, p[t + 3]!).premultiply(qb); p[t] = qa.x; p[t + 1] = qa.y; p[t + 2] = qa.z; p[t + 3] = qa.w; }
  }
}
