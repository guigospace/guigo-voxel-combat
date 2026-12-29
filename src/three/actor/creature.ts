/** Creatures: the clips of their package, retimed so the blow lands at contact, plus poses added on top for each kind of attack. */
import { AnimationMixer, Euler, LoopOnce, LoopRepeat, Quaternion, Vector3, type AnimationAction, type AnimationClip, type Object3D } from 'three';
import { clamp, RIDE_RULES, type Combatant } from '../../core/index.js';

import type { Steed } from './horse.js';
import { addSaddle } from './saddle.js';

interface Body { clips: Record<string, AnimationClip>; sockets: readonly { name: string; type: string; bone: string; position?: readonly number[] }[]; group: Object3D }
/** Clips to try, in order, for each motion. */
const CLIPS: Record<string, readonly string[]> = {
  tail: ['TailAttack', 'Attack'], breath: ['Breath', 'Attack'], roar: ['Breath', 'Coil', 'Idle'], claw: ['ClawAttack', 'Attack'], dive: ['ClawAttack', 'Attack'], grab: ['Grab', 'Attack'], pounce: ['Jump', 'ClawAttack', 'Attack'],
  charge: ['Run'], stomp: ['Idle'], cast: ['Breath', 'Coil', 'Idle'], castHeavy: ['Breath', 'Coil', 'Idle'], spin: ['TailAttack', 'Attack'], shoot: ['Breath', 'Attack'], throw: ['Breath', 'Attack'],
};
const euler = new Euler(), q = new Quaternion();
const smooth = (x: number): number => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
/** Up during the windup, away at contact: -1 (gathered) to 1 (released) and back to 0. */
const surge = (t: number, windup: number, tail: number): number => (t < 0 ? (t < -0.13 ? -smooth((t + windup) / Math.max(0.05, Math.min(0.35, windup - 0.13))) : -1 + 2 * smooth((t + 0.13) / 0.13)) : 1 - smooth(t / tail));

export class CreatureBody implements Steed {
  private readonly mixer: AnimationMixer; private readonly actions = new Map<string, AnimationAction>();
  private current: AnimationAction | null = null; private currentName = '';
  private readonly spine: Object3D; private readonly neck: Object3D[]; private readonly head: Object3D | undefined; private readonly mouth: Object3D | undefined; private readonly tail: Object3D | undefined; private readonly claw: Object3D | undefined; private readonly tentacle: Object3D | undefined;
  private readonly rest = { pitch: 0, roll: 0, yaw: 0, y: 0, z: 0, neck: 0, stretch: 1 }; private token: unknown = null; private time = 0; private hitTime = 9; private bank = 0; private lastYaw: number; private shake = 0; private wasFrozen = false;
  private readonly half: number; private readonly applied: { o: Object3D; q: Quaternion }[] = [];

