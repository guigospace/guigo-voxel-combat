/** Attacks of the weapons that touch. Sizes in metres, damage relative to the power of the weapon. */
import { combine, flurry, lungeStep, shockwaveStep, slam, swing, thrust, type Common } from '../attacks/patterns.js';
import type { AttackDefinition } from '../core/attack.js';

/** The last hit of a combo and other commitments: they interrupt more. */
const ender = { stun: 'stagger', push: 3.5 } as const;
const heavy = { kind: 'heavy', stun: 'stagger', push: 3.5 } as const;
const aerial = { kind: 'aerial', stamina: 10, extra: { air: 'hover' } } as const;
const plunge = { kind: 'aerial', motion: 'plunge', windup: 0.18, stamina: 16, extra: { air: 'plunge', noise: 9 } } as const;
const finisher: Pick<Common, 'kind' | 'stun' | 'push' | 'motion' | 'stamina' | 'blockable' | 'parryable' | 'stop'> = { kind: 'finisher', stun: 'knockdown', push: 5, motion: 'finisher', stamina: 0, blockable: false, parryable: false, stop: 0.14 };

const dagger: AttackDefinition[] = [
  thrust('dagger_light1', { motion: 'stab', windup: 0.12, active: 0.06, recovery: 0.2, damage: 1, guard: 5, length: 1.25, lunge: 0.6, stamina: 9 }),
  swing('dagger_light2', { motion: 'risingLeft', windup: 0.12, active: 0.06, recovery: 0.2, damage: 1, guard: 5, range: 1.2, angle: 90, lunge: 0.4, stamina: 9 }),
  thrust('dagger_light3', { motion: 'stabLeft', windup: 0.12, active: 0.06, recovery: 0.2, damage: 1, guard: 5, length: 1.25, lunge: 0.5, stamina: 9 }),
  flurry('dagger_light4', { motion: 'spin', windup: 0.14, recovery: 0.55, damage: 0.95, guard: 6, hits: 3, every: 0.1, range: 1.3, angle: 200, lunge: 0.2, stamina: 14 }),
  flurry('dagger_heavy1', { ...heavy, motion: 'stab', stun: 'flinch', push: 0.6, windup: 0.3, recovery: 0.5, damage: 1.15, guard: 9, hits: 5, every: 0.09, range: 1.35, angle: 70, lunge: 0.2, stamina: 24, extra: { charge: { seconds: 0.6 } } }),
  swing('dagger_airLight', { ...aerial, motion: 'airSlash', windup: 0.12, recovery: 0.25, damage: 1.2, range: 1.4, angle: 160, low: -1.2 }),
  slam('dagger_airHeavy', { ...plunge, recovery: 0.4, damage: 2.4, guard: 16, radius: 1.3, forward: 0.4 }),
  thrust('dagger_sneak', { motion: 'sneak', windup: 0.14, recovery: 0.35, damage: 1.7, guard: 14, length: 1.3, lunge: 1, stamina: 12, extra: { noise: 1 } }),
  swing('dagger_dash', { motion: 'dashSlash', windup: 0.12, recovery: 0.3, damage: 1.5, range: 1.3, angle: 180, lunge: 2.2, stamina: 11 }),
  flurry('dagger_finisher', { ...finisher, windup: 0.25, recovery: 0.6, damage: 1.9, stop: 0.08, stun: 'flinch', push: 0.3, hits: 4, every: 0.13, range: 2.2, angle: 90, lunge: 0.5 }),
];

const sword1H: AttackDefinition[] = [
  swing('sword1H_light1', { motion: 'diagonalRight', windup: 0.15, recovery: 0.3, damage: 1, range: 1.6, angle: 120, lunge: 0.6, stamina: 12 }),
  swing('sword1H_light2', { motion: 'risingLeft', windup: 0.15, recovery: 0.3, damage: 1, range: 1.6, angle: 120, lunge: 0.6, stamina: 12 }),
  swing('sword1H_light3', { ...ender, motion: 'spinDown', windup: 0.19, recovery: 0.6, damage: 1.7, guard: 16, range: 1.7, angle: 300, lunge: 0.9, stamina: 14 }),
  swing('sword1H_heavy1', { ...heavy, motion: 'heavySlash', windup: 0.32, recovery: 0.5, damage: 3.6, guard: 42, range: 1.7, angle: 110, lunge: 1.1, stamina: 22, extra: { charge: { seconds: 0.75 } } }),
  swing('sword1H_airLight', { ...aerial, motion: 'airSlash', windup: 0.13, recovery: 0.3, damage: 1.2, range: 1.7, angle: 180, low: -1.2 }),
  slam('sword1H_airHeavy', { ...plunge, recovery: 0.45, damage: 2.4, guard: 24, radius: 1.6, forward: 0.4 }),
  thrust('sword1H_sneak', { motion: 'sneak', windup: 0.18, recovery: 0.4, damage: 1.5, guard: 14, length: 1.7, lunge: 0.8, stamina: 14, extra: { noise: 2 } }),
  thrust('sword1H_dash', { motion: 'dashSlash', windup: 0.14, recovery: 0.4, damage: 1.4, guard: 12, length: 1.8, width: 0.9, lunge: 1.8, stamina: 13 }),
  thrust('sword1H_finisher', { ...finisher, windup: 0.32, recovery: 0.7, damage: 6.5, length: 2.4, width: 1, lunge: 0.6 }),
];

