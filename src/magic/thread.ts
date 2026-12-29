import { effects, type EffectDefinition } from '../core/effect.js';
import { spells, type SpellDefinition } from '../core/spell.js';

/** One side of a thread. `tags` receives the id of the thread by itself. */
export type ThreadSide = Omit<EffectDefinition, 'kind' | 'tags'> & { tags?: readonly string[] };
export interface ThreadDefinition {
  /** Id of the spell and tag of its effects: resonances pair these tags. */
  id: string; name: string; color: string;
  mana: number; castTime?: number; cooldown: number; range?: number;
  onTarget?: ThreadSide; onSelf?: ThreadSide;
}
const threads = new Set<string>();
/** Is it a debuff made with a thread? Only these resonate, wear off when repeated and are weaker on bosses. */
export const isThreadDebuff = (e: EffectDefinition): boolean => e.kind === 'debuff' && e.tags.some((t) => threads.has(t));
/** Threads an effect belongs to. */
export const threadsOf = (e: EffectDefinition): string[] => e.tags.filter((t) => threads.has(t));

/**
 * Registers a spell with its two sides in one call:
 *
 *   defineThread({
 *     id: 'frost', name: 'Geada', color: '#9fe3ff', mana: 25, cooldown: 6,
 *     onTarget: { id: 'chilled', name: 'Gelado', duration: 5, multiply: { moveSpeed: 0.5, attackSpeed: 0.8 } },
 *     onSelf: { id: 'ice_skin', name: 'Pele de gelo', duration: 6, onHurt: ({ world, owner }, hit) => { world.applyEffect(hit.attacker, 'chilled', owner, 2); } },
 *   });
 *   resonances.register({ id: 'shatter', name: 'Estilhaço', pair: ['frost', 'weight'], run: ({ area }) => { area(3).damage(20); } });
 */
export function defineThread(d: ThreadDefinition): SpellDefinition {
  threads.add(d.id);
  const side = (s: ThreadSide | undefined, kind: 'buff' | 'debuff'): { name: string; effect: string } | undefined => {
    if (!s) return undefined;
    effects.register({ ...s, kind, tags: [d.id, ...s.tags ?? []] });
    return { name: s.name, effect: s.id };
  };
  const onTarget = side(d.onTarget, 'debuff'), onSelf = side(d.onSelf, 'buff');
  return spells.register({ id: d.id, name: d.name, color: d.color, mana: d.mana, castTime: d.castTime ?? 0.25, cooldown: d.cooldown, range: d.range ?? 14, ...(onTarget ? { onTarget } : {}), ...(onSelf ? { onSelf } : {}) });
}
