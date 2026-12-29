/** Thrown explosives: held to aim, let go to throw. The arc is chosen for the distance, so where it lands can be shown before. */
import type { ProjectileDefinition, ZoneDefinition } from './attack.js';
import type { Combatant } from './combatant.js';
import { COVER_RULES } from './cover.js';
import { Registry } from './registry.js';
import { clamp, flatDistance, yawTo, type Vec3 } from './types.js';
import type { CombatWorld } from './world.js';

export interface GrenadeDefinition {
  id: string; name: string;
  /** The most one can carry. */
  carry: number;
  /** Furthest throw and reach of the explosion, metres. */
  range: number; radius: number;
  /** Points, whatever the weapon in the hands; and what it takes from the guard. */
  damage: number; guard: number;
  /** m/s²: more makes it fall faster. */
  gravity: number;
  look: string;
  /** Left where it lands instead of an explosion. */
  zone?: ZoneDefinition;
}
export const grenades = new Registry<GrenadeDefinition>('grenade');
grenades.register({ id: 'frag', name: 'Granada', carry: 4, range: 20, radius: 3.6, damage: 60, guard: 60, gravity: 18, look: 'grenade' });
/** Eight seconds of cloud. Thick: from outside nobody sees in, nor through. */
export const SMOKE: ZoneDefinition = { radius: 3.4, duration: 8, height: 2.8, smoke: true, look: 'smoke', hit: { damage: 0 } };
grenades.register({ id: 'smoke', name: 'Fumaça', carry: 3, range: 20, radius: SMOKE.radius, damage: 0, guard: 0, gravity: 18, look: 'canister', zone: SMOKE });

/** Tunable numbers, like `RULES`. Seconds, metres and degrees. */
export const THROW_RULES = {
  /** Held for less than this, it is not thrown: a tap by mistake costs nothing. */
  hold: 0.15,
  /** From letting go until it leaves the hand, and until the hands are free again. */
  windup: 0.12, time: 0.38,
  /** Part of the walking speed kept while aiming. */
  speed: 0.6,
  /** Nearest throw, and the angle of the shortest and of the longest one. */
  near: 2.5, steep: 62, flat: 38,
  /** `intent.aimPitch` tells the distance: it points at the ground from this height. */
  eye: 2,
};
export interface ThrowState {
  /** A smoke instead of what explodes. */
  smoke: boolean;
  phase: 'aim' | 'throw';
  /** Seconds in the phase. */
  time: number;
  yaw: number; distance: number;
  /** It already left the hand. */
  gone: boolean;
  /** The aim button was already down when it started: only a new press gives it up. */
  guard: boolean;
}
export interface ThrowPath {
  points: Vec3[];
  /** Where it explodes. */
  end: Vec3; radius: number;
  /** Who would be hurt if nobody moved. */
  caught: Combatant[];
}

const handOf = (c: Combatant): Vec3 => ({ x: c.position.x, y: c.position.y + (c.prone ? 0.5 : c.crouching ? c.top + 0.25 : c.height), z: c.position.z });
/** What is in the hand, or would be. */
export const heldGrenade = (c: Combatant): GrenadeDefinition | null => ((c.throwing ? c.throwing.smoke : c.intent.smoke) ? grenades.get('smoke') : c.grenade);
/** Where a throw would go now: to who is locked, or to the point of the ground that is looked at. */
export function grenadeAim(c: Combatant): { yaw: number; distance: number } {
  const far = heldGrenade(c)?.range ?? 20, at = c.intent.throwAt, t = c.lock?.alive && !(c.throwing?.smoke ?? c.intent.smoke) ? c.lock : null;
  if (at) return { yaw: yawTo(c.position, at), distance: clamp(flatDistance(c.position, at), THROW_RULES.near, far) };
  if (t) return { yaw: yawTo(c.position, t.position), distance: clamp(flatDistance(c.position, t.position), THROW_RULES.near, far) };
  const down = Math.tan(-c.intent.aimPitch); return { yaw: c.intent.aimYaw, distance: down > 0.01 ? clamp(THROW_RULES.eye / down, THROW_RULES.near, far) : far };
}
/** The speed that covers the distance, with an arc that is higher the nearer it goes. */
function launchOf(c: Combatant, d: GrenadeDefinition, distance: number): { from: Vec3; speed: number; pitch: number } {
  const from = handOf(c), k = clamp((distance - THROW_RULES.near) / (d.range - THROW_RULES.near), 0, 1), pitch = ((THROW_RULES.steep + (THROW_RULES.flat - THROW_RULES.steep) * k) * Math.PI) / 180, drop = from.y - (c.lock?.alive ? c.lock.position.y : c.position.y);
  return { from, pitch, speed: Math.sqrt((d.gravity * distance * distance) / (2 * Math.cos(pitch) ** 2 * Math.max(0.1, distance * Math.tan(pitch) + drop))) };
}
const projectileOf = (d: GrenadeDefinition, speed: number, power: number): ProjectileDefinition => ({
  speed, radius: 0.12, life: 5, gravity: d.gravity, look: d.look, hit: { damage: 2 / power, kind: 'heavy', guard: 5, stun: 'flinch', parryable: false },
  zone: d.zone ?? { radius: d.radius, duration: 0.08, look: 'explosion', height: 2.6, hit: { damage: d.damage / power, kind: 'heavy', guard: d.guard, stun: 'launch', push: 8, stop: 0.08, parryable: false } },
});

