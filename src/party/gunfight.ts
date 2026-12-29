/** What companions need to know when the other side shoots: where it is safe, and who is in the way. */
import { coverMapOf, eyeOf } from '../ai/cover-map.js';
import type { Combatant } from '../core/combatant.js';
import { hiddenAt } from '../core/cover.js';
import { muzzleOf } from '../core/firearm.js';
import { flatDistance, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';

/** Something a companion says; the interface has the words. */
export type Callout = 'reload' | 'grenade' | 'smoke' | 'flank_left' | 'flank_right' | 'moving' | 'pinned' | 'rescue' | 'bandage' | 'sniper' | 'down' | 'ready' | 'throwing' | 'roger' | 'no_way';
/** Tunable numbers. Metres and seconds. */
export const SQUAD_RULES = {
  /** From how far a shooter counts as a danger. */
  danger: 34,
  /** Between two callouts of the group, and between two equal ones. */
  voice: 1.5, repeat: 7,
  /** Between two grenades of the same companion. */
  tossRest: 7,
  /** How far someone is dragged to safety, and the longest it takes. */
  haul: 7, haulTime: 6,
  /** Health below which a bandage is worth it: in a fight, and out of it. */
  bandage: 0.5, calmBandage: 0.8,
  /** Fire and movement: seconds until the two halves change places. */
  bound: 6,
  /** Synchronised shot: extra damage, and seconds it lasts after the signal. */
  sync: 0.6, volley: 1.6,
  /** Falling back: metres. */
  back: 11,
};
/** Those with something to shoot who have a clear line to this point now. */
export function threatsAt(world: CombatWorld, c: Combatant, at: Vec3): Combatant[] {
  const p = { ...at, y: at.y + 0.55 };
  return world.enemiesOf(c).filter((o) => (o.gun !== null || o.weapon?.ranged === true) && o.stat('visibility') > 0 && o.stat('sight') > 0 && (o.lock !== null || o.notices(c)) && flatDistance(o.position, at) < SQUAD_RULES.danger && !world.smoked(o.center, p) && world.arena.clear(eyeOf(o.position, o.height), p));
}
/** The nearest place around a point that none of these sees. Null when there is none. */
export function hideaway(world: CombatWorld, c: Combatant, around: Vec3, threats: readonly Combatant[], radius = SQUAD_RULES.haul): Vec3 | null {
  let best: Vec3 | null = null, near = radius;
  for (const s of coverMapOf(world).near(around, radius, 80)) { const d = flatDistance(s.position, around); if (d < near && threats.every((o) => hiddenAt(world.arena, c, s, eyeOf(o.position, o.height)))) { near = d; best = s.position; } }
  return best;
}
/** Would a shot at the target go through one of these? */
export function inTheWay(self: Combatant, target: Combatant, group: readonly Combatant[]): boolean {
  const m = muzzleOf(self, yawTo(self.position, target.position)), t = target.center, dx = t.x - m.x, dz = t.z - m.z, l = Math.hypot(dx, dz) || 1;
  return group.some((o) => { if (o === self || !o.alive || o === target) return false; const along = ((o.position.x - m.x) * dx + (o.position.z - m.z) * dz) / l; if (along < -0.45 || along > l - 0.5) return false; const y = m.y + ((t.y - m.y) * along) / l; return Math.abs((o.position.x - m.x) * dz - (o.position.z - m.z) * dx) / l < o.radius + 0.18 && y > o.position.y - 0.1 && y < o.position.y + o.top + 0.12; });
}
/** Metres between a point and the line from one place to another. */
export function offLine(p: Vec3, a: Vec3, b: Vec3): number { const x = b.x - a.x, z = b.z - a.z, u = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1))); return Math.hypot(p.x - a.x - x * u, p.z - a.z - z * u); }
