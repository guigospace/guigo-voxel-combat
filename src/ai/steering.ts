import type { Combatant } from '../core/combatant.js';
import { flatDistance, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';

const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];
/** Walks in a direction, going around what is ahead: walls, cliffs and allies. */
export function steer(world: CombatWorld, self: Combatant, yaw: number, strength: number, side = 1): void {
  // who rides only says where to: the brain takes the mount around things
  if (self.mount) { self.intent.x = Math.sin(yaw) * strength; self.intent.z = Math.cos(yaw) * strength; return; }
  const p = self.position, ahead = self.radius + 0.7;
  const blocked = (a: number): boolean => {
    const x = p.x + Math.sin(a) * ahead, z = p.z + Math.cos(a) * ahead, [ox, oz] = world.arena.pushOut(x, z, self.radius, p.y + 0.4, p.y + self.height);
    if (Math.hypot(ox - x, oz - z) > 0.12) return true;
    if (!self.flying && Math.abs(world.arena.floor(x, z, p.y + 0.55) - p.y) > 1.2) return true;
    return world.combatants.some((c) => c !== self && c.alive && c.team === self.team && flatDistance(c.position, { x, y: 0, z }) < c.radius + self.radius * 0.6);
  };
  const turn = TURNS.find((t) => !blocked(yaw + t * side)) ?? 0;
  self.intent.x = Math.sin(yaw + turn * side) * strength; self.intent.z = Math.cos(yaw + turn * side) * strength;
}
export function goTo(world: CombatWorld, self: Combatant, to: Vec3, strength: number, stop = 0.6): boolean {
  const d = flatDistance(self.position, to), ride = self.mount?.ride; if (d <= (ride ? Math.max(stop, 1.7) : stop)) return true; if (ride) ride.gap = d;
  steer(world, self, yawTo(self.position, to), strength); return false;
}
