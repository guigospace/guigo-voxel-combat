/** Armed attacks of enemies: slower to start than those of the player, so there is time to read them. */
import type { AttackDefinition } from '../../core/attack.js';
import { combine, flurry, lungeStep, slam, swing, thrust } from '../patterns.js';

const parry = 'parry' as const, dodge = 'dodge' as const;

export const BLADES: AttackDefinition[] = [
  swing('blade_cut', { name: 'Corte', motion: 'slashRight', windup: 0.5, recovery: 0.6, range: 1.5, angle: 110, damage: 1, lunge: 0.5, extra: { telegraph: parry, ai: { min: 0, max: 2, cooldown: 1, weight: 3 } } }),
  swing('blade_backhand', { name: 'Revés', motion: 'slashLeft', windup: 0.45, recovery: 0.6, range: 1.5, angle: 120, damage: 0.9, lunge: 0.4, extra: { telegraph: parry, ai: { min: 0, max: 2, cooldown: 1.5, weight: 2 } } }),
  flurry('blade_combo', { name: 'Três cortes', motion: 'spin', windup: 0.6, recovery: 0.9, hits: 3, every: 0.4, range: 1.5, angle: 120, damage: 0.7, lunge: 0.6, extra: { telegraph: parry, trackingActive: 120, ai: { min: 0, max: 2.2, cooldown: 6, weight: 1.5 } } }),
  slam('blade_overhead', { name: 'Golpe de cima', motion: 'overhead', windup: 0.9, recovery: 1, radius: 0.9, forward: 1.1, lunge: 0.6, damage: 1.6, guard: 35, extra: { telegraph: parry, armor: 1, ai: { min: 0, max: 2.4, cooldown: 5, weight: 1.5 } } }),
  slam('blade_whirl', { name: 'Redemoinho', motion: 'spin', windup: 0.8, recovery: 1, active: 0.3, radius: 1.8, damage: 1.2, push: 5, parryable: false, extra: { telegraph: dodge, armor: 1, ai: { min: 0, max: 2, cooldown: 8, weight: 1 } } }),
  thrust('pike_thrust', { name: 'Estocada', motion: 'thrust', windup: 0.55, recovery: 0.7, length: 2, width: 0.6, damage: 1, lunge: 0.8, extra: { telegraph: parry, tracking: 300, ai: { min: 0.8, max: 3, cooldown: 1.2, weight: 3 } } }),
  thrust('pike_dash', { name: 'Estocada em corrida', motion: 'heavyThrust', windup: 0.8, recovery: 0.9, active: 0.2, length: 2, width: 0.7, damage: 1.5, guard: 25, lunge: 3, stun: 'stagger', push: 4, extra: { telegraph: parry, trackingActive: 0, ai: { min: 2.5, max: 5.5, cooldown: 6, weight: 1.5 } } }),
  flurry('stab_flurry', { name: 'Facadas', motion: 'stab', windup: 0.45, recovery: 0.7, hits: 4, every: 0.16, range: 1.4, angle: 80, damage: 0.4, lunge: 0.3, effects: [{ effect: 'bleed', chance: 0.35 }], extra: { telegraph: parry, ai: { min: 0, max: 1.9, cooldown: 4, weight: 2 } } }),
  combine(swing('shadow_step', { name: 'Passo das sombras', motion: 'sneak', windup: 0.75, recovery: 0.9, range: 1.5, angle: 100, damage: 1.4, effects: [{ effect: 'bleed' }], extra: { telegraph: parry, ai: { min: 2.5, max: 8, cooldown: 9, weight: 1.5 } } }), { do: 'blink', time: -0.4, behind: 0.6, range: 9 }),
  thrust('shield_bash', { name: 'Batida de escudo', motion: 'bash', windup: 0.5, recovery: 0.7, length: 1.2, width: 0.9, damage: 0.6, guard: 35, stun: 'stagger', push: 5, lunge: 0.9, extra: { telegraph: parry, ai: { min: 0, max: 2.2, cooldown: 4, weight: 1.5 } } }),
  combine(slam('kick_away', { name: 'Chute', motion: 'kick', windup: 0.45, recovery: 0.6, radius: 0.8, forward: 0.7, damage: 0.5, guard: 20, push: 7, kind: 'light', extra: { telegraph: parry, ai: { min: 0, max: 1.6, cooldown: 5, weight: 1.5 } } }), lungeStep(-1.2, 0.15, 0.2)),
];
