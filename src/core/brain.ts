import type { Brain } from './combatant.js';
import type { EnemyDefinition } from './enemy.js';
export type SpawnedBrain = (definition: EnemyDefinition) => Brain;
