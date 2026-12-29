import { attacks, type AttackDefinition } from '../core/attack.js';
import type { Combatant } from '../core/combatant.js';
import { fromSaddle, RIDE_RULES } from '../core/mount.js';
import { angleDelta, flatDistance, yawTo } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import type { TokenKind } from './hive.js';

export interface Range { min: number; max: number }

export const isSupport = (a: AttackDefinition): boolean => a.tags?.includes('support') ?? false;
export function tokenOf(a: AttackDefinition): TokenKind {
  return a.steps.some((s) => s.do === 'projectile' || (s.do === 'zone' && s.place === 'target')) || isSupport(a) ? 'ranged' : 'melee';
}
/** How far this attack really reaches for this body, centre to centre. The hints are written for someone the size of a person. */
export function rangeOf(self: Combatant, target: Combatant, a: AttackDefinition): Range {
  const ai = a.ai ?? { min: 0, max: 2 }, reach = self.stat('reach'), grow = Math.max(0, self.radius - 0.4) + Math.max(0, target.radius - 0.4);
  if (tokenOf(a) === 'ranged' || isSupport(a)) return { min: ai.min, max: ai.max };
  let travel = 0, strike = 0, area = 0;
  for (const s of a.steps) {
    if (s.do === 'lunge' && s.time <= 0.05) travel += Math.max(0, s.distance);
    else if (s.do === 'leap') travel += s.distance;
    else if (s.do === 'swoop') travel += s.distance * 0.6;
    else if (s.do === 'blink') travel += s.range;
    else if (s.do === 'pull') travel += s.range - 1.5;
    else if (s.do === 'zone') area = Math.max(area, s.zone.radius + (s.zone.grow ?? 0) * s.zone.duration);
    else if (s.do === 'strike') strike = Math.max(strike, (s.shape.kind === 'arc' ? s.shape.range : s.shape.kind === 'line' ? s.shape.length : s.shape.radius + (s.shape.forward ?? 0)) * reach);
  }
  // from the saddle there are no steps forward, and the arm reaches further
  if (self.mount) return { min: 0, max: Math.max(area * 0.8, strike * RIDE_RULES.reachBonus + target.radius * 0.7) };
  // a little less than the limit, because targets move away
  return { min: ai.min, max: Math.min(ai.max * Math.max(1, reach) + grow, Math.max(area * 0.8, strike + travel * 0.85 + target.radius * 0.7)) };
}

/** Metres around itself that this attack covers; 0 when it only goes ahead. */
export function areaOf(self: Combatant, a: AttackDefinition): number {
  let r = 0; for (const s of a.steps) { if (s.do === 'zone' && s.place !== 'target') r = Math.max(r, s.zone.radius + (s.zone.grow ?? 0) * s.zone.duration); else if (s.do === 'strike' && ((s.shape.kind === 'arc' && s.shape.angle > 200) || (s.shape.kind !== 'arc' && s.shape.kind !== 'line' && !s.shape.forward))) r = Math.max(r, (s.shape.kind === 'arc' ? s.shape.range : s.shape.radius) * self.stat('reach')); }
  return r;
}

/** Chooses what to do next: what is ready, fits the distance and was not just used. */
export class AttackPicker {
  private readonly ready = new Map<string, number>();
  private last = '';
  constructor(readonly ids: readonly string[]) {}

  used(world: CombatWorld, a: AttackDefinition): void { this.ready.set(a.id, world.time + (a.ai?.cooldown ?? 1)); this.last = a.id; }
  available(world: CombatWorld, self: Combatant): AttackDefinition[] {
    const health = self.health / self.stat('maxHealth');
    return this.ids.map((id) => attacks.get(id)).filter((a) => (this.ready.get(a.id) ?? 0) <= world.time && health <= (a.ai?.below ?? 1) && this.useful(world, self, a));
  }
  /** Surrounded, what hits all around is worth more. */
  private crowded(world: CombatWorld, self: Combatant, a: AttackDefinition): number { const area = areaOf(self, a); if (!area || self.party) return 1; let n = 0; for (const o of world.enemiesOf(self)) if (flatDistance(o.position, self.position) < area + self.radius) n++; return n > 1 ? n : 1; }
  private useful(world: CombatWorld, self: Combatant, a: AttackDefinition): boolean {
    if (self.mount ? !fromSaddle(a) : a.tags?.includes('saddle')) return false;
    if (self.gun && a.motion.startsWith('shoot') && (self.gun.ammo <= 0 || self.gun.reload >= 0)) return false;
    for (const s of a.steps) {
      if (s.do === 'summon' && (!world.summoner || world.combatants.filter((c) => c.alive && c.kind === s.enemy && c.team === self.team).length >= (s.limit ?? Infinity))) return false;
      if (s.do === 'effect' && s.effect === 'regrowth' && !world.combatants.some((c) => c.alive && c.team === self.team && c.health < c.stat('maxHealth') * 0.7 && flatDistance(c.position, self.position) <= (s.range ?? 8))) return false;
    }
    return true;
  }
  /** `reachable`: how much further than the range it accepts walking first. */
  pick(world: CombatWorld, self: Combatant, target: Combatant, reachable = Infinity): AttackDefinition | null {
    const d = flatDistance(self.position, target.position), behind = Math.abs(angleDelta(self.yaw, yawTo(self.position, target.position))) > 1.9;
    const options = this.available(world, self).map((a) => {
      const r = rangeOf(self, target, a);
      if (d < r.min || d > r.max + reachable) return { a, w: 0 };
      return { a, w: (a.ai?.weight ?? 1) * (d <= r.max ? 1.6 : 1) * (a.id === this.last ? 0.3 : 1) * (a.tags?.includes('back') ? (behind ? 4 : 0.6) : 1) * this.crowded(world, self, a) };
    });
    let left = world.random() * options.reduce((s, o) => s + o.w, 0);
    for (const o of options) if (o.w > 0 && (left -= o.w) <= 0) return o.a;
    return null;
  }
}
