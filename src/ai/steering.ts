import type { Combatant } from '../core/combatant.js';
import { flatDistance, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';

const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];
/** Side by which each one is going around something wide: without it, it would turn back halfway along a fence. */
const detours = new WeakMap<Combatant, { side: number; until: number }>();
/** Walks in a direction, going around what is ahead: walls, cliffs and allies. */
export function steer(world: CombatWorld, self: Combatant, yaw: number, strength: number, side = 1): void {
  // who rides only says where to: the brain takes the mount around things
  if (self.mount) { self.intent.x = Math.sin(yaw) * strength; self.intent.z = Math.cos(yaw) * strength; return; }
  const p = self.position, ahead = self.radius + 0.7;
  const blocked = (a: number): boolean => {
    const x = p.x + Math.sin(a) * ahead, z = p.z + Math.cos(a) * ahead, hits = (k: number): boolean => { const hx = p.x + (x - p.x) * k, hz = p.z + (z - p.z) * k, [ox, oz] = world.arena.pushOut(hx, hz, self.radius, p.y + 0.4, p.y + self.height); return Math.hypot(ox - hx, oz - hz) > 0.12; };
    // halfway too: a fence is thinner than a step
    if (hits(1) || hits(0.5)) return true;
    if (!self.flying && Math.abs(world.arena.floor(x, z, p.y + 0.55) - p.y) > 1.2) return true;
    return world.combatants.some((c) => c !== self && c.alive && c.team === self.team && flatDistance(c.position, { x, y: 0, z }) < c.radius + self.radius * 0.6);
  };
  const kept = detours.get(self), going = kept && kept.until > world.time ? kept.side : 0, order = going ? [0, ...TURNS.filter((t) => t > 0), ...TURNS.filter((t) => t < 0)] : TURNS, way = going || side;
  const turn = (order.find((t) => !blocked(yaw + t * way)) ?? 0) * way;
  // only for wide things: an ally in the way takes a small turn
  if (Math.abs(turn) > 1) detours.set(self, { side: Math.sign(turn), until: world.time + 0.8 });
  self.intent.x = Math.sin(yaw + turn) * strength; self.intent.z = Math.cos(yaw + turn) * strength;
}
export function goTo(world: CombatWorld, self: Combatant, to: Vec3, strength: number, stop = 0.6): boolean {
  const d = flatDistance(self.position, to), ride = self.mount?.ride; if (d <= (ride ? Math.max(stop, 1.7) : stop)) return true; if (ride) ride.gap = d;
  steer(world, self, yawTo(self.position, to), strength); return false;
}
