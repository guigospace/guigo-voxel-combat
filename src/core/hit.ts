import type { AttackDefinition } from './attack.js';
import type { Combatant } from './combatant.js';
import { paceOf, RIDE_RULES, rearUp } from './mount.js';
import { BASE_STATS } from './stats.js';
import { GUN_RULES } from './firearm.js';
import { STUN_LEVEL, angleDelta, clamp, forward, type Stun, type Vec3 } from './types.js';
import type { CombatWorld } from './world.js';

/** What a strike, projectile or zone does. Everything is relative to the power of who causes it. */
export interface HitSpec {
  /** Multiplies the power of the attacker. */
  damage: number;
  /** Used instead of the power of the weapon in the hands. The strength of who hits still counts. */
  power?: number;
  /** Damage to the guard bar, absolute. */
  guard?: number;
  stun?: Stun;
  /** Speed of the push in m/s. */
  push?: number;
  /** Default true. */
  blockable?: boolean; parryable?: boolean;
  /** Place in the parry hierarchy; without it, the one of the attacker. */
  tier?: number;
  /** Heavy, aerial, sneak and finisher hits set off resonances. */
  kind?: 'light' | 'heavy' | 'aerial' | 'finisher' | 'ranged' | 'magic';
  /** Seconds that both stop on impact. */
  stop?: number;
  effects?: readonly { effect: string; seconds?: number; chance?: number }[];
}
export type Outcome = 'hit' | 'block' | 'parry';
export interface HitResult {
  attacker: Combatant; target: Combatant; spec: HitSpec; attack: AttackDefinition | null;
  outcome: Outcome;
  damage: number; guardDamage: number;
  stun: Stun;
  /** 'crouch': from a crouch. 'unseen': the target had not noticed. */
  stealth: 'none' | 'crouch' | 'unseen';
  counter: boolean;
  /** Struck the head. */
  head: boolean;
  /** A bullet from the side or the back of the cover of the target. */
  flank?: boolean;
  /** In a parry: 0 to 1, how well the weapon stood up to the other one. */
  parryStrength: number;
  killed: boolean;
  /** Direction of the hit, and where to draw it. */
  yaw: number; point: Vec3;
}
export interface HitOptions {
  attack?: AttackDefinition | null;
  /** Where the hit comes from (projectile, centre of an area). Default: the attacker. */
  from?: Vec3;
  /** Repeated or shared damage: does not set off reactions of effects again, nor costs or gives anything. */
  echo?: boolean;
  /** Projectiles pass through who dodges; areas do not count as a perfect dodge. */
  area?: boolean;
  /** Multiplies damage and guard damage: how much a shot was drawn. */
  power?: number;
  /** `damage` is absolute instead of relative to the power of the attacker, without bonuses for stealth or counterattacks. */
  flat?: boolean;
  /** It struck the head: only information, `power` already counts it. */
  head?: boolean;
}

/** Tunable numbers of the rules. Games change them directly: `RULES.parryWindow = 0.25`. */
export const RULES = {
  parryWindow: 0.18, parryWindowHurried: 0.08, parryHurry: 0.5,
  /** [damage stopped, effect on the attacker] of a parry with a weapon, by hierarchy. */
  parry: { lower: [0.85, 0.75], same: [0.6, 0.5], higher: [0.3, 0.2] } as Record<'lower' | 'same' | 'higher', [number, number]>,
  parryGuardDamage: 45, parryStun: 1.1,
  /** Seconds without attacking for who is parried: the least, and what a perfect parry adds. */
  offBalance: [0.8, 1.2] as [number, number],
  /** Holding the guard: part of `block` that still works against heavy blows, stamina per point of guard damage, and part of it that reaches the guard. */
  blockHeavy: 0.7, blockStamina: 1.3, blockGuard: 0.85, blockGuardTired: 1.8,
  /** Half angle of the guard, radians. */
  guardAngle: 1.2,
  brokenTime: 2.5, brokenDamage: 1.5, guardDelay: 3,
  perfectDodge: 0.2, counterTime: 1.6, counterDamage: 1.35, crouchDamage: 1.5,
  /** After the locked enemy dies, the lock goes to another; if none is in sight, seconds it keeps looking for one. */
  relock: 2.5,
  /** Threat: per point of damage to the guard, per point of healing, and the part that fades each second. */
  threatGuard: 0.2, threatHeal: 0.6, threatFade: 0.06,
  /** Lifting a fallen companion: seconds beside it, metres, and the health it gets up with. */
  reviveTime: 2.5, reviveRange: 2, reviveHealth: 0.4,
  staminaDelay: 0.6, exhaustedDamage: 0.6,
  mana: { hit: 3, dodge: 10, parry: 15 },
  /** Interruptions in a row before the victim resists for a while. */
  stunChain: 4, resilience: 1.6,
  stunTime: { none: 0, flinch: 0.32, stagger: 0.7, knockdown: 1.5, launch: 1.6 } as Record<Stun, number>,
};

