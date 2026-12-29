/** People: decides the pose from the state of the combatant. The pose of an attack depends only on the time of the attack, so the blade arrives exactly at contact. */
import { ridingPosture } from 'guigo-voxel-character-creator';
import { Quaternion, Vector3, type Mesh, type Object3D } from 'three';
import { clamp, muzzleOf, paceOf, RIDE_RULES, type Combatant } from '../../core/index.js';
import { CH, CHANNELS, compileMotion, Inertia, mixPose, sampleMotion, toPose, type Motion, type MotionKey, type Pose, type PoseSpec } from './pose.js';
import { carryPose, coverPose, GUN_POSES, gunShoot, holdPose, pronePose, type GunPose } from './guns.js';
import { GUARDS, HUMAN_FALLBACK, MOTIONS_BY_STYLE, RUNS, SECOND, SHIELD_GUARD, SHIELD_RUN, STANCES, styleOf, withShield, type Style } from './motions.js';
import type { Steed } from './horse.js';
import { Skeleton, VOXEL, type RidingSeat } from './skeleton.js';

const smooth = (x: number): number => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/**
 * Attack time → place in the motion. The last stretch of the windup always lasts the same: however long the warning is,
 * the blow itself is fast. After contact, short attacks follow through quickly and long ones hold.
 */
export function attackPhase(time: number, windup: number, active: number, recovery: number): number {
  if (time < 0) { const strike = Math.min(0.15, windup * 0.5); return time < -strike ? -0.35 - 0.65 * (1 - outCubic(clamp((time + windup) / Math.min(windup - strike, 0.42), 0, 1))) : -0.35 * (-time / strike); }
  const follow = Math.min(active <= 0.3 ? Math.max(active, 0.1) + 0.03 : active, (active + recovery) * 0.6);
  return time < follow ? time / follow : 1 + clamp((time - follow) / Math.max(0.05, active + recovery - follow), 0, 1);
}
const outCubic = (u: number): number => 1 - (1 - u) ** 3;

/** Damped spring that comes back to zero. */
class Spring { x = 0; v = 0; constructor(private readonly k: number, private readonly d: number) {} step(dt: number): number { this.v += (-this.k * this.x - this.d * this.v) * dt; return (this.x += this.v * dt); } }

const FALL_BACK: readonly MotionKey[] = [
  { at: -0.72, hip: [0, -3, -4], hipRot: [-10, 0, 0], chest: [-30, 0, 0], head: [16, 0, 0], tiltX: -30, lift: 1, R: [-1.15, 0.2, 0.3], L: [1.15, 0.25, 0.35], footR: [-1, 2, 5], footL: [1, 4, 6], grip: 0, cape: 4 },
  { at: -0.42, hip: [0, 0, 0], hipRot: [-4, 0, 0], chest: [-8, 0, 0], head: [10, 0, 0], tiltX: -80, lift: 3.4, R: [-1.25, 0.1, 0.05], L: [1.25, 0.1, 0.05], footR: [-1.5, 2, 5], footL: [1.5, 5, 8], cape: 2 },
  { at: -0.25, hip: [0, 0, 0.8], hipRot: [6, 0, 0], chest: [10, 0, 0], head: [16, 0, 0], tiltX: -78, lift: 5, R: [-1.2, -0.2, 0.2], L: [1.2, -0.2, 0.2], footR: [-1.5, 1, 3], footL: [1.5, 3, 5], cape: 2 },
  { at: 0.02, hip: [0, 0, 0], hipRot: [0, 0, 0], chest: [0, 4, 0], head: [6, 10, 0], tiltX: -80, lift: 3.6, R: [-1.2, -0.35, 0.05], L: [1.2, -0.35, 0.05], footR: [-2, 0.5, 1], footL: [2, 1.5, 3], cape: 2, hold: true },
  { at: 0.7, hip: [0, 0, 0], hipRot: [0, 0, 0], chest: [0, 4, 0], head: [6, 8, 0], tiltX: -80, lift: 3.6, R: [-1.2, -0.35, 0.05], L: [1.2, -0.35, 0.05], footR: [-2, 0.5, 1], footL: [2, 3, 5], cape: 2, hold: true },
  { at: 1.2, hip: [0, -11, -4], hipRot: [4, 0, 0], chest: [34, 10, 0], head: [10, 0, 0], tiltX: -18, lift: 0.5, R: [-0.95, -0.85, 0.1], L: [0.9, -0.6, 0.5], footR: [-2, 0, 1], footL: [2, 0, 7], cape: 10 },
  { at: 1.6, hip: [0, -8, 0], hipRot: [6, 0, 0], chest: [28, 0, 0], head: [6, 0, 0], tiltX: 0, lift: 0, footR: [-2, 0, -5], footL: [2, 0, 5], cape: 16 },
];
const FALL_FRONT: readonly MotionKey[] = [
  { at: -0.72, hip: [0, -4, 3], hipRot: [14, 0, 0], chest: [34, 0, 0], head: [-6, 0, 0], tiltX: 24, lift: 0.6, R: [-0.8, 0.2, 0.8], L: [0.8, 0.2, 0.8], footR: [-1, 1, -4], footL: [1, 3, -6], grip: 0, cape: 40 },
  { at: -0.42, hip: [0, 0, 0], hipRot: [0, 0, 0], chest: [-6, 0, 0], head: [-22, 0, 0], tiltX: 80, lift: 5, R: [-1.05, 0.55, 0.3], L: [1.05, 0.55, 0.3], footR: [-1.5, 2, -5], footL: [1.5, 4, -7], cape: 6 },
  { at: 0.02, hip: [0, 0, 0], hipRot: [0, 0, 0], chest: [-4, 0, 0], head: [-12, 30, 0], tiltX: 82, lift: 5, R: [-1.1, 0.5, 0.2], L: [1.1, 0.5, 0.2], footR: [-1.5, 0, -2], footL: [1.5, 0.5, -3], cape: 3, hold: true },
  { at: 0.7, hip: [0, 0, 0], hipRot: [0, 0, 0], chest: [-4, 0, 0], head: [-12, 24, 0], tiltX: 82, lift: 5, R: [-1.0, 0.3, 0.4], L: [1.0, 0.3, 0.4], footR: [-1.5, 0, -2], footL: [1.5, 0.5, -3], cape: 3, hold: true },
  { at: 1.2, hip: [0, -10, 0], hipRot: [16, 0, 0], chest: [42, 0, 0], head: [-10, 0, 0], tiltX: 14, lift: 0.5, R: [-0.7, -0.8, 0.6], L: [0.7, -0.8, 0.6], footR: [-2, 0, -6], footL: [2, 0, 5], cape: 12 },
  { at: 1.6, hip: [0, -7, 0], hipRot: [6, 0, 0], chest: [26, 0, 0], head: [2, 0, 0], tiltX: 0, lift: 0, footR: [-2, 0, -5], footL: [2, 0, 5], cape: 16 },
];
/** Most steps per second of each leg inside a skirt. */
const STEPS = 2.6;
const BROKEN: PoseSpec = { hip: [0, -6.5, -1.5], hipRot: [6, 0, 0], chest: [34, 8, 6], head: [22, 6, 10], R: [-0.7, -0.85, 0.32], tipR: [-0.2, -0.45, 0.9], edgeR: [0, -1, -0.4], L: [0.65, -0.85, 0.35], grip: 0, footR: [-3, 0, -4], footL: [3, 0, 3], cape: 14 };
const RISE: PoseSpec = { hip: [0, 0, 0], hipRot: [4, 0, 0], chest: [6, 0, 0], footR: [-1, 3, -5], footL: [1, 9, 4], cape: 2 }, DROP: PoseSpec = { hip: [0, 0, 0], hipRot: [0, 0, 0], chest: [14, 0, 0], footR: [-2.5, 5, -3], footL: [2.5, 3, 3], cape: 46 };

