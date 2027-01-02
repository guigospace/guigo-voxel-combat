/** First person: the arms and the gun in front of the camera. A second body of which only the arms are drawn, placed so that the gun is where the eye expects it. */
import { Box3, Euler, Group, Matrix4, Quaternion, Vector3, type Material, type Mesh, type Object3D } from 'three';
import { clamp, type Combatant } from '../../core/index.js';
import type { Eye } from '../camera/follow-camera.js';
import { attackPhase } from './attack-phase.js';
import { GunMotion, Spring } from './gun-motion.js';
import { GUN_POSES, type GunPose } from './guns.js';
import { CH, CHANNELS, toPose, type Pose, type V3 } from './pose.js';
import { Skeleton, VOXEL } from './skeleton.js';
import { Tint } from './tint.js';

/** Metres from the eye to the hand that shoots: left, up and ahead. `hip` while walking, and how far it is with the sights at the eye, where the gun is always in the middle. */
export interface ViewHold { hip: V3; ahead: number; /** Has no sights to look through: it stays low. */ low?: boolean }
export const VIEW_HOLDS: Record<string, ViewHold> = {
  pistol: { hip: [-0.15, -0.24, 0.52], ahead: 0.56 }, smg: { hip: [-0.16, -0.28, 0.54], ahead: 0.46 }, rifle: { hip: [-0.17, -0.3, 0.54], ahead: 0.44 }, shotgun: { hip: [-0.17, -0.25, 0.54], ahead: 0.44 },
  sniper: { hip: [-0.17, -0.28, 0.52], ahead: 0.42 }, rocketLauncher: { hip: [-0.24, -0.36, 0.5], ahead: 0.55 }, minigun: { hip: [-0.2, -0.36, 0.5], ahead: 0.5, low: true },
};
/** What the gun does besides pointing ahead, added up: where the hand goes, and degrees (down, left, tilted to the right). */
const MOVES = {
  run: { to: [0.05, -0.07, -0.02], turn: [16, 42, -14] }, reload: { to: [0.05, 0.05, 0.02], turn: [-16, 14, 26] }, away: { to: [0, -0.5, -0.1], turn: [38, 0, 0] },
  windup: { to: [-0.07, -0.02, -0.1], turn: [-10, -14, 0] }, strike: { to: [0.16, 0.1, 0.2], turn: [-14, 74, 24] }, free: { to: [-0.05, -0.05, -0.03], turn: [8, -6, 0] },
} as const satisfies Record<string, { to: V3; turn: V3 }>;
/** Left hand alone, voxels from the other one: finding ammunition, casting or lifting someone, and holding a grenade. */
const POUCH: V3 = [9, -16, -4], REACH: V3 = [12, 7, 15], HOLD: V3 = [18, 11, 8];
/** From each hand to its shoulder. Nobody sees the shoulders, so they are wherever the arms look best: coming in from the lower corners. */
const RIGHT = new Vector3(-0.6, -0.6, -0.5).normalize(), LEFT = new Vector3(0.82, -0.5, -0.3).normalize(), SPAN = 0.9, BASE = new Vector3(0, 0, 10);

const smooth = (x: number): number => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
const D2R = Math.PI / 180, FLIP = new Matrix4().makeRotationY(Math.PI), GRIP = new Vector3(), AT = new Vector3(), SPOT = new Vector3(), BACK = new Matrix4(), EULER = new Euler(0, 0, 0, 'YXZ'), TURN = new Quaternion(), ONE = new Vector3(1, 1, 1);

/** Drawn over everything, whatever wall is near, and with its own field of view. */
function inFront(m: Material, zoom: { value: number }): void {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); shader.uniforms['viewZoom'] = zoom;
    shader.vertexShader = `uniform float viewZoom;\n${shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.xy *= viewZoom; gl_Position.z = max(gl_Position.z + gl_Position.w, 0.0) * 0.02 - gl_Position.w;')}`;
  };
  m.customProgramCacheKey = function () { return `${key.call(this)}|view`; };
}

export class ViewArms {
  /** Goes anywhere in the scene: it follows the camera by itself. */
  readonly group = new Group();
  private readonly rig = new Group(); private readonly skeleton: Skeleton; private readonly tint: Tint; private readonly action: GunMotion; private readonly mesh: Mesh; private readonly gun: GunPose; private readonly hold: ViewHold;
  private readonly still: Pose; private readonly rest: Vector3; private readonly hand = new Vector3(); private readonly p: Pose = new Float64Array(CHANNELS); private readonly zoom = { value: 1 }; private readonly sight: number;
  private time = 0; private step = 0; private runK = 0; private reachK = 0; private throwK = 0; private awayK = 1; private lagYaw = 0; private lagPitch = 0; private lastYaw = 0; private lastPitch = 0; private released = 9; private fall = 0; private readonly bounce = new Spring(190, 20); private eye: Eye | null = null;

