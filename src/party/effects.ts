/** Conditions left by the abilities. */
import { effects, type EffectDefinition } from '../core/effect.js';
import { angleDelta, flatDistance } from '../core/types.js';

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
  // during a combined attack nothing stops the two
  { id: 'united', name: 'Ataque combinado', kind: 'buff', tags: ['condition', 'guard'], duration: 3.5, multiply: { damageTaken: 0 }, add: { poise: 9 } },
  { id: 'blessed', name: 'Abençoado', kind: 'buff', tags: ['condition', 'holy'], duration: 6, multiply: { power: 1.25 } },
  // what it still absorbs, in points
  { id: 'warded', name: 'Escudo de luz', kind: 'buff', tags: ['condition', 'holy'], duration: 10, onApply({ effect }) { effect.data['left'] = 45; }, onHurt({ world, owner, effect }, hit) { const k = Math.min(effect.data['left']!, hit.damage); owner.health += k; if ((effect.data['left']! -= k) <= 0) world.removeEffect(owner, effect); } },
  { id: 'healing_aura', name: 'Aura de cura', kind: 'buff', tags: ['condition', 'holy'], duration: 8, interval: 1, onTick({ world, owner }) { for (const c of world.combatants) if (c.team === owner.team && c.alive && !c.ride && flatDistance(c.position, owner.position) <= 5) world.heal(c, c.stat('maxHealth') * 0.05, owner); } },
  { id: 'hastened', name: 'Acelerado', kind: 'buff', tags: ['condition', 'shock'], duration: 9, multiply: { attackSpeed: 1.2, moveSpeed: 1.2, castSpeed: 1.4, staminaRegen: 1.4 } },
  // ---- with firearms
  { id: 'storming', name: 'Assalto', kind: 'buff', tags: ['condition', 'rage'], duration: 7, multiply: { moveSpeed: 1.3, damageTaken: 0.65, pressure: 0 } },
  { id: 'piercing', name: 'Munição perfurante', kind: 'buff', tags: ['condition', 'fire'], duration: 10, multiply: { power: 1.4 } },
  { id: 'spurred', name: 'Avançar!', kind: 'buff', tags: ['condition', 'rage'], duration: 8, multiply: { moveSpeed: 1.25, damageTaken: 0.8, pressure: 0.3 } },
  { id: 'entrenched', name: 'Posto de tiro', kind: 'buff', tags: ['condition', 'guard'], duration: 10, multiply: { damageTaken: 0.5, attackSpeed: 1.3, moveSpeed: 0.6, pressure: 0.2 }, add: { poise: 1 } },
  { id: 'plated', name: 'Placas balísticas', kind: 'buff', tags: ['condition', 'guard'], duration: 12, onApply({ effect }) { effect.data['left'] = 40; }, onHurt({ world, owner, effect }, hit) { const k = Math.min(effect.data['left']!, hit.damage); owner.health += k; if ((effect.data['left']! -= k) <= 0) world.removeEffect(owner, effect); } },
  { id: 'dashing', name: 'Corrida', kind: 'buff', tags: ['condition', 'wind'], duration: 6, multiply: { moveSpeed: 1.45, damageTaken: 0.7, pressure: 0 } },
  { id: 'dazzled', name: 'Ofuscado', kind: 'debuff', tags: ['condition', 'sight'], duration: 3, multiply: { sight: 0, attackSpeed: 0.8 }, onApply({ world, owner }) { owner.awareness.clear(); world.setLock(owner, null); } },
  // whoever is not looking at it suffers more
  { id: 'prowling', name: 'Pelos flancos', kind: 'buff', tags: ['condition'], duration: 12, multiply: { visibility: 0.6 }, onHit({ world, owner }, hit) { if (hit.outcome === 'hit' && hit.spec.damage > 0 && hit.damage > 0 && !hit.killed && Math.abs(angleDelta(hit.target.yaw, hit.yaw)) < 1.9) world.damage(hit.target, hit.damage * 0.6, owner); } },
  { id: 'priority', name: 'Alvo prioritário', kind: 'debuff', tags: ['condition'], duration: 8, multiply: { damageTaken: 1.5 } },
  { id: 'jammed', name: 'Arma travada', kind: 'debuff', tags: ['condition'], duration: 3.5, onApply({ world, owner }) { world.interrupt(owner); owner.offBalance = Math.max(owner.offBalance, 3.5); owner.offBalanceTotal = owner.offBalance; }, multiply: { moveSpeed: 0.8 } },
  { id: 'concussed', name: 'Atordoado', kind: 'debuff', tags: ['condition'], duration: 5, multiply: { damageTaken: 1.25, moveSpeed: 0.7 } },
  { id: 'treated', name: 'Em tratamento', kind: 'buff', tags: ['condition', 'heal'], duration: 10, interval: 1, onTick({ world, owner, effect }) { world.heal(owner, owner.stat('maxHealth') * 0.035, effect.source); } },
];
for (const e of PARTY_EFFECTS) effects.replace(e);
