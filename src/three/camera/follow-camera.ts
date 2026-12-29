import type { PerspectiveCamera } from 'three';
import { angleDelta, clamp, flatDistance, yawTo, type Arena, type CombatWorld, type Combatant, type Vec3 } from '../../core/index.js';

/** Everything adjustable. Metres, radians, seconds. */
export const CAMERA_DEFAULTS = {
  distance: 5, height: 0.92, shoulder: 0.35, fov: 55,
  aimDistance: 2.7, aimShoulder: 0.65, aimFov: 42,
  /** With a locked target: extra distance per metre between both, and the most it can add. */
  lockShoulder: 0.95, lockSpread: 0.28, lockMax: 2.8, lockPitch: -0.36, lockTurn: 6,
  minPitch: -1.25, maxPitch: 0.75,
  /** How much the camera drifts behind who walks, after `recentreDelay` without being touched. 0 turns it off. */
  recentre: 0.7, recentreDelay: 1.6,
  smooth: 14, radius: 0.22,
  /** No shake and no zoom kicks. */
  reducedMotion: false, shake: 1,
};
export type CameraOptions = typeof CAMERA_DEFAULTS;
const damp = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * (1 - Math.exp(-rate * dt));

/** Third person camera. Each frame: `rotate(look.yaw, look.pitch)`, then `update(seconds, player)`. */
export class FollowCamera {
  readonly options: CameraOptions;
  /** Where it looks. Pitch is positive upwards. */
  yaw = 0; pitch = -0.28;
  private readonly pivot: Vec3 = { x: 0, y: 0, z: 0 }; private ready = false;
  private distance: number; private shoulder: number; private untouched = 9;
  private readonly shakeOffset = [0, 0, 0]; private readonly shakeSpeed = [0, 0, 0]; private kick = 0;
  private readonly probe: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(readonly camera: PerspectiveCamera, public arena: Arena, options: Partial<CameraOptions> = {}) {
    this.options = { ...CAMERA_DEFAULTS, ...options }; this.distance = this.options.distance; this.shoulder = this.options.shoulder;
  }
  rotate(yaw: number, pitch: number): void {
    if (!yaw && !pitch) return;
    this.yaw = angleDelta(0, this.yaw + yaw); this.pitch = clamp(this.pitch + pitch, this.options.minPitch, this.options.maxPitch);
    if (Math.abs(yaw) + Math.abs(pitch) > 1e-3) this.untouched = 0;
  }
  /** Jumps to the character (start, teleport). */
  snap(c: Combatant): void { this.yaw = c.yaw; this.ready = false; this.update(1 / 60, c); }
  /** Pushes the view: `strength` 0 to 1, along the direction of the blow if given. */
  impulse(strength: number, yaw?: number): void {
    if (this.options.reducedMotion) return;
    const k = Math.min(1.5, strength) * 1.6 * this.options.shake, s = this.shakeSpeed;
    if (yaw === undefined) { s[1]! -= k; s[0]! += k * 0.4; } else { s[0]! += Math.sin(yaw) * k; s[2]! += Math.cos(yaw) * k; s[1]! -= k * 0.35; }
  }
  /** Opens (positive) or closes the field of view for an instant, degrees. */
  fovKick(degrees: number): void { if (!this.options.reducedMotion) this.kick = clamp(this.kick + degrees, -12, 12); }
  /** Reacts to the fight of `player` by itself. Returns the function that stops it. */
  listen(world: CombatWorld, player: Combatant): () => void {
    const { events } = world, off = [
      events.on('hit', (h) => { if (h.damage <= 0 || h.spec.damage === 0) return; if (h.target === player) this.impulse(0.45 + h.damage / 60, h.yaw); else if (h.attacker === player) { this.impulse(0.12 * Math.min(4, h.spec.damage), h.yaw); if (h.spec.damage >= 1.8) this.fovKick(-2.5); } }),
      events.on('block', (h) => { if (h.target === player) this.impulse(0.25, h.yaw); }),
      events.on('parry', (h) => { if (h.target === player || h.attacker === player) { this.impulse(0.25 + 0.3 * h.parryStrength); this.fovKick(-4 * h.parryStrength); } }),
      events.on('guardBreak', (e) => { if (e.combatant === player || e.by === player) { this.impulse(0.6); this.fovKick(5); } }),
      events.on('dodge', (e) => { if (e.combatant === player) this.fovKick(e.perfect ? 5 : 1.5); }),
      events.on('resonance', (e) => { if (e.by === player) { this.impulse(0.5); this.fovKick(5); } }),
      events.on('zone', ({ zone }) => { if (zone.definition.grow && flatDistance(zone.position, player.position) < 10) this.impulse(0.4); }),
    ];
    return () => { for (const f of off) f(); };
  }
  /** Direction for free aim: from the body to what is under the crosshair. */
  aim(c: Combatant): { yaw: number; pitch: number } {
    if (!c.aiming) return { yaw: this.yaw, pitch: this.pitch };
    const p = this.camera.position, cp = Math.cos(this.pitch), far = 22, x = p.x + Math.sin(this.yaw) * cp * far, y = p.y + Math.sin(this.pitch) * far, z = p.z + Math.cos(this.yaw) * cp * far, from = c.position;
    return { yaw: Math.atan2(x - from.x, z - from.z), pitch: Math.atan2(y - from.y - c.height * 0.75, Math.hypot(x - from.x, z - from.z)) };
  }

