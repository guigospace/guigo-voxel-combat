/**
 * Moves the horse without clips: each hoof is put on the ground and stays there while the body passes over it, the legs
 * bend to reach it, and back, neck and tail follow. Gaits blend into each other because they are the same movement with
 * other numbers (`../../core/gait.ts`).
 */
import { BoxGeometry, Color, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { angleDelta, clamp, dutyOf, gaitMix, legPhase, paceOf, RIDE_RULES, strideOf, type Combatant } from '../../core/index.js';
import { HORSE, HORSE_LEGS } from '../horse/rig.js';

const VOXEL = 0.025, D2R = Math.PI / 180, TAU = Math.PI * 2;
const smooth = (x: number): number => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Follows a value like something heavy on a spring. */
class Spring { x = 0; v = 0; constructor(private readonly k: number, private readonly d: number) {} to(goal: number, dt: number): number { const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.k * (goal - this.x) - this.d * this.v) * h; this.x += this.v * h; } return this.x; } }
interface Leg { thigh: Object3D; shin: Object3D; hoof: Object3D; hind: boolean; side: number }

/** What somebody riding needs from whatever is underneath. */
export interface Steed {
  /** Middle of the saddle, in the world. */
  saddle(out: Vector3): Vector3;
  /** Half the width of the back, metres, and how much it leans back (negative) or forward, radians. */
  readonly width: number; readonly pitch: number;
  /** The hand that holds the reins, in the world; null leaves them on the saddle. */
  reins?(hand: Vector3 | null): void;
}

export class HorseBody implements Steed {
  readonly width: number; pitch = 0;
  private readonly body: Object3D; private readonly neck: Object3D[]; private readonly head: Object3D; private readonly jaw: Object3D; private readonly ears: Object3D[]; private readonly tail: Object3D[]; private readonly legs: Leg[];
  private phase = 0; private go = 0; private time = Math.random() * 9; private air = 0; private rear = 0; private dead = 0; private duck = 0; private slope = 0; private readonly was = { x: 0, y: 0, z: 0 }; private lastYaw: number; private lastHealth: number; private grounded = true; private fall = 0;
  private readonly bank = new Spring(60, 13); private readonly bend = new Spring(70, 14); private readonly sink = new Spring(190, 17); private readonly jolt = new Spring(170, 15); private readonly swing = new Spring(34, 5); private readonly up = new Spring(26, 7); private readonly nod = new Spring(80, 12);
  private readonly straps: Mesh<BoxGeometry, MeshStandardMaterial>[] = [];

  constructor(private readonly c: Combatant, private readonly root: Object3D, private readonly scale: number) {
    const get = (n: string): Object3D => { const o = root.getObjectByName(n); if (!o) throw new Error(`The horse has no bone "${n}"`); return o; };
    this.body = get('Corpo'); this.neck = [1, 2, 3].map((i) => get('Pescoco' + i)); this.head = get('Cabeca'); this.jaw = get('Mandibula'); this.ears = [get('OrelhaD'), get('OrelhaE')]; this.tail = [1, 2, 3, 4, 5].map((i) => get('Cauda' + i));
    this.legs = HORSE_LEGS.map(({ id, side, hind }) => ({ thigh: get('Pata' + id), shin: get('Canela' + id), hoof: get('Casco' + id), hind, side }));
    this.width = 9 * VOXEL * scale; this.lastYaw = c.yaw; this.lastHealth = c.health; this.phase = c.ride?.clock.phase ?? 0;
    for (let i = 0; i < 2; i++) { const m = new Mesh(new BoxGeometry(0.4 * VOXEL, 0.8 * VOXEL, 1), new MeshStandardMaterial({ color: new Color(0x3a2416), roughness: 1 })); m.castShadow = true; root.add(m); this.straps.push(m); }
  }
  prepare(): void { /* nothing to build */ }