/** Throws one straight from the hands to a place, without aiming or spending any: for abilities. */
export function hurl(world: CombatWorld, c: Combatant, id: string, at: Vec3): void {
  const d = grenades.get(id), distance = clamp(flatDistance(c.position, at), THROW_RULES.near, d.range * 1.3), { from, speed, pitch } = launchOf(c, d, distance); world.shoot(c, projectileOf(d, speed, Math.max(0.1, c.stat('power'))), from, yawTo(c.position, at), pitch);
}

/** The flight of a throw made now, step by step as the world does it. For whoever draws it. */
export function throwPath(world: CombatWorld, c: Combatant): ThrowPath | null {
  const d = heldGrenade(c); if (!d) return null;
  const { yaw, distance } = c.throwing ?? grenadeAim(c), { from, speed, pitch } = launchOf(c, d, distance), dt = 1 / 60, foes = world.enemiesOf(c), flat = Math.cos(pitch) * speed, vx = Math.sin(yaw) * flat, vz = Math.cos(yaw) * flat, points: Vec3[] = [from]; let vy = Math.sin(pitch) * speed, p = from;
  for (let i = 0; i < 300; i++) {
    vy -= d.gravity * dt; const to = { x: p.x + vx * dt, y: p.y + vy * dt, z: p.z + vz * dt }, wall = world.wallAt(p, to), next = wall ?? to, floor = world.arena.floor(next.x, next.z, Math.max(p.y, next.y) + 0.3);
    if (next.y < floor) next.y = floor;
    points.push(next); const struck = foes.some((t) => world.touches(t, p, next, 0.12)); p = next; if (wall || struck || next.y <= floor) break;
  }
  const end = { ...p, y: world.arena.floor(p.x, p.z, p.y + 0.3) };
  return { points, end, radius: d.radius, caught: d.damage <= 0 ? [] : foes.filter((t) => flatDistance(t.position, end) - t.radius <= d.radius && t.position.y <= end.y + 2.6 && t.position.y + t.height >= end.y - 0.5) };
}
/** Gives grenades, up to what fits. */
export function addGrenades(world: CombatWorld, c: Combatant, amount: number): void {
  if (!c.grenade) return; const before = c.grenades; c.grenades = Math.min(c.grenade.carry, before + amount); if (c.grenades > before) world.events.emit('grenade', { combatant: c, phase: 'add' });
}
/** The same for the ones of smoke. */
export function addSmokes(world: CombatWorld, c: Combatant, amount: number): void { const before = c.smokes; c.smokes = Math.min(grenades.get('smoke').carry, before + amount); if (c.smokes > before) world.events.emit('grenade', { combatant: c, phase: 'add' }); }
/** The button was let go. */
export function releaseGrenade(world: CombatWorld, c: Combatant): void {
  const t = c.throwing; if (!t || t.phase !== 'aim') return;
  if (t.time < THROW_RULES.hold) { cancelThrow(world, c); world.events.emit('denied', { combatant: c, reason: 'hold' }); return; }
  t.phase = 'throw'; t.time = 0; world.events.emit('grenade', { combatant: c, phase: 'throw' });
}
export function cancelThrow(world: CombatWorld, c: Combatant): void { if (!c.throwing) return; const kept = !c.throwing.gone; c.throwing = null; if (kept) world.events.emit('grenade', { combatant: c, phase: 'cancel' }); }

/** Once per step. */
export function stepGrenade(world: CombatWorld, c: Combatant, dt: number): void {
  const d = heldGrenade(c); if (!d) return;
  const i = c.intent; if (!i.throw) c.throwSpent = false;
  if (c.state !== 'free' || c.swapTime > 0 || c.postureTime > 0) { cancelThrow(world, c); return; }
  let t = c.throwing;
  if (!t) {
    if (!i.throw || c.throwSpent) return;
    if ((i.smoke ? c.smokes : c.grenades) <= 0) { c.throwSpent = true; world.events.emit('denied', { combatant: c, reason: i.smoke ? 'smoke' : 'grenade' }); return; }
    t = c.throwing = { smoke: i.smoke, phase: 'aim', time: 0, ...grenadeAim(c), gone: false, guard: i.guard }; c.guarding = c.sprinting = false;
    const g = c.gun; if (g) { g.hot = g.wanted = 0; if (g.reload >= 0) { g.reload = -1; world.events.emit('reload', { combatant: c, phase: 'cancel', seconds: 0 }); } }
    world.events.emit('grenade', { combatant: c, phase: 'aim' });
  }
  t.time += dt;
  if (t.phase === 'aim') {
    if (!i.guard) t.guard = false;
    if (i.guard && !t.guard) { c.throwSpent = true; cancelThrow(world, c); return; }
    // the button went up without the command: the player paused or left the window
    if (!i.throw) { cancelThrow(world, c); return; }
    Object.assign(t, grenadeAim(c)); return;
  }
  // behind a tall wall it first steps out
  if (!t.gone && c.cover && !c.cover.low && c.cover.peek && c.cover.out < COVER_RULES.ready) { t.time = Math.min(t.time, THROW_RULES.windup - dt); return; }
  if (!t.gone && t.time >= THROW_RULES.windup) {
    t.gone = true; if (t.smoke) c.smokes--; else c.grenades--; const { from, speed, pitch } = launchOf(c, d, t.distance);
    world.shoot(c, projectileOf(d, speed, Math.max(0.1, c.stat('power'))), from, t.yaw, pitch);
  }
  if (t.time >= THROW_RULES.time) c.throwing = null;
}