const TURN = new Quaternion(), HELD = new Quaternion(), TIPPED = new Vector3(), SIDE = new Vector3(1, 0, 0);
const enum Mode { Free, Attack, Dodge, Air, Cast, Release, Hurt, Down, Broken, Dead }

export class Humanoid {
  readonly skeleton: Skeleton;
  private readonly style: Style; private readonly leftStyle: Style;
  private readonly stance: Pose; private readonly guard: Pose; private readonly sprint: Pose; private readonly rise: Pose; private readonly drop: Pose; private readonly broken: Pose;
  private readonly motions = new Map<string, Motion>(); private readonly back: Motion; private readonly front: Motion;
  private readonly target: Pose; private readonly shown: Pose; private readonly out = new Float64Array(CHANNELS); private readonly scratch = new Float64Array(CHANNELS);
  private readonly inertia = new Inertia();
  private mode: Mode = Mode.Free; private token: unknown = null; private time = 0; private phase = 0;
  private guardK = 0; private offK = 0; private crouchK = 0; private moveK = 0; private sprintK = 0; private vx = 0; private vz = 0; private release = 9; private castMotion = 'cast';
  private readonly bounce = new Spring(420, 24); private readonly recoil = new Spring(300, 20); private readonly leanX = new Spring(120, 13); private readonly leanZ = new Spring(120, 13); private readonly cloth = new Spring(60, 7);
  private grounded = true; private wasFrozen = false; private lastCounter = 0; private fallSpeed = 0; private lastYaw = 0; private lastHealth = 1;
  private readonly gun: GunPose | null; private readonly prone: Pose; private readonly reloading: Pose; private readonly hiding: Pose; private readonly parts: Record<'Ferrolho' | 'Telha' | 'Canos' | 'Missil' | 'Clarao', { node: Object3D; y: number } | null>;
  private coverK = 0; private duckK = 0; private proneK = 0; private reloadK = 0; private pitch = 0; private shots = 0; private sinceShot = 9; private swapped = 9; private readonly kick = new Spring(520, 30);
  private readonly rightMesh: Mesh | null; private readonly leftMesh: Mesh | null;

  constructor(private readonly c: Combatant, private readonly root: Object3D, private readonly scale: number, private readonly character: { group: Object3D; measurements: unknown }) {
    this.skeleton = new Skeleton(root);
    const mesh = (n: string): Mesh | null => (root.getObjectByName(n)?.children.find((o) => (o as Mesh).isMesh) as Mesh | undefined) ?? null;
    this.rightMesh = mesh('ArmaD'); this.leftMesh = mesh('ArmaE');
    const r = this.rightMesh?.userData['archetype'] as string | undefined, l = this.leftMesh?.userData['archetype'] as string | undefined;
    this.leftStyle = styleOf(l); this.style = l === 'bow' ? 'bow' : r ? styleOf(r) : l === 'shield' ? 'shield' : styleOf(l);
    this.gun = this.style === 'gun' ? GUN_POSES[r!]! : null; const part = (n: string): { node: Object3D; y: number } | null => { const node = this.gun && root.getObjectByName(n); return node ? { node, y: node.position.y } : null; };
    this.parts = { Ferrolho: part('Ferrolho'), Telha: part('Telha'), Canos: part('Canos'), Missil: part('Missil'), Clarao: part('Clarao') };
    const second = this.gun?.second ?? SECOND[this.style]; if (second) this.skeleton.second = { point: new Vector3(...second), bow: this.style === 'bow' };
    const shield = l === 'shield' && this.style !== 'shield', spec = this.gun ? carryPose(this.gun.carry) : STANCES[this.style]; let s = shield || this.style === 'shield' ? withShield(spec) : spec;
    if (this.leftStyle === 'dagger') s = { ...s, L: [0.55, -0.42, 0.68], tipL: [-0.35, 0.45, 0.85], edgeL: [-0.3, -1, 0.3] };
    this.stance = toPose(s); this.guard = toPose(this.gun ? holdPose(this.gun.aim) : GUARDS[this.style], this.stance); this.prone = toPose(pronePose(this.gun), this.stance); this.reloading = toPose(this.gun ? { ...holdPose(this.gun.reload), L: this.gun.pouch, grip: 0, head: [22, 10, 0] } : {}, this.stance); if (shield) this.guard = toPose(SHIELD_GUARD, this.stance);
    this.hiding = toPose(this.gun ? coverPose(this.gun) : {}, this.stance);
    this.sprint = toPose(shield && this.style === 'one' ? { ...RUNS.one, ...SHIELD_RUN } : RUNS[this.style] ?? {}, this.stance);
    const arms: PoseSpec = this.style === 'bow' || this.style === 'crossbow' || this.gun ? {} : { R: [-1.0, -0.05, 0.4], ...(shield ? {} : { L: [1.0, 0.05, 0.3] }), grip: this.style === 'two' || this.style === 'axe' ? 1 : 0 };
    this.rise = toPose({ ...RISE, ...arms, ...(arms.grip ? { R: [-0.4, -0.2, 0.85] } : {}) }, this.stance); this.drop = toPose({ ...DROP, ...arms, ...(arms.grip ? { R: [-0.4, 0, 0.85] } : arms.R ? { R: [-1.05, 0.25, 0.3] } : {}) }, this.stance);
    this.broken = toPose(this.style === 'bow' ? { ...BROKEN, tipR: undefined as never, R: [-0.65, -0.85, 0.35] } : BROKEN, this.stance);
    this.back = compileMotion(FALL_BACK, this.stance); this.front = compileMotion(FALL_FRONT, this.stance);
    this.target = Float64Array.from(this.stance); this.shown = Float64Array.from(this.stance); this.lastYaw = c.yaw; this.lastHealth = c.health; this.grounded = c.grounded; this.shots = c.gun?.shots ?? 0;
  }

