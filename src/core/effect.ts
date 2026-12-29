import type { Combatant } from './combatant.js';
import type { HitResult } from './hit.js';
import { Registry } from './registry.js';
import type { Stats } from './stats.js';
import type { CombatWorld } from './world.js';

export interface EffectContext { world: CombatWorld; owner: Combatant; effect: ActiveEffect }

/** A buff or debuff: numbers that change while it lasts, plus optional reactions. */
export interface EffectDefinition {
  id: string; name: string;
  kind: 'buff' | 'debuff';
  /** Groups effects: resonances look at the tag of the thread ('weight', 'echo'...). */
  tags: readonly string[];
  /** Seconds. */
  duration: number;
  /** When applied again: start the time over (default), add a stack, or keep the old one. */
  stacking?: 'refresh' | 'stack' | 'ignore';
  maxStacks?: number;
  /** Multiplied, then added. Applied once per stack. */
  multiply?: Partial<Stats>; add?: Partial<Stats>;
  noJump?: boolean; noDodge?: boolean; noCast?: boolean; noMove?: boolean;
  /** Seconds between `onTick` calls. */
  interval?: number;
  onApply?(c: EffectContext): void;
  onTick?(c: EffectContext): void;
  /** The owner hit someone (after damage). */
  onHit?(c: EffectContext, hit: HitResult): void;
  /** The owner was hit, blocked or parried (after damage). */
  onHurt?(c: EffectContext, hit: HitResult): void;
  /** The owner parried. */
  onParry?(c: EffectContext, hit: HitResult): void;
  onDodge?(c: EffectContext, perfect: boolean): void;
  /** The owner started an attack. */
  onAttack?(c: EffectContext): void;
  /** Ended by time, by force or by death. */
  onExpire?(c: EffectContext): void;
}
export interface ActiveEffect {
  definition: EffectDefinition;
  source: Combatant | null;
  remaining: number; duration: number; stacks: number; tick: number;
  /** Free space for the effect: stored damage, hits left... */
  data: Record<string, number>;
}
export const effects = new Registry<EffectDefinition>('effect');
