import type { Combatant } from '../core/combatant.js';
import { enemies } from '../core/enemy.js';
import { clamp, flatDistance, type Vec3 } from '../core/types.js';
import { STEP, type CombatWorld } from '../core/world.js';
import { MAGIC_RULES } from './rules.js';

export const isBoss = (c: Combatant): boolean => enemies.has(c.kind) && Boolean(enemies.get(c.kind).boss);
/** Those who fight beside `c`, nearest first. */
export const alliesOf = (world: CombatWorld, c: Combatant, range: number): Combatant[] => world.combatants
  .filter((o) => o !== c && o.alive && o.team === c.team && o.kind !== 'decoy' && flatDistance(o.position, c.position) <= range)
  .sort((a, b) => flatDistance(a.position, c.position) - flatDistance(b.position, c.position));

/** Moves towards a point without passing `gap`. Returns true when it is there. */
export function moveTowards(world: CombatWorld, c: Combatant, to: Vec3, metres: number, gap = 0): boolean {
  const d = flatDistance(c.position, to), step = clamp(d - gap, 0, metres);
  if (step > 0) world.move(c, ((to.x - c.position.x) / d) * step, ((to.z - c.position.z) / d) * step);
  return d - step <= gap + 1e-3;
}
/** Drags someone towards a point over some time. */
export function drag(world: CombatWorld, c: Combatant, to: Vec3, metres: number, seconds: number, gap = 0.4): void {
  const at = { ...to }, end = world.time + seconds, step = (metres * STEP) / seconds;
  const pull = (): void => { if (c.alive && !moveTowards(world, c, at, step, gap) && world.time < end) world.after(0, pull); };
  pull();
}
/** Control over someone: bosses shrug it off and lose guard instead. */
export function control(world: CombatWorld, target: Combatant, by: Combatant, apply: () => void): void {
  if (!target.alive) return;
  if (isBoss(target)) world.damageGuard(target, MAGIC_RULES.bossControlGuard, by); else apply();
}