  private motion(name: string): Motion {
    let m = this.motions.get(name); if (m) return m;
    const table = MOTIONS_BY_STYLE[this.style]; let keys = table[name] ?? table[HUMAN_FALLBACK[name] ?? ''] ?? table['slashRight']!;
    if (this.gun && name.startsWith('shoot')) keys = gunShoot(this.gun);
    const left = name === 'bash' || name === 'stabLeft';
    // what the left hand carries stays with it, unless it is what strikes
    if (this.leftStyle !== 'empty' && this.style !== 'bow' && !left) keys = keys.map(({ L: _l, tipL: _t, edgeL: _e, ...k }) => k);
    if (left && this.leftStyle === 'empty' && this.style === 'one' && name === 'bash') keys = MOTIONS_BY_STYLE.two['bash']!.map((k) => ({ ...k, L: [0.6, -0.35, 0.6] }));
    this.motions.set(name, m = compileMotion(keys, this.stance)); return m;
  }
  /** Compiles what a list of attacks needs, so the first use does not stutter. */
  prepare(names: Iterable<string>): void { for (const n of names) this.motion(n); }

  update(dt: number): void {
    const c = this.c, p = this.target, frozen = c.freeze > 0; if (!frozen) this.time += dt;
    this.react(dt, frozen); this.stepGun(dt);
    // ---- what is it doing ----
    let mode: Mode, token: unknown = null; const run = c.attack;
    if (c.state === 'dead') mode = Mode.Dead; else if (c.state === 'broken') mode = Mode.Broken;
    else if (c.state === 'stun') { mode = c.stun === 'knockdown' || c.stun === 'launch' ? Mode.Down : Mode.Hurt; token = c.stunChainTime >= 1.45 ? c.stateDuration + c.stunYaw : this.token; }
    else if (run) { mode = Mode.Attack; token = run; } else if (c.state === 'dodge') { mode = Mode.Dodge; token = c.dodgeYaw; }
    else if (c.casting) { mode = Mode.Cast; token = c.casting; this.release = 0; this.castMotion = c.casting.self ? 'castHeavy' : 'cast'; }
    else if (!c.grounded) mode = Mode.Air; else if (this.release < 0.34) mode = Mode.Release; else mode = Mode.Free;
    if (mode !== Mode.Cast) this.release += dt;
    const ux = Math.sin(c.yaw), uz = Math.cos(c.yaw), lx = c.velocity.x * uz - c.velocity.z * ux, lz = c.velocity.x * ux + c.velocity.z * uz, k = c.mount ? 0 : 1 - Math.exp(-dt * 16); if (c.mount) this.vx = this.vz = 0;
    this.vx += (lx - this.vx) * k; this.vz += (lz - this.vz) * k;
    // ---- pose ----
    switch (mode) {
      case Mode.Attack: {
        const d = run!.definition; sampleMotion(this.motion(d.motion), this.drawn(run!) ?? attackPhase(run!.time, d.windup, d.active, d.recovery), p);
        if (run!.charge && Math.hypot(this.vx, this.vz) > 0.3) this.legs(p, this.vz, this.vx, Math.hypot(this.vx, this.vz), dt, 0.8);
        if (run!.time < -0.2 || run!.charge) { const s = Math.sin(this.time * 38) * (0.004 + 0.014 * (c.chargeLevel ?? 0) ** 2); p[CH.handR]! += s; p[CH.handR + 1]! += s; }
        if (d.motion === 'charge' && run!.time > 0) this.legs(p, 1, 0, 5.5 / 1, dt);
        break;
      }
      case Mode.Dodge: if (c.mount) this.duck(p); else this.dodge(p); break;
      case Mode.Hurt: this.hurt(p); break;
      case Mode.Down: { const away = Math.cos(c.stunYaw - c.yaw) <= 0.2, f = c.stateTime / Math.max(0.1, c.stateDuration); sampleMotion(away ? this.back : this.front, -1 + 3 * (c.stun === 'launch' && !c.grounded ? Math.min(f, 0.2) : f), p); break; }
      case Mode.Dead: if (c.prone) { p.set(this.prone); p[CH.chest] = -4; p[CH.head] = -12; p[CH.head + 1] = 40; p[CH.grip] = 0; break; } else { const away = Math.cos(c.stunYaw - c.yaw) <= 0.2; sampleMotion(away ? this.back : this.front, Math.min(0.02, -1 + c.stateTime * 1.7), p); break; }
      case Mode.Broken: {
        p.set(this.broken); const t = this.time * 3.2, a = Math.min(1, c.stateTime * 4);
        p[CH.hip]! += Math.sin(t) * 1.4 * a; p[CH.hip + 2]! += Math.cos(t) * 0.8; p[CH.chest + 2]! += Math.sin(t) * 8; p[CH.chest]! += Math.cos(t) * 4; p[CH.head + 2]! += Math.sin(t - 0.7) * 14; p[CH.head]! += Math.cos(t - 0.7) * 8; p[CH.handR]! += Math.sin(t - 0.5) * 0.05; p[CH.handL]! += Math.sin(t - 0.5) * 0.05; break;
      }
      case Mode.Air: { mixPose(this.drop, this.rise, smooth((c.velocity.y + 3) / 6), p); p[CH.handR + 1]! += Math.sin(this.time * 9) * 0.02; break; }
      default: this.ground(p, mode, dt);
    }
    if (c.mount) this.sit(p, dt); else this.skeleton.sitK = this.reinK = 0;
    if (mode !== this.mode || token !== this.token) {
      const quick = mode === Mode.Attack ? clamp((-(run!.time) || 0.1) * 0.7, 0.06, 0.13) : mode === Mode.Hurt || mode === Mode.Dead ? 0.07 : mode === Mode.Dodge ? 0.08 : mode === Mode.Down ? 0.09 : mode === Mode.Broken ? 0.16 : this.mode === Mode.Dodge || this.mode === Mode.Air ? 0.16 : 0.24;
      this.inertia.start(this.shown, p, quick); this.mode = mode; this.token = token;
    }
    this.shown.set(p); this.inertia.apply(this.shown, frozen ? 0 : dt);
    // ---- what follows the movement ----
    this.pointGun(this.shown, mode);
    const o = this.out; o.set(this.pointed); const b = this.bounce.x, r = this.recoil.x;
    o[CH.hip + 1]! += b; o[CH.chest]! -= b * 1.6 - this.leanZ.x + r * 9; o[CH.chest + 2]! -= this.leanX.x; o[CH.head]! -= b * 0.8; o[CH.hip + 2]! -= r * 2.2; o[CH.handR + 1]! -= b * 0.012; o[CH.handL + 1]! -= b * 0.012; o[CH.handR + 2]! -= r * 0.12; o[CH.handL + 2]! -= r * 0.12;
    o[CH.cape]! += this.cloth.x;
    this.root.rotation.set((o[CH.tiltX]! * Math.PI) / 180, (o[CH.spin]! * Math.PI) / 180, (o[CH.tiltZ]! * Math.PI) / 180, 'YXZ');
    this.root.position.set(frozen && c.state !== 'attack' ? Math.sin(performance.now() * 0.13) * 0.014 : 0, o[CH.lift]! * VOXEL, 0);
    // lying, the hips stay where the feet were
    if (this.proneK > 0) this.root.position.z = -Math.sin((o[CH.tiltX]! * Math.PI) / 180) * this.skeleton.hip.position.y * this.proneK;
    this.skeleton.prone = this.proneK; this.skeleton.apply(o, this.time);
  }

