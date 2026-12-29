/**
 * Riding. A mount is a combatant of its own, with health, breath and weight; the rider sits on it and keeps fighting.
 * The rider's `intent` steers the mount: it turns in curves that open with speed, takes time to stop, jumps, and runs over
 * who is in front. Heavy blows, or the death of the mount, throw the rider. Some bite by themselves (`strike`), some stay
 * and fight beside who got down (`loyal`), and some fly (`fly`): jumping takes off, and `intent.rise` goes up and down.
 */
import type { AttackDefinition } from './attack.js';
import type { Combatant } from './combatant.js';
import { leaveCover } from './cover.js';
import type { BodySpec } from './enemy.js';
import type { HitSpec } from './hit.js';
import { advanceGait, newClock, type GaitClock } from './gait.js';
import { Registry } from './registry.js';
import type { Stats } from './stats.js';
import { angleDelta, clamp, flatDistance, forward, yawTo, type Stun, type Vec3 } from './types.js';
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
  /** Bites, by itself, who is in front. `reach`: metres from its middle to the skin of the other one; `every`: seconds between two. */
  strike?: { damage: number; guard: number; push: number; stun: Stun; reach: number; every: number; cost: number; effects?: HitSpec['effects'] };
  /** Metres it hops aside when the rider dodges, if not the usual. */
  hop?: number;
  /** Without a rider it stays with its owner, and strikes who fights it. */
  loyal?: boolean;
  /** Metres per second forwards, up and down; metres above the ground it can reach; stamina per second in the air. */
  fly?: { speed: number; climb: number; dive: number; ceiling: number; cost: number };
  /** Sounds and hints. Default: 'horse'. */
  voice?: 'horse' | 'wolf' | 'bird' | 'dragon';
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
  /** A bite: seconds until it lands, and that it takes. */
  bite: 0.2, biteTime: 0.55,
  /** Loyal ones: metres from the owner at which they stop, and at which they go after somebody. */
  heel: 3.6, guard: 9,
  /** In the air: metres it keeps from the ground while nobody asks to go down, how fast it falls when hurt, and damage of being thrown per metre above two. */
  hover: 1.1, drop: 6, height: 3,
  /** Extra damage of running over people in a dive, at the full speed of it. */
  dive: 0.8,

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
  /** Flying. */
  aloft: boolean;
  /** Seconds since the bite began, or -1; until the next one; and who it is for, until it lands. */
  strike: number; bite: number; prey: Combatant | null;
  /** Seconds until the next beat of the wings. */
  beat: number;
}
export const newRide = (definition: MountDefinition): RideState => ({ definition, speed: 0, galloping: false, rearing: 0, calm: 0, called: null, callTime: 0, trampled: new Map(), clock: newClock(), lastYaw: NaN, gap: Infinity, detour: 0, hop: 0, aloft: false, strike: -1, bite: 0, prey: null, beat: 0 });

