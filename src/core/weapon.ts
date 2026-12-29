import type { GunDefinition } from './firearm.js';
import { Registry } from './registry.js';
import type { Stats } from './stats.js';

export interface Moveset {
  /** Combo, in order. */
  light: readonly string[];
  heavy: readonly string[];
  airLight: string; airHeavy: string;
  /** Crouched. */
  sneak: string;
  /** Right after a dodge or while sprinting. */
  dash: string;
  /** On someone with the guard broken. */
  finisher: string;
  /** Without mana for the chosen attack. */
  empty?: string;
}
export interface WeaponDefinition {
  id: string; name: string;
  /** Model in the character creator (id of `registerWeapon`). */
  model: string;
  hands: 'one' | 'two' | 'left';
  /** Replaces the base stats of who holds it: power, reach, attackSpeed, tier, sneak... */
  stats: Partial<Stats>;
  moves: Moveset;
  /** Part of the damage stopped by holding the guard (not the parry), 0 to 1. */
  block: number;
  /** Shields stop everything in a parry, whatever the weapon. */
  shield?: boolean;
  /** The guard button aims. */
  ranged?: boolean;
  /** Holding the attack button draws at once, without waiting to know if it is a tap (bows). */
  draw?: boolean;
  /** Firearm: the attack button is a trigger, and `moves` are what it does up close. */
  gun?: GunDefinition;
}
export const weapons = new Registry<WeaponDefinition>('weapon');
