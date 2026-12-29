import type { AttackDefinition } from './attack.js';
import { Registry } from './registry.js';

/**
 * A special move with its own button and a long pause. It is an attack like any other (steps over a timeline), so it is
 * drawn, heard and interrupted by the same code. Each combatant has at most one active: `combatant.ability`.
 */
export interface AbilityDefinition {
  id: string; name: string; description: string;
  /** Role it belongs to. */
  role: string;
  /** Seconds. */
  cooldown: number;
  /** enemy: needs a target within `range`. self: around the user. */
  aim: 'enemy' | 'self'; range: number;
  /** With `self`: companions told to use it first get this near a foe. */
  near?: number;
  /** Damage uses `HitSpec.power`, so it does not depend on the weapon in the hands. */
  attack: AttackDefinition;
}
export const abilities = new Registry<AbilityDefinition>('ability');
/** Key in `combatant.cooldowns`. Shared by all abilities: changing the active one does not make it ready. */
export const ABILITY = 'ability';
