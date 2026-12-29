/**
 * Molds for attacks. Each returns a complete `AttackDefinition`; `extra` changes anything, including adding steps:
 *
 *   attacks.register(swing('wolf_bite', { motion: 'bite', windup: 0.45, range: 1.3, angle: 70, damage: 1 }));
 *   attacks.register(combine(leap('boss_dive', {...}), shockwaveStep({...})));
 *
 * Damage multiplies the power of who attacks and sizes multiply its reach, so the same attack works for a rat and a giant.
 */
import type { AttackDefinition, AttackStep, Motion, ProjectileDefinition, ZoneDefinition } from '../core/attack.js';
import type { HitSpec } from '../core/hit.js';

export interface Common {
  name?: string; motion?: Motion;
  windup: number; active?: number; recovery?: number;
  damage: number; guard?: number; stun?: HitSpec['stun']; push?: number; stop?: number; kind?: HitSpec['kind'];
  blockable?: boolean; parryable?: boolean; effects?: HitSpec['effects'];
  stamina?: number;
  /** Any other field of the attack. */
  extra?: Partial<Omit<AttackDefinition, 'id' | 'steps'>>;
}
export const hitOf = (o: Omit<Common, 'windup'>): HitSpec => ({
  damage: o.damage, guard: o.guard ?? Math.round(8 * o.damage), stun: o.stun ?? 'flinch', push: o.push ?? 1.5, stop: o.stop ?? 0.04 + 0.02 * Math.min(3, o.damage), kind: o.kind ?? 'light',
  ...(o.blockable === undefined ? {} : { blockable: o.blockable }), ...(o.parryable === undefined ? {} : { parryable: o.parryable }), ...(o.effects ? { effects: o.effects } : {}),
});
const make = (id: string, o: Common, motion: Motion, active: number, recovery: number, steps: AttackStep[]): AttackDefinition => ({
  id, name: o.name ?? id, motion: o.motion ?? motion, windup: o.windup, active: o.active ?? active, recovery: o.recovery ?? recovery, stamina: o.stamina ?? 8, steps, ...o.extra,
});
/** Adds steps to an attack. */
export const combine = (attack: AttackDefinition, ...steps: AttackStep[]): AttackDefinition => ({ ...attack, steps: [...attack.steps, ...steps] });

export const lungeStep = (distance: number, time = -0.1, duration = 0.14, toTarget = false): AttackStep => ({ do: 'lunge', time, duration, distance, toTarget });
/** Ring that expands along the ground: jump over it. */
export const shockwaveStep = (o: Omit<Common, 'windup'> & { radius: number; speed: number; time?: number; look?: string; forward?: number }): AttackStep => ({
  do: 'zone', time: o.time ?? 0, forward: o.forward ?? 0,
  zone: { radius: 0.5, grow: o.speed, band: 0.6, height: 0.35, duration: (o.radius - 0.5) / o.speed, look: o.look ?? 'shockwave', hit: hitOf({ parryable: false, stun: 'stagger', ...o }) },
});

