/** Ready attacks, independent of who uses them. Importing this module registers them all. */
import './steps.js';
import '../../enemies/effects.js';
import { attacks, type AttackDefinition } from '../../core/attack.js';
import { BLADES } from './blades.js';
import { BITES, CHARGES, CLAWS, LEAPS, TAILS } from './natural.js';
import { AREAS, BREATHS, PROJECTILES } from './ranged.js';
import { ROAR_PULL, SUPPORT } from './support.js';

/** By family, to browse and pick. */
export const ATTACK_LIBRARY: Readonly<Record<string, readonly AttackDefinition[]>> = {
  bites: BITES, claws: CLAWS, tails: TAILS, charges: CHARGES, leaps: LEAPS, blades: BLADES, projectiles: PROJECTILES, areas: AREAS, breaths: BREATHS, support: [...SUPPORT, ROAR_PULL],
};
for (const family of Object.values(ATTACK_LIBRARY)) for (const a of family) attacks.replace(a);