const spear: AttackDefinition[] = [
  thrust('spear_light1', { motion: 'thrust', windup: 0.16, active: 0.08, recovery: 0.35, damage: 1, length: 2.5, width: 0.6, lunge: 0.4, stamina: 12 }),
  thrust('spear_light2', { motion: 'stab', windup: 0.15, active: 0.08, recovery: 0.32, damage: 0.95, length: 2.5, width: 0.6, lunge: 0.3, stamina: 12 }),
  // the sweep pushes away: the spear wants its distance back
  swing('spear_light3', { ...ender, motion: 'slashLeft', push: 5, windup: 0.2, recovery: 0.65, damage: 1.6, guard: 14, range: 2.3, angle: 170, stamina: 14 }),
  thrust('spear_heavy1', { ...heavy, motion: 'heavyThrust', push: 5, windup: 0.36, recovery: 0.55, damage: 3.8, guard: 40, length: 3, width: 0.8, lunge: 1.4, stamina: 23, extra: { charge: { seconds: 0.8 } } }),
  thrust('spear_airLight', { ...aerial, motion: 'airSlash', windup: 0.14, recovery: 0.3, damage: 1.2, length: 2.4, width: 0.9 }),
  slam('spear_airHeavy', { ...plunge, recovery: 0.5, damage: 2.5, guard: 22, radius: 1.3, forward: 0.8 }),
  thrust('spear_sneak', { motion: 'sneak', windup: 0.2, recovery: 0.45, damage: 1.5, guard: 14, length: 2.6, width: 0.6, lunge: 0.4, stamina: 14, extra: { noise: 2 } }),
  thrust('spear_dash', { motion: 'dashSlash', windup: 0.15, recovery: 0.45, damage: 1.5, guard: 12, length: 2.6, width: 0.7, lunge: 2.2, stamina: 14 }),
  thrust('spear_finisher', { ...finisher, windup: 0.34, recovery: 0.7, damage: 6.5, length: 3, width: 1, lunge: 0.4 }),
];

const sword2H: AttackDefinition[] = [
  swing('sword2H_light1', { motion: 'diagonalRight', windup: 0.19, active: 0.12, recovery: 0.4, damage: 1, guard: 12, push: 2.2, range: 2.1, angle: 170, lunge: 0.6, stamina: 13 }),
  swing('sword2H_light2', { motion: 'risingLeft', windup: 0.19, active: 0.12, recovery: 0.4, damage: 1, guard: 12, push: 2.2, range: 2.1, angle: 170, lunge: 0.6, stamina: 13 }),
  slam('sword2H_light3', { ...ender, kind: 'light', motion: 'overhead', windup: 0.2, active: 0.12, recovery: 0.75, damage: 1.7, guard: 22, radius: 1.2, forward: 1.3, lunge: 0.7, stamina: 16 }),
  swing('sword2H_heavy1', { ...heavy, motion: 'spinDown', push: 5, windup: 0.38, active: 0.18, recovery: 0.6, damage: 3.9, guard: 54, range: 2.3, angle: 360, lunge: 0.9, stamina: 26, extra: { charge: { seconds: 0.95 }, armor: 1 } }),
  swing('sword2H_airLight', { ...aerial, motion: 'airSlash', windup: 0.17, recovery: 0.35, damage: 1.2, guard: 12, range: 2.1, angle: 220, low: -1.2, stamina: 12 }),
  slam('sword2H_airHeavy', { ...plunge, recovery: 0.55, damage: 2.4, guard: 32, radius: 1.9, forward: 0.6, stamina: 19 }),
  swing('sword2H_sneak', { motion: 'sneak', windup: 0.24, recovery: 0.5, damage: 1.4, guard: 18, range: 2, angle: 110, lunge: 0.6, stamina: 15, extra: { noise: 3 } }),
  swing('sword2H_dash', { motion: 'dashSlash', windup: 0.18, recovery: 0.5, damage: 1.4, guard: 16, range: 2.1, angle: 200, lunge: 1.9, stamina: 15 }),
  swing('sword2H_finisher', { ...finisher, windup: 0.38, recovery: 0.8, damage: 5.8, range: 2.6, angle: 120, lunge: 0.5 }),
];