/** Sweep in front: swords, claws, bites, tails. `lunge` metres ahead. */
export const swing = (id: string, o: Common & { range: number; angle: number; turn?: number; lunge?: number; low?: number; high?: number }): AttackDefinition => make(id, o, 'slashRight', 0.1, 0.35, [
  ...(o.lunge ? [lungeStep(o.lunge)] : []),
  { do: 'strike', time: 0, duration: o.active ?? 0.1, shape: { kind: 'arc', range: o.range, angle: o.angle, ...(o.turn === undefined ? {} : { turn: o.turn }), ...(o.low === undefined ? {} : { low: o.low }), ...(o.high === undefined ? {} : { high: o.high }) }, hit: hitOf(o) },
]);
/** Narrow and long: spears, stabs, beaks. */
export const thrust = (id: string, o: Common & { length: number; width?: number; lunge?: number }): AttackDefinition => make(id, o, 'thrust', 0.1, 0.35, [
  ...(o.lunge ? [lungeStep(o.lunge)] : []),
  { do: 'strike', time: 0, duration: o.active ?? 0.1, shape: { kind: 'line', length: o.length, width: o.width ?? 0.7 }, hit: hitOf(o) },
]);
/** Several quick hits: `every` seconds apart. */
export const flurry = (id: string, o: Common & { hits: number; every: number; range: number; angle: number; lunge?: number }): AttackDefinition => make(id, { active: o.hits * o.every, ...o }, 'stab', 0.2, 0.35, Array.from({ length: o.hits }, (_, i): AttackStep[] => [
  ...(o.lunge ? [lungeStep(o.lunge, i * o.every - 0.06, 0.1)] : []),
  { do: 'strike', time: i * o.every, duration: Math.min(0.08, o.every * 0.8), shape: { kind: 'arc', range: o.range, angle: o.angle }, hit: hitOf(o) },
]).flat());
/** Area around a point ahead: hammers, stomps, spins (`forward` 0). */
export const slam = (id: string, o: Common & { radius: number; forward?: number; lunge?: number }): AttackDefinition => make(id, { kind: 'heavy', stun: 'stagger', ...o }, 'overhead', 0.12, 0.6, [
  ...(o.lunge ? [lungeStep(o.lunge)] : []),
  { do: 'strike', time: 0, duration: o.active ?? 0.12, shape: { kind: 'circle', radius: o.radius, forward: o.forward ?? 0 }, hit: hitOf({ kind: 'heavy', stun: 'stagger', ...o }) },
]);
/** Runs straight, hitting on the way. Turns little: step aside. */
export const charge = (id: string, o: Common & { distance: number; width?: number; seconds: number }): AttackDefinition => make(id, { active: o.seconds, stun: 'knockdown', push: 7, ...o }, 'charge', o.seconds, 0.8, [
  { do: 'lunge', time: 0, duration: o.seconds, distance: o.distance },
  { do: 'strike', time: 0, duration: o.seconds, shape: { kind: 'line', length: 0.9, width: o.width ?? 0.9 }, hit: hitOf({ kind: 'heavy', stun: 'knockdown', push: 7, ...o }) },
]);
/** Jumps on the target and hits around where it lands. Contact is the landing. */
export const leap = (id: string, o: Common & { height: number; distance: number; air: number; radius: number }): AttackDefinition => make(id, { stun: 'stagger', ...o }, 'pounce', 0.12, 0.7, [
  { do: 'leap', time: -o.air, duration: o.air, height: o.height, distance: o.distance, toTarget: true },
  { do: 'strike', time: 0, duration: 0.12, shape: { kind: 'circle', radius: o.radius, forward: 0.3 }, hit: hitOf({ kind: 'heavy', stun: 'stagger', ...o }) },
]);
/** One or more projectiles. The `hit` comes from the common fields. */
export const shot = (id: string, o: Common & { projectile: Omit<ProjectileDefinition, 'hit'>; count?: number; spread?: number; volley?: { times: number; every: number } }): AttackDefinition => make(id, { kind: 'ranged', ...o }, 'shoot', 0.05 + (o.volley ? o.volley.times * o.volley.every : 0), 0.4,
  Array.from({ length: o.volley?.times ?? 1 }, (_, i): AttackStep => ({ do: 'projectile', time: i * (o.volley?.every ?? 0), count: o.count ?? 1, spread: o.spread ?? 0, projectile: { ...o.projectile, hit: hitOf({ kind: 'ranged', ...o }) } })));
/** Things that fall around the target, each with its warning on the ground. */
export const barrage = (id: string, o: Common & { count: number; scatter: number; warning: number; zone: Omit<ZoneDefinition, 'hit' | 'delay'>; every?: number }): AttackDefinition => make(id, { stun: 'stagger', ...o }, 'cast', o.count * (o.every ?? 0.2), 0.6,
  Array.from({ length: o.count }, (_, i): AttackStep => ({ do: 'zone', time: i * (o.every ?? 0.2), place: 'target', zone: { ...o.zone, delay: o.warning, hit: hitOf({ kind: 'magic', stun: 'stagger', parryable: false, ...o }) } })));
/** Continuous cone: fire, frost, spit. Hits again every `interval`. Walk around it. */
export const breath = (id: string, o: Common & { range: number; angle: number; seconds: number; interval: number }): AttackDefinition => make(id, { active: o.seconds, parryable: false, ...o }, 'breath', o.seconds, 0.8,
  Array.from({ length: Math.max(1, Math.floor(o.seconds / o.interval)) }, (_, i): AttackStep => ({ do: 'strike', time: i * o.interval, duration: o.interval * 0.5, shape: { kind: 'arc', range: o.range, angle: o.angle }, hit: hitOf({ kind: 'magic', parryable: false, stop: 0, ...o }) })));
/** Strikes the ground and sends a ring to jump over. */
export const quake = (id: string, o: Common & { radius: number; speed: number; impact?: number }): AttackDefinition => combine(slam(id, { motion: 'stomp', parryable: false, ...o, radius: o.impact ?? 1.4 }), shockwaveStep(o));
/** Puts an area on the ground: under the target or around itself. */
export const ground = (id: string, o: Common & { zone: Omit<ZoneDefinition, 'hit'>; place?: 'self' | 'target' }): AttackDefinition => make(id, { kind: 'magic', ...o }, 'cast', 0.1, 0.6, [{ do: 'zone', time: 0, place: o.place ?? 'target', zone: { ...o.zone, hit: hitOf({ kind: 'magic', parryable: false, ...o }) } }]);
/** Pulls who is near and hits at the end. */
export const vortex = (id: string, o: Common & { range: number; speed: number; seconds: number; radius: number }): AttackDefinition => make(id, { stun: 'stagger', ...o }, 'grab', 0.12, 0.8, [
  { do: 'pull', time: -o.seconds, duration: o.seconds, range: o.range, speed: o.speed },
  { do: 'strike', time: 0, duration: 0.12, shape: { kind: 'circle', radius: o.radius }, hit: hitOf({ stun: 'stagger', ...o }) },
]);
/** No damage: buffs, summons, heals, taunts. */
export const support = (id: string, o: { name?: string; motion?: Motion; windup: number; recovery?: number; stamina?: number; extra?: Common['extra'] }, ...steps: AttackStep[]): AttackDefinition => make(id, { damage: 0, ...o }, 'roar', 0.1, 0.5, steps);