  constructor(private readonly c: Combatant, private readonly character: { group: Object3D; dispose(): void }, scale: number) {
    const root = character.group; this.skeleton = new Skeleton(root); this.mesh = root.getObjectByName('ArmaD')!.children.find((o) => (o as Mesh).isMesh) as Mesh;
    const archetype = this.mesh.userData['archetype'] as string; this.gun = GUN_POSES[archetype]!; this.hold = VIEW_HOLDS[archetype] ?? VIEW_HOLDS['rifle']!; this.action = new GunMotion(c, root, this.gun);
    this.skeleton.second = { point: new Vector3(...this.gun.second), bow: false }; this.still = toPose({ tipR: [0, 0, 1], edgeR: [0, 1, 0], grip: 1 }); const [x, y, z] = this.gun.second; this.rest = new Vector3(-x, z, y);
    const { right } = this.skeleton; right.shoulder.copy(BASE).addScaledVector(RIGHT, right.length * SPAN); right.upper.position.copy(right.shoulder).multiplyScalar(VOXEL);
    const arms = new Set<Object3D>(); for (const n of ['BracoD', 'BracoE']) root.getObjectByName(n)!.traverse((o) => { arms.add(o); });
    root.traverse((o) => { if ((o as Mesh).isMesh && !arms.has(o)) o.visible = false; });
    // the line of sight passes just over the highest part of the gun
    let top = 0; const box = new Box3(); this.mesh.traverse((o) => { const m = o as Mesh; if (!m.isMesh || m.parent?.name === 'Clarao') return; m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox!); top = Math.max(top, box.max.z + (m === this.mesh ? 0 : m.parent!.position.z)); }); this.sight = (top + 0.5 * VOXEL) * scale;
    this.tint = new Tint(root); for (const m of this.tint.all) inFront(m, this.zoom);
    // the shadow on the ground is the one of the whole body, that is not drawn: it would darken the arms
    root.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    const body = new Group(); body.scale.setScalar(scale); body.add(root); this.rig.add(body); this.group.add(this.rig); this.group.matrixWorldAutoUpdate = false; this.rig.matrixAutoUpdate = false; this.group.name = 'ViewArms'; this.group.visible = false;
  }
  /** Comes up from below: the view just became this one, or the weapon was just drawn. */
  raise(): void { this.awayK = 1; }

  update(dt: number, eye: Eye): void {
    const { c, p, action } = this, g = c.gun, near = (now: number, to: number, rate: number): number => now + (to - now) * (1 - Math.exp(-dt * rate)); this.eye = eye; this.time += dt; action.step(dt);
    const aim = g ? smooth(g.aimed) * (this.hold.low ? 0.3 : 1) : 0, run = c.attack, speed = Math.hypot(c.velocity.x, c.velocity.z), t = c.throwing; this.released = c.casting ? 0 : this.released + dt;
    this.runK = near(this.runK, c.sprinting && !run && speed > 1 && !(g && g.hot > 0) ? 1 : 0, 10); this.reachK = near(this.reachK, c.casting || this.released < 0.25 || c.helping ? 1 : 0, 14); this.throwK = near(this.throwK, t ? 1 : 0, 16);
    this.awayK = near(this.awayK, c.swapTime > 0 || c.tending || c.dragging || c.postureTime > 0.12 ? 1 : 0, c.swapTime > 0 ? 18 : 11);
    // ---- hands ----
    const { away, push } = action.hand; this.hand.copy(this.rest); p.set(this.still); for (const [v, k] of [[POUCH, away], [REACH, this.reachK], [t?.phase === 'throw' ? REACH : HOLD, this.throwK]] as const) { this.hand.lerp(SPOT.set(...v), k); p[CH.grip]! *= 1 - k; }
    this.skeleton.second!.point.y = this.gun.second[1] - action.pump; this.reach(); this.skeleton.apply(p, this.time);
    // ---- where the gun is ----
    const { hip, ahead } = this.hold, turn: [number, number, number] = [0, 0, 0]; AT.set(hip[0] * (1 - aim), hip[1] + (-this.sight - hip[1]) * aim, hip[2] + (ahead - hip[2]) * aim);
    const add = (m: { to: V3; turn: V3 }, k: number): void => { AT.x += m.to[0] * k; AT.y += m.to[1] * k; AT.z += m.to[2] * k; for (let i = 0; i < 3; i++) turn[i]! += m.turn[i]! * k; };
    add(MOVES.run, this.runK); add(MOVES.reload, action.reloading); add(MOVES.away, this.awayK); add(MOVES.free, Math.max(this.reachK, this.throwK)); AT.y += 0.03 * push;
    if (run) { const d = run.definition, u = attackPhase(run.time, d.windup, d.active, d.recovery), blow = smooth((u + 0.35) / 0.35) * (1 - smooth(u - 1)); add(MOVES.windup, smooth((u + 1) / 0.5) * (1 - smooth((u + 0.35) / 0.35))); add(MOVES.strike, blow); }
    const kick = action.kick.x, calm = 1 - 0.65 * aim; AT.z -= kick * this.gun.back * 0.55 * calm; AT.y += kick * 0.012 * calm; turn[0] -= kick * this.gun.up * 0.55 * calm;
    this.swing(dt, eye, speed, 1 - 0.88 * aim, turn);
    // ---- in front of the camera ----
    const { camera } = eye; camera.updateMatrixWorld(); this.zoom.value = Math.tan((camera.fov * D2R) / 2) / Math.tan((eye.fov * D2R) / 2);
    this.rig.matrix.identity(); this.group.matrixWorld.identity(); this.rig.updateMatrixWorld(true); GRIP.setFromMatrixPosition(this.mesh.matrixWorld);
    TURN.setFromEuler(EULER.set(turn[0] * D2R, turn[1] * D2R, turn[2] * D2R)); this.rig.matrix.compose(AT, TURN, ONE).multiply(BACK.makeTranslation(-GRIP.x, -GRIP.y, -GRIP.z));
    this.group.matrixWorld.multiplyMatrices(camera.matrixWorld, FLIP); this.rig.updateMatrixWorld(true); this.tint.update(dt);
  }
  /** Both shoulders and both hands, for the left one where `hand` says. Its shoulder goes most of the way with it. */
  private reach(): void {
    const { left, right, armUnit } = this.skeleton, { p } = this; left.shoulder.copy(BASE).add(this.rest).addScaledVector(LEFT, left.length * SPAN).addScaledVector(SPOT.subVectors(this.hand, this.rest), 0.7); left.upper.position.copy(left.shoulder).multiplyScalar(VOXEL);
    SPOT.addVectors(left.shoulder, right.shoulder).multiplyScalar(0.5); p[CH.handR] = (BASE.x - SPOT.x) / armUnit; p[CH.handR + 1] = (BASE.y - SPOT.y) / armUnit; p[CH.handR + 2] = (BASE.z - SPOT.z) / armUnit; p[CH.handL] = p[CH.handR]! + this.hand.x / armUnit; p[CH.handL + 1] = p[CH.handR + 1]! + this.hand.y / armUnit; p[CH.handL + 2] = p[CH.handR + 2]! + this.hand.z / armUnit;
  }
  /** Steps, landings, and the weight of the gun when the view turns. */
  private swing(dt: number, eye: Eye, speed: number, loose: number, turn: [number, number, number]): void {
    const { c } = this, k = eye.bob * loose, i = c.intent, wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    this.lagYaw = clamp((this.lagYaw + wrap(i.aimYaw - this.lastYaw)) * Math.exp(-dt * 11), -0.16, 0.16); this.lagPitch = clamp((this.lagPitch + i.aimPitch - this.lastPitch) * Math.exp(-dt * 11), -0.16, 0.16); this.lastYaw = i.aimYaw; this.lastPitch = i.aimPitch;
    if (!c.grounded) this.fall = Math.max(0, -c.velocity.y); else if (this.fall > 0) { this.bounce.v -= 0.25 + Math.min(1.4, this.fall * 0.16); this.fall = 0; } this.bounce.step(Math.min(dt, 1 / 30));
    const pace = c.grounded && c.state !== 'dodge' ? Math.min(1.5, speed / 3.4) : 0; this.step += dt * (5 + 1.5 * Math.min(6, speed));
    const s = Math.sin(this.step), d = Math.abs(Math.cos(this.step)); AT.x += (s * 0.013 * pace - this.lagYaw * 0.22) * k; AT.y += ((d * 0.018 - 0.009) * pace + Math.sin(this.time * 1.9) * 0.0022 - this.lagPitch * 0.18 + this.bounce.x) * k;
    turn[2] += s * 1.6 * pace * k; turn[1] -= this.lagYaw * 22 * k; turn[0] += this.lagPitch * 18 * k;
  }
  /** Seen from the camera, `out` goes where it is drawn: the arms have their own field of view. */
  private drawn(out: Vector3): Vector3 { const { camera } = this.eye!; camera.worldToLocal(out); out.x *= this.zoom.value; out.y *= this.zoom.value; return camera.localToWorld(out); }
  muzzle(out: Vector3): Vector3 { const at = (this.mesh.userData['points'] as Record<string, Vector3 | undefined> | undefined)?.['fire']; return this.drawn(this.c.casting || !at ? this.skeleton.left.fore.localToWorld(out.set(0, -0.22, 0)) : this.mesh.localToWorld(out.copy(at))); }
  offHand(out: Vector3): Vector3 { return this.drawn(this.skeleton.left.fore.localToWorld(out.set(0, -0.3, 0))); }
  flash(color: number, seconds: number): void { this.tint.flash(color, seconds); }
  setOpacity(v: number): void { this.tint.setOpacity(v); }
  dispose(): void { this.group.removeFromParent(); this.tint.dispose(); this.character.dispose(); }
}
