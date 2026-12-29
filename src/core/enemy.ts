import type { SpawnedBrain } from './brain.js';
import type { Combatant, CombatantOptions } from './combatant.js';
import { Registry } from './registry.js';
import type { Stats } from './stats.js';
import type { Vec3 } from './types.js';
import { weapons } from './weapon.js';
import { enterMount, placeRider, spawnMount } from './mount.js';
import type { CombatWorld } from './world.js';

/** What a combatant looks like. The rules only store it; `guigo-voxel-combat/three` builds it. */
export type BodySpec =
  /** Configuration of guigo-voxel-character-creator, without weapons: they come from `weapon` and `offhand`. */
  | { kind: 'character'; config: Record<string, unknown>; scale?: number }
  /** Type ('quadruped', 'dragon', 'bird', 'serpent', 'octopus' or one of yours) and configuration of guigo-voxel-creature-creator. */
  | { kind: 'creature'; type: string; config: Record<string, unknown>; scale?: number };

export interface EnemyDefinition {
  id: string; name: string;
  description: string;
  body: BodySpec;
  /** Metres, with the scale of the body already applied. */
  height: number; radius: number;
  /** Height above the ground of who flies. */
  flying?: number;
  stats: Partial<Stats>;
  weapon?: string; offhand?: string;
  /** Attack ids, any mix: the same attack can be in many enemies. */
  attacks: readonly string[];
  spells?: readonly string[];
  /** Behaviour id and its settings. */
  brain: string; brainOptions?: Record<string, unknown>;
  /** Grows with the size of the group it faces: see `PARTY_RULES.boss`, that `group` changes for this one. */
  /** Comes riding this. */
  mount?: string;
  boss?: boolean; group?: Partial<Record<'health' | 'guard' | 'power', number>>;
}
export const enemies = new Registry<EnemyDefinition>('enemy');

const brains = new Map<string, SpawnedBrain>();
/** Registers a behaviour enemies can name in `brain`. */
export function registerBrain(id: string, create: SpawnedBrain): void { brains.set(id, create); }

export function spawnEnemy(world: CombatWorld, id: string, position: Partial<Vec3>, options: Partial<CombatantOptions> = {}): Combatant {
  const d = enemies.get(id), create = brains.get(d.brain);
  if (!create) throw new Error(`brain "${d.brain}" of enemy "${id}" not found. Available: ${[...brains.keys()].join(', ')}`);
  const c = world.spawn({
    team: 'enemies', name: d.name, kind: id, position, height: d.height, radius: d.radius, flying: d.flying ?? 0, stats: d.stats,
    weapon: d.weapon ? weapons.get(d.weapon) : null, offhand: d.offhand ? weapons.get(d.offhand) : null, spells: d.spells ?? [], brain: create(d), ...options,
  });
  if (d.mount) { enterMount(world, c, spawnMount(world, d.mount, c.position, { owner: c })); c.mountTime = 0; c.swapTime = 0; placeRider(c); }
  return c;
}