/** Puts a mount in the world. With `owner`, it is on the same side and comes when that one whistles. */
export function spawnMount(world: CombatWorld, id: string, position: Partial<Vec3>, options: { owner?: Combatant; team?: string; yaw?: number; name?: string } = {}): Combatant {
  const d = mounts.get(id), c = world.spawn({ team: options.owner?.team ?? options.team ?? 'player', name: options.name ?? d.name, kind: id, position, yaw: options.yaw ?? options.owner?.yaw ?? 0, height: d.height, radius: d.radius, stats: d.stats, ride: d });
  if (options.owner) options.owner.steed = c;
  return c;
}
/** 0 standing to 1 at full gallop. */
export const paceOf = (mount: Combatant): number => (mount.ride ? clamp(mount.ride.speed / fastest(mount.ride), 0, 1) : 0);
/** Of a mount, on the ground or in the air. */
const fastest = (r: RideState): number => (r.aloft ? r.definition.fly!.speed : r.definition.gallop);
/** Metres between the feet and the ground under them. */
export const heightOf = (world: CombatWorld, c: Combatant): number => { const p = bodyOf(c).position; return Math.max(0, p.y - world.arena.floor(p.x, p.z, p.y + 0.55)); };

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
  const r = c.radius + mount.radius + 0.1, floor = mount.position.y, aloft = mount.ride!.aloft; let at: [number, number] | null = null;
  if (!aloft) for (const turn of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
    const [fx, fz] = forward(mount.yaw + turn), x = mount.position.x + fx * r, z = mount.position.z + fz * r, [ox, oz] = world.arena.pushOut(x, z, c.radius, floor + 0.4, floor + c.height);
    if (Math.hypot(ox - x, oz - z) < 0.05 && Math.abs(world.arena.floor(x, z, floor + 0.55) - floor) < 0.6) { at = [x, z]; break; }
  }
  c.position.x = at?.[0] ?? mount.position.x; c.position.z = at?.[1] ?? mount.position.z; c.grounded = false;
  // from the air it can fall on somebody with a blow
  c.airAttacked = !aloft || thrown;
  const k = thrown ? 0.7 : 0.45; Object.assign(c.velocity, { x: mount.velocity.x * k, y: thrown ? 3 : phase === 'leap' ? 0 : 1.5, z: mount.velocity.z * k });
  world.events.emit('mount', { combatant: c, mount, phase });
}
/** Leaps off the saddle to strike. The group of a player goes on riding. */
export function vault(world: CombatWorld, c: Combatant): void { leaveMount(world, c, false, 'leap'); }
/** Thrown to the ground: the fall hurts more the faster it was going. */
export function throwRider(world: CombatWorld, c: Combatant, by: Combatant | null): void {
  const mount = c.mount; if (!mount) return;
  const speed = mount.ride!.speed, yaw = mount.yaw, high = Math.max(0, heightOf(world, c) - 2) * RIDE_RULES.height; leaveMount(world, c, true); if (!c.alive) return;
  world.stagger(c, 'knockdown', yaw, 0, undefined, true); world.damage(c, 3 + speed * RIDE_RULES.fall + high, by);
}
/** Climbs on, gets down, or whistles for the one it owns. */
export function toggleMount(world: CombatWorld, c: Combatant): void {
  if (c.mount) { leaveMount(world, c); return; }
  const near = mountNear(world, c), own = c.steed; if (near && c.grounded) { enterMount(world, c, near); return; }
  if (!own?.alive || own.rider || !own.ride) { world.events.emit('denied', { combatant: c, reason: 'mount' }); return; }
  own.ride.called = c; own.ride.callTime = RIDE_RULES.call; world.events.emit('mount', { combatant: c, mount: own, phase: 'call' }); world.events.emit('noise', { position: c.position, radius: 9, by: c });
}
export function jumpMount(world: CombatWorld, mount: Combatant): boolean {
  const r = mount.ride; if (r?.aloft) return true; if (!r || !mount.grounded || r.rearing > 0 || mount.forbids('noJump') || mount.rider?.forbids('noJump')) return false;
  if (mount.exhausted) { if (mount.rider) world.events.emit('denied', { combatant: mount.rider, reason: 'stamina' }); return true; }
  if (r.definition.fly) { world.spendStamina(mount, RIDE_RULES.jumpCost); mount.velocity.y = 4.5; mount.grounded = false; r.aloft = true; r.beat = 0; world.events.emit('jump', { combatant: mount }); return true; }
  world.spendStamina(mount, RIDE_RULES.jumpCost); mount.velocity.y = Math.sqrt(36 * r.definition.jump); mount.grounded = false; world.events.emit('jump', { combatant: mount }); return true;
}
/** Up on the hind legs: it stops. In the air, it falls for a moment. */
export function rearUp(world: CombatWorld, mount: Combatant): void {
  const r = mount.ride; if (!r || !mount.alive || r.calm > 0) return;
  r.speed = r.aloft ? r.speed * 0.4 : 0; r.rearing = RIDE_RULES.rear; r.calm = RIDE_RULES.rearEvery; world.events.emit('mount', { combatant: mount.rider ?? mount, mount, phase: 'rear' });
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
  if (!c.alive) { const k = Math.exp(-dt * 5); r.aloft = false; v.x *= k; v.z *= k; return; }
  let x = 0, z = 0, sprint = false, keep = false;
  if (rider) { const i = rider.intent; if (rider.state === 'stun' || rider.mountTime > 0) keep = rider.state === 'stun'; else if (!rider.forbids('noMove')) ({ x, z, sprint } = i); } else if (r.called) [x, z, sprint] = comeTo(world, c, dt); else if (d.loyal) [x, z, sprint] = atHeel(world, c);
  if (r.aloft) soar(world, c, dt, x !== 0 || z !== 0);
  const strength = Math.min(1, Math.hypot(x, z)), moving = strength > 0.12 && !c.forbids('noMove') && (r.rearing <= 0 || r.aloft), top = fastest(r); let wanted = 0;
  if (keep) wanted = r.speed;
  else if (moving) {
    const off = angleDelta(c.yaw, Math.atan2(x, z)), rate = d.turn[0] + (d.turn[1] - d.turn[0]) * Math.min(1, r.speed / top), most = rate * (c.grounded || r.aloft ? 1 : 0.35) * dt; c.yaw += clamp(off, -most, most);
    r.galloping = sprint && !c.exhausted; wanted = r.galloping ? top : r.aloft ? top * (strength < 0.6 ? 0.3 : 0.55) : strength < 0.6 ? d.walk : d.trot;
    // it slows down for tight curves
    const sharp = Math.abs(off); wanted *= sharp > 2 ? 0.12 : sharp > 1 ? 0.55 : 1;
  }
  if (!moving) r.galloping = false;
  // what slows or hastens the rider does it to both
  wanted *= clamp((c.stat('moveSpeed') / (d.stats.moveSpeed ?? 3.6)) * (rider ? felt(rider, 'moveSpeed') : 1), 0.2, 2);
  if (c.grounded || r.aloft) r.speed = wanted > r.speed ? Math.min(wanted, r.speed + d.accelerate * dt) : Math.max(wanted, r.speed - d.brake * dt);
  if (r.galloping && !r.aloft && r.speed > d.trot) world.spendStamina(c, RIDE_RULES.gallopCost * dt);
  const [fx, fz] = forward(c.yaw); v.x = fx * r.speed; v.z = fz * r.speed;
  if (rider?.state === 'dodge' && r.hop) { const t = rider.stateTime / Math.max(0.1, rider.stateDuration), s = (((d.hop ?? RIDE_RULES.hop) * r.hop) / Math.max(0.1, rider.stateDuration)) * (1.7 - 1.4 * t); v.x += fz * s; v.z -= fx * s; }
}
/** In the air: up and down, breath and wings. */
function soar(world: CombatWorld, c: Combatant, dt: number, moving: boolean): void {
  const r = c.ride!, f = r.definition.fly!, rider = c.rider, v = c.velocity, high = heightOf(world, c), held = c.forbids('noJump') || c.forbids('noMove') || (rider !== null && (rider.forbids('noJump') || rider.forbids('noMove')));
  let rise = rider ? (rider.mountTime > 0 ? 0 : clamp(rider.intent.rise, -1, 1)) : r.called && high < 4 ? 0.7 : r.called ? 0 : -0.6;
  if (c.exhausted) rise = Math.min(rise, -0.45);
  let wanted = rise * (rise > 0 ? f.climb : f.dive);
  // near the ground it stays above it, unless told to land
  if (rise >= 0 && high < RIDE_RULES.hover) wanted = Math.max(wanted, 1.6);
  wanted = Math.min(wanted, Math.max(-1.5, (f.ceiling - high) * 3));
  if (r.rearing > 0 || held) wanted = -RIDE_RULES.drop;
  v.y += (wanted - v.y) * (1 - Math.exp(-dt * (r.rearing > 0 ? 9 : 4.5)));
  // no rest in the air; gliding down is free
  c.staminaDelay = Math.max(c.staminaDelay, 0.2); if (wanted > -0.5 && !c.exhausted) world.spendStamina(c, f.cost * (r.galloping ? 1.7 : wanted > 1 ? 1.4 : 1) * dt);
  if ((r.beat -= dt) <= 0) { r.beat = wanted > 1 ? 0.42 : moving ? 0.62 : 0.52; if (wanted > -2) { world.events.emit('flap', { mount: c, height: high }); if (high < 6) world.events.emit('noise', { position: c.position, radius: 9, by: rider ?? c }); } }
}
/** Called by the world instead of gravity. True while it goes on flying. */
export function fly(world: CombatWorld, c: Combatant, dt: number): boolean {
  const r = c.ride; if (!r?.aloft || !c.alive) return false;
  const p = c.position, v = c.velocity, floor = world.arena.floor(p.x, p.z, p.y + 0.55); p.y += v.y * dt; c.grounded = false; if (p.y > floor) return true;
  p.y = floor; const down = !c.rider || c.rider.intent.rise < 0 || c.exhausted || r.rearing > 0 || v.y < -2.5; if (!down || v.y > 0) { v.y = Math.max(0, v.y); return true; }
  const speed = -v.y; r.aloft = false; c.grounded = true; v.y = 0; r.speed = Math.min(r.speed, r.definition.gallop); world.events.emit('land', { combatant: c, speed }); return true;
}
/** Bites who is in front, when it is ready. */
function bite(world: CombatWorld, c: Combatant, dt: number): void {
  const r = c.ride!, s = r.definition.strike; if (!s) return; r.bite = Math.max(0, r.bite - dt);
  const near = (t: Combatant, more = 0): boolean => t.alive && Math.abs(bodyOf(t).position.y - c.position.y) < 1.4 && flatDistance(t.position, c.position) - t.radius < s.reach + more && Math.abs(angleDelta(c.yaw, yawTo(c.position, t.position))) < 0.95;
  if (r.strike >= 0) {
    r.strike += dt; const t = r.prey;
    if (t && r.strike >= RIDE_RULES.bite) { r.prey = null; const [x, z] = forward(c.yaw); if (near(t, 0.5)) world.hit(c.rider ?? c, t, { damage: s.damage, guard: s.guard, stun: s.stun, push: s.push, kind: 'light', stop: 0.05, ...(s.effects ? { effects: s.effects } : {}) }, { from: { x: c.position.x + x * 0.4, y: c.position.y + c.height * 0.6, z: c.position.z + z * 0.4 }, flat: true }); }
    if (r.strike > RIDE_RULES.biteTime) r.strike = -1; return;
  }
  if (r.bite > 0 || r.rearing > 0 || c.exhausted || c.stamina < s.cost || (c.rider && c.rider.mountTime > 0) || c.forbids('noMove')) return;
  let best: Combatant | null = null, least = Infinity; for (const t of world.enemiesOf(c.rider ?? c)) if (t.stat('visibility') > 0 && near(t)) { const d = flatDistance(t.position, c.position); if (d < least && world.arena.clear(c.center, t.center)) { least = d; best = t; } }
  if (best) { r.prey = best; r.strike = 0; r.bite = s.every; world.spendStamina(c, s.cost); world.events.emit('mount', { combatant: c.rider ?? c, mount: c, phase: 'strike' }); }
}
/** Without a rider: stays with its owner, and goes for who is fighting it. */
function atHeel(world: CombatWorld, c: Combatant): [x: number, z: number, sprint: boolean] {
  const owner = world.combatants.find((o) => o.alive && o.steed === c); if (!owner || owner.mount) return [0, 0, false];
  let foe: Combatant | null = null, near = RIDE_RULES.guard; const s = c.ride!.definition.strike;
  if (s) for (const o of world.enemiesOf(c)) { const d = flatDistance(o.position, owner.position); if (d < near && o.stat('visibility') > 0 && (o.lock === owner || owner.lock === o || o.notices(owner)) && Math.abs(o.position.y - c.position.y) < 2) { near = d; foe = o; } }
  const to = foe ?? owner, gap = flatDistance(c.position, to.position), stop = foe ? c.radius + foe.radius + 0.55 : RIDE_RULES.heel; c.ride!.gap = gap;
  if (gap < stop + (c.ride!.speed < 0.3 && !foe ? 1.2 : 0)) {
    // turns to face it
    if (foe) { const off = angleDelta(c.yaw, yawTo(c.position, foe.position)); if (Math.abs(off) > 0.3) c.yaw += clamp(off, -0.06, 0.06); } return [0, 0, false];
  }
  const wanted = yawTo(c.position, to.position), yaw = wayRound(world, c, wanted, gap), [x, z] = forward(yaw), k = gap < stop + 1.5 ? 0.5 : 1; return [x * k, z * k, gap > 10 && yaw === wanted];
}
/** After it moved from `before`: walls, hoofbeats and who was in front. */
export function finishStride(world: CombatWorld, c: Combatant, before: { x: number; z: number }, dt: number): void {
  const r = c.ride!, d = r.definition, went = Math.hypot(c.position.x - before.x, c.position.z - before.z), real = went / dt, turned = Number.isNaN(r.lastYaw) ? 0 : Math.abs(angleDelta(r.lastYaw, c.yaw)); r.lastYaw = c.yaw;
  if (!c.alive) { r.clock.rate = 0; return; }
  bite(world, c, dt);
  // the legs wait in the air, and step in place to turn
  const steps = Math.max(went, turned * 0.55); if (!c.grounded || steps / dt < 0.15) r.clock.rate = 0;
  else advanceGait(r.clock, steps, r.speed > d.trot + 0.6 ? 2 : r.speed > d.walk + 0.5 ? 1 : 0, dt, (leg) => {
    world.events.emit('hoof', { mount: c, strength: paceOf(c), leg }); if (leg === 0 && r.speed > d.trot + 0.5) world.events.emit('noise', { position: c.position, radius: 14, by: c.rider ?? c });
  });
  if (r.speed < 0.05) return;
  // against a wall
  if (real < r.speed * 0.6) { const hard = !r.aloft && r.speed > d.trot * 1.15 && real < r.speed * 0.3; r.speed = Math.max(real, Math.min(r.speed, 0.6)); if (hard) rearUp(world, c); }
  if (c.rider && r.speed >= d.trample.speed) trample(world, c, c.rider);
}
function trample(world: CombatWorld, c: Combatant, rider: Combatant): void {
  const r = c.ride!, d = r.definition, [fx, fz] = forward(c.yaw);
  for (const t of world.enemiesOf(rider)) {
    const x = t.position.x - c.position.x, z = t.position.z - c.position.z, ahead = x * fx + z * fz, side = Math.abs(x * fz - z * fx);
    if (ahead < 0 || ahead > c.radius + t.radius + 0.75 || side > c.radius * 0.8 + t.radius || Math.abs(t.position.y - c.position.y) > 1.2 || world.time - (r.trampled.get(t.id) ?? -9) < RIDE_RULES.trampleEvery) continue;
    const pace = paceOf(c) * (r.aloft ? 1 + RIDE_RULES.dive * clamp(-c.velocity.y / d.fly!.dive, 0, 1) : 1), heavy = t.stat('weight') >= RIDE_RULES.heavy, result = world.hit(rider, t, { damage: d.trample.damage * pace, guard: d.trample.guard * pace, stun: heavy ? 'flinch' : 'knockdown', push: heavy ? 1 : d.trample.push * pace, kind: 'heavy', parryable: false, stop: 0 }, { from: { ...c.position, y: c.position.y + 0.8 }, flat: true });
    // who dodged is still in front: try again on the next step
    if (!result) continue;
    r.trampled.set(t.id, world.time); world.spendStamina(c, RIDE_RULES.trampleCost);
    if (heavy) { if (r.aloft) r.speed *= 0.5; else { r.calm = 0; rearUp(world, c); } return; } r.speed *= 0.85;
  }
}
/** Which way to go to reach who whistled, around walls and over low ones. */
function comeTo(world: CombatWorld, c: Combatant, dt: number): [x: number, z: number, sprint: boolean] {
  const r = c.ride!, to = r.called!, gap = flatDistance(c.position, to.position);
  if (!to.alive || to.mount || gap < 1.9 || (r.callTime -= dt) <= 0) { r.called = null; return [0, 0, false]; }
  // what flies comes over everything
  if (r.definition.fly && !r.aloft && gap > 14 && c.stamina > 25) jumpMount(world, c); else if (r.aloft && gap < 7) r.called = c.position.y - to.position.y > 0.4 ? to : null;
  if (r.aloft && gap < 4) { r.called = null; return [0, 0, false]; }
  const wanted = yawTo(c.position, to.position), yaw = wayRound(world, c, wanted, gap), [x, z] = forward(yaw); return [x, z, gap > 9 && yaw === wanted];
}
/** The direction nearest to the wanted one that is free for a mount: around walls and cliffs, and over what it can jump. `gap`: does not look further than this. */
export function wayRound(world: CombatWorld, c: Combatant, wanted: number, gap = Infinity, side = 1): number {
  const r = c.ride!, p = c.position, look = Math.min(gap, 1.6 + r.speed * 0.5), { arena } = world;
  if (r.aloft) {
    // in the air: over things, or around them
    const far = Math.min(gap, 3 + r.speed * 0.7), free = (yaw: number): boolean => { const [x, z] = forward(yaw); return [-0.7, 0, 0.7].every((s) => [0.3, c.height].every((h) => arena.clear({ x: p.x + z * s, y: p.y + h, z: p.z - x * s }, { x: p.x + x * far + z * s, y: p.y + h, z: p.z + z * far - x * s }))) && arena.floor(p.x + x * far, p.z + z * far, p.y + 6) < p.y + 0.3; };
    if (free(wanted)) { r.detour = 0; return wanted; } if (c.rider?.brain && !c.exhausted) c.rider.intent.rise = 1;
    const kept = r.detour || side; for (const t of [0.5, 1, 1.6, 2.2]) for (const k of [kept, -kept]) if (free(wanted + t * k)) { r.detour = k > 0 ? 1 : -1; return wanted + t * k; }
    return wanted;
  }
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