  /** Moving parts of the gun, its flash and its recoil. */
  private stepGun(dt: number): void {
    const c = this.c, g = c.gun, near = (now: number, to: number, rate: number): number => now + (to - now) * (1 - Math.exp(-dt * rate)); this.sinceShot += dt; this.swapped += dt;
    const total = c.prone ? 0.6 : 0.5; this.proneK = c.postureTime > 0 ? (c.prone ? smooth(1 - c.postureTime / total) : smooth(c.postureTime / total)) : near(this.proneK, c.prone ? 1 : 0, 18); if (this.proneK < 0.002) this.proneK = 0;
    if (!this.gun) return;
    // enemies shoot with attacks: each step that starts is a shot
    const run = c.attack, shots = run?.definition.motion.startsWith('shoot') ? run.started.size + 1e6 : g?.shots ?? 0;
    if (shots !== this.shots) { if (shots > this.shots && shots !== 1e6) { this.sinceShot = 0; this.kick.v += 30; } this.shots = shots; }
    this.kick.step(Math.min(dt, 1 / 30)); this.reloadK = near(this.reloadK, g && g.reload >= 0 ? 1 : 0, 12);
    const { Ferrolho, Telha, Canos, Missil, Clarao } = this.parts, t = this.sinceShot, cycle = this.gun.cycle, open = cycle ? Math.sin(Math.PI * clamp((t - cycle[0]) / (cycle[1] - cycle[0]), 0, 1)) : 0;
    if (Clarao) { Clarao.node.visible = t < 0.045; if (t < 0.045) { Clarao.node.rotation.y = this.shots * 2.4; Clarao.node.scale.setScalar(0.8 + ((this.shots * 7) % 5) * 0.12); } }
    if (Ferrolho) Ferrolho.node.position.y = Ferrolho.y - VOXEL * (cycle ? 3 * open : 2 * Math.max(0, 1 - t / 0.09));
    if (Telha) Telha.node.position.y = Telha.y - VOXEL * 3 * open;
    if (this.skeleton.second) this.skeleton.second.point.y = this.gun.second[1] - (Telha ? 3 * open : 0);
    if (Canos && g) Canos.node.rotation.y += dt * 40 * g.spin;
    if (Missil) Missil.node.visible = !g || g.ammo > 0 || (g.reload >= 0 && g.reload / g.reloadTotal > 0.62);
  }
  /** Just changed to this weapon. */
  drawWeapon(): void { this.swapped = 0; }
  private readonly pointed = new Float64Array(CHANNELS);
  /** Raises and lowers the gun to where it points: both hands turn around the shoulders. */
  private pointGun(shown: Pose, mode: Mode): void {
    const o = this.pointed, c = this.c; o.set(shown); if (!this.gun) return;
    let wanted = c.brain ? 0 : c.intent.aimPitch; if (c.lock && !c.aiming) { const at = c.lock.center, m = muzzleOf(c); wanted = Math.atan2(at.y - m.y, Math.max(0.5, Math.hypot(at.x - m.x, at.z - m.z))); }
    const firing = mode === Mode.Attack && c.attack!.definition.motion.startsWith('shoot'), k = mode === Mode.Free ? Math.max(this.guardK, this.proneK) * (1 - this.reloadK) : firing ? 1 : 0;
    this.pitch += (clamp(wanted, this.proneK > 0.5 ? -0.12 : -1, this.proneK > 0.5 ? 0.45 : 1) * k - this.pitch) * 0.35;
    const kick = this.kick.x, a = this.pitch + ((kick * this.gun.up * Math.PI) / 180), s = Math.sin(a), n = Math.cos(a), y = o[CH.handR + 1]!, z = o[CH.handR + 2]!;
    // upright, looking up turns +Z towards +Y; the same turn works for who lies, whose body is already turned
    o[CH.handR + 1] = y * n + z * s; o[CH.handR + 2] = z * n - y * s;
    TURN.setFromAxisAngle(SIDE, -a); HELD.set(o[CH.turnR]!, o[CH.turnR + 1]!, o[CH.turnR + 2]!, o[CH.turnR + 3]!).premultiply(TURN); o[CH.turnR] = HELD.x; o[CH.turnR + 1] = HELD.y; o[CH.turnR + 2] = HELD.z; o[CH.turnR + 3] = HELD.w;
    TIPPED.set(0, 1, 0).applyQuaternion(HELD); const back = kick * this.gun.back; o[CH.handR]! -= TIPPED.x * back; o[CH.handR + 1]! -= TIPPED.y * back; o[CH.handR + 2]! -= TIPPED.z * back;
    o[CH.chest]! -= ((this.pitch * 180) / Math.PI) * 0.25 + kick * this.gun.up * 0.35; o[CH.head]! -= ((this.pitch * 180) / Math.PI) * 0.7 * (1 - 0.5 * this.proneK);
  }
  /** The left hand leaves the gun, finds the ammunition and brings it. Guns that take one round at a time repeat it. */
  private reload(p: Pose): void {
    const g = this.c.gun; if (!g) return;
    const u = g.reload >= 0 ? clamp(g.reload / g.reloadTotal, 0, 1) : 1, away = smooth((u - 0.12) / 0.2) * (1 - smooth((u - 0.55) / 0.2)), grip = p[CH.grip]!, k = this.reloadK;
    mixPose(p, this.reloading, k * (this.proneK > 0.5 ? 0 : 1), p); p[CH.grip] = grip * (1 - away * k);
    const push = Math.sin(Math.PI * clamp((u - 0.72) / 0.14, 0, 1)) * k; p[CH.handR + 1]! += 0.05 * push; p[CH.chest]! += 3 * push;
  }
  /** Lying and crawling. */
  private lie(p: Pose, speed: number, dt: number): void {
    const k = this.proneK, middle = Math.sin(Math.PI * k); mixPose(p, this.prone, k, p);
    p[CH.hip + 1]! -= 9 * middle; p[CH.chest]! += 18 * middle;
    if (this.c.gun && this.reloadK > 0.01) p[CH.grip] = this.prone[CH.grip]! * (1 - this.reloadK * Math.sin(Math.PI * clamp(this.c.gun.reload / this.c.gun.reloadTotal, 0, 1)));
    if (this.moveK < 0.02 || k < 0.5) return;
    this.phase = (this.phase + speed * dt * 0.9) % 1; const a = Math.sin(this.phase * Math.PI * 2) * this.moveK, b = Math.cos(this.phase * Math.PI * 2) * this.moveK;
    p[CH.hipRot + 1]! += a * 9; p[CH.hipRot + 2]! += a * 7; p[CH.chest + 2]! -= a * 7; p[CH.chest + 1]! += a * 6; p[CH.hip]! += a * 0.8;
    p[CH.footR]! -= Math.max(0, a) * 4; p[CH.footR + 1]! += Math.max(0, a) * 1.4; p[CH.footL]! += Math.max(0, -a) * 4; p[CH.footL + 1]! += Math.max(0, -a) * 1.4;
    p[CH.handR + 1]! += b * 0.05; p[CH.handL + 1]! -= b * 0.16;
  }

