/**
 * Riding. A mount is a combatant of its own, with health, breath and weight; the rider sits on it and keeps fighting.
 * The rider's `intent` steers the mount: it turns in curves that open with speed, takes time to stop, jumps, and runs over
 * who is in front. Heavy blows, or the death of the mount, throw the rider.
 */
import type { AttackDefinition } from './attack.js';
import type { Combatant } from './combatant.js';
import { leaveCover } from './cover.js';
import type { BodySpec } from './enemy.js';
import { advanceGait, newClock, type GaitClock } from './gait.js';
import { Registry } from './registry.js';
import type { Stats } from './stats.js';
import { angleDelta, clamp, flatDistance, forward, yawTo, type Vec3 } from './types.js';
import type { CombatWorld } from './world.js';

export interface MountDefinition {
  id: string; name: string; description: string;
  body: BodySpec;
  /** Metres, with the scale of the body already applied. `back`: from the ground to the saddle. */
  height: number; radius: number; back: number;
  /** Where the feet of the rider would be if standing in the saddle: metres above the ground and ahead of the middle. */
  seat: { height: number; forward: number };
  stats: Partial<Stats>;
  /** m/s. */
  walk: number; trot: number; gallop: number;
  /** m/s². */
  accelerate: number; brake: number;
  /** Radians per second, standing and at full gallop. */
  turn: readonly [still: number, gallop: number];
  /** Metres. */
  jump: number;
  /** Running over people. Damage at full gallop; `speed`: the least that knocks somebody down. */
  trample: { damage: number; guard: number; push: number; speed: number };
}
export const mounts = new Registry<MountDefinition>('mount');

/** Tunable numbers, the same for every mount. */
export const RIDE_RULES = {
  /** Part of the way of a rider that a brain counts on when it shoots at it, from the least to the most. The player, locked on it, counts on all of it. */
  lead: [0.45, 1.05] as [number, number],
  /** Metres from which one can climb on, and seconds it takes. */
  reach: 2.3, climb: 0.45,
  /** Stamina of the mount per second of gallop, per jump and per person run over. */
  gallopCost: 9, jumpCost: 10, trampleCost: 5,
  /** The most the rider turns away from where the mount looks, radians: with a blade, and shooting. */
  twist: 2, twistAim: 2.7,
  /** Blows from the saddle: more damage at full gallop, and a longer reach to make up for the height. */
  momentum: 0.6, reachBonus: 1.3,
  /** Part of each blow against the rider that the mount takes. Projectiles hit whoever they touch. */
  shared: 0.5,
  /** From this weight on, who is in front does not fall: the mount rears up instead. */
  heavy: 2.6,
  /** A single wound of this size makes it rear; seconds it takes, and the least between two. */
  startle: 22, rear: 0.8, rearEvery: 4,
  /** Damage of being thrown, per m/s. */
  fall: 1.4,
  /** Dodging in the saddle: metres the mount hops aside, and the breath it costs it. */
  hop: 2, hopCost: 6,
  /** Seconds between two hits of the hooves on the same one. */
  trampleEvery: 1.2,
  /** Seconds it tries to reach who whistled. */
  call: 12,
};

export interface RideState {
  definition: MountDefinition;
  /** m/s along its own yaw. */
  speed: number; galloping: boolean;
  /** Seconds left standing on the hind legs, and until it can happen again. */
  rearing: number; calm: number;
  /** Comes to this one. */
  called: Combatant | null; callTime: number;
  /** Who was run over → when. */
  trampled: Map<number, number>;
  /** Where the legs are in their cycle. */
  clock: GaitClock; lastYaw: number;
  /** Metres left to where a brain is taking it; it slows down to stop there. */
  gap: number;
  /** Side it is going around something by, or 0. */
  detour: -1 | 0 | 1;
  /** Side it hops to while its rider dodges, or 0. */
  hop: -1 | 0 | 1;
}
export const newRide = (definition: MountDefinition): RideState => ({ definition, speed: 0, galloping: false, rearing: 0, calm: 0, called: null, callTime: 0, trampled: new Map(), clock: newClock(), lastYaw: NaN, gap: Infinity, detour: 0, hop: 0 });

