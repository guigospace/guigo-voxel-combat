/** Everything about a combatant that weapons and effects can change. */
export interface Stats {
  maxHealth: number; maxStamina: number; maxMana: number;
  /** Guard bar: at zero the combatant is left open. */
  maxGuard: number;
  /** Per second. */
  staminaRegen: number; manaRegen: number; guardRegen: number;
  /** Damage of a hit with multiplier 1. */
  power: number;
  /** Multiplies the size of strikes. */
  reach: number;
  attackSpeed: number;
  /** Place in the parry hierarchy, 1 (dagger) to 4 (axe). */
  tier: number;
  /** Reactions up to this level do not interrupt (see STUN_LEVEL). */
  poise: number;
  /** Divides pushes. */
  weight: number;
  /** m/s. */
  moveSpeed: number;
  sprint: number;
  dodgeDistance: number; jumpHeight: number;
  /** Multipliers, normally 1. */
  damageTaken: number; staminaCost: number; manaCost: number; castSpeed: number;
  /** Size of areas and duration of the debuffs this combatant causes. */
  magicArea: number; magicDuration: number;
  /** How easy it is to be noticed: 0 is invisible. */
  visibility: number;
  /** How well it sees: 0 is blind. */
  sight: number;
  /** Damage multiplier of an attack on someone who has not noticed. */
  sneak: number;
  /** Multiplies how much it draws the attention of enemies. */
  threat: number;
  /** Multiplies how much the bullets that pass close weigh on it. */
  pressure: number;
}
export type StatName = keyof Stats;

export const BASE_STATS: Readonly<Stats> = {
  maxHealth: 100, maxStamina: 100, maxMana: 100, maxGuard: 100, staminaRegen: 38, manaRegen: 1.5, guardRegen: 22,
  power: 10, reach: 1, attackSpeed: 1, tier: 2, poise: 0, weight: 1, moveSpeed: 3.6, sprint: 1.65, dodgeDistance: 3.4, jumpHeight: 1.35,
  damageTaken: 1, staminaCost: 1, manaCost: 1, castSpeed: 1, magicArea: 1, magicDuration: 1, visibility: 1, sight: 1, sneak: 2.5, threat: 1, pressure: 1,
};
