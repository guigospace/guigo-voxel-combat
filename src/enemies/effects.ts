/** Conditions caused by attacks of the library. */
import { effects, type EffectContext, type EffectDefinition } from '../core/effect.js';

/** Damage over time, per stack, that goes on counting for who caused it. */
const hurt = (amount: number) => ({ world, owner, effect }: EffectContext): void => world.damage(owner, amount * effect.stacks, effect.source);

export const CONDITIONS: readonly EffectDefinition[] = [
  { id: 'poison', name: 'Veneno', kind: 'debuff', tags: ['condition', 'poison'], duration: 6, stacking: 'stack', maxStacks: 3, interval: 1, multiply: { staminaRegen: 0.85 }, onTick: hurt(1.5) },
  { id: 'burn', name: 'Queimadura', kind: 'debuff', tags: ['condition', 'fire'], duration: 3, interval: 0.5, onTick: hurt(1.5) },
  { id: 'bleed', name: 'Sangramento', kind: 'debuff', tags: ['condition', 'bleed'], duration: 5, stacking: 'stack', maxStacks: 4, interval: 1, onTick: hurt(1) },
  { id: 'chill', name: 'Frio', kind: 'debuff', tags: ['condition', 'ice'], duration: 4, multiply: { moveSpeed: 0.65, attackSpeed: 0.85, dodgeDistance: 0.75 } },
  { id: 'webbed', name: 'Preso', kind: 'debuff', tags: ['condition', 'bind'], duration: 1.6, multiply: { moveSpeed: 0.25 }, noJump: true },
  { id: 'inked', name: 'Tinta nos olhos', kind: 'debuff', tags: ['condition', 'sight'], duration: 5, multiply: { sight: 0.4, moveSpeed: 0.85 } },
  { id: 'crippled', name: 'Mancando', kind: 'debuff', tags: ['condition'], duration: 4, multiply: { moveSpeed: 0.7, dodgeDistance: 0.7 } },
  { id: 'enraged', name: 'Fúria', kind: 'buff', tags: ['condition', 'rage'], duration: 10, multiply: { power: 1.3, attackSpeed: 1.15, moveSpeed: 1.15 } },
  { id: 'rallied', name: 'Inspirado', kind: 'buff', tags: ['condition', 'rage'], duration: 8, multiply: { power: 1.15, moveSpeed: 1.1 }, add: { poise: 1 } },
  { id: 'hardened', name: 'Carapaça', kind: 'buff', tags: ['condition', 'guard'], duration: 6, multiply: { damageTaken: 0.6 }, add: { poise: 1 } },
  { id: 'regrowth', name: 'Regeneração', kind: 'buff', tags: ['condition', 'heal'], duration: 5, interval: 1, onTick: ({ world, owner }) => world.heal(owner, owner.stat('maxHealth') * 0.03) },
];
for (const e of CONDITIONS) effects.replace(e);