  private dragK = 0; private throwK = 0; private throwU = 0; private wallSide = 1; private bowAt = -1; private bowTime = -0.1;
  /** The string follows the bar, and lets go from wherever it was. Null for everything that is not drawn. */
  private drawn(run: NonNullable<Combatant['attack']>): number | null {
    if (this.style !== 'bow' || !run.definition.charge) return null;
    if (run.charge) { this.bowAt = -1 + 0.65 * (0.25 + 0.75 * this.c.chargeLevel!) * Math.min(1, run.charge.time / 0.12); this.bowTime = Math.min(-0.02, run.time); return this.bowAt; }
    return run.time < 0 ? this.bowAt * (run.time / this.bowTime) : null;
  }
  /** Springs set in motion by landings, blows and changes of speed. */
  private react(dt: number, frozen: boolean): void {
    const c = this.c, step = Math.min(dt, 1 / 30);
    if (!c.grounded) this.fallSpeed = Math.max(0, -c.velocity.y); else if (!this.grounded) { this.bounce.v -= 26 + this.fallSpeed * 9; this.cloth.v += 160; }
    this.grounded = c.grounded;
    if (frozen && !this.wasFrozen && c.state !== 'attack') { if (c.guarding) this.recoil.v += 13; else if (c.health < this.lastHealth) this.recoil.v += 9; }
    if (c.counter > this.lastCounter + 0.5 && c.state === 'free') this.recoil.v -= 22;
    this.wasFrozen = frozen; this.lastCounter = c.counter; this.lastHealth = c.health;
    const ux = Math.sin(c.yaw), uz = Math.cos(c.yaw), lx = c.velocity.x * uz - c.velocity.z * ux, lz = c.velocity.x * ux + c.velocity.z * uz;
    if (!c.mount) { this.leanZ.v += (lz - this.vz) * 90 * step; this.leanX.v += (lx - this.vx) * 90 * step; }
    const turn = wrap(c.yaw - this.lastYaw); this.lastYaw = c.yaw; this.leanX.v += clamp(turn, -0.3, 0.3) * 60 * Math.min(1, Math.hypot(lx, lz) / 3); this.cloth.v += Math.abs(turn) * 120 + (Math.hypot(lx, lz) * 7 - this.cloth.x) * 40 * step;
    this.bounce.step(step); this.recoil.step(step); this.leanX.step(step); this.leanZ.step(step); this.cloth.step(step); this.cloth.x = clamp(this.cloth.x, -10, 70);
  }