  constructor(private readonly c: Combatant, private readonly body: Body, private readonly scale: number) {
    const g = body.group, get = (n: string): Object3D | undefined => g.getObjectByName(n); this.mixer = new AnimationMixer(g);
    this.spine = get('Corpo') ?? g; this.head = get('Cabeca'); this.neck = []; for (let i = 1; i < 16; i++) { const o = get('Pescoco' + i) ?? get('Frente' + i); if (o) this.neck.push(o); }
    this.mouth = get('Mandibula') ?? this.head; let t: Object3D | undefined; for (let i = 1; i < 16; i++) t = get('Cauda' + i) ?? t; this.tail = t; this.claw = get('PeD') ?? get('PeDF') ?? get('CanelaDF'); for (let i = 1; i < 12; i++) this.tentacle = get('TentaculoA' + i) ?? this.tentacle;
    for (const o of [...this.neck.slice(-6), ...(this.head ? [this.head] : [])]) this.applied.push({ o, q: new Quaternion() });
    const back = get('PeDT') ?? get('PataDT'); let z = 0; if (back) { g.updateMatrixWorld(true); z = Math.abs(g.worldToLocal(back.getWorldPosition(new Vector3())).z); } this.half = z;
    if (c.ride) { g.updateMatrixWorld(true); const at = body.sockets.find((s) => s.name === 'costas')?.position ?? [0, 10, 0], top = at[1]! * 0.025, z = at[2]! * 0.025; this.unsaddle = addSaddle(this.spine, top, z + 0.05, 1.1); this.seatAt.set(0, top + 0.05, z); }
    this.width = 0.19 * scale; this.lastYaw = c.yaw; this.play('Idle', 0, true);
  }
  private unsaddle: (() => void) | null = null; private readonly seatAt = new Vector3();
  readonly width: number;
  get pitch(): number { return (this.rest.pitch * Math.PI) / 180; }
  saddle(out: Vector3): Vector3 { return this.spine.localToWorld(out.copy(this.seatAt)); }
  private pick(motion: string): string { for (const n of CLIPS[motion] ?? ['Attack']) if (n in this.body.clips) return n; return 'Attack' in this.body.clips ? 'Attack' : 'Idle'; }
  private action(name: string): AnimationAction { let a = this.actions.get(name); if (!a) this.actions.set(name, a = this.mixer.clipAction(this.body.clips[name]!)); return a; }
  private play(name: string, fade: number, loop: boolean, again = false): AnimationAction {
    if (!(name in this.body.clips)) name = 'Idle'; const a = this.action(name);
    if (this.currentName === name && !again) return a;
    const from = this.current; a.reset(); a.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1); a.clampWhenFinished = true; a.setEffectiveWeight(1).play();
    if (from && from !== a && fade > 0) { from.setEffectiveTimeScale(from.timeScale); a.crossFadeFrom(from, fade, false); } else if (from && from !== a) from.stop();
    this.current = a; this.currentName = name; return a;
  }
  prepare(names: Iterable<string>): void { for (const n of names) this.action(this.pick(n)); }

  update(dt: number): void {
    const c = this.c, frozen = c.freeze > 0, run = c.attack, speed = Math.hypot(c.velocity.x, c.velocity.z), r = this.rest; if (!frozen) this.time += dt;
    for (const { o, q: was } of this.applied) o.quaternion.multiply(was.invert());
    let pitch = 0, roll = 0, yaw = 0, y = 0, z = 0, neck = 0, stretch = 1, rate = 16, scrub = -1; const token = run ?? c.state; const fresh = token !== this.token; this.token = token;
    if (c.state === 'dead') this.play('Death', 0.12, false).timeScale = 1.5;
    else if (run) {
      const d = run.definition, name = this.pick(d.motion), clip = this.body.clips[name]!, loops = name === 'Run' || name === 'Idle' || name === 'Coil'; this.play(name, Math.min(0.14, d.windup * 0.4), loops, fresh && !loops);
      if (!loops) {
        const impact = (clip.userData['impact'] as number | undefined) ?? clip.duration * (name === 'Jump' ? 0.72 : 0.5), t = run.time;
        if (t < 0) { const strike = Math.min(0.16, d.windup * 0.5), wound = Math.max(0, impact - 0.17); scrub = t < -strike ? wound * smooth((t + d.windup) / (d.windup - strike)) : impact + (impact - wound) * (t / strike); }
        else { const rest = clip.duration - impact, hold = name === 'Breath' ? Math.min(rest * 0.6, 1.3) : 0; scrub = hold && t < d.active ? impact + hold * (t / Math.max(0.1, d.active)) : impact + hold + (rest - hold) * clamp((t - (hold ? d.active : 0)) / Math.max(0.1, d.active + d.recovery - (hold ? d.active : 0)), 0, 1); }
      }
      const s = surge(run.time, d.windup, d.active + d.recovery * 0.7), gather = Math.max(0, -s), out = Math.max(0, s); rate = 40;
      switch (d.motion) {
        case 'charge': pitch = 10 * gather + 9 * out; neck = 26 * (gather + (run.time < d.active ? 1 : out)); z = -0.14 * gather; y = -0.04 * gather; if (loops) this.action('Run').timeScale = run.time < 0 ? 1.4 : 1.9; break;
        case 'pounce': pitch = 14 * gather - 10 * out; y = -0.1 * gather; z = -0.12 * gather; stretch = 1 + 0.12 * out - 0.1 * gather; neck = -8 * gather; if (run.time > -0.3 && run.time < 0) pitch = -22 * Math.sin((Math.PI * (run.time + 0.3)) / 0.3); break;
        case 'stomp': pitch = -34 * gather + 9 * out; y = 0.06 * gather - 0.05 * out; neck = -10 * gather + 14 * out; break;
        case 'roar': case 'cast': case 'castHeavy': pitch = -12 * out + 10 * gather; neck = 20 * gather - 26 * out; this.shake = out; break;
        case 'bite': case 'peck': case 'thrust': pitch = -7 * gather + 9 * out; z = -0.12 * gather + 0.16 * out; neck = -14 * gather + 10 * out; stretch = 1 - 0.06 * gather + 0.08 * out; break;
        case 'spin': case 'tail': yaw = -28 * gather + 360 * 0; roll = 6 * gather - 8 * out; if (d.motion === 'spin') yaw = -30 * gather + (run.time > -0.13 ? 360 * smooth((run.time + 0.13) / 0.4) : 0); break;
        case 'dive': pitch = -22 * gather + 30 * out; y = 0.2 * gather - 0.1 * out; break;
        case 'breath': case 'shoot': case 'throw': pitch = -8 * gather + 5 * out; neck = -16 * gather + 8 * out; z = -0.08 * gather; break;
        case 'grab': y = 0.05 * gather - 0.05 * out; stretch = 1 - 0.1 * gather + 0.08 * out; break;
        default: pitch = -9 * gather + 8 * out; z = -0.1 * gather + 0.12 * out; roll = 7 * gather - 8 * out;
      }
      if (d.windup > 0.4 && run.time < -0.15) y += Math.sin(this.time * 55) * 0.004;
    } else if (c.state === 'stun' || c.state === 'broken') {
      const down = c.stun === 'knockdown' || c.stun === 'launch'; this.play(c.state === 'broken' || down ? 'Idle' : 'Hit', 0.06, c.state === 'broken' || down, fresh); this.hitTime = fresh ? 0 : this.hitTime;
      const a = c.stunYaw - c.yaw, k = Math.exp(-c.stateTime * 5);
      if (c.state === 'broken') { pitch = 12 + Math.sin(this.time * 3) * 4; roll = Math.sin(this.time * 2.3) * 9; neck = 24 + Math.sin(this.time * 3) * 8; y = -0.06; rate = 10; }
      else if (down) { const f = c.stateTime / Math.max(0.1, c.stateDuration), k2 = smooth(f * 6) * (1 - smooth((f - 0.72) / 0.24)); roll = (Math.sin(a) > 0 ? -1 : 1) * 84 * k2; y = 0.1 * k2; rate = 30; }
      else { pitch = Math.cos(a) * 20 * k; roll = -Math.sin(a) * 22 * k; z = Math.cos(a) * 0.12 * k; neck = -14 * k; rate = 45; }
    } else if (c.ride) {
      const m = c.ride, d = m.definition, turning = Math.abs(Math.atan2(Math.sin(c.yaw - this.lastYaw), Math.cos(c.yaw - this.lastYaw))) / Math.max(dt, 1e-3);
      if (m.aloft) {
        // wings beat to climb and to hover, and glide the rest of the way
        const up = c.velocity.y, fast = m.speed / d.fly!.speed, glide = up < -1.2 || (fast > 0.8 && up < 0.6 && Math.sin(this.time * 0.9) > 0.2), name = glide && 'Glide' in this.body.clips ? 'Glide' : 'Fly';
        this.play(name, 0.28, true).timeScale = glide && name === 'Fly' ? 0.3 : clamp(0.9 + up * 0.13 + (1 - fast) * 0.25, 0.5, 1.7); pitch = m.rearing > 0 ? 22 : clamp(-up * 4.2, -24, 32) + 6 * fast; neck = m.rearing > 0 ? -20 : -pitch * 0.4; roll = m.rearing > 0 ? Math.sin(this.time * 14) * 12 : 0; rate = 7;
      } else if (m.rearing > 0) { const u = 1 - m.rearing / RIDE_RULES.rear; this.play('Idle', 0.1, true).timeScale = 2; pitch = -40 * smooth(u / 0.3) * (1 - smooth((u - 0.6) / 0.4)); neck = 18 * Math.sin(u * Math.PI); rate = 24; }
      else if (!c.grounded) { this.play('Run', 0.1, true).timeScale = 0.3; pitch = clamp(-c.velocity.y * 4.5, -20, 16); neck = -8; }
      else {
        // running birds open their wings, right where the rider is
        const name = m.speed > (d.walk + d.trot) / 2 && d.voice !== 'bird' ? 'Run' : m.speed > 0.2 || turning > 0.4 ? 'Walk' : 'Idle';
        this.play(name, 0.22, true).timeScale = name === 'Idle' ? 1 : name === 'Run' ? clamp(m.speed / (2.6 * this.scale), 0.75, 2.1) : clamp(Math.max(m.speed, turning * 0.5) / (0.66 * this.scale), 0.6, d.voice === 'bird' ? 3.4 : 2.4);
        const fast = clamp((m.speed - d.trot) / Math.max(0.1, d.gallop - d.trot), 0, 1); neck = 10 * fast; pitch = 1.5 * fast;
      }
      // a bite on the way: the neck does it, whatever the legs do
      if (m.strike >= 0) { const t = m.strike / RIDE_RULES.bite; neck += t < 1 ? -26 * smooth(t * 1.4) + 60 * smooth((t - 0.6) / 0.4) : 34 * (1 - smooth((t - 1) / 1.6)); stretch = t < 1 ? 1 : 1 + 0.05 * (1 - smooth((t - 1) / 1.5)); rate = 45; }
      if (c.rider?.state === 'dodge') roll += -14 * m.hop;
    } else if (c.state === 'dodge') { const u = c.stateTime / Math.max(0.1, c.stateDuration), a = c.dodgeYaw - c.yaw; this.play(c.flying ? 'Fly' : 'Run', 0.08, true).timeScale = 1.6; pitch = Math.cos(a) * 14 * (1 - 2 * u); roll = -Math.sin(a) * 26 * Math.sin(Math.PI * u); }
    else {
      const flies = c.flying > 0 && 'Fly' in this.body.clips, name = flies ? 'Fly' : speed < 0.25 ? 'Idle' : speed > 2 ? 'Run' : 'Walk', a = this.play(name, 0.2, true); a.timeScale = flies ? 1 + speed * 0.08 : name === 'Idle' ? 1 : clamp(speed / ((name === 'Run' ? 2.6 : 0.9) * this.scale), 0.5, 2.6);
      if (c.casting) { neck = -16; pitch = -8; } if (c.guarding) { pitch = 6; neck = 14; y = -0.04; }
      if (flies) pitch = Math.min(16, speed * 5);
    }
    // turning leans the body, more in flight
    const turn = Math.atan2(Math.sin(c.yaw - this.lastYaw), Math.cos(c.yaw - this.lastYaw)); this.lastYaw = c.yaw; const lean = clamp(-turn / Math.max(dt, 1e-3), -4, 4) * (c.flying || c.ride?.aloft ? 9 : c.ride ? 6 : 3) * Math.min(1, speed / 2); this.bank += (lean - this.bank) * (1 - Math.exp(-dt * 8));
    const spin = run?.definition.motion === 'spin', k = 1 - Math.exp(-dt * rate); r.pitch += (pitch - r.pitch) * k; r.roll += (roll + this.bank - r.roll) * k; r.yaw = spin || Math.abs(r.yaw) > 180 ? yaw : r.yaw + (yaw - r.yaw) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k; r.neck += (neck - r.neck) * k; r.stretch += (stretch - r.stretch) * k;
    if (scrub >= 0 && this.current) { this.current.paused = false; this.current.timeScale = 1; this.current.time = scrub; }
    if (scrub >= 0) { const a = this.current!; a.timeScale = 0; this.mixer.update(dt); } else { if (this.current && this.current.timeScale === 0) this.current.timeScale = 1; this.mixer.update(frozen ? 0 : dt); }
    const g = this.body.group, d = Math.PI / 180; g.rotation.set(r.pitch * d, r.yaw * d, r.roll * d, 'YXZ');
    if (frozen && !this.wasFrozen) this.hitTime = 0; this.wasFrozen = frozen;
    // leaning turns around the feet that stay on the ground, not around the middle
    g.position.set(frozen && !run ? Math.sin(performance.now() * 0.13) * 0.016 : 0, r.y + Math.abs(Math.sin(r.pitch * d)) * this.half + (this.shake > 0.05 ? Math.sin(this.time * 60) * 0.006 * this.shake : 0), r.z); this.shake *= 0.9;
    g.scale.set(1 / Math.sqrt(r.stretch), 1 / Math.sqrt(r.stretch), r.stretch);
    const share = (r.neck * d) / Math.max(1, this.applied.length); q.setFromEuler(euler.set(share, 0, 0)); for (const x of this.applied) { x.q.copy(q); x.o.quaternion.multiply(q); }
  }
  strikeSegment(base: Vector3, tip: Vector3): boolean {
    const m = this.c.attack?.definition.motion ?? ''; let o = m === 'tail' || m === 'spin' ? this.tail ?? this.tentacle ?? this.mouth : m === 'claw' || m === 'dive' || m === 'stomp' ? this.claw ?? this.head : m === 'lash' || m === 'grab' ? this.tentacle ?? this.head : this.mouth ?? this.tentacle ?? this.spine;
    o ??= this.tentacle ?? this.spine; o.localToWorld(base.set(0, 0, 0)); if (o === this.tail) o.localToWorld(tip.set(0, 0, -0.2)); else if (o === this.claw || o === this.tentacle) o.localToWorld(tip.set(0, -0.12, 0.06)); else o.localToWorld(tip.set(0, 0, 0.28)); return true;
  }
  muzzle(out: Vector3): Vector3 { const o = this.mouth ?? this.head ?? this.spine; return o.localToWorld(out.set(0, 0, 0.25)); }
  dispose(): void { this.unsaddle?.(); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.body.group); }
}
