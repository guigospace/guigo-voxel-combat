/** Turns a pose into the bones of guigo-voxel-character-creator: two-bone arms and legs that reach where the pose asks, whatever the size of the body. */
import { Euler, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three';
import { limitLegQuaternion, skirtInfo, type SkirtInfo } from 'guigo-voxel-character-creator';
import { CH, type Pose } from './pose.js';

export const VOXEL = 0.025;
const D2R = Math.PI / 180;
interface Arm { upper: Object3D; fore: Object3D; wrist: Object3D | null; shoulder: Vector3; elbow: Vector3; fist: Vector3; l1: number; l2: number; length: number; mount: Quaternion; side: number; ease: Vector3; toEase: Quaternion }
interface Leg { thigh: Object3D; shin: Object3D; root: Vector3; knee: Vector3; l1: number; l2: number; a1: number; a2: number; heel: number; toe: number; drop: number; side: number }
/** Where the second hand holds, in voxels of the weapon. */
export interface SecondHand { point: Vector3; bow: boolean }

const euler = new Euler(0, 0, 0, 'YXZ'), qHip = new Quaternion(), qChest = new Quaternion(), qUp = new Quaternion(), qFore = new Quaternion(), qWeapon = new Quaternion(), q = new Quaternion(), qi = new Quaternion();
const centre = new Vector3(), pR = new Vector3(), pL = new Vector3(), sR = new Vector3(), sL = new Vector3(), v = new Vector3(), w = new Vector3(), n = new Vector3(), pole = new Vector3(), side = new Vector3(), mid = new Vector3(), m4 = new Matrix4(), foot = new Vector3();
const DOWN = new Vector3(0, -1, 0), X = new Vector3(), Y = new Vector3(), Z = new Vector3();

/** Legs around a back, as `ridingPosture` of the character package gives them. */
export interface RidingSeat { lift: number; hips: Quaternion; legs: Record<'D' | 'E', { thigh: Quaternion; bend: number }>; lap: { rotation: Quaternion; scale: number[] } | null }

export class Skeleton {
  readonly hip: Object3D; readonly chest: Object3D; readonly head: Object3D;
  readonly right: Arm; readonly left: Arm; private readonly legs: [Leg, Leg];
  private readonly cape: Object3D | undefined; private readonly skirt: Object3D | undefined; private readonly tail: Object3D | undefined; private readonly wings: (Object3D | undefined)[];
  private readonly stringTop: Object3D | undefined; private readonly stringBottom: Object3D | undefined; readonly arrow: Object3D | undefined; private readonly nock = new Vector3();
  readonly hipHeight: number;
  /** Arm length of the body relative to its shoulders: short arms need the hands closer to the middle. */
  readonly armUnit: number;
  second: SecondHand | null = null;
  /** Sitting on something: how the legs go around it, and how much of it, 0 to 1. */
  sit: RidingSeat | null = null; sitK = 0;
  /** 0 upright, 1 lying face down: where the elbows go. */
  prone = 0;

  /** Walking or running upright, 0 to 1: the skirt hangs still and only the legs move. */
  stepping = 0;
  /** How far the legs swing inside the skirt, degrees; null when nothing holds them. */
  readonly limits: SkirtInfo['limits'] = null; private readonly bell: SkirtInfo | null = null;
  /** Length of a leg, voxels. */
  get legLength(): number { return this.legs[0].l1 + this.legs[0].l2; }

  constructor(readonly root: Object3D) {
    const get = (name: string): Object3D | undefined => root.getObjectByName(name), need = (name: string): Object3D => { const o = get(name); if (!o) throw new Error(`The body has no bone "${name}"`); return o; };
    this.hip = need('Quadril'); this.chest = need('Tronco'); this.head = need('Cabeca'); this.hipHeight = this.hip.position.y / VOXEL;
    const arm = (L: 'D' | 'E'): Arm => {
      const upper = need('Braco' + L), fore = need('Antebraco' + L), wrist = get('Arma' + L) ?? null, h = (fore.userData['hand'] as number[] | undefined) ?? [0, -0.17, 0];
      const ease = new Vector3(L === 'D' ? -0.5 : 0.5, -0.55, 0.65).normalize(), elbow = fore.position.clone().divideScalar(VOXEL), fist = new Vector3(h[0]! / VOXEL + 0.5, h[1]! / VOXEL + 0.5, h[2]! / VOXEL + 0.5), mesh = wrist?.children.find((o) => (o as Mesh).isMesh);
      return { upper, fore, wrist, shoulder: upper.position.clone().divideScalar(VOXEL), elbow, fist, l1: elbow.length(), l2: fist.length(), length: elbow.length() + fist.length(), mount: mesh ? mesh.quaternion.clone().invert() : new Quaternion(), side: L === 'D' ? -1 : 1, ease, toEase: new Quaternion().setFromUnitVectors(DOWN, ease) };
    };
    this.right = arm('D'); this.left = arm('E'); this.armUnit = (this.right.length + this.left.length) / 2;
    const leg = (L: 'D' | 'E'): Leg => {
      const thigh = need('Perna' + L), shin = need('Canela' + L), k = shin.position.clone().divideScalar(VOXEL), below = this.hipHeight + k.y; let heel = -2.5, toe = 3;
      for (const o of shin.children) if ((o as Mesh).isMesh) { const g = (o as Mesh).geometry; g.computeBoundingBox(); heel = Math.min(heel, g.boundingBox!.min.z / VOXEL + k.z); toe = Math.max(toe, g.boundingBox!.max.z / VOXEL + k.z); }
      return { thigh, shin, root: thigh.position.clone().divideScalar(VOXEL), knee: k, l1: Math.hypot(k.y, k.z), l2: Math.hypot(below, k.z), a1: Math.atan2(k.z, -k.y), a2: Math.atan2(k.z, below), heel, toe, drop: below, side: L === 'D' ? -1 : 1 };
    };
    this.legs = [leg('D'), leg('E')];
    this.cape = get('Capa'); this.skirt = get('Saia'); if (this.skirt) { this.bell = skirtInfo(root) as SkirtInfo | null; this.limits = this.bell?.limits ?? null; } this.tail = get('Rabo'); this.wings = [get('AsaD'), get('AsaE')];
    this.stringTop = get('CordaSup'); this.stringBottom = get('CordaInf'); this.arrow = get('Flecha'); if (this.arrow) this.nock.copy(this.arrow.position);
  }

  /** `time` only moves tails and wings. */
  apply(p: Pose, time: number): void {
    const { hip, chest, head } = this;
    qHip.setFromEuler(euler.set(p[CH.hipRot]! * D2R, p[CH.hipRot + 1]! * D2R, p[CH.hipRot + 2]! * D2R)); const seat = this.sitK > 0 ? this.sit : null; if (seat) qHip.multiply(qi.identity().slerp(seat.hips, this.sitK)); qChest.setFromEuler(euler.set(p[CH.chest]! * D2R, p[CH.chest + 1]! * D2R, p[CH.chest + 2]! * D2R));
    v.set(p[CH.hip]!, this.hipHeight + p[CH.hip + 1]!, p[CH.hip + 2]!); hip.position.copy(v).multiplyScalar(VOXEL); hip.quaternion.copy(qHip);
    qi.copy(qHip).invert(); chest.quaternion.multiplyQuaternions(qi, qChest);
    head.quaternion.setFromEuler(euler.set(p[CH.head]! * D2R, p[CH.head + 1]! * D2R, p[CH.head + 2]! * D2R)).premultiply(qi.copy(qChest).invert());
    // arms, from the hips: the frame of the pose
    sR.copy(this.right.shoulder).applyQuaternion(qChest); sL.copy(this.left.shoulder).applyQuaternion(qChest); centre.addVectors(sR, sL).multiplyScalar(0.5);
    pR.set(p[CH.handR]!, p[CH.handR + 1]!, p[CH.handR + 2]!).multiplyScalar(this.armUnit).add(centre); pL.set(p[CH.handL]!, p[CH.handL + 1]!, p[CH.handL + 2]!).multiplyScalar(this.armUnit).add(centre);
    w.set(0, 18, 0).applyQuaternion(qChest); this.around(pR, w); this.around(pL, w);
    const grip = this.second ? p[CH.grip]! : 0;
    if (this.second && !this.second.bow) {
      // the weapon goes where both hands can hold it
      qWeapon.set(p[CH.turnR]!, p[CH.turnR + 1]!, p[CH.turnR + 2]!, p[CH.turnR + 3]!); w.copy(this.second.point).applyQuaternion(qWeapon);
      for (let i = 0; i < 4 && grip > 0; i++) { this.reach(pR, sR, this.right); v.addVectors(pR, w); mid.copy(v); this.reach(v, sL, this.left); pR.addScaledVector(v.sub(mid), grip); }
      v.addVectors(pR, w); pL.lerp(v, grip);
    }
    if (this.second?.bow) this.bow(p, grip);
    this.arm(this.left, pL, sL, p, CH.turnL, p[CH.elbowL]!, this.second && !this.second.bow ? grip : 0);
    this.arm(this.right, pR, sR, p, CH.turnR, p[CH.elbowR]!, this.second?.bow ? grip : 0);
    this.leg(this.legs[0], p, CH.footR, p[CH.toeR]!); this.leg(this.legs[1], p, CH.footL, p[CH.toeL]!);
    if (seat) for (const l of this.legs) { const w = seat.legs[l.side < 0 ? 'D' : 'E']; l.thigh.quaternion.slerp(w.thigh, this.sitK); l.shin.rotation.x += (w.bend * D2R - l.shin.rotation.x) * this.sitK; }
    if (this.skirt && seat?.lap) { this.skirt.quaternion.slerp(seat.lap.rotation, this.sitK); this.skirt.scale.set(1, 1, 1).lerp(v.fromArray(seat.lap.scale), this.sitK); }
    else if (this.skirt) this.drape(p);
    if (this.cape) this.cape.rotation.set(Math.max(2, p[CH.cape]!) * D2R, 0, -p[CH.chest + 1]! * 0.15 * D2R);
    if (this.tail) this.tail.rotation.set((8 * Math.sin(time * 2.1) + 5) * D2R, (16 * Math.sin(time * 1.7) - p[CH.chest + 1]! * 0.4) * D2R, 0);
    if (this.wings[0] && this.wings[1]) { const a = (12 + Math.sin(time * 9) * 18) * D2R; this.wings[0].rotation.y = -a; this.wings[1].rotation.y = a; }
  }

  /** The skirt keeps its shape and the legs stay inside it, as in the clips of the character package; it only turns when both thighs go the same way. */
  private drape(p: Pose): void {
    const skirt = this.skirt!, lim = this.limits, bell = this.bell; if (!lim || !bell) return;
    const [r, l] = this.legs, a = -r.thigh.rotation.x, b = -l.thigh.rotation.x, lap = (a > 0 && b > 0 ? Math.min(a, b) : a < 0 && b < 0 ? Math.max(a, b) : 0) * (1 - 0.85 * this.stepping), folded = Math.min(1, Math.abs(lap) / 0.8);
    skirt.rotation.set(-lap, 0, 0); let lift = 0, open = 0, apart = 0;
    for (const leg of this.legs) {
      const { thigh, shin } = leg; qi.copy(skirt.quaternion).invert(); q.multiplyQuaternions(qi, thigh.quaternion); limitLegQuaternion(q, leg.side, lim); thigh.quaternion.multiplyQuaternions(skirt.quaternion, q);
      v.set(0, -1, 0).applyQuaternion(q); const ahead = Math.atan2(v.z, -v.y); open = Math.max(open, leg.side * v.x); apart = Math.max(apart, Math.abs(ahead));
      // what the skirt covers of the shin does not go out behind it
      const hem = bell.len - 1, under = hem - leg.l1; if (under > 0.5) { const most = Math.max(0, ahead + Math.atan((leg.l1 * Math.sin(ahead) + hem * Math.tan(Math.min(80, lim.back) * D2R)) / under)); if (shin.rotation.x > most) shin.rotation.x = most + (shin.rotation.x - most) * folded; }
      // a leg that could not bend as asked holds the body higher
      let low = Infinity; for (const z of [leg.heel, leg.toe]) { w.set(0, -leg.drop, z - leg.knee.z).applyQuaternion(shin.quaternion).add(leg.knee).applyQuaternion(thigh.quaternion).add(leg.root).applyQuaternion(this.hip.quaternion); low = Math.min(low, w.y); }
      lift = Math.max(lift, -(low + this.hip.position.y / VOXEL));
    }
    if (lift > 0) this.hip.position.y += lift * VOXEL;
    const [, , x1, , z1] = bell.rows[0] as number[], fit = (want: number, have: number, least: number): number => 1 + (Math.min(1, Math.max(least, want / have)) - 1) * folded, reach = Math.min(r.l1, bell.len);
    skirt.scale.set(fit(Math.abs(r.root.x) + 5 + reach * open, x1!, 0.75), fit(r.l1 + 1, bell.len, 0.3), fit(4.5 + reach * Math.sin(apart), z1!, 0.6));
  }

  /** Hands that go from one side to the other pass in front of the head, not through it. */
  private around(p: Vector3, neck: Vector3): void {
    const y = p.y - neck.y, x = (p.x - neck.x) / 13, inside = 1 - x * x; if (inside <= 0) return;
    const k = Math.min(1, Math.max(0, (y + 9) / 5)) * Math.min(1, Math.max(0, (20 - y) / 5)), front = neck.z + 11 * Math.sqrt(inside); if (p.z < front) p.z += (front - p.z) * k;
  }
  private reach(p: Vector3, shoulder: Vector3, a: Arm): void { side.subVectors(p, shoulder); const l = side.length(), max = a.length * 0.985; if (l > max) p.copy(shoulder).addScaledVector(side, max / l); }

  /** String, arrow and the hand that pulls. The bow is in the left hand; its string is at -Z and the arrow flies to +Z. */
  private bow(p: Pose, grip: number): void {
    this.reach(pL, sL, this.left); qWeapon.set(p[CH.turnL]!, p[CH.turnL + 1]!, p[CH.turnL + 2]!, p[CH.turnL + 3]!);
    const draw = Math.max(0, p[CH.draw]!) * this.armUnit * 0.72, top = this.stringTop, bottom = this.stringBottom, y = this.nock.y / VOXEL, z = this.second!.point.z;
    w.set(0, y, z - draw).applyQuaternion(qWeapon).add(pL); pR.lerp(w, grip);
    if (top && bottom) {
      const bend = (o: Object3D, dir: number): void => { const h = Math.abs(o.position.y / VOXEL - y); o.rotation.x = dir * Math.atan2(draw, h); o.scale.y = Math.hypot(draw, h) / Math.abs(o.position.y / VOXEL); };
      bend(top, 1); bend(bottom, -1);
    }
    if (this.arrow) { this.arrow.visible = grip > 0.5 && draw > 0.5; this.arrow.position.set(this.nock.x, this.nock.y, this.nock.z - draw * VOXEL); }
  }

  private arm(a: Arm, target: Vector3, shoulder: Vector3, p: Pose, turn: number, elbowOut: number, follow: number): void {
    this.reach(target, shoulder, a); v.subVectors(target, shoulder); const d = Math.min(Math.max(v.length(), Math.abs(a.l1 - a.l2) + 0.8), a.length * 0.99); v.normalize();
    // the elbow points down, out and a little back
    pole.set(a.side * (0.55 + elbowOut), -1 + 0.8 * this.prone, -0.45 + 1.6 * this.prone); pole.addScaledVector(v, -pole.dot(v)); if (pole.lengthSq() < 1e-4) pole.set(a.side, 0, 0).addScaledVector(v, -a.side * v.x); pole.normalize();
    const cos = Math.min(1, Math.max(-1, (a.l1 * a.l1 + d * d - a.l2 * a.l2) / (2 * a.l1 * d))), sin = Math.sqrt(1 - cos * cos);
    mid.copy(shoulder).addScaledVector(v, cos * a.l1).addScaledVector(pole, sin * a.l1);
    // upper arm: turns through a comfortable direction (ahead, down and out), so the only place where it could flip is behind the back
    qi.copy(qChest).invert(); n.subVectors(mid, shoulder).applyQuaternion(qi).normalize(); a.upper.quaternion.setFromUnitVectors(a.ease, n).multiply(a.toEase); qUp.multiplyQuaternions(qChest, a.upper.quaternion);
    // forearm: rolls so the grip needs the least from the wrist
    qWeapon.set(p[turn]!, p[turn + 1]!, p[turn + 2]!, p[turn + 3]!); Y.subVectors(mid, target).normalize();
    if (follow > 0.5 && this.second) { qWeapon.set(...(this.second.bow ? turnOf(p, CH.turnL) : turnOf(p, CH.turnR))); Z.set(0, 1, 0).applyQuaternion(qWeapon); this.thumb(); }
    else if (a.wrist) Z.set(0, 0, 1).applyQuaternion(q.multiplyQuaternions(qWeapon, a.mount)); else { Z.set(-a.side * 0.35, 0.2, 1).normalize(); this.thumb(); }
    Z.x -= a.side * 0.12; Z.y += 0.2; Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); qFore.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
    // the fist is not exactly at the end of the axis of the box
    w.copy(a.fist).applyQuaternion(qFore); w.normalize(); side.subVectors(target, mid).normalize(); qFore.premultiply(q.setFromUnitVectors(w, side));
    a.fore.quaternion.multiplyQuaternions(qi.copy(qUp).invert(), qFore);
    if (a.wrist) { if (follow > 0.5) a.wrist.quaternion.identity(); else a.wrist.quaternion.multiplyQuaternions(qi.copy(qFore).invert(), qWeapon).multiply(a.mount); }
  }

  /** What is almost in line with the forearm (Y) says nothing about its roll: then the thumb (Z) goes up, instead of twisting the arm. */
  private thumb(): void { const k = Math.min(1, Math.max(0, (Math.abs(Z.dot(Y)) - 0.55) / 0.3)); if (k > 0) Z.lerp(w.set(0, 1, 0.3), k * k * (3 - 2 * k)); }
  private leg(l: Leg, p: Pose, at: number, toe: number): void {
    // where the sole should be, seen from the joint of the thigh, in the frame of the hips
    foot.set(l.root.x + p[at]! - p[CH.hip]!, p[at + 1]! - this.hipHeight - p[CH.hip + 1]!, p[at + 2]! - p[CH.hip + 2]!);
    qi.copy(qHip).invert(); foot.applyQuaternion(qi).sub(l.root);
    let raise = 0;
    for (let i = 0; i < 2; i++) {
      const x = foot.x, y = foot.y + raise, z = foot.z, down = Math.hypot(x, y), d = Math.min(Math.hypot(down, z), l.l1 + l.l2 - 0.02), to = Math.atan2(z, down);
      const A = Math.acos(clamp1((l.l1 * l.l1 + d * d - l.l2 * l.l2) / (2 * l.l1 * d))), K = Math.PI - Math.acos(clamp1((l.l1 * l.l1 + l.l2 * l.l2 - d * d) / (2 * l.l1 * l.l2)));
      const swing = -(to + A - l.a1), bend = Math.max(0, K - l.a1 - l.a2), open = Math.atan2(x, -y);
      l.thigh.rotation.set(swing, toe * D2R, open, 'ZXY'); l.shin.rotation.set(bend, 0, 0);
      // a tilted sole digs in with its heel or its toe
      const tilt = Math.sin(swing + bend); raise = tilt > 0 ? tilt * l.toe : tilt * l.heel;
    }
  }
}
const clamp1 = (x: number): number => Math.min(1, Math.max(-1, x));
const T: [number, number, number, number] = [0, 0, 0, 1];
const turnOf = (p: Pose, at: number): [number, number, number, number] => { T[0] = p[at]!; T[1] = p[at + 1]!; T[2] = p[at + 2]!; T[3] = p[at + 3]!; return T; };
