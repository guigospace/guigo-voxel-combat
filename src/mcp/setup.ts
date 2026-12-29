import type { CombatWorld } from '../core/index.js';
import { createSummoner } from '../enemies/encounters.js';
import { createMagicSystem } from '../magic/system.js';
/** Installs the systems a game would use. */
export function prepareWorld(world: CombatWorld): void { world.use(createMagicSystem()); world.summoner = createSummoner(world); }
