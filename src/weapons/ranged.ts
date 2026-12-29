/** Attacks of bows, crossbow, staff and wand. What the staff and the wand throw costs mana. Each keeps something for who comes too close. */
import { hitOf, shot, slam, swing, thrust, type Common } from '../attacks/patterns.js';
import type { AttackDefinition, ProjectileDefinition } from '../core/attack.js';

type Shot = Omit<ProjectileDefinition, 'hit'>;
const arrow: Shot = { speed: 26, radius: 0.12, life: 2.5, gravity: 6, look: 'arrow' };
const bolt: Shot = { speed: 34, radius: 0.12, life: 2, gravity: 3, look: 'bolt' };
/** Bursts where it lands: the staff does not need to hit exactly. */
const orb = (radius: number, damage: number, guard: number, stun: Common['stun'] = 'flinch'): Shot => ({
  speed: 15, radius: 0.22, life: 1.6, look: 'orb', zone: { radius, duration: 0.08, look: 'arcaneBurst', hit: hitOf({ kind: 'magic', damage, guard, stun, stop: 0.03, parryable: false }) },
});
/** Curves only towards a locked target. */
const spark: Shot = { speed: 17, radius: 0.16, life: 1.8, homing: 5, look: 'spark' };

const heavy = { stun: 'stagger', push: 3 } as const, hover = { air: 'hover' } as const;
const finisher = { kind: 'finisher', stun: 'knockdown', push: 5, motion: 'finisher', stamina: 0, blockable: false, parryable: false, stop: 0.12 } as const;

const bow: AttackDefinition[] = [
  // the bar decides everything: a tap is a weak arrow that falls short, a full draw goes far and through
  shot('bow_light1', { motion: 'shoot', windup: 0.18, recovery: 0.55, damage: 2.1, guard: 20, push: 2.5, stamina: 13, projectile: { ...arrow, speed: 38 }, extra: { charge: { seconds: 0.95, draw: { damage: 0.28, speed: 0.38 }, pierce: 1 } } }),
  shot('bow_heavy1', { ...heavy, motion: 'shoot', kind: 'heavy', windup: 0.32, recovery: 0.75, damage: 1.5, guard: 18, stamina: 26, projectile: { ...arrow, speed: 36 }, count: 3, spread: 6, extra: { charge: { seconds: 1.3 } } }),
  shot('bow_airLight', { motion: 'shootAir', kind: 'aerial', windup: 0.15, recovery: 0.35, damage: 1, stamina: 11, projectile: arrow, extra: hover }),
  shot('bow_airHeavy', { motion: 'shootAir', kind: 'aerial', windup: 0.2, recovery: 0.5, damage: 0.75, stamina: 20, projectile: arrow, count: 5, spread: 9, extra: hover }),
  shot('bow_sneak', { motion: 'shoot', windup: 0.2, recovery: 0.7, damage: 1.2, guard: 12, stamina: 14, projectile: arrow, extra: { noise: 1 } }),
  swing('bow_dash', { motion: 'bash', windup: 0.14, recovery: 0.45, damage: 1, guard: 14, stun: 'stagger', push: 6, range: 1.4, angle: 140, lunge: 1.4, stamina: 13 }),
  thrust('bow_finisher', { ...finisher, windup: 0.35, recovery: 0.7, damage: 5.5, length: 2.4, width: 1, lunge: 0.4 }),
];

const crossbow: AttackDefinition[] = [
  shot('crossbow_light1', { motion: 'shoot', windup: 0.14, recovery: 1.2, damage: 0.95, guard: 12, push: 2.5, stamina: 13, projectile: bolt }),
  shot('crossbow_light2', { motion: 'shoot', windup: 0.14, recovery: 1.2, damage: 0.95, guard: 12, push: 2.5, stamina: 13, projectile: bolt }),
  // out of bolts for a moment: hits with the stock
  swing('crossbow_light3', { motion: 'bash', windup: 0.18, recovery: 0.5, damage: 0.8, guard: 18, stun: 'stagger', push: 5, range: 1.4, angle: 120, lunge: 0.6, stamina: 13 }),
  shot('crossbow_heavy1', { ...heavy, motion: 'shoot', kind: 'heavy', push: 5, windup: 0.34, recovery: 1.2, damage: 1.3, guard: 20, stamina: 26, projectile: bolt, count: 3, spread: 7, extra: { charge: { seconds: 0.85 } } }),
  shot('crossbow_airLight', { motion: 'shootAir', kind: 'aerial', windup: 0.13, recovery: 0.4, damage: 1.1, guard: 12, stamina: 12, projectile: bolt, extra: hover }),
  shot('crossbow_airHeavy', { motion: 'shootAir', kind: 'aerial', stun: 'stagger', windup: 0.22, recovery: 0.6, damage: 1.6, guard: 24, stamina: 20, extra: hover,
    projectile: { ...bolt, zone: { radius: 1.6, duration: 0.08, look: 'burst', hit: hitOf({ kind: 'aerial', damage: 0.8, guard: 14, stun: 'stagger', push: 4, parryable: false }) } } }),
  shot('crossbow_sneak', { motion: 'shoot', windup: 0.18, recovery: 1, damage: 1.4, guard: 16, stamina: 15, projectile: bolt, extra: { noise: 3 } }),
  swing('crossbow_dash', { motion: 'bash', windup: 0.14, recovery: 0.45, damage: 1.1, guard: 16, stun: 'stagger', push: 6, range: 1.4, angle: 120, lunge: 1.5, stamina: 13 }),
  thrust('crossbow_finisher', { ...finisher, windup: 0.32, recovery: 0.8, damage: 5.8, length: 2.4, width: 1, lunge: 0.3 }),
];