  update(dt: number): void {
    const c = this.c, r = c.ride, frozen = c.freeze > 0, h = frozen ? 0 : dt; this.time += h;
    const speed = r?.speed ?? Math.hypot(c.velocity.x, c.velocity.z), gait = r?.clock.gait ?? 0, rate = r?.clock.rate ?? 0, pace = r ? paceOf(c) : 0, ease = (k: number): number => 1 - Math.exp(-dt * k);
    // its own clock runs evenly and is pulled towards the one of the rules
    if (r) { let off = r.clock.phase - this.phase; off -= Math.round(off); this.phase += rate * h + off * (h ? ease(10) : 0); this.phase -= Math.floor(this.phase); }
    const turn = angleDelta(this.lastYaw, c.yaw) / Math.max(dt, 1e-3); this.lastYaw = c.yaw;
    this.go += ((rate > 0.02 ? 1 : 0) - this.go) * ease(rate > 0.02 ? 9 : 5);
    this.air += ((c.grounded ? 0 : 1) - this.air) * ease(c.grounded ? 20 : 12); this.rear += ((r && r.rearing > 0 && c.alive ? smooth(Math.min(1, (r.rearing / RIDE_RULES.rear) * 2.4)) : 0) - this.rear) * ease(9); this.dead += ((c.alive ? 0 : 1) - this.dead) * ease(c.alive ? 9 : 4.5);
    if (c.grounded && !this.grounded) this.sink.v -= Math.min(70, this.fall * 9); this.grounded = c.grounded; this.fall = Math.max(0, -c.velocity.y);
    if (c.health < this.lastHealth - 0.5) { this.jolt.v += 26; this.sink.v -= 14; } this.lastHealth = c.health;
    // the ground under it: how much it climbed for what it walked
    const { seen } = c, { was } = this, ran = (seen.x - was.x) * Math.sin(c.seenYaw) + (seen.z - was.z) * Math.cos(c.seenYaw), rose = seen.y - was.y; if (c.grounded && Math.abs(ran) > 0.004 && Math.abs(ran) < 1) this.slope += (clamp(Math.atan2(rose * Math.sign(ran), Math.abs(ran)), -0.45, 0.45) - this.slope) * (1 - Math.exp(-Math.abs(ran) * 1.1)); else if (!c.grounded) this.slope *= 1 - ease(3); was.x = seen.x; was.y = seen.y; was.z = seen.z;
    const rider = c.rider, ahead = rider && (rider.weapon?.ranged || rider.gun) && (rider.aiming || rider.attack || (rider.gun?.hot ?? 0) > 0) ? clamp((1.2 - Math.abs(angleDelta(c.yaw, rider.yaw))) / 0.5, 0, 1) : 0; this.duck += (ahead - this.duck) * ease(9);

    // ---- the back
    const { phase, go } = this, wave = (n: number, at: number): number => Math.cos(TAU * n * (phase - at)), duty = dutyOf(gait), trotting = 1 - Math.min(1, Math.abs(gait - 1)), gallop = clamp(gait - 1, 0, 1), walking = clamp(1 - gait, 0, 1), sink = this.sink.to(0, h), jolt = this.jolt.to(0, h), bank = this.bank.to(clamp(-turn, -2.6, 2.6) * Math.min(1, speed / 4) * 3.4 + (c.rider?.state === 'dodge' ? (r?.hop ?? 0) * -8 : 0), h);
    const breath = Math.sin(this.time * 1.5), lift = go * (-0.45 * walking * wave(2, 0.3) + trotting * (-0.6 - 1.7 * wave(2, duty / 2)) + gallop * (-1.6 + 2.6 * wave(1, 0.9))) + sink * 0.32 + 0.12 * breath * (1 - go);
    const climb = clamp(c.velocity.y * 4, -17, 20) * this.air, rock = go * gallop * -5 * wave(1, 0.04) + go * walking * 0.5 * wave(2, 0.1) - climb - jolt * 0.5, rear = this.rear * 40;
    const pitch = (rock - rear) * D2R, sin = Math.sin(pitch), cos = Math.cos(pitch), y = HORSE.body + lift + 11 * this.rear, z = -7 * this.rear; this.pitch = pitch - this.slope;
    this.body.position.set(0, y * VOXEL, z * VOXEL); this.body.rotation.set(pitch, go * walking * 1.4 * D2R * wave(1, 0.1), go * walking * 1.1 * D2R * wave(1, 0.35));
    // lying on its side, once dead
    const flat = smooth(this.dead); this.root.rotation.set(-this.slope * (1 - flat), 0, (bank * (1 - flat) + 86 * flat) * D2R); this.root.position.set(0.5 * flat, 0.19 * flat, 0);

    // ---- the legs
    const stride = strideOf(gait) * clamp(0.45 + rate * strideOf(gait) / 2.6, 0.45, 1) / (VOXEL * this.scale), reach = Math.min(15, (stride * duty) / 2);
    for (const [i, leg] of this.legs.entries()) {
      const j = leg.hind ? HORSE.hind : HORSE.fore, t = legPhase(phase, gait, i); let fz: number, fy = 0, tip: number;
      if (t < duty) { const u = t / duty; fz = reach * (1 - 2 * u); tip = -7 * (1 - smooth(u / 0.2)) + 42 * smooth((u - 0.62) / 0.38); }
      else {
        // leaves the ground at the speed of the ground, and comes back to it the same way
        const s = (t - duty) / (1 - duty), m = -2 * reach * ((1 - duty) / duty) * 0.55, s2 = s * s, s3 = s2 * s;
        fz = -reach * (2 * s3 - 3 * s2 + 1) + m * (s3 - 2 * s2 + s) + reach * (3 * s2 - 2 * s3) + m * (s3 - s2);
        fy = (leg.hind ? gaitMix(gait, 3, 6, 8) : gaitMix(gait, 4, 8, 11)) * Math.sin(Math.PI * s ** 0.8) ** 1.3; tip = mix(42, leg.hind ? 70 : 88, Math.sin(Math.PI * Math.min(1, s * 1.35)) ** 1) * (1 - smooth((s - 0.45) / 0.5)) - 7 * smooth((s - 0.7) / 0.3);
      }
      const rest = leg.hind ? -5 : 0.5; if (leg.hind) fz -= 2; fz = mix(rest, fz, go); fy *= go; tip *= go;
      // off the ground: gathered on the way up, stretched towards it on the way down
      const rising = clamp(0.5 + c.velocity.y / 6, 0, 1), k = Math.max(this.air, leg.hind ? 0 : this.rear), paw = Math.sin(this.time * 11 + leg.side * 1.3) * 4 * this.rear;
      const hy = j.y * cos - j.z * sin + y, hz = j.y * sin + j.z * cos + z;
      let gz = j.z + fz - hz, gy = HORSE.fetlock + fy - hy;
      if (leg.hind) gz += mix(0, -5, this.rear);
      const loose = this.rear > 0.02 && !leg.hind ? [9 + paw, -17 + paw * 0.6, 70] : leg.hind ? [mix(3, -13, rising), mix(-21, -24, rising), mix(30, 60, rising)] : [mix(11, 8, rising), mix(-27, -15, rising), mix(0, 75, rising)];
      gz = mix(gz, loose[0]!, k); gy = mix(gy, loose[1]!, k); tip = mix(tip, loose[2]!, k);
      if (flat > 0) { gz = mix(gz, (leg.hind ? -9 : 9) + leg.side * 2, flat); gy = mix(gy, -24, flat); tip = mix(tip, 25, flat); }
      // the fetlock goes ahead of the point of a hoof that rolls over it
      const roll = Math.max(0, tip) * D2R; gz += 2.6 * (1 - Math.cos(roll)) * (1 - k); gy += 3.4 * Math.sin(roll) * (1 - k);
      const A = j.upper, B = j.lower, d = clamp(Math.hypot(gz, gy), Math.abs(A - B) + 1, A + B - 0.03), psi = Math.atan2(-gz, -gy), a = Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1)), b = Math.acos(clamp((B * B + d * d - A * A) / (2 * B * d), -1, 1));
      // knees point forward and hocks backwards
      const thigh = leg.hind ? psi + a : psi - a, shin = leg.hind ? -(a + b) : a + b;
      leg.thigh.rotation.set(thigh - pitch, 0, 0); leg.shin.rotation.set(shin, 0, 0); leg.hoof.rotation.set(tip * D2R - thigh - shin, 0, 0);
    }

    // ---- neck, head, ears and tail
    const idle = 1 - go, look = Math.sin(this.time * 0.37) * Math.sin(this.time * 0.23 + 1) * idle * (rider ? 0.4 : 1);
    const side = this.bend.to(clamp(turn, -2, 2) * 7 + look * 26, h), bob = go * (walking * 3.4 * wave(2, 0.42) + trotting * 1.2 * wave(2, 0.3) + gallop * 6 * wave(1, 0.22)), stretch = gallop * 13 * go + trotting * 2;
    const down = this.nod.to(bob + stretch - rock * 0.55 + rear * 0.45 - jolt * 0.9 + this.duck * 26 + 1.2 * breath * idle, h);
    this.neck.forEach((o, i) => o.rotation.set(((i ? 0 : -HORSE.neck.tilt) + (down * (1 - flat) + 20 * flat) / 3) * D2R, (side / 3) * D2R, 0));
    this.head.rotation.set((HORSE.neck.tilt + HORSE.headDown - down * 0.62 - gallop * go * 9 + 2 * breath * idle) * D2R, side * 0.35 * D2R, 0);
    const open = this.rear * 20 + clamp(jolt, 0, 1) * 10 + gallop * go * 3 + flat * 8; this.jaw.rotation.x = open * D2R;
    const flick = (n: number): number => Math.max(0, Math.sin(this.time * 0.9 + n * 2.1) - 0.93) * 14 * Math.sin(this.time * 24); this.ears.forEach((o, i) => o.rotation.set((-32 - 26 * gallop * go - 30 * this.rear - 22 * clamp(jolt, 0, 1)) * D2R, flick(i) * 14 * D2R, (i ? -14 : 14) * D2R));
    const swish = this.swing.to((Math.sin(this.time * 1.9) * (6 + 16 * Math.max(0, Math.sin(this.time * 0.33))) * idle - clamp(turn, -2, 2) * 9 + go * 5 * wave(1, 0.2)), h), raise = this.up.to(go * (walking * 4 + trotting * 16 + gallop * 32) + this.air * 14 + this.rear * 10 - lift * 1.6, h), REST = [-28, -34, -18, -6, 4];
    this.tail.forEach((o, i) => o.rotation.set((REST[i]! + raise * [0.8, 0.75, 0.35, 0.1, -0.1][i]! + go * 3 * wave(1, 0.15 * i) * (0.4 + pace)) * D2R, swish * (0.4 + i * 0.22) * D2R, 0));
    if (frozen) this.root.position.x += Math.sin(performance.now() * 0.13) * 0.014;
    if (!rider) this.reins(null);
  }

  saddle(out: Vector3): Vector3 { return this.body.localToWorld(out.set(0, (HORSE.seat.y + 0.5) * VOXEL, HORSE.seat.z * VOXEL)); }
  private readonly from = new Vector3(); private readonly to = new Vector3();
  reins(hand: Vector3 | null): void {
    const { bit } = HORSE;
    this.straps.forEach((m, i) => {
      const s = i ? 1 : -1, a = this.head.localToWorld(this.from.set(s * bit.x * VOXEL, bit.y * VOXEL, bit.z * VOXEL)), b = hand ? this.to.copy(hand) : this.body.localToWorld(this.to.set(s * 1.5 * VOXEL, 14 * VOXEL, 5 * VOXEL)); this.root.worldToLocal(a); this.root.worldToLocal(b);
      const length = a.distanceTo(b); m.position.addVectors(a, b).multiplyScalar(0.5); m.scale.z = Math.max(1e-3, length); if (length > 1e-4) m.quaternion.setFromUnitVectors(FORWARD, b.sub(a).divideScalar(length));
    });
  }
  strikeSegment(base: Vector3, tip: Vector3): boolean { this.head.localToWorld(base.set(0, 0, 0)); this.head.localToWorld(tip.set(0, 0, 0.4)); return true; }
  muzzle(out: Vector3): Vector3 { return this.head.localToWorld(out.set(0, 0, 0.42)); }
  dispose(): void { for (const m of this.straps) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
const FORWARD = new Vector3(0, 0, 1);
