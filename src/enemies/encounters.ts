import type { Combatant, CombatantOptions } from '../core/combatant.js';
import { spawnEnemy } from '../core/enemy.js';
import { Registry } from '../core/registry.js';
import { flatDistance, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';

export interface EncounterDefinition { id: string; name: string; enemies: readonly { enemy: string; offset: { x: number; z: number }; yaw?: number }[] }
/** Ready groups. */
export const encounters = new Registry<EncounterDefinition>('encounter');

const at = (enemy: string, x: number, z: number): EncounterDefinition['enemies'][number] => ({ enemy, offset: { x, z } });
for (const e of [
  { id: 'duel', name: 'Duelo', enemies: [at('bandit', 0, 0)] },
  { id: 'bandit_camp', name: 'Acampamento de bandidos', enemies: [at('bandit', -2, 0), at('shield_guard', 2, 0), at('spearman', 0, 2), at('bandit_archer', 0, 5), at('rogue', 4, 4)] },
  { id: 'wolf_pack', name: 'Alcateia', enemies: [at('wolf', -2, 0), at('wolf', 0, 1.5), at('wolf', 2, 0), at('boar', 0, 4)] },
  { id: 'snake_nest', name: 'Ninho de serpentes', enemies: [at('viper', -2.5, 0), at('viper', 2.5, 0), at('giant_snake', 0, 3.5)] },
  { id: 'orc_warband', name: 'Bando de guerra', enemies: [at('brute', 0, 0), at('spearman', -2.5, 1), at('shaman', 0, 5), at('crow', 2.5, 2)] },
  { id: 'storm_flock', name: 'Revoada', enemies: [at('eagle', 0, 0), at('crow', -2.5, 1), at('crow', 2.5, 1)] },
  { id: 'deep_shore', name: 'Costa funda', enemies: [at('kraken', 0, 0), at('warlock', 3, 5)] },
  { id: 'drake_lair', name: 'Covil dos dragões', enemies: [at('fire_drake', -3, 0), at('frost_wyvern', 3, 2)] },
  { id: 'knight_boss', name: 'O cavaleiro caído', enemies: [at('fallen_knight', 0, 0)] },
  { id: 'dragon_boss', name: 'O dragão das sombras', enemies: [at('shadow_dragon', 0, 0)] },
  { id: 'gun_gang', name: 'Bando armado', enemies: [at('raider', -2.5, 2), at('breacher', 2, 0), at('marksman', 1, 9)] },
  { id: 'gun_siege', name: 'Cerco armado', enemies: [at('raider', -6, 1), at('raider', 6, 2), at('breacher', 0, 3), at('breacher', -2.5, 6), at('marksman', 3, 9)] },
  { id: 'gun_war', name: 'Batalha armada', enemies: [at('raider', -7, 1), at('raider', 7, 1), at('raider', 0, 5), at('breacher', -3, 3), at('breacher', 4, 4), at('breacher', 0.5, 8), at('marksman', -5, 9), at('marksman', 5, 10)] },
  { id: 'shooting_range', name: 'Campo de tiro', enemies: [at('dummy', -3, -4), at('dummy', 0, 1), at('dummy', 3.5, 6), at('dummy', -2, 9)] },
  { id: 'great_battle', name: 'Grande batalha (para o grupo)', enemies: [at('bandit', -5, 3), at('bandit', 5, 3), at('shield_guard', -1.5, 4), at('spearman', 1.8, 5), at('brute', 0, 9), at('rogue', -8, 9), at('bandit_archer', -4, 13), at('bandit_archer', 5, 13), at('shaman', 0, 15)] },
  { id: 'open_field', name: 'Campo aberto', enemies: [at('bandit', -6, 6), at('bandit', 5, 8), at('spearman', 0, 14), at('shield_guard', 9, 18), at('bandit_archer', -10, 20), at('bandit', -14, 12)] },
  { id: 'riders', name: 'Cavaleiros bandidos', enemies: [at('rider', -5, 14), at('rider', 5, 16), at('horse_archer', 0, 22)] },
  { id: 'cavalry', name: 'Cavalaria (para o grupo)', enemies: [at('lancer', -6, 20), at('lancer', 6, 20), at('rider', -12, 18), at('rider', 12, 18), at('horse_archer', -8, 28), at('horse_archer', 8, 28), at('spearman', -2, 14), at('spearman', 2, 14)] },
  { id: 'wolf_riders', name: 'Cavaleiros de lobo', enemies: [at('wolf_rider', -5, 14), at('wolf_rider', 5, 15), at('wolf_rider', 0, 20), at('wolf', -3, 11), at('wolf', 3, 11)] },
  { id: 'sky_riders', name: 'Ataque aéreo', enemies: [at('sky_archer', -7, 22), at('sky_lancer', 7, 20), at('bandit', -2, 13), at('spearman', 3, 14)] },
  { id: 'gun_riders', name: 'Batedoras montadas', enemies: [at('outrider', -8, 16), at('outrider', 8, 16), at('outrider', -4, 24), at('outrider', 5, 25), at('spearman', -2, 14), at('spearman', 3, 15), at('marksman', 0, 30)] },
]) encounters.replace(e);

/** Creates the group around a point, looking at `look` (default: towards -Z). */
export function spawnEncounter(world: CombatWorld, id: string, position: Partial<Vec3>, options: Partial<CombatantOptions> = {}): Combatant[] {
  const { x = 0, y = 0, z = 0 } = position;
  return encounters.get(id).enemies.map(({ enemy, offset, yaw }) => spawnEnemy(world, enemy, { x: x + offset.x, y, z: z + offset.z }, { yaw: yaw ?? Math.PI, ...options }));
}
/** Lets `summon` steps work: `world.summoner = createSummoner(world)`. Reinforcements arrive knowing who the summoner fights. */
export function createSummoner(world: CombatWorld): NonNullable<CombatWorld['summoner']> {
  return (enemy, position, by) => {
    const [x, z] = world.arena.pushOut(position.x, position.z, 0.5, position.y + 0.4, position.y + 1.5), c = spawnEnemy(world, enemy, { x, y: position.y, z }, { team: by.team, yaw: by.yaw });
    for (const o of world.enemiesOf(c)) if (by.notices(o) && flatDistance(o.position, c.position) < 30) c.awareness.set(o.id, 1);
  };
}