const hold = { extra: { armor: 1 } } as const;
const axe2H: AttackDefinition[] = [
  swing('axe2H_light1', { ...hold, motion: 'heavySlash', windup: 0.2, active: 0.12, recovery: 0.75, damage: 1, guard: 22, stun: 'stagger', push: 3, range: 1.8, angle: 130, lunge: 0.6, stamina: 18 }),
  swing('axe2H_light2', { ...hold, motion: 'risingLeft', windup: 0.2, active: 0.12, recovery: 0.75, damage: 1, guard: 22, stun: 'stagger', push: 3, range: 1.8, angle: 130, lunge: 0.6, stamina: 18 }),
  slam('axe2H_light3', { ...hold, ...ender, kind: 'light', motion: 'overhead', windup: 0.2, recovery: 1, damage: 1.6, guard: 38, radius: 1.3, forward: 1.1, lunge: 0.7, stamina: 22 }),
  slam('axe2H_heavy1', { ...heavy, motion: 'overhead', stun: 'knockdown', push: 5, stop: 0.11, windup: 0.4, recovery: 0.85, damage: 4.2, guard: 85, radius: 1.5, forward: 1.2, lunge: 0.9, stamina: 32, extra: { charge: { seconds: 1.1 }, armor: 2, noise: 10 } }),
  swing('axe2H_airLight', { ...aerial, motion: 'airSlash', windup: 0.2, recovery: 0.4, damage: 1.1, guard: 20, range: 1.8, angle: 180, low: -1.2, stamina: 15 }),
  combine(slam('axe2H_airHeavy', { ...plunge, windup: 0.22, recovery: 0.75, damage: 2.2, guard: 44, stop: 0.11, radius: 1.8, forward: 0.4, stamina: 26 }), shockwaveStep({ damage: 0.7, guard: 18, kind: 'aerial', radius: 4.5, speed: 9 })),
  slam('axe2H_sneak', { ...hold, kind: 'light', motion: 'sneak', windup: 0.3, recovery: 0.7, damage: 1.4, guard: 30, radius: 1.1, forward: 1, lunge: 0.6, stamina: 20 }),
  swing('axe2H_dash', { ...hold, motion: 'dashSlash', stun: 'stagger', windup: 0.2, recovery: 0.8, damage: 1.3, guard: 26, push: 4, range: 1.8, angle: 160, lunge: 1.8, stamina: 20 }),
  slam('axe2H_finisher', { ...finisher, windup: 0.4, recovery: 0.9, damage: 4.8, radius: 1.5, forward: 1.2, lunge: 0.6 }),
];

const shield: AttackDefinition[] = [
  thrust('shield_light1', { motion: 'bash', windup: 0.15, recovery: 0.32, damage: 1, guard: 13, push: 2.5, length: 1.2, width: 1, lunge: 0.7, stamina: 12 }),
  swing('shield_light2', { motion: 'slashLeft', windup: 0.15, recovery: 0.32, damage: 1, guard: 13, push: 2.5, range: 1.3, angle: 120, lunge: 0.7, stamina: 12 }),
  thrust('shield_light3', { ...ender, motion: 'kick', push: 5, windup: 0.2, recovery: 0.65, damage: 1.7, guard: 24, length: 1.3, width: 0.8, lunge: 0.9, stamina: 14 }),
  thrust('shield_heavy1', { ...heavy, motion: 'charge', push: 7, windup: 0.32, active: 0.28, recovery: 0.55, damage: 3.4, guard: 60, length: 1.2, width: 1.3, stamina: 24, extra: { charge: { seconds: 0.8 }, armor: 2 } }),
  thrust('shield_airLight', { ...aerial, motion: 'bash', windup: 0.14, recovery: 0.3, damage: 1.2, guard: 14, length: 1.4, width: 1.1 }),
  slam('shield_airHeavy', { ...plunge, recovery: 0.5, damage: 2.3, guard: 36, push: 5, radius: 1.8 }),
  thrust('shield_sneak', { motion: 'sneak', stun: 'stagger', windup: 0.18, recovery: 0.4, damage: 1.4, guard: 28, length: 1.3, width: 0.9, lunge: 0.7, stamina: 14, extra: { noise: 3 } }),
  thrust('shield_dash', { motion: 'charge', stun: 'stagger', push: 5, windup: 0.14, recovery: 0.45, damage: 1.3, guard: 24, length: 1.4, width: 1.2, lunge: 2.2, stamina: 14, extra: { armor: 1 } }),
  slam('shield_finisher', { ...finisher, windup: 0.32, recovery: 0.7, damage: 6.2, radius: 1.2, forward: 1.1, lunge: 0.5 }),
].map((a) => (a.id === 'shield_heavy1' ? combine(a, lungeStep(2.8, -0.05, 0.3)) : a));

export const MELEE_ATTACKS: readonly AttackDefinition[] = [...dagger, ...sword1H, ...spear, ...sword2H, ...axe2H, ...shield];