/** Puts a mount in the world. With `owner`, it is on the same side and comes when that one whistles. */
export function spawnMount(world: CombatWorld, id: string, position: Partial<Vec3>, options: { owner?: Combatant; team?: string; yaw?: number; name?: string } = {}): Combatant {
  const d = mounts.get(id), c = world.spawn({ team: options.owner?.team ?? options.team ?? 'player', name: options.name ?? d.name, kind: id, position, yaw: options.yaw ?? options.owner?.yaw ?? 0, height: d.height, radius: d.radius, stats: d.stats, ride: d });
  if (options.owner) options.owner.steed = c;
  return c;
}
/** 0 standing to 1 at full gallop. */
export const paceOf = (mount: Combatant): number => (mount.ride ? clamp(mount.ride.speed / mount.ride.definition.gallop, 0, 1) : 0);

/** Nobody alive owns it: the player can take it. */
const masterless = (world: CombatWorld, mount: Combatant): boolean => !world.combatants.some((c) => c.alive && c.steed === mount);
/** Attacks that make sense sitting down. */
export const fromSaddle = (a: AttackDefinition): boolean => !a.air && !['spin', 'kick', 'stomp', 'charge', 'roll'].includes(a.motion) && !a.steps.some((s) => s.do === 'leap');
/** Abilities that can be done without getting down: nothing that carries the body somewhere. */
export const seated = (a: AttackDefinition): boolean => fromSaddle(a) && !a.steps.some((s) => s.do === 'lunge' || (s.do as string) === 'blink');
/** What moves when somebody is dragged: the mount, for who rides. */
export const bodyOf = (c: Combatant): Combatant => c.mount ?? c;
/** What the effects of the rider do to a number, that the mount also feels. */
const felt = (c: Combatant, name: 'moveSpeed'): number => c.effects.reduce((k, e) => k * (e.definition.multiply?.[name] ?? 1) ** e.stacks, 1);
/** A mount without rider, of the same side, close enough to climb on: its own first, and the one of somebody else last. */
export function mountNear(world: CombatWorld, c: Combatant): Combatant | null {
  if (c.mount || c.ride) return null;
  let best: Combatant | null = null, near = Infinity;
  for (const o of world.combatants) {
    if (!o.ride || !o.alive || o.rider || (o.team !== c.team && (c.brain || !masterless(world, o))) || Math.abs(o.position.y - c.position.y) > 1.2) continue;
    const d = flatDistance(o.position, c.position); if (d >= RIDE_RULES.reach) continue;
    const cost = d + (o === c.steed ? -10 : world.combatants.some((w) => w !== c && w.alive && w.steed === o) ? 10 : 0); if (cost < near) { near = cost; best = o; }
  }
  return best;
}
export function enterMount(world: CombatWorld, c: Combatant, mount: Combatant): boolean {
  if (c.mount || c.ride || !c.alive || !mount.ride || !mount.alive || mount.rider) return false;
  if (c.cover) leaveCover(world, c);
  // taken from who does not need it any more: it comes when called, if there was no other
  if (mount.team !== c.team) { mount.team = c.team; if (!c.steed?.alive) c.steed = mount; }
  c.mount = mount; mount.rider = c; mount.ride.called = null; c.swapTime = Math.max(c.swapTime, RIDE_RULES.climb); c.mountTime = RIDE_RULES.climb; c.mountFrom = { ...c.position };
  c.guarding = c.crouching = c.prone = c.sprinting = false; c.combo = 0; c.grounded = true; world.events.emit('mount', { combatant: c, mount, phase: 'up' });
  return true;
}
/** Down on a free side, or thrown. Being thrown only separates them: who calls it decides what the fall does. */
export function leaveMount(world: CombatWorld, c: Combatant, thrown = false, phase: 'down' | 'thrown' | 'leap' = thrown ? 'thrown' : 'down'): void {
  const mount = c.mount; if (!mount) return;
  c.mount = null; mount.rider = null; c.mountTime = 0;
  const r = c.radius + mount.radius + 0.1, floor = mount.position.y; let at: [number, number] | null = null;
  for (const turn of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
    const [fx, fz] = forward(mount.yaw + turn), x = mount.position.x + fx * r, z = mount.position.z + fz * r, [ox, oz] = world.arena.pushOut(x, z, c.radius, floor + 0.4, floor + c.height);
    if (Math.hypot(ox - x, oz - z) < 0.05 && Math.abs(world.arena.floor(x, z, floor + 0.55) - floor) < 0.6) { at = [x, z]; break; }
  }
  c.position.x = at?.[0] ?? mount.position.x; c.position.z = at?.[1] ?? mount.position.z; c.grounded = false; c.airAttacked = true;
  const k = thrown ? 0.7 : 0.45; Object.assign(c.velocity, { x: mount.velocity.x * k, y: thrown ? 3 : phase === 'leap' ? 0 : 1.5, z: mount.velocity.z * k });
  world.events.emit('mount', { combatant: c, mount, phase });
}
/** Leaps off the saddle to strike. The group of a player goes on riding. */
export function vault(world: CombatWorld, c: Combatant): void { leaveMount(world, c, false, 'leap'); }
/** Thrown to the ground: the fall hurts more the faster it was going. */
export function throwRider(world: CombatWorld, c: Combatant, by: Combatant | null): void {
  const mount = c.mount; if (!mount) return;
  const speed = mount.ride!.speed, yaw = mount.yaw; leaveMount(world, c, true); if (!c.alive) return;
  world.stagger(c, 'knockdown', yaw, 0, undefined, true); world.damage(c, 3 + speed * RIDE_RULES.fall, by);
}
/** Climbs on, gets down, or whistles for the one it owns. */
export function toggleMount(world: CombatWorld, c: Combatant): void {
  if (c.mount) { leaveMount(world, c); return; }
  const near = mountNear(world, c), own = c.steed; if (near && c.grounded) { enterMount(world, c, near); return; }
  if (!own?.alive || own.rider || !own.ride) { world.events.emit('denied', { combatant: c, reason: 'mount' }); return; }
  own.ride.called = c; own.ride.callTime = RIDE_RULES.call; world.events.emit('mount', { combatant: c, mount: own, phase: 'call' }); world.events.emit('noise', { position: c.position, radius: 9, by: c });
}
export function jumpMount(world: CombatWorld, mount: Combatant): boolean {
  const r = mount.ride; if (!r || !mount.grounded || r.rearing > 0 || mount.forbids('noJump') || mount.rider?.forbids('noJump')) return false;
  if (mount.exhausted) { if (mount.rider) world.events.emit('denied', { combatant: mount.rider, reason: 'stamina' }); return true; }
  world.spendStamina(mount, RIDE_RULES.jumpCost); mount.velocity.y = Math.sqrt(36 * r.definition.jump); mount.grounded = false; world.events.emit('jump', { combatant: mount }); return true;
}
/** Up on the hind legs: it stops. */
export function rearUp(world: CombatWorld, mount: Combatant): void {
  const r = mount.ride; if (!r || !mount.alive || r.calm > 0) return;
  r.speed = 0; r.rearing = RIDE_RULES.rear; r.calm = RIDE_RULES.rearEvery; world.events.emit('mount', { combatant: mount.rider ?? mount, mount, phase: 'rear' });
}
/** Seat, once the mount has moved. */
export function placeRider(c: Combatant): void {
  const m = c.mount; if (!m?.ride) return;
  const { seat } = m.ride.definition, [x, z] = forward(m.yaw), p = c.position, to = { x: m.position.x + x * seat.forward, y: m.position.y + seat.height, z: m.position.z + z * seat.forward };
  if (c.mountTime > 0 && c.mountFrom) { const u = 1 - c.mountTime / RIDE_RULES.climb, f = c.mountFrom, k = u * u * (3 - 2 * u); p.x = f.x + (to.x - f.x) * k; p.z = f.z + (to.z - f.z) * k; p.y = f.y + (to.y - f.y) * Math.min(1, u * 1.5) + Math.sin(Math.PI * u) * 0.25; } else Object.assign(p, to);
  c.velocity.x = m.velocity.x; c.velocity.y = 0; c.velocity.z = m.velocity.z; c.grounded = true;
}
/** Where the rider looks, turning at the waist. */
export function turnRider(c: Combatant, dt: number): void {
  const m = c.mount!, i = c.intent, ranged = c.aiming || c.throwing !== null || (c.gun !== null && c.gun.hot > 0), most = ranged || c.weapon?.ranged ? RIDE_RULES.twistAim : RIDE_RULES.twist; c.mountTime = Math.max(0, c.mountTime - dt);
  let turn = angleDelta(m.yaw, c.yaw);
  if (c.state === 'free' || c.state === 'cast') {
    const wanted = c.throwing ? c.throwing.yaw : c.lock && !c.aiming ? yawTo(c.position, c.lock.position) : ranged || c.guarding ? i.aimYaw : m.yaw;
    // through the front, never through the back of the mount
    turn += (clamp(angleDelta(m.yaw, wanted), -most, most) - turn) * (1 - Math.exp(-dt * (c.gun ? 20 : 12)));
  }
  c.yaw = m.yaw + clamp(turn, -most, most);
}