  private ground(p: Pose, mode: Mode, dt: number): void {
    const c = this.c, speed = Math.hypot(this.vx, this.vz), near = (now: number, to: number, rate: number): number => now + (to - now) * (1 - Math.exp(-dt * rate));
    const hidden = Boolean(c.cover && c.crouching); this.guardK = near(this.guardK, this.gun ? ((c.guarding || ((c.gun?.hot ?? 0) > 0 && !hidden)) && c.postureTime <= 0 ? 1 : 0) : c.guarding ? 1 : 0, 22); this.crouchK = near(this.crouchK, c.crouching ? 1 : 0, c.cover ? 24 : 13); this.sprintK = near(this.sprintK, c.sprinting ? 1 : 0, 9);
    mixPose(this.stance, this.sprint, this.sprintK, p); if (this.guardK > 0.001) mixPose(p, this.guard, this.guardK, p);
    // parried: the weapon hangs until it can attack again
    this.offK = near(this.offK, c.offBalance > 0.12 && !c.guarding ? 0.55 : 0, 12); if (this.offK > 0.01) mixPose(p, this.broken, this.offK, p);
    const v = c.cover; this.coverK = near(this.coverK, v && (v.out < 0.35 || hidden) ? 1 : 0, 22);
    if (this.coverK > 0.01) {
      // the shoulder on the wall, the gun up and the eyes on the danger
      const k = this.coverK * (1 - this.guardK); if (this.gun) mixPose(p, this.hiding, k * (1 - this.moveK * 0.5), p);
      if (v) this.wallSide = v.side; p[CH.chest + 2]! += 7 * this.wallSide * k; p[CH.hip]! -= 1.2 * this.wallSide * k;
      if (v) p[CH.head + 1]! += clamp((wrap((c.lock ? Math.atan2(c.lock.position.x - c.position.x, c.lock.position.z - c.position.z) : c.intent.aimYaw) - c.yaw) * 180) / Math.PI, -62, 62) * k;
    }
    if (this.reloadK > 0.01) this.reload(p);
    // the left hand holds the grenade high beside the head, and brings it over
    const t = c.throwing; this.throwK = near(this.throwK, t && !(t.phase === 'throw' && t.time > 0.3) ? 1 : 0, 16); if (t) this.throwU = t.phase === 'aim' ? 0 : smooth(t.time / 0.17);
    if (this.throwK > 0.01) {
      const k = this.throwK, u = this.throwU, to = (at: number, v: number): void => { p[at]! += (v - p[at]!) * k; };
      to(CH.handL, 0.95 - 0.7 * u); to(CH.handL + 1, 0.6 - 0.2 * u); to(CH.handL + 2, -0.05 + 0.95 * u); p[CH.grip]! *= 1 - k;
      p[CH.chest + 1]! += (24 - 30 * u) * k; p[CH.chest]! += (-7 + 22 * u) * k; p[CH.head + 1]! -= (24 - 30 * u) * k; p[CH.hip + 2]! += (-1 + 2.6 * u) * k;
    }
    if (this.swapped < 0.4) { const q = 1 - smooth(this.swapped / 0.4); p[CH.handR + 1]! -= 0.7 * q; p[CH.handL + 1]! -= 0.7 * q; p[CH.handR + 2]! -= 0.3 * q; p[CH.chest]! += 14 * q; }
    if (mode === Mode.Cast || mode === Mode.Release) {
      const at = mode === Mode.Cast ? -1 + 0.72 * smooth(c.stateTime / Math.max(0.05, c.stateDuration)) : 1.5 * outCubic(this.release / 0.34);
      sampleMotion(this.motion(this.castMotion), at, this.scratch); mixPose(p, this.scratch, 1, p);
    }
    const breath = Math.sin(this.time * 2.1), still = 1 - Math.min(1, speed);
    p[CH.chest]! += breath * 1.3; p[CH.hip + 1]! += (breath * 0.35 - 0.35) * still; p[CH.handR + 1]! += breath * 0.018; p[CH.handL + 1]! += Math.sin(this.time * 2.1 - 0.4) * 0.018; p[CH.hip]! += Math.sin(this.time * 0.9) * 0.5 * still; p[CH.head + 1]! += Math.sin(this.time * 0.6) * 4 * still * (1 - this.guardK);
    // behind something very low it ducks further
    this.duckK = near(this.duckK, c.crouching && c.cover?.low ? clamp((0.7 - c.top / c.height) / 0.2, 0, 1) : 0, 24);
    if (this.duckK > 0.001) { const q = this.duckK; p[CH.hip + 1]! -= 4.5 * q; p[CH.hip + 2]! -= 1.5 * q; p[CH.chest]! += 16 * q; p[CH.head]! -= 10 * q; }
    // bent over whoever it drags
    this.dragK = near(this.dragK, c.dragging ? 1 : 0, 10); if (this.dragK > 0.01) { const q = this.dragK; p[CH.hip + 1]! -= 3 * q; p[CH.chest]! += 34 * q; p[CH.head]! -= 18 * q; p[CH.handL + 1]! -= 0.22 * q; }
    if (this.crouchK > 0.001) { const q = this.crouchK; p[CH.hip + 1]! -= 8.5 * q; p[CH.hip + 2]! -= 2 * q; p[CH.chest]! += 24 * q; p[CH.hipRot]! += 10 * q; p[CH.footR + 2]! -= 3 * q; p[CH.footL + 2]! += 3 * q; p[CH.footR]! -= q; p[CH.footL]! += q; p[CH.handR + 1]! += 0.05 * q; p[CH.head]! += 4 * q; }
    this.moveK = near(this.moveK, speed > (c.prone ? 0.12 : 0.25) ? 1 : 0, 14); if (this.moveK > 0.01 && this.proneK < 0.9) this.legs(p, this.vz, this.vx, speed, dt, this.moveK * (1 - this.proneK)); this.skeleton.stepping = this.moveK * (1 - this.crouchK) * (1 - this.proneK);
    if (this.proneK > 0.001) this.lie(p, speed, dt);
  }