  update(seconds: number, c: Combatant): void {
    const o = this.options, dt = clamp(seconds || 0, 0, 0.1), p = c.position, target = c.lock, aiming = c.aiming; this.untouched += dt;
    let px = p.x, py = p.y + c.height * o.height, pz = p.z, distance = aiming ? o.aimDistance : o.distance * Math.max(0.8, c.height / 1.6), shoulder = aiming ? o.aimShoulder : o.shoulder;
    if (target && !aiming) {
      const gap = flatDistance(p, target.position), k = clamp(0.35 - gap * 0.012, 0.12, 0.35);
      // looks at a point between both, and steps back as they separate or the target grows
      px += (target.position.x - p.x) * k; pz += (target.position.z - p.z) * k; py += (target.position.y + target.height * 0.5 - py) * k * 0.6;
      distance += Math.min(o.lockMax, gap * o.lockSpread) + Math.max(0, target.height - 1.8) * 0.6; shoulder = o.lockShoulder;
      if (gap > 0.4 && this.untouched > 0.35) {
        this.yaw += angleDelta(this.yaw, yawTo(p, target.position)) * (1 - Math.exp(-o.lockTurn * dt));
        this.pitch = damp(this.pitch, clamp(o.lockPitch + (target.position.y - p.y) * 0.05, -0.6, 0.2), 3, dt);
      }
    } else if (target && aiming && this.untouched > 0.2) {
      const t = target.center; this.yaw += angleDelta(this.yaw, yawTo(p, target.position)) * (1 - Math.exp(-10 * dt)); this.pitch = damp(this.pitch, Math.atan2(t.y - py, flatDistance(p, t)), 8, dt);
    } else if (o.recentre && this.untouched > o.recentreDelay && c.state === 'free' && Math.hypot(c.velocity.x, c.velocity.z) > 1) {
      const d = angleDelta(this.yaw, c.yaw); if (Math.abs(d) < 2.2) this.yaw += d * (1 - Math.exp(-o.recentre * dt));
      this.pitch = damp(this.pitch, -0.26, o.recentre * 0.4, dt);
    }
    this.yaw = angleDelta(0, this.yaw);
    const q = this.pivot;
    if (!this.ready) { q.x = px; q.y = py; q.z = pz; this.distance = distance; this.ready = true; }
    q.x = damp(q.x, px, o.smooth, dt); q.z = damp(q.z, pz, o.smooth, dt); q.y = damp(q.y, py, o.smooth * 0.6, dt); this.shoulder = damp(this.shoulder, shoulder, 9, dt);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // shoulder first, then back; each stops at walls
    const side = this.free(q.x, q.y, q.z, -cos, 0, sin, this.shoulder), sx = q.x - cos * side, sz = q.z + sin * side, room = this.free(sx, q.y, sz, -sin * cp, -sp, -cos * cp, distance);
    this.distance = room < this.distance ? damp(this.distance, room, 30, dt) : damp(this.distance, room, 5, dt); if (this.distance > room) this.distance = Math.min(this.distance, room + 0.25);
    let x = sx - sin * cp * this.distance, y = q.y - sp * this.distance, z = sz - cos * cp * this.distance;
    const floor = this.arena.floor(x, z, Math.max(y, p.y) + 0.6); if (Number.isFinite(floor)) y = Math.max(y, floor + 0.25);

    // shake: a stiff damped spring
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps, s = this.shakeOffset, v = this.shakeSpeed;
    for (let n = 0; n < steps; n++) for (let i = 0; i < 3; i++) { v[i]! += (-900 * s[i]! - 26 * v[i]!) * h; s[i]! += v[i]! * h; }
    this.kick = damp(this.kick, 0, 9, dt); x += s[0]!; y += s[1]!; z += s[2]!;
    const { camera } = this; camera.position.set(x, y, z); camera.lookAt(x + sin * cp, y + sp, z + cos * cp);
    const fov = damp(camera.fov - this.lastKick, aiming ? o.aimFov : c.sprinting && !o.reducedMotion ? o.fov + 4 : o.fov, 9, dt) + this.kick; this.lastKick = this.kick;
    if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  private lastKick = 0;
  /** How far it can go from a point in a direction. */
  private free(x: number, y: number, z: number, dx: number, dy: number, dz: number, wanted: number): number {
    const from = this.probe, reach = wanted + this.options.radius; from.x = x; from.y = y; from.z = z;
    const open = (d: number): boolean => this.arena.clear(from, { x: x + dx * d, y: y + dy * d, z: z + dz * d });
    if (open(reach)) return wanted;
    let low = 0, high = reach; for (let i = 0; i < 6; i++) { const mid = (low + high) / 2; if (open(mid)) low = mid; else high = mid; }
    return clamp(low - this.options.radius, 0.05, wanted);
  }
}