/** Direction and speed of a mount, before it moves. */
export function steerMount(world: CombatWorld, c: Combatant, dt: number): void {
  const r = c.ride!, d = r.definition, rider = c.rider, v = c.velocity; r.rearing = Math.max(0, r.rearing - dt); r.calm = Math.max(0, r.calm - dt);
  if (!c.alive) { const k = Math.exp(-dt * 5); v.x *= k; v.z *= k; return; }
  let x = 0, z = 0, sprint = false, keep = false;
  if (rider) { const i = rider.intent; if (rider.state === 'stun' || rider.mountTime > 0) keep = rider.state === 'stun'; else if (!rider.forbids('noMove')) ({ x, z, sprint } = i); } else if (r.called) [x, z, sprint] = comeTo(world, c, dt);
  const strength = Math.min(1, Math.hypot(x, z)), moving = strength > 0.12 && !c.forbids('noMove') && r.rearing <= 0; let wanted = 0;
  if (keep) wanted = r.speed;
  else if (moving) {
    const off = angleDelta(c.yaw, Math.atan2(x, z)), rate = d.turn[0] + (d.turn[1] - d.turn[0]) * Math.min(1, r.speed / d.gallop), most = rate * (c.grounded ? 1 : 0.35) * dt; c.yaw += clamp(off, -most, most);
    r.galloping = sprint && !c.exhausted; wanted = r.galloping ? d.gallop : strength < 0.6 ? d.walk : d.trot;
    // it slows down for tight curves
    const sharp = Math.abs(off); wanted *= sharp > 2 ? 0.12 : sharp > 1 ? 0.55 : 1;
  }
  if (!moving) r.galloping = false;
  // what slows or hastens the rider does it to both
  wanted *= clamp((c.stat('moveSpeed') / (d.stats.moveSpeed ?? 3.6)) * (rider ? felt(rider, 'moveSpeed') : 1), 0.2, 2);
  if (c.grounded) r.speed = wanted > r.speed ? Math.min(wanted, r.speed + d.accelerate * dt) : Math.max(wanted, r.speed - d.brake * dt);
  if (r.galloping && r.speed > d.trot) world.spendStamina(c, RIDE_RULES.gallopCost * dt);
  const [fx, fz] = forward(c.yaw); v.x = fx * r.speed; v.z = fz * r.speed;
  if (rider?.state === 'dodge' && r.hop) { const t = rider.stateTime / Math.max(0.1, rider.stateDuration), s = ((RIDE_RULES.hop * r.hop) / Math.max(0.1, rider.stateDuration)) * (1.7 - 1.4 * t); v.x += fz * s; v.z -= fx * s; }
}
/** After it moved from `before`: walls, hoofbeats and who was in front. */
export function finishStride(world: CombatWorld, c: Combatant, before: { x: number; z: number }, dt: number): void {
  const r = c.ride!, d = r.definition, went = Math.hypot(c.position.x - before.x, c.position.z - before.z), real = went / dt, turned = Number.isNaN(r.lastYaw) ? 0 : Math.abs(angleDelta(r.lastYaw, c.yaw)); r.lastYaw = c.yaw;
  if (!c.alive) { r.clock.rate = 0; return; }
  // the legs wait in the air, and step in place to turn
  const steps = Math.max(went, turned * 0.55); if (!c.grounded || steps / dt < 0.15) r.clock.rate = 0;
  else advanceGait(r.clock, steps, r.speed > d.trot + 0.6 ? 2 : r.speed > d.walk + 0.5 ? 1 : 0, dt, (leg) => {
    world.events.emit('hoof', { mount: c, strength: paceOf(c), leg }); if (leg === 0 && r.speed > d.trot + 0.5) world.events.emit('noise', { position: c.position, radius: 14, by: c.rider ?? c });
  });
  if (r.speed < 0.05) return;
  // against a wall
  if (real < r.speed * 0.6) { const hard = r.speed > d.trot * 1.15 && real < r.speed * 0.3; r.speed = Math.max(real, Math.min(r.speed, 0.6)); if (hard) rearUp(world, c); }
  if (c.rider && r.speed >= d.trample.speed) trample(world, c, c.rider);
}
function trample(world: CombatWorld, c: Combatant, rider: Combatant): void {
  const r = c.ride!, d = r.definition, [fx, fz] = forward(c.yaw);
  for (const t of world.enemiesOf(rider)) {
    const x = t.position.x - c.position.x, z = t.position.z - c.position.z, ahead = x * fx + z * fz, side = Math.abs(x * fz - z * fx);
    if (ahead < 0 || ahead > c.radius + t.radius + 0.75 || side > c.radius * 0.8 + t.radius || Math.abs(t.position.y - c.position.y) > 1.2 || world.time - (r.trampled.get(t.id) ?? -9) < RIDE_RULES.trampleEvery) continue;
    const pace = paceOf(c), heavy = t.stat('weight') >= RIDE_RULES.heavy, result = world.hit(rider, t, { damage: d.trample.damage * pace, guard: d.trample.guard * pace, stun: heavy ? 'flinch' : 'knockdown', push: heavy ? 1 : d.trample.push * pace, kind: 'heavy', parryable: false, stop: 0 }, { from: { ...c.position, y: c.position.y + 0.8 }, flat: true });
    // who dodged is still in front: try again on the next step
    if (!result) continue;
    r.trampled.set(t.id, world.time); world.spendStamina(c, RIDE_RULES.trampleCost);
    if (heavy) { r.calm = 0; rearUp(world, c); return; } r.speed *= 0.85;
  }
}
/** Which way to go to reach who whistled, around walls and over low ones. */
function comeTo(world: CombatWorld, c: Combatant, dt: number): [x: number, z: number, sprint: boolean] {
  const r = c.ride!, to = r.called!, gap = flatDistance(c.position, to.position);
  if (!to.alive || to.mount || gap < 1.9 || (r.callTime -= dt) <= 0) { r.called = null; return [0, 0, false]; }
  const wanted = yawTo(c.position, to.position), yaw = wayRound(world, c, wanted, gap), [x, z] = forward(yaw); return [x, z, gap > 9 && yaw === wanted];
}
/** The direction nearest to the wanted one that is free for a mount: around walls and cliffs, and over what it can jump. `gap`: does not look further than this. */
export function wayRound(world: CombatWorld, c: Combatant, wanted: number, gap = Infinity, side = 1): number {
  const r = c.ride!, p = c.position, look = Math.min(gap, 1.6 + r.speed * 0.5), { arena } = world;
  const open = (yaw: number, y: number): boolean => {
    const [x, z] = forward(yaw), at = (k: number): number => arena.floor(p.x + x * look * k, p.z + z * look * k, p.y + 0.6 + look * k * 0.6) - p.y, end = at(1), half = at(0.5);
    // hills go up little by little; walls do it at once
    const rise = end > 0.3 && half > end * 0.25 ? end : Math.min(0, end); if (rise < -1.6 - look * 0.6) return false;
    return [-0.45, 0.45].every((s) => arena.clear({ x: p.x + z * s, y: p.y + y, z: p.z - x * s }, { x: p.x + x * look + z * s, y: p.y + y + rise, z: p.z + z * look - x * s }));
  };
  // the same with the whole body, near: a look passes between the rails of a fence
  const fits = (yaw: number, y: number): boolean => {
    const [x, z] = forward(yaw); let ground = p.y;
    for (let d = 0.6; d <= Math.min(look, 3.3); d += 0.45) { const px = p.x + x * d, pz = p.z + z * d; ground = arena.floor(px, pz, ground + 0.5); const [ox, oz] = arena.pushOut(px, pz, c.radius * 0.7, ground + y, ground + c.height * 0.7); if (Math.hypot(ox - px, oz - pz) > 0.1) return false; }
    return true;
  };
  if (open(wanted, 0.6) && fits(wanted, 0.5)) { r.detour = 0; return wanted; }
  if (open(wanted, r.definition.jump + 0.45) && fits(wanted, r.definition.jump - 0.1) && r.speed > 2.5 && Math.abs(angleDelta(c.yaw, wanted)) < 0.4 && !c.exhausted) { jumpMount(world, c); return wanted; }
  // keeps to the side it began with: where it wants to go moves to the other one as it advances along a wall
  const kept = r.detour, turns = [0.5, 1, 1.5, 2.1, 2.7];
  for (const turn of kept ? [...turns.map((t) => t * kept), ...turns.map((t) => -t * kept)] : turns.flatMap((t) => [t * side, -t * side])) if (open(wanted + turn, 0.6) && fits(wanted + turn, 0.5)) { r.detour = turn > 0 ? 1 : -1; return wanted + turn; }
  return wanted;
}
