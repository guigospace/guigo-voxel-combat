import type { Combatant } from './combatant.js';
import { Registry } from './registry.js';
import type { CombatWorld } from './world.js';

/** One side of a spell: an effect to apply, code to run, or both. */
export interface SpellSide {
  name: string; effect?: string; run?(c: { world: CombatWorld; caster: Combatant; target: Combatant | null }): void }
export interface SpellDefinition {
  id: string; name: string;
  mana: number;
  /** Seconds. */
  castTime: number; cooldown: number;
  /** Metres. */
  range: number;
  /** Tap: debuff on the target. Hold: buff on yourself. */
  onTarget?: SpellSide; onSelf?: SpellSide;
  color: string;
}
export const spells = new Registry<SpellDefinition>('spell');