const staff: AttackDefinition[] = [
  shot('staff_light1', { motion: 'cast', windup: 0.2, recovery: 0.6, damage: 0.5, guard: 5, stamina: 12, projectile: orb(1.5, 0.45, 6), extra: { mana: 7 } }),
  shot('staff_light2', { motion: 'cast', windup: 0.2, recovery: 0.6, damage: 0.5, guard: 5, stamina: 12, projectile: orb(1.5, 0.45, 6), extra: { mana: 7 } }),
  slam('staff_light3', { motion: 'castHeavy', kind: 'light', push: 5, windup: 0.2, recovery: 0.8, damage: 1.3, guard: 18, radius: 2.4, stamina: 15 }),
  shot('staff_heavy1', { ...heavy, motion: 'castHeavy', kind: 'heavy', windup: 0.4, recovery: 0.8, damage: 1.3, guard: 20, stamina: 24, projectile: { ...orb(2.8, 1.3, 20, 'stagger'), speed: 11, radius: 0.35 }, extra: { mana: 18, charge: { seconds: 1 } } }),
  shot('staff_airLight', { motion: 'airSlash', kind: 'aerial', windup: 0.18, recovery: 0.4, damage: 0.6, stamina: 12, projectile: orb(1.5, 0.5, 6), extra: { ...hover, mana: 7 } }),
  slam('staff_airHeavy', { motion: 'plunge', kind: 'aerial', windup: 0.2, recovery: 0.6, damage: 2.2, guard: 26, push: 5, radius: 2.4, stamina: 18, extra: { air: 'plunge', noise: 9 } }),
  slam('staff_sneak', { motion: 'sneak', kind: 'light', windup: 0.22, recovery: 0.5, damage: 1.4, guard: 16, radius: 0.9, forward: 1.1, lunge: 0.4, stamina: 14, extra: { noise: 2 } }),
  thrust('staff_dash', { motion: 'thrust', windup: 0.16, recovery: 0.45, damage: 1.2, guard: 12, stun: 'stagger', push: 5, length: 2, width: 0.8, lunge: 1.6, stamina: 13 }),
  // without mana: blows that give some back
  swing('staff_empty', { motion: 'diagonalRight', windup: 0.18, recovery: 0.45, damage: 0.8, guard: 10, push: 2.5, range: 1.8, angle: 120, lunge: 0.6, stamina: 12 }),
  slam('staff_finisher', { ...finisher, windup: 0.38, recovery: 0.8, damage: 5.4, radius: 2.2, forward: 0.8, lunge: 0.4 }),
];

const wand: AttackDefinition[] = [
  shot('wand_light1', { motion: 'cast', windup: 0.12, recovery: 0.35, damage: 0.6, guard: 4, stamina: 9, projectile: spark, extra: { mana: 5 } }),
  shot('wand_light2', { motion: 'slashLeft', windup: 0.12, recovery: 0.35, damage: 0.6, guard: 4, stamina: 9, projectile: spark, extra: { mana: 5 } }),
  shot('wand_light3', { motion: 'cast', windup: 0.12, recovery: 0.35, damage: 0.6, guard: 4, stamina: 9, projectile: spark, extra: { mana: 5 } }),
  shot('wand_light4', { motion: 'spin', windup: 0.18, recovery: 0.8, damage: 0.5, guard: 5, stamina: 14, projectile: spark, count: 3, spread: 14, extra: { mana: 10 } }),
  shot('wand_heavy1', { motion: 'castHeavy', kind: 'heavy', windup: 0.32, recovery: 0.6, damage: 0.8, guard: 8, stamina: 23, projectile: spark, count: 2, spread: 30, volley: { times: 3, every: 0.1 }, extra: { mana: 18, charge: { seconds: 0.8 } } }),
  shot('wand_airLight', { motion: 'airSlash', kind: 'aerial', windup: 0.12, recovery: 0.3, damage: 0.65, stamina: 10, projectile: spark, count: 2, spread: 16, extra: { ...hover, mana: 7 } }),
  slam('wand_airHeavy', { motion: 'plunge', kind: 'aerial', windup: 0.18, recovery: 0.45, damage: 2.1, guard: 18, push: 5, radius: 1.9, stamina: 16, extra: { air: 'plunge', noise: 9 } }),
  shot('wand_sneak', { motion: 'sneak', windup: 0.16, recovery: 0.5, damage: 1.1, guard: 10, stamina: 12, projectile: { ...spark, homing: 8 }, extra: { mana: 7, noise: 1 } }),
  shot('wand_dash', { motion: 'cast', stun: 'stagger', windup: 0.12, recovery: 0.4, damage: 0.55, guard: 6, push: 3, stamina: 12, projectile: spark, count: 3, spread: 12, extra: { mana: 9 } }),
  swing('wand_empty', { motion: 'diagonalRight', windup: 0.14, recovery: 0.32, damage: 0.8, range: 1.3, angle: 110, lunge: 0.7, stamina: 10 }),
  thrust('wand_finisher', { ...finisher, windup: 0.3, recovery: 0.7, damage: 5.6, length: 2.4, width: 1, lunge: 0.4 }),
];

export const RANGED_ATTACKS: readonly AttackDefinition[] = [...bow, ...crossbow, ...staff, ...wand];
