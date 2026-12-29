/** Attacks that do not hurt: they change the fight for who is around. */
import type { AttackDefinition } from '../../core/attack.js';
import { combine, support } from '../patterns.js';

const extra = (cooldown: number, weight = 1, more: Partial<NonNullable<AttackDefinition['ai']>> = {}): Partial<AttackDefinition> => ({ tags: ['support'], armor: 1, ai: { min: 0, max: 14, cooldown, weight, ...more } });

export const SUPPORT: AttackDefinition[] = [
  support('war_cry', { name: 'Grito de guerra', windup: 0.7, extra: { ...extra(16), noise: 12 } }, { do: 'effect', time: 0, effect: 'rallied', on: 'allies', range: 9 }),
  support('enrage', { name: 'Enfurecer', windup: 0.8, extra: extra(20, 3, { below: 0.5 }) }, { do: 'effect', time: 0, effect: 'enraged', on: 'self' }),
  support('harden', { name: 'Endurecer', motion: 'cast', windup: 0.6, extra: extra(15, 1, { below: 0.7 }) }, { do: 'effect', time: 0, effect: 'hardened', on: 'self' }),
  support('mend_allies', { name: 'Cura em grupo', motion: 'castHeavy', windup: 1, extra: extra(14, 2) }, { do: 'effect', time: 0, effect: 'regrowth', on: 'allies', range: 10 }),
  support('summon_wolves', { name: 'Chamar lobos', windup: 1.1, extra: { ...extra(20, 2), noise: 15 } }, { do: 'summon', time: 0, enemy: 'wolf', count: 2, limit: 3 }),
  support('call_guards', { name: 'Chamar a guarda', windup: 1, extra: { ...extra(20, 2), noise: 15 } }, { do: 'summon', time: 0, enemy: 'shield_guard', count: 1, limit: 2 }, { do: 'summon', time: 0, enemy: 'bandit_archer', count: 1, limit: 2 }),
  support('call_wyrmlings', { name: 'Chamar as sombras', motion: 'castHeavy', windup: 1, extra: extra(20, 2) }, { do: 'summon', time: 0, enemy: 'crow', count: 3, limit: 4 }),
  support('summon_vipers', { name: 'Chamar víboras', motion: 'castHeavy', windup: 1.1, extra: extra(20, 2) }, { do: 'summon', time: 0, enemy: 'viper', count: 2, limit: 3 }),
];
/** An example of mixing: a jump that raises a wall of fear. */
export const ROAR_PULL: AttackDefinition = combine(support('dread_roar', { name: 'Rugido de pavor', windup: 0.9, extra: { telegraph: 'dodge', armor: 2, noise: 20, ai: { min: 0, max: 5, cooldown: 14, weight: 1.5 } } }),
  { do: 'strike', time: 0, duration: 0.2, shape: { kind: 'circle', radius: 4 }, hit: { damage: 0.3, guard: 30, stun: 'stagger', push: 6, kind: 'magic', parryable: false, effects: [{ effect: 'crippled' }] } });