/** Compares hierarchies: 'lower' means the attacking weapon is lighter than the one that parries. */
export function parryRank(defender: number, attacker: number): 'lower' | 'same' | 'higher' { return attacker < defender ? 'lower' : attacker === defender ? 'same' : 'higher'; }

/** Applies a hit. Returns null when it does not connect (dead, dodged, invulnerable). */
export function dealHit(world: CombatWorld, attacker: Combatant, target: Combatant, spec: HitSpec, options: HitOptions = {}): HitResult | null {
  if (!target.alive || target === attacker) return null;
  // the dodge in the saddle takes both out of the way
  if (target.ride && target.rider?.state === 'dodge' && target.rider.invulnerable > 0) return null;
  if (target.invulnerable > 0) {
    if (target.state === 'dodge' && !target.dodgePerfect && !options.area && !options.echo && target.stateTime <= RULES.perfectDodge) {
      target.dodgePerfect = true; target.counter = RULES.counterTime; world.addMana(target, RULES.mana.dodge);
      for (const e of [...target.effects]) e.definition.onDodge?.({ world, owner: target, effect: e }, true);
      world.events.emit('dodge', { combatant: target, attacker, perfect: true });
    }
    return null;
  }
  const from = options.from ?? attacker.position, yaw = Math.atan2(target.position.x - from.x, target.position.z - from.z);
  const facing = Math.abs(angleDelta(target.yaw, yaw + Math.PI)) <= RULES.guardAngle;
  const raised = target.guarding && !target.aiming && facing && target.state === 'free' && !options.echo;
  const parried = raised && (spec.parryable ?? true) && target.guardTime <= target.parryWindow, blocked = !parried && raised && (spec.blockable ?? true);
  const plain = Boolean(options.echo || options.flat), unseen = !target.notices(attacker) && !plain, stealth = unseen ? 'unseen' : attacker.crouching && !plain && spec.kind !== 'magic' ? 'crouch' : 'none';

  let damage = (options.flat ? 1 : spec.power === undefined ? attacker.stat('power') : (spec.power * attacker.stat('power')) / (attacker.weapon?.stats.power ?? BASE_STATS.power)) * spec.damage * (options.power ?? 1) * target.stat('damageTaken'), guardDamage = (spec.guard ?? 8) * (options.power ?? 1), stun = spec.stun ?? 'flinch', strength = 0;
  const counter = attacker.counter > 0 && !plain;
  if (counter) { damage *= RULES.counterDamage; attacker.counter = 0; }
  if (attacker.mount && !options.from && !options.echo) damage *= 1 + RIDE_RULES.momentum * paceOf(attacker.mount);
  if (stealth === 'unseen') { damage *= attacker.stat('sneak'); guardDamage *= 2; } else if (stealth === 'crouch') damage *= RULES.crouchDamage;
  if (target.state === 'broken') damage *= RULES.brokenDamage;
  const flank = target.cover !== null && Boolean(options.from) && spec.kind === 'ranged' && attacker.gun !== null && Math.abs(angleDelta(target.cover.yaw, yaw + Math.PI)) > GUN_RULES.flankAngle; if (flank) damage *= GUN_RULES.flank;

  if (parried) {
    const [stopped, effect] = target.shield ? [1, 1] : RULES.parry[parryRank(target.stat('tier'), spec.tier ?? attacker.stat('tier'))];
    damage *= 1 - stopped; strength = effect; stun = 'none'; guardDamage = 0;
    target.counter = RULES.counterTime; world.addMana(target, RULES.mana.parry * (0.5 + effect / 2));
    // only who is close enough to be touched feels the parry
    if (Math.hypot(attacker.position.x - target.position.x, attacker.position.z - target.position.z) < 4 + attacker.radius && !options.from) {
      const s: Stun = effect >= 0.7 ? 'stagger' : 'flinch', [least, more] = RULES.offBalance;
      attacker.offBalance = Math.max(attacker.offBalance, least + more * effect); attacker.offBalanceTotal = attacker.offBalance;
      world.events.emit('offBalance', { combatant: attacker, by: target, seconds: attacker.offBalance });
      world.damageGuard(attacker, RULES.parryGuardDamage * effect, target);
      // the speed of the mount turns against the rider
      const ride = attacker.mount?.ride, flung = ride && effect >= 0.7 && ride.speed >= ride.definition.trample.speed;
      if (attacker.state !== 'broken') world.stagger(attacker, flung ? 'knockdown' : s, yaw + Math.PI, 3 * effect, RULES.parryStun * effect, true);
    }
  } else if (blocked) {
    const best = Math.max(target.shield?.block ?? 0, target.weapon?.block ?? 0.3), heavy = spec.kind === 'heavy' || spec.kind === 'aerial' || spec.kind === 'finisher', cost = guardDamage * RULES.blockStamina * target.stat('staminaCost');
    damage *= 1 - best * (heavy ? RULES.blockHeavy : 1); stun = STUN_LEVEL[stun] >= 3 ? 'flinch' : 'none';
    // out of breath, the whole blow goes to the guard
    guardDamage *= target.stamina > cost ? RULES.blockGuard : RULES.blockGuardTired; world.spendStamina(target, cost);
  }

  const push = (spec.push ?? 1.5) * (parried ? 0.3 : blocked ? 0.5 : 1);
  damage = Math.max(0, damage);
  // blows from the ground and blasts reach both
  const mount = target.mount && !options.echo && (options.area || !options.from) ? target.mount : null, share = mount && !parried ? damage * RIDE_RULES.shared : 0; damage -= share;
  target.health = Math.max(0, target.health - damage); if (damage > 0) target.sinceHurt = 0;
  const point = { x: target.position.x - Math.sin(yaw) * target.radius, y: clamp((options.from?.y ?? from.y + attacker.height * 0.6), target.position.y + 0.2, target.position.y + target.height), z: target.position.z - Math.cos(yaw) * target.radius };
  const result: HitResult = { attacker, target, spec, attack: options.attack ?? null, outcome: parried ? 'parry' : blocked ? 'block' : 'hit', damage, guardDamage, stun, stealth, counter, head: options.head ?? false, ...(flank ? { flank } : {}), parryStrength: strength, killed: target.health <= 0, yaw, point };
  target.awareness.set(attacker.id, 1); world.addThreat(target, attacker, damage + guardDamage * RULES.threatGuard);
  if (guardDamage > 0) { world.damageGuard(target, guardDamage, attacker); }
  if (!parried && !result.killed) { if (target.state !== 'broken' || STUN_LEVEL[stun] >= 3) world.stagger(target, stun, yaw, push); else { const [x, z] = forward(yaw); target.velocity.x += x * push * 0.4; target.velocity.z += z * push * 0.4; } }
  if (!options.echo) {
    const stop = spec.stop ?? 0.05; target.freeze = Math.max(target.freeze, stop); if (!options.from) attacker.freeze = Math.max(attacker.freeze, stop);
    // attacks paid with mana do not give it back
    if (!parried && spec.kind !== 'magic' && !options.attack?.mana) world.addMana(attacker, RULES.mana.hit);
    if (!parried && !blocked) for (const e of spec.effects ?? []) if (e.chance === undefined || world.random() < e.chance) world.applyEffect(target, e.effect, attacker, e.seconds);
  }
  world.events.emit(result.outcome, result);
  if (!options.echo) {
    for (const e of [...attacker.effects]) e.definition.onHit?.({ world, owner: attacker, effect: e }, result);
    for (const e of [...target.effects]) { const c = { world, owner: target, effect: e }; e.definition.onHurt?.(c, result); if (parried) e.definition.onParry?.(c, result); }
  }
  if (target.health <= 0) world.kill(target, attacker);
  if (mount && share > 0) world.damage(mount, share, attacker);
  const hurt = target.ride ? target : mount; if (hurt && (target.ride ? damage : share) >= RIDE_RULES.startle) rearUp(world, hurt);
  return result;
}
