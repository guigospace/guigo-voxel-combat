/** Conditions left by the abilities. */
import { effects, type EffectDefinition } from '../core/effect.js';
import { flatDistance } from '../core/types.js';

export const PARTY_EFFECTS: readonly EffectDefinition[] = [
  { id: 'provoked', name: 'Provocado', kind: 'debuff', tags: ['condition', 'rage'], duration: 6, onApply({ owner, effect }) { owner.taunt = effect.source; }, onExpire({ owner, effect }) { if (owner.taunt === effect.source) owner.taunt = null; } },
  { id: 'bulwark', name: 'Baluarte', kind: 'buff', tags: ['condition', 'guard'], duration: 6, multiply: { damageTaken: 0.6 }, add: { poise: 1 } },
  { id: 'rampart', name: 'Muralha', kind: 'buff', tags: ['condition', 'guard'], duration: 7, multiply: { damageTaken: 0.5 }, add: { poise: 1 } },
  // the guardian takes a part of what the others suffer
  { id: 'escorted', name: 'Escoltado', kind: 'buff', tags: ['condition', 'guard'], duration: 10, multiply: { damageTaken: 0.35 }, onHurt({ world, owner, effect }, hit) { const g = effect.source; if (g && g !== owner && g.alive && hit.damage > 0) world.damage(g, hit.damage * 0.9, hit.attacker); } },
  { id: 'fury', name: 'Fúria do duelista', kind: 'buff', tags: ['condition', 'rage'], duration: 8, multiply: { power: 1.35, attackSpeed: 1.25, staminaCost: 0.5 }, add: { poise: 1 } },
  { id: 'venomous', name: 'Lâmina envenenada', kind: 'buff', tags: ['condition', 'poison'], duration: 10, onHit({ world, owner }, hit) { if (hit.outcome === 'hit' && hit.damage > 0 && hit.spec.damage > 0) world.applyEffect(hit.target, 'poison', owner); } },
  { id: 'smoked', name: 'Na fumaça', kind: 'debuff', tags: ['condition', 'sight'], duration: 3.5, multiply: { sight: 0, moveSpeed: 0.6 }, onApply({ world, owner }) { owner.awareness.clear(); world.setLock(owner, null); } },
  { id: 'marked', name: 'Marcado', kind: 'debuff', tags: ['condition'], duration: 9, multiply: { damageTaken: 1.35 } },
  { id: 'netted', name: 'Na rede', kind: 'debuff', tags: ['condition', 'web'], duration: 3.5, noMove: true, noDodge: true, noJump: true },
  { id: 'pinned', name: 'Sob fogo', kind: 'debuff', tags: ['condition'], duration: 1.8, multiply: { moveSpeed: 0.55, attackSpeed: 0.85 } },
  // what it still absorbs, in points
  { id: 'warded', name: 'Escudo de luz', kind: 'buff', tags: ['condition', 'holy'], duration: 10, onApply({ effect }) { effect.data['left'] = 45; }, onHurt({ world, owner, effect }, hit) { const k = Math.min(effect.data['left']!, hit.damage); owner.health += k; if ((effect.data['left']! -= k) <= 0) world.removeEffect(owner, effect); } },
  { id: 'healing_aura', name: 'Aura de cura', kind: 'buff', tags: ['condition', 'holy'], duration: 8, interval: 1, onTick({ world, owner }) { for (const c of world.combatants) if (c.team === owner.team && c.alive && !c.ride && flatDistance(c.position, owner.position) <= 5) world.heal(c, c.stat('maxHealth') * 0.05, owner); } },
  { id: 'hastened', name: 'Acelerado', kind: 'buff', tags: ['condition', 'shock'], duration: 9, multiply: { attackSpeed: 1.2, moveSpeed: 1.2, castSpeed: 1.4, staminaRegen: 1.4 } },
];
for (const e of PARTY_EFFECTS) effects.replace(e);