  /** Longest step that way that fits in the skirt, voxels. */
  private stride(dx: number, dz: number): number {
    const { limits: l, legLength } = this.skeleton; if (!l) return Infinity; const reach = (deg: number): number => 2 * legLength * Math.sin(Math.min(60, deg * 0.9) * (Math.PI / 180));
    return Math.max(3, 1 / Math.hypot(dz / reach(Math.min(l.forward, l.back)), dx / reach(l.open)));
  }
  /** Feet that stick to the ground: during its support, each foot goes back exactly as fast as the body goes ahead. */
  private legs(p: Pose, z: number, x: number, speed: number, dt: number, k = 1): void {
    const n = Math.hypot(x, z) || 1, dx = x / n, dz = z / n, run = smooth((speed - 1.6) / 2), fast = smooth((speed - 4) / 2), low = this.crouchK, size = this.skeleton.hip.position.y > 0 ? 1 : 1;
    const voxels = (speed / this.scale / VOXEL) * size, support = 0.64 - 0.24 * run - 0.05 * fast, wide = (12 + 9 * run + 4 * fast) * (1 - 0.22 * Math.abs(dx)) * (1 - 0.2 * low), fits = this.stride(dx, dz), length = Math.min(wide, fits), short = length / wide;
    // in a long skirt the steps are short and quick, up to a point: then they slide a little, as in the clips of the character package
    this.phase = (this.phase + Math.min((voxels * support) / length, short < 1 ? STEPS : Infinity) * dt) % 1;
    const foot = (offset: number, at: number, side: number): void => {
      const f = (this.phase + offset) % 1; let along: number, lift = 0;
      if (f < support) along = length * (0.5 - f / support); else { const u = (f - support) / (1 - support); along = length * (-0.5 + smooth(u)) - Math.sin(u * Math.PI) * 2.5 * run * short; lift = (2.6 + 4.6 * run + 2 * fast) * short * Math.sin(Math.PI * u ** 0.8); }
      const fx = dx * along + side * (1 - 0.6 * run), fz = dz * along + 1.2 * run * short;
      p[at]! += (fx - p[at]!) * k; p[at + 1]! += (lift - p[at + 1]!) * k; p[at + 2]! += (fz - p[at + 2]!) * k;
    };
    foot(0, CH.footR, -1); foot(0.5, CH.footL, 1);
    const mid = Math.PI * 4 * (this.phase - support / 2), sway = Math.cos(Math.PI * 2 * (this.phase - support * 0.1)), calm = 1 - 0.75 * this.guardK;
    p[CH.hip + 1]! += k * ((-1.2 - 1.6 * run - 0.6 * fast) * (1 - 0.4 * low) + (Math.cos(mid) * (0.5 * (1 - run) - 1.5 * run - 0.5 * fast))) * short;
    // hips look a little to where they go, the chest stays with the target
    let turn = Math.atan2(dx, dz); if (Math.abs(turn) > Math.PI / 2 + 0.01) turn = wrap(turn + Math.PI); turn = clamp(turn * 28, -36, 36);
    p[CH.hipRot + 1]! += k * (turn - sway * (5 + 6 * run)); p[CH.toeR] = p[CH.toeL] = k * turn * 0.3; p[CH.hipRot + 2]! += k * Math.sin(Math.PI * 2 * this.phase) * 3 * run;
    p[CH.chest + 1]! += k * sway * (5 + 11 * run) * calm; p[CH.chest]! += k * dz * (3 + 9 * run + 9 * fast) * calm; p[CH.chest + 2]! -= k * dx * 6 * run; p[CH.hipRot]! += k * dz * (2 + 4 * run + 4 * fast);
    // a blade that swings with the arm waves like a branch: it hardly moves
    const armed = this.skeleton.second && this.style !== 'bow' ? 0.12 : this.style === 'empty' || this.style === 'shield' ? 0.8 : 0.3, arm = k * (0.12 + 0.3 * run + 0.08 * fast) * calm;
    p[CH.handR + 2]! += sway * arm * armed * (1 - 0.6 * this.sprintK); p[CH.handR + 1]! += (Math.abs(sway) * 0.1 * run + Math.cos(mid) * 0.02) * k * calm;
    const free = this.leftStyle === 'shield' || this.leftStyle === 'bow' ? 0.25 : this.leftStyle === 'empty' ? 1 : 0.6; p[CH.handL + 2]! -= sway * arm * free * 1.2; p[CH.handL + 1]! += (Math.max(0, -sway) * 0.28 * run * free) * k * calm; p[CH.handL]! -= Math.max(0, -sway) * 0.15 * run * free * k * calm;
    p[CH.cape]! += k * (speed * 5);
  }

  /** On a mount: sitting on its back with the legs around it, and only the rest of the body free to turn and strike. */
  private sit(p: Pose, dt: number): void {
    const c = this.c, m = c.mount!, steed = this.steed, turn = wrap(m.yaw - c.yaw), sin = Math.sin(turn), cos = Math.cos(turn), pace = paceOf(m), up = this.skeleton.sitK = smooth(1 - c.mountTime / RIDE_RULES.climb), air = !m.grounded || m.ride!.rearing > 0 ? 1 : 0; this.riseK += (air - this.riseK) * (1 - Math.exp(-dt * 12));
    if (steed && this.seated !== steed) { this.seated = steed; this.skeleton.sit = ridingPosture(this.character, steed.width / (VOXEL * this.scale)) as unknown as RidingSeat; }
    // the hips go with the back; the chest stays over them
    const back = ((steed?.pitch ?? 0) * 180) / Math.PI, lean = 5 * pace + 10 * this.riseK - back * 0.3; for (let i = 0; i < 3; i++) p[CH.hip + i] = p[CH.hip + i]! * (1 - up);
    p[CH.hipRot] = back * 0.85 * up; p[CH.hipRot + 1] = (turn * 180) / Math.PI; p[CH.hipRot + 2] = 0; p[CH.toeR] = p[CH.toeL] = 0; p[CH.spin] = p[CH.tiltX] = p[CH.tiltZ] = p[CH.lift] = 0;
    // forward is where the mount goes, not where it looks
    p[CH.chest]! += lean * cos; p[CH.chest + 2]! -= lean * sin; p[CH.head]! -= lean * 0.8 * cos; p[CH.cape] = Math.max(p[CH.cape]!, 34 * up) + 34 * pace;
    if (this.gun?.saddle) p[CH.handR + 1]! += this.gun.saddle * up;
    // the free hand holds the reins
    const reins = this.reinK = this.leftStyle === 'empty' && p[CH.grip]! < 0.3 && !c.throwing && !c.attack && !c.casting ? up * (1 - smooth((Math.abs(turn) - 0.5) / 0.7)) : 0;
    if (reins > 0) { const x = 0.1 * cos + 0.62 * sin, z = 0.62 * cos - 0.1 * sin; p[CH.handL]! += (x - p[CH.handL]!) * reins; p[CH.handL + 1]! += (-0.66 - p[CH.handL + 1]!) * reins; p[CH.handL + 2]! += (z - p[CH.handL + 2]!) * reins; }
  }
  /** What it rides, set by whoever moves both; and the hand on the reins, 0 to 1. */
  steed: Steed | null = null; reinK = 0; private seated: Steed | null = null;
  /** Metres from the feet of the body, as it is placed, to the point where it sits. */
  get seatHeight(): number { return (this.skeleton.hipHeight - (this.skeleton.sit?.lift ?? 4.6)) * VOXEL * this.scale; }
  private riseK = 0;
  /** Dodging in the saddle: down beside the neck, to the side the mount hops to. */
  private duck(p: Pose): void {
    const c = this.c, u = clamp(c.stateTime / Math.max(0.1, c.stateDuration), 0, 1), e = Math.min(1, Math.sin(Math.PI * Math.min(1, u * 1.05)) * 1.5), hop = c.mount!.ride!.hop, turn = c.mount!.yaw - c.yaw, side = hop ? 1 : 0, a = turn + (hop * Math.PI) / 2, dx = Math.sin(a) * side, dz = Math.cos(a) * side, fx = Math.sin(turn), fz = Math.cos(turn), down = side ? 26 : 52;
    p.set(this.stance);
    p[CH.chest]! += (fz * down + dz * 40) * e; p[CH.chest + 2]! -= (fx * down + dx * 40) * e; p[CH.head]! -= (fz * down * 0.5 + dz * 14) * e; p[CH.head + 2]! += (fx * down * 0.5 + dx * 14) * e;
    p[CH.handR + 1]! -= 0.16 * e; p[CH.handL + 1]! -= 0.12 * e; p[CH.cape]! += 24 * e;
  }
  private dodge(p: Pose): void {
    const c = this.c, u = clamp(c.stateTime / Math.max(0.1, c.stateDuration), 0, 1), a = c.dodgeYaw - c.yaw, dx = Math.sin(a), dz = Math.cos(a), air = Math.sin(Math.PI * clamp(u * 1.15, 0, 1)), push = 1 - smooth(u * 3.2), brake = smooth((u - 0.62) / 0.38);
    p.set(this.stance); const lean = 1 - 2.1 * smooth((u - 0.25) / 0.7);
    p[CH.hip + 1] = -4.5 * push + 1 * air - 5 * brake; p[CH.hip]! += dx * 2.4 * lean; p[CH.hip + 2]! += dz * 2.4 * lean;
    p[CH.chest] = 10 + dz * 20 * lean; p[CH.chest + 2] = -dx * 22 * lean; p[CH.hipRot] = dz * 12 * lean; p[CH.hipRot + 2] = -dx * 16 * lean;
    // the back leg pushes, both tuck, and the front one reaches for the ground
    const lead = air * 6.5, trail = air * 9, reach = 7 * brake - 6 * push, rightLeads = dx < -0.2 || (Math.abs(dx) <= 0.2 && dz < 0);
    const set = (at: number, leads: boolean, side: number): void => { const along = leads ? 5 * air + reach : -7 * air - reach * 0.6; p[at] = dx * along + side * 1.5; p[at + 1] = leads ? lead : trail; p[at + 2] = dz * along; };
    set(CH.footR, rightLeads, -1); set(CH.footL, !rightLeads, 1);
    const open = air * 0.32, two = this.stance[CH.grip]! > 0; p[CH.handR]! -= two ? 0 : open; p[CH.handR + 1]! += open * 0.9; if (this.leftStyle !== 'shield') { p[CH.handL]! += open; p[CH.handL + 1]! += open * 1.3; } p[CH.handR + 2]! -= dz * open * 0.8; p[CH.handL + 2]! -= dz * open * 0.8;
    p[CH.cape] = 20 + 40 * air * Math.max(0, dz);
  }

