import type { Combatant } from '../core/combatant.js';
import { angleDelta, flatDistance, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import { hiveOf } from './hive.js';
import { BRAIN_RULES as R } from './rules.js';

interface Track { aware: boolean; sinceSeen: number; /** Seconds a hit still keeps it aware. */ hurt: number }

/** Eyes, ears and memory of one brain. Writes `self.awareness` and announces `alert`. */
export class Senses {
  /** Where it last saw or heard someone. */
  lastKnown: Vec3 | null = null;
  private readonly tracks = new Map<number, Track>();
  private heard = 0;
  /** Those it does not forget now, because its group still knows where they are. */
  readonly held = new Set<number>();

  sees(world: CombatWorld, self: Combatant, other: Combatant): number {
    const sight = self.stat('sight') * other.stat('visibility'), d = flatDistance(self.position, other.position) - other.radius - self.radius;
    if (sight <= 0) return 0;
    const range = R.viewRange * sight * (other.prone ? R.proneVisibility : other.crouching ? R.crouchVisibility : 1);
    if (d > range) return 0;
    // in a fight it keeps an eye on whom it already knows; from behind, only touch gives someone away
    const known = this.tracks.get(other.id)?.aware ?? false, angle = Math.abs(angleDelta(self.yaw, yawTo(self.position, other.position)));
    if (angle > R.viewAngle && !(known && d < 8) && !(d < R.touchRange && !other.crouching)) return 0;
    return world.arena.clear(self.center, other.center) && !world.smoked(self.center, other.center) ? Math.max(0.05, 1 - d / range) : 0;
  }

  update(world: CombatWorld, self: Combatant, dt: number): void {
    for (const other of world.enemiesOf(self)) {
      let t = this.tracks.get(other.id); if (!t) this.tracks.set(other.id, t = { aware: false, sinceSeen: 9, hurt: 0 });
      const before = self.awareness.get(other.id) ?? 0, hidden = self.stat('sight') <= 0 || other.stat('visibility') <= 0, seen = this.sees(world, self, other);
      let now = before;
      // the rules set awareness to 1 when it is hit
      if (before >= 1 && !t.aware) { t.hurt = R.hurtMemory; t.sinceSeen = 0; this.lastKnown = { ...other.position }; }
      t.hurt -= dt; t.sinceSeen = seen > 0 ? 0 : t.sinceSeen + dt;
      if (seen > 0) { now = Math.min(1, now + (R.noticeFar + (R.noticeNear - R.noticeFar) * seen ** 1.5) * (other.crouching || other.prone ? 0.6 : 1) * dt); if (now > 0.4) this.lastKnown = { ...other.position }; }
      else if (t.aware || now >= 1) { if (hidden ? t.hurt <= 0 : t.sinceSeen > R.memory && !this.held.has(other.id)) now = 0.55; else if (!hidden && t.sinceSeen < 1) this.lastKnown = { ...other.position }; }
      else now = Math.max(0, now - R.forget * dt);
      self.awareness.set(other.id, now);
      if (now >= 1 !== t.aware) { t.aware = now >= 1; world.events.emit('alert', { combatant: self, target: other, noticed: t.aware }); if (t.aware) this.warn(world, self, other); }
    }
    for (const n of hiveOf(world).noises) {
      // brains think before bodies move, so what sounds in a step is heard in the next one
      if (n.time < this.heard || n.by.team === self.team || !n.by.alive) continue;
      const d = flatDistance(self.position, n.position), radius = n.radius * (world.arena.clear(self.center, { ...n.position, y: n.position.y + 1 }) ? 1 : 0.5), known = self.awareness.get(n.by.id) ?? 0;
      if (d > radius || known >= 1) continue;
      // a noise alone never reveals someone, only where to look
      self.awareness.set(n.by.id, Math.min(0.9, known + 0.2 + 0.4 * (1 - d / radius))); this.lastKnown = { ...n.position };
    }
    this.heard = world.time;
  }

  private warn(world: CombatWorld, self: Combatant, other: Combatant): void {
    // warned allies do not warn others in turn: a camp does not wake up all at once
    if (this.warned.has(other.id)) { this.warned.delete(other.id); return; }
    world.after(R.alertDelay, () => {
      if (!self.alive || !other.alive || !self.notices(other)) return;
      for (const ally of world.combatants) {
        if (ally === self || !ally.alive || ally.team !== self.team || !ally.brain || ally.notices(other) || flatDistance(ally.position, self.position) > R.alertRange || ally.stat('sight') <= 0 || other.stat('visibility') <= 0) continue;
        const senses = (ally.brain as { senses?: Senses }).senses; if (senses) { senses.warned.add(other.id); senses.lastKnown = { ...other.position }; }
        ally.awareness.set(other.id, 1);
      }
    });
  }
  readonly warned = new Set<number>();
}
