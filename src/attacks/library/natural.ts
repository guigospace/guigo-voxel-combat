/** Teeth, claws, tails, tentacles: for beasts, but nothing stops a person from using them. */
import type { AttackDefinition } from '../../core/attack.js';
import { charge, combine, flurry, leap, slam, swing, thrust, vortex } from '../patterns.js';

const parry = 'parry' as const, dodge = 'dodge' as const;

export const BITES: AttackDefinition[] = [
  swing('bite', { name: 'Mordida', motion: 'bite', windup: 0.5, recovery: 0.6, range: 1.3, angle: 70, damage: 1, lunge: 0.4, extra: { telegraph: parry, ai: { min: 0, max: 1.8, cooldown: 1.2, weight: 3 } } }),
  thrust('bite_lunge', { name: 'Bote', motion: 'bite', windup: 0.65, recovery: 0.8, length: 1.4, width: 0.8, damage: 1.3, lunge: 2.2, stun: 'stagger', push: 3, extra: { telegraph: parry, tracking: 300, ai: { min: 1.6, max: 4, cooldown: 3, weight: 2 } } }),
  thrust('bite_venom', { name: 'Mordida venenosa', motion: 'bite', windup: 0.6, recovery: 0.8, length: 1.5, width: 0.7, damage: 0.8, lunge: 1.2, effects: [{ effect: 'poison' }], extra: { telegraph: parry, ai: { min: 0, max: 3, cooldown: 3, weight: 2 } } }),
  swing('bite_crush', { name: 'Mandíbula esmagadora', motion: 'bite', windup: 0.9, recovery: 1, range: 1.5, angle: 80, damage: 1.8, guard: 30, stun: 'stagger', kind: 'heavy', parryable: false, effects: [{ effect: 'bleed' }], extra: { telegraph: dodge, armor: 1, ai: { min: 0, max: 2.2, cooldown: 6, weight: 1.5 } } }),
  thrust('peck', { name: 'Bicada', motion: 'peck', windup: 0.45, recovery: 0.5, length: 1.3, damage: 0.7, lunge: 0.6, extra: { telegraph: parry, ai: { min: 0, max: 1.9, cooldown: 1, weight: 2 } } }),
];
export const CLAWS: AttackDefinition[] = [
  swing('claw', { name: 'Garra', motion: 'claw', windup: 0.5, recovery: 0.55, range: 1.4, angle: 120, damage: 1, lunge: 0.3, effects: [{ effect: 'bleed', chance: 0.4 }], extra: { telegraph: parry, ai: { min: 0, max: 1.9, cooldown: 1.5, weight: 2 } } }),
  flurry('claw_combo', { name: 'Garras em sequência', motion: 'claw', windup: 0.6, recovery: 0.8, hits: 3, every: 0.3, range: 1.4, angle: 110, damage: 0.6, lunge: 0.5, extra: { telegraph: parry, ai: { min: 0, max: 2.2, cooldown: 5, weight: 1.5 } } }),
  combine(slam('talon_dive', { name: 'Mergulho de garras', motion: 'dive', windup: 0.75, active: 0.3, recovery: 0.8, radius: 0.9, damage: 1.2, push: 4, extra: { telegraph: parry, tracking: 240, ai: { min: 2.5, max: 7, cooldown: 3.5, weight: 3 } } }), { do: 'swoop', time: -0.3, duration: 0.7, distance: 8, low: 0.4 }),
];
export const TAILS: AttackDefinition[] = [
  swing('tail_sweep', { name: 'Varrida de cauda', motion: 'tail', windup: 0.7, recovery: 0.9, active: 0.25, range: 2, angle: 220, turn: 180, damage: 1.1, stun: 'knockdown', push: 5, high: 0.9, parryable: false, extra: { telegraph: dodge, trackingActive: 0, tracking: 0, tags: ['back'], ai: { min: 0, max: 2.6, cooldown: 5, weight: 2 } } }),
  slam('tail_slam', { name: 'Golpe de cauda', motion: 'tail', windup: 0.95, recovery: 1, radius: 1.1, forward: 1.3, damage: 1.6, guard: 30, extra: { telegraph: parry, armor: 1, ai: { min: 0, max: 2.8, cooldown: 6, weight: 1.2 } } }),
  swing('lash', { name: 'Chicotada', motion: 'lash', windup: 0.6, recovery: 0.6, active: 0.15, range: 2.3, angle: 90, damage: 0.9, push: 3, extra: { telegraph: parry, ai: { min: 0.5, max: 2.8, cooldown: 2, weight: 2 } } }),
  flurry('lash_flurry', { name: 'Tempestade de chicotes', motion: 'lash', windup: 0.8, recovery: 1.1, hits: 5, every: 0.28, range: 2.1, angle: 200, damage: 0.5, extra: { telegraph: parry, armor: 1, ai: { min: 0, max: 2.6, cooldown: 8, weight: 1.2, below: 0.7 } } }),
  vortex('grab_crush', { name: 'Aperto', motion: 'grab', windup: 0.9, recovery: 1.1, seconds: 0.5, range: 4, speed: 5, radius: 1.5, damage: 1.5, parryable: false, effects: [{ effect: 'webbed' }], extra: { telegraph: dodge, armor: 1, ai: { min: 1, max: 3.8, cooldown: 8, weight: 1.5 } } }),
  swing('heavy_maul', { name: 'Dilacerar', motion: 'claw', kind: 'heavy', windup: 0.7, recovery: 1.1, range: 1.6, angle: 120, damage: 1.9, guard: 40, stun: 'stagger', push: 5, lunge: 1.3, extra: { telegraph: parry, armor: 1, tracking: 200, charge: { seconds: 1.1 }, ai: { min: 0, max: 2.8, cooldown: 9, weight: 1.4 } } }),
  slam('heavy_lash', { name: 'Chicote pesado', motion: 'lash', windup: 0.8, recovery: 1.2, radius: 1.2, forward: 1.7, damage: 1.9, guard: 45, stun: 'knockdown', push: 4, extra: { telegraph: parry, armor: 1, tracking: 160, charge: { seconds: 1.2 }, ai: { min: 0, max: 3, cooldown: 10, weight: 1.4 } } }),
];
export const CHARGES: AttackDefinition[] = [
  charge('charge_gore', { name: 'Chifrada', motion: 'charge', windup: 0.9, recovery: 1, distance: 8, seconds: 0.75, width: 1, damage: 1.5, guard: 35, parryable: false, extra: { telegraph: dodge, armor: 2, trackingActive: 25, ai: { min: 3, max: 8, cooldown: 5, weight: 3 } } }),
  charge('charge_shoulder', { name: 'Investida de ombro', motion: 'dashSlash', windup: 0.65, recovery: 0.8, distance: 5, seconds: 0.45, damage: 1.1, guard: 25, stun: 'stagger', push: 5, extra: { telegraph: parry, armor: 1, ai: { min: 2.5, max: 5.5, cooldown: 5, weight: 1.5 } } }),
];
export const LEAPS: AttackDefinition[] = [
  leap('pounce', { name: 'Salto sobre a presa', motion: 'pounce', windup: 0.95, recovery: 0.8, air: 0.45, height: 0.9, distance: 5, radius: 1, damage: 1.2, extra: { telegraph: parry, ai: { min: 2.5, max: 5.5, cooldown: 5, weight: 2 } } }),
  leap('leap_crush', { name: 'Salto esmagador', motion: 'plunge', windup: 1.1, recovery: 1, air: 0.6, height: 2, distance: 7, radius: 1.7, damage: 1.7, guard: 35, stun: 'knockdown', push: 5, parryable: false, extra: { telegraph: dodge, armor: 2, ai: { min: 3, max: 7.5, cooldown: 9, weight: 1.5 } } }),
];