  private hurt(p: Pose): void {
    const c = this.c, strong = c.stun === 'stagger' ? 1 : 0.62, u = clamp(c.stateTime / Math.max(0.1, c.stateDuration), 0, 1), a = c.stunYaw - c.yaw, dx = Math.sin(a), dz = Math.cos(a), e = strong * smooth(c.stateTime / 0.045 + 0.25) * (1 - smooth((u - 0.22) / 0.78)), wobble = Math.sin(c.stateTime * 17) * Math.exp(-c.stateTime * 6) * strong;
    p.set(this.stance);
    p[CH.hip]! += dx * 4.4 * e; p[CH.hip + 1]! -= 3.4 * e; p[CH.hip + 2]! += dz * 4.4 * e; p[CH.hipRot]! += dz * 10 * e; p[CH.hipRot + 2]! -= dx * 10 * e;
    p[CH.chest]! += dz * 38 * e + wobble * 8; p[CH.chest + 2]! -= dx * 34 * e; p[CH.chest + 1]! += (dx * 30 + (Math.abs(dx) < 0.4 ? 22 : 0)) * e;
    // the head arrives late
    p[CH.head]! += dz * 30 * e - wobble * 14; p[CH.head + 2]! -= dx * 30 * e; p[CH.head + 1]! += dx * 24 * e;
    p[CH.handR]! -= 0.3 * e - dx * 0.2 * e; p[CH.handR + 1]! += 0.38 * e; p[CH.handR + 2]! -= dz * 0.3 * e; p[CH.handL]! += 0.3 * e + dx * 0.2 * e; p[CH.handL + 1]! += 0.42 * e; p[CH.handL + 2]! -= dz * 0.3 * e; p[CH.grip]! *= 1 - e;
    const s = smooth(u * 2.6) * (1 - smooth((u - 0.7) / 0.3)), lift = Math.sin(Math.PI * clamp(u * 2.6, 0, 1)) * 2.4; p[dz < 0 ? CH.footR : CH.footL]! += dx * 6 * s * strong; p[(dz < 0 ? CH.footR : CH.footL) + 2]! += dz * 7 * s * strong; p[(dz < 0 ? CH.footR : CH.footL) + 1]! += lift;
    p[CH.cape]! += 30 * e;
  }

  /** The thing that strikes now. */
  strikeSegment(base: Vector3, tip: Vector3): boolean {
    const m = this.c.attack?.definition.motion, left = m === 'bash' || m === 'stabLeft' || !this.rightMesh, mesh = left ? this.leftMesh ?? this.rightMesh : this.rightMesh;
    if (!mesh || m === 'kick' || m === 'stomp') { const bone = this.skeleton.root.getObjectByName(m === 'kick' || m === 'stomp' ? 'CanelaD' : left ? 'AntebracoE' : 'AntebracoD'); if (!bone) return false; bone.localToWorld(base.set(0, -0.05, 0)); bone.localToWorld(tip.set(0, m === 'kick' || m === 'stomp' ? -0.3 : -0.2, 0)); return true; }
    const pts = (mesh.userData['points'] ?? {}) as Record<string, Vector3 | undefined>, end = pts['bladeEnd'] ?? pts['tip'] ?? pts['fire'] ?? pts['center']; if (!end) return false;
    const start = pts['bladeStart']; if (start) base.copy(start); else base.copy(end).multiplyScalar(0.45); mesh.localToWorld(base); mesh.localToWorld(tip.copy(end)); return true;
  }
  offHand(out: Vector3): Vector3 { return this.skeleton.left.fore.localToWorld(out.set(0, -0.3, 0)); }
  muzzle(out: Vector3): Vector3 {
    const mesh = this.style === 'bow' ? this.leftMesh : this.rightMesh, pts = (mesh?.userData['points'] ?? {}) as Record<string, Vector3 | undefined>, at = pts['fire'] ?? pts['effect'];
    if (mesh && at && !(this.c.casting && this.style !== 'staff' && this.style !== 'wand')) return mesh.localToWorld(out.copy(at));
    return this.skeleton.left.fore.localToWorld(out.set(0, -0.22, 0));
  }
}
