import type { PerspectiveCamera } from 'three';
import { paceOf, THROW_RULES, angleDelta, clamp, flatDistance, muzzleOf, scoped, sightOf, yawTo, type Arena, type CombatWorld, type Combatant, type Vec3 } from '../../core/index.js';

/** Everything adjustable. Metres, radians, seconds. */
export const CAMERA_DEFAULTS = {
  distance: 5, height: 0.92, shoulder: 0.35, fov: 55,
  /** With a firearm in the hands, so that the crosshair is not behind the body. */
  gunDistance: 3.4, gunShoulder: 0.65,
  /** Aiming. Firearms use the field of view of their sight, multiplied by `sightZoom`. */
  aimDistance: 2.7, aimShoulder: 0.65, aimFov: 42, sightZoom: 1,
  /** Metres it goes down with who crouches; and lying, its height above the ground, distance and shoulder. */
  crouchDrop: 0.4, proneHeight: 0.75, proneDistance: 3, proneShoulder: 0.6,
  /** Hiding behind something: distance, height of the view (of a standing body, so that it sees over low walls) and shoulder. */
  coverDistance: 3.3, coverHeight: 0.98, coverShoulder: 0.75,
  /** Riding: distance, how much more at full gallop, shoulder, extra degrees of view at a gallop, and how fast it goes behind the mount. */
  rideDistance: 6.2, rideSpread: 1.4, rideShoulder: 0.55, rideFov: 10, rideTurn: 2,
  /** First person, with a firearm: height of the eyes, field of view, that of the arms and the gun (it does not change with the sights), how much they swing, and seconds to go from one view to the other. */
  eyeHeight: 0.92, eyeFov: 65, armsFov: 52, bob: 1, viewTime: 0.25,
  /** Which shoulder it looks over: 1 right, -1 left. */
  side: 1,
  /** Speed of the view, and that while aiming with no zoom; scopes slow it down by themselves. */
  sensitivity: 1, aimSensitivity: 0.7,
  /** How much of the recoil and of the swaying of scopes is felt. */
  recoil: 1, sway: 1,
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
export type CameraMode = 'walk' | 'gun' | 'aim' | 'scope' | 'lock' | 'prone' | 'cover' | 'ride' | 'first';
export type CameraView = 'third' | 'first';
/** What `Actor.look` needs to draw the arms of who sees through its own eyes. */
export interface Eye { readonly camera: PerspectiveCamera; /** False behind the glass of a scope. */ readonly arms: boolean; readonly fov: number; readonly bob: number }
/** Nearer than this the camera is inside the head. */
const INSIDE = 0.72;
const damp = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * (1 - Math.exp(-rate * dt));

/** Third person camera that, with a firearm, can also be first person. Each frame: `rotate(look.yaw, look.pitch)`, then `update(seconds, player)`. */
export class FollowCamera {
  /** What the player prefers. First person only happens with a firearm in the hands and on its feet: the rest of the time it looks from behind and comes back by itself. */
  view: CameraView = 'third';
  toggleView(): CameraView { return (this.view = this.view === 'third' ? 'first' : 'third'); }
  readonly options: CameraOptions;
  /** Where it looks. Pitch is positive upwards. */
  yaw = 0; pitch = -0.28;
  private readonly pivot: Vec3 = { x: 0, y: 0, z: 0 }; private ready = false;
  private distance: number; private shoulder: number; private untouched = 9;
  private readonly shakeOffset = [0, 0, 0]; private readonly shakeSpeed = [0, 0, 0]; private kick = 0;
  /** What it is doing now, and one to force while its numbers are adjusted. */
  mode: CameraMode = 'walk'; preview: CameraMode | null = null;
  /** This one is between the camera and `player`, too near to see past: do not draw it. */
  blocks(c: Combatant, player: Combatant): boolean {
    if (c === player || c.team !== player.team || c.fallen || player.mount === c) return false; const a = this.camera.position; if (this.eyeK > INSIDE) return Math.hypot(c.position.x - a.x, c.position.z - a.z) < 0.35; const bx = player.position.x - a.x, bz = player.position.z - a.z, x = c.position.x - a.x, z = c.position.z - a.z, long = bx * bx + bz * bz, u = long > 0 ? (x * bx + z * bz) / long : 0;
    return Math.hypot(x, z) < 1.6 || (u > -0.1 && u < 0.85 && Math.hypot(x - bx * u, z - bz * u) < 0.75);
  }
  /** Looking through its own eyes, or through a scope: the body of the player is not drawn. */
  get firstPerson(): boolean { return this.mode === 'scope' || this.eyeK > INSIDE; }
  /** For `Actor.look`, after `update`: null while the whole body is seen. */
  get eye(): Eye | null { const { camera, options: o } = this; return this.firstPerson ? { camera, arms: this.mode !== 'scope', fov: o.armsFov, bob: o.reducedMotion ? 0 : o.bob } : null; }
  /** 0 behind, 1 at the eyes. */
  private eyeK = 0; private eyeY = 0; private near = false;
  private eyes(c: Combatant): boolean { return (this.preview ? this.preview === 'first' : this.view === 'first') && c.gun !== null && c.alive && !this.flight && c.state !== 'broken' && !(c.state === 'stun' && (c.stun === 'knockdown' || c.stun === 'launch')); }
  private tilt(pitch: number): number { const { minPitch, maxPitch } = this.options, k = this.eyeK; return clamp(pitch, minPitch + (Math.min(minPitch, -1.45) - minPitch) * k, maxPitch + (Math.max(maxPitch, 1.4) - maxPitch) * k); }
  private world: CombatWorld | null = null; private side: number; private back = 0; private time = 0; private swayYaw = 0; private swayPitch = 0;
  private readonly probe: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(readonly camera: PerspectiveCamera, public arena: Arena, options: Partial<CameraOptions> = {}) {
    this.options = { ...CAMERA_DEFAULTS, ...options }; this.distance = this.options.distance; this.shoulder = this.options.shoulder; this.side = this.options.side;
  }
  rotate(yaw: number, pitch: number): void {
    if (!yaw && !pitch) return;
    const o = this.options, k = o.sensitivity * (this.near ? o.aimSensitivity * Math.min(1, this.camera.fov / o.aimFov) : 1); yaw *= k; pitch *= k;
    // pulling down against the recoil uses it up
    if (pitch < 0) this.back = Math.max(0, this.back + pitch);
    this.yaw = angleDelta(0, this.yaw + yaw); this.pitch = this.tilt(this.pitch + pitch);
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
  private watched: Combatant | null = null; private flight: { x: number; y: number; z: number; time: number; long: number } | null = null;
  /** The player passed to `player`: flies there. */
  follow(player: Combatant): void {
    this.watched = player; const q = this.pivot, p = player.seen; this.untouched = 9; this.back = 0;
    this.flight = this.ready ? { x: q.x, y: q.y, z: q.z, time: 0, long: clamp(0.3 + Math.hypot(p.x - q.x, p.z - q.z) * 0.025, 0.35, 0.8) } : null;
  }
  listen(world: CombatWorld, player: Combatant): () => void {
    this.world = world; this.watched = player;
    const { events } = world, off = [
      events.on('shot', (e) => {
        if (e.combatant !== this.watched) return;
        const k = (Math.PI / 180) * this.options.recoil, up = e.up * k; this.pitch = this.tilt(this.pitch + up); this.back += up * 0.65; this.yaw = angleDelta(0, this.yaw + e.side * k);
        if (e.up > 2) { this.impulse(0.1 * e.up, this.yaw + Math.PI); this.fovKick(1.5); }
      }),
      events.on('zone', ({ zone }) => { if (zone.definition.look === 'explosion') this.impulse(clamp(1.6 - flatDistance(zone.position, this.watched!.position) / 9, 0, 1.4)); }),
      events.on('hit', (h) => { if (h.damage <= 0 || h.spec.damage === 0) return; if (h.target === this.watched) this.impulse(0.45 + h.damage / 60, h.yaw); else if (h.attacker === this.watched) { this.impulse(0.12 * Math.min(4, h.spec.damage), h.yaw); if (h.spec.damage >= 1.8) this.fovKick(-2.5); } }),
      events.on('block', (h) => { if (h.target === this.watched) this.impulse(0.25, h.yaw); }),
      events.on('parry', (h) => { if (h.target === this.watched || h.attacker === this.watched) { this.impulse(0.25 + 0.3 * h.parryStrength); this.fovKick(-4 * h.parryStrength); } }),
      events.on('guardBreak', (e) => { if (e.combatant === this.watched || e.by === this.watched) { this.impulse(0.6); this.fovKick(5); } }),
      events.on('dodge', (e) => { if (e.combatant === this.watched) this.fovKick(e.perfect ? 5 : 1.5); }),
      events.on('resonance', (e) => { if (e.by === this.watched) { this.impulse(0.5); this.fovKick(5); } }),
      events.on('zone', ({ zone }) => { if (zone.definition.grow && flatDistance(zone.position, this.watched!.position) < 10) this.impulse(0.4); }),
    ];
    return () => { for (const f of off) f(); };
  }
  /** Direction for free aim: from the body to what is under the crosshair. */
  aim(c: Combatant): { yaw: number; pitch: number; face: boolean } { return { ...this.point(c), face: this.eyeK > INSIDE }; }
  private point(c: Combatant): { yaw: number; pitch: number } {
    if (c.throwing) {
      // to the point of the ground under the crosshair, even with a wall in between: a grenade goes over it
      const p = this.camera.position, high = Math.max(0.3, p.y - c.position.y), t = Math.min(60, high / Math.max(0.005, Math.tan(-this.pitch))), x = p.x + Math.sin(this.yaw) * t - c.position.x, z = p.z + Math.cos(this.yaw) * t - c.position.z, ahead = x * Math.sin(this.yaw) + z * Math.cos(this.yaw);
      return ahead < THROW_RULES.near ? { yaw: this.yaw, pitch: -Math.atan2(THROW_RULES.eye, THROW_RULES.near) } : { yaw: Math.atan2(x, z), pitch: -Math.atan2(THROW_RULES.eye, Math.hypot(x, z)) };
    }
    if (c.gun) {
      // from the muzzle to whatever is under the crosshair, at any distance
      const p = this.camera.position, yaw = this.yaw + this.swayYaw, pitch = this.pitch + this.swayPitch, cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp, skip = Math.max(0, (c.position.x - p.x) * dx + (c.position.z - p.z) * dz) + 0.6, start = { x: p.x + dx * skip, y: p.y + dy * skip, z: p.z + dz * skip };
      const d = this.world ? this.world.raycast(c, start, yaw, pitch, 90) : 40, m = muzzleOf(c, yaw), x = start.x + dx * d, y = start.y + dy * d, z = start.z + dz * d, ahead = (x - m.x) * dx + (z - m.z) * dz;
      if (ahead < 0.8) return { yaw, pitch };
      return { yaw: Math.atan2(x - c.position.x, z - c.position.z), pitch: Math.atan2(y - m.y, Math.hypot(x - m.x, z - m.z)) };
    }
    if (!c.aiming) return { yaw: this.yaw, pitch: this.pitch };
    const p = this.camera.position, cp = Math.cos(this.pitch), far = 22, x = p.x + Math.sin(this.yaw) * cp * far, y = p.y + Math.sin(this.pitch) * far, z = p.z + Math.cos(this.yaw) * cp * far, from = c.position;
    return { yaw: Math.atan2(x - from.x, z - from.z), pitch: Math.atan2(y - from.y - c.height * 0.75, Math.hypot(x - from.x, z - from.z)) };
  }

  update(seconds: number, c: Combatant): void {
    const o = this.options, dt = clamp(seconds || 0, 0, 0.1), p = c.seen, target = c.lock, first = this.eyes(c), mode = (this.preview === 'first' ? null : this.preview) ?? (scoped(c) ? 'scope' : c.aiming ? 'aim' : c.mount && !c.lock ? 'ride' : c.cover ? 'cover' : c.prone ? 'prone' : c.lock ? 'lock' : c.gun ? 'gun' : 'walk'), aiming = mode === 'aim' || mode === 'scope', sight = c.gun && aiming ? sightOf(c) : null; this.mode = first && mode !== 'scope' ? 'first' : mode; this.near = aiming; const pace = c.mount ? paceOf(c.mount) : 0; this.untouched += dt; this.time += dt;
    const lift = mode === 'cover' ? c.height * o.coverHeight : c.prone ? o.proneHeight : c.height * o.height - (c.crouching ? o.crouchDrop : 0), size = Math.max(0.8, c.height / 1.6), back = this.back * (1 - Math.exp(-7 * dt)); this.back -= back; this.pitch -= back;
    let px = p.x, py = p.y + lift, pz = p.z, distance = aiming ? o.aimDistance + (c.mount ? 1.3 : 0) : mode === 'ride' ? o.rideDistance + (c.mount?.ride?.aloft ? 1.6 : 0) + o.rideSpread * pace : mode === 'cover' ? o.coverDistance : mode === 'prone' ? o.proneDistance : mode === 'gun' ? o.gunDistance * size : o.distance * size, shoulder = aiming ? o.aimShoulder + (c.mount ? 0.35 : 0) : mode === 'ride' ? o.rideShoulder : mode === 'cover' ? o.coverShoulder : mode === 'prone' ? o.proneShoulder : mode === 'gun' ? o.gunShoulder : o.shoulder;
    this.eyeK = o.reducedMotion || !this.ready ? Number(first) : clamp(this.eyeK + (first ? dt : -dt) / Math.max(0.01, o.viewTime), 0, 1); this.pitch = this.tilt(this.pitch);
    if (first) {
      // only the hand turns the view, except to keep a locked target in the middle
      if (target && this.untouched > 0.2) { const t = target.center; this.yaw += angleDelta(this.yaw, yawTo(p, target.position)) * (1 - Math.exp(-10 * dt)); this.pitch = damp(this.pitch, Math.atan2(t.y - this.camera.position.y, flatDistance(p, t)), 8, dt); }
    } else if (target && mode === 'lock') {
      const gap = flatDistance(p, target.position), k = clamp(0.35 - gap * 0.012, 0.12, 0.35);
      // looks at a point between both, and steps back as they separate or the target grows
      px += (target.position.x - p.x) * k; pz += (target.position.z - p.z) * k; py += (target.position.y + target.height * 0.5 - py) * k * 0.6;
      if (c.mount) distance += 1.4;
      distance += Math.min(o.lockMax, gap * o.lockSpread) + Math.max(0, target.height - 1.8) * 0.6; shoulder = o.lockShoulder;
      if (gap > 0.4 && this.untouched > 0.35) {
        this.yaw += angleDelta(this.yaw, yawTo(p, target.position)) * (1 - Math.exp(-o.lockTurn * dt));
        this.pitch = damp(this.pitch, clamp(o.lockPitch + (target.position.y - p.y) * 0.05, -0.6, 0.2), 3, dt);
      }
    } else if (target && aiming && this.untouched > 0.2) {
      const t = target.center; this.yaw += angleDelta(this.yaw, yawTo(p, target.position)) * (1 - Math.exp(-10 * dt)); this.pitch = damp(this.pitch, Math.atan2(t.y - py, flatDistance(p, t)), 8, dt);
    } else if (mode === 'ride' && o.recentre && this.untouched > 0.7 && pace > 0.12 && c.state === 'free' && !(c.gun && c.gun.hot > 0)) {
      // behind the mount, so that holding a side draws a circle
      const d = angleDelta(this.yaw, c.mount!.yaw); if (Math.abs(d) < 2.4) this.yaw += d * (1 - Math.exp(-o.rideTurn * dt)); this.pitch = damp(this.pitch, -0.24, 1, dt);
    } else if (o.recentre && !c.mount && !c.gun && this.untouched > o.recentreDelay && c.state === 'free' && Math.hypot(c.velocity.x, c.velocity.z) > 1) {
      const d = angleDelta(this.yaw, c.yaw); if (Math.abs(d) < 2.2) this.yaw += d * (1 - Math.exp(-o.recentre * dt));
      this.pitch = damp(this.pitch, -0.26, o.recentre * 0.4, dt);
    }
    this.yaw = angleDelta(0, this.yaw);
    const q = this.pivot;
    if (!this.ready) { q.x = px; q.y = py; q.z = pz; this.distance = distance; this.ready = true; }
    q.x = damp(q.x, px, o.smooth, dt); q.z = damp(q.z, pz, o.smooth, dt); q.y = damp(q.y, py, o.smooth * 0.6, dt);
    // between two characters: a smooth trip, through walls
    const fly = this.flight; if (fly) { const u = Math.min(1, (fly.time += dt) / fly.long), k = u * u * (3 - 2 * u); q.x = fly.x + (px - fly.x) * k; q.y = fly.y + (py - fly.y) * k + Math.sin(u * Math.PI) * 0.6; q.z = fly.z + (pz - fly.z) * k; if (u >= 1) this.flight = null; }
    this.shoulder = damp(this.shoulder, shoulder, 9, dt); this.side = damp(this.side, this.edge(c) || Math.sign(o.side) || 1, 9, dt);

    // breathing moves scopes: less crouched, much less lying
    const drift = mode === 'scope' && !o.reducedMotion ? ((sight?.scope?.sway ?? 0.25) * o.sway * (c.prone ? 0.25 : c.crouching ? 0.6 : 1) * Math.PI) / 180 : 0; this.swayYaw = damp(this.swayYaw, Math.sin(this.time * 0.9) * drift, 6, dt); this.swayPitch = damp(this.swayPitch, Math.sin(this.time * 1.7 + 1) * drift * 0.8, 6, dt);
    const yaw = this.yaw + this.swayYaw, pitch = this.pitch + this.swayPitch, sin = Math.sin(yaw), cos = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // shoulder first, then back; each stops at walls
    const side = fly ? this.shoulder * this.side : this.free(q.x, q.y, q.z, -cos * Math.sign(this.side), 0, sin * Math.sign(this.side), this.shoulder * Math.abs(this.side)) * Math.sign(this.side), sx = q.x - cos * side, sz = q.z + sin * side, room = fly ? distance : this.free(sx, q.y, sz, -sin * cp, -sp, -cos * cp, distance);
    this.distance = room < this.distance ? damp(this.distance, room, 30, dt) : damp(this.distance, room, 5, dt); if (this.distance > room) this.distance = Math.min(this.distance, room + 0.25);
    let x = sx - sin * cp * this.distance, y = q.y - sp * this.distance, z = sz - cos * cp * this.distance;
    const floor = this.arena.floor(x, z, Math.max(y, p.y) + 0.6); if (Number.isFinite(floor)) y = Math.max(y, floor + 0.25);
    // the eyes go down with the body, and look over whatever is low enough to shoot over
    const high = c.prone ? 0.44 : Math.max(c.height * (o.eyeHeight - (c.crouching ? 0.22 : 0)), c.cover?.low ? c.cover.height + 0.12 : 0); this.eyeY = this.eyeK > 0 && this.ready ? damp(this.eyeY, high, 13, dt) : high;
    if (this.eyeK > 0) { const k = this.eyeK * this.eyeK * (3 - 2 * this.eyeK); x += (p.x - x) * k; y += (p.y + this.eyeY - y) * k; z += (p.z - z) * k; }
    // the eye is behind the glass, where shots come from
    else if (mode === 'scope') { const eye = muzzleOf(c, yaw); x = p.x; y = eye.y + 0.06; z = p.z; }

    // shake: a stiff damped spring
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps, s = this.shakeOffset, v = this.shakeSpeed;
    for (let n = 0; n < steps; n++) for (let i = 0; i < 3; i++) { v[i]! += (-900 * s[i]! - 26 * v[i]!) * h; s[i]! += v[i]! * h; }
    this.kick = damp(this.kick, 0, 9, dt); x += s[0]!; y += s[1]!; z += s[2]!;
    const { camera } = this; camera.position.set(x, y, z); camera.lookAt(x + sin * cp, y + sp, z + cos * cp);
    const wide = first ? o.eyeFov : o.fov, fov = damp(camera.fov - this.lastKick, sight ? clamp(sight.fov * o.sightZoom, 3, 100) : aiming ? o.aimFov : c.sprinting && !o.reducedMotion ? wide + 4 : o.reducedMotion ? wide : wide + o.rideFov * pace ** 2, sight ? 14 : 9, dt) + this.kick; this.lastKick = this.kick;
    if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  /** Behind a tall wall the view goes to the side that is open: 1 right, -1 left, 0 leaves it as chosen. */
  private edge(c: Combatant): number { const v = c.cover; return !v || v.peek === 'over' || (v.low && !v.peek) || Math.abs(angleDelta(v.yaw, this.yaw)) > 1.4 ? 0 : v.peek ? (v.peek === 'left' ? -1 : 1) : -v.side; }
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
