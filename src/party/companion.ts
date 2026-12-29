import { BEHAVIOURS } from '../ai/behaviours.js';
import { DEFAULT_STYLE, FighterBrain, type BrainStyle } from '../ai/brain.js';
import { hiveOf } from '../ai/hive.js';
import { goTo, steer } from '../ai/steering.js';
import { ABILITY, type AbilityDefinition } from '../core/ability.js';
import type { Combatant } from '../core/combatant.js';
import { angleDelta, flatDistance, forward, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import type { Party } from './party.js';
import { postures, type PostureDefinition, type RoleDefinition } from './roles.js';

/** Places around the leader, metres: to its side and behind, out of the way of the camera. */
export const PLACES = [[-2.1, -0.5], [2.1, -0.5], [-3.7, -1.3]] as const;
/** Metres: runs to catch up, gives up walking and appears near the leader. */
export const COMPANION_RULES = { hurry: 6, lost: 30, orderTime: 5 };

/** Fights beside a leader: follows, chooses whom to fight by its role, lifts the fallen and obeys orders. */
export class CompanionBrain extends FighterBrain {
  posture: PostureDefinition = postures.get('balanced');
  /** Told to use its ability: gets near enough and does it. */
  order: { ability: AbilityDefinition; target: Combatant | null; until: number } | null = null;
  /** Going to lift this one. */
  rescue: Combatant | null = null;
  private readonly usual: BrainStyle;
  constructor(readonly party: Party, readonly role: RoleDefinition, readonly place: number) {
    super(role.attacks, { ...DEFAULT_STYLE, ...BEHAVIOURS[role.brain], ...role.style, wander: 0 }); this.usual = { ...this.style };
  }
  setPosture(id: string): void {
    const p = this.posture = postures.get(id), u = this.usual, chance = (v: number): number => Math.min(0.85, Math.max(0, v + (v > 0 ? p.defend : 0)));
    Object.assign(this.style, u, p.style, { pause: u.pause * p.pause, parry: chance(u.parry), block: chance(u.block), dodge: chance(u.dodge) });
  }
  /** Nobody of the group is forgotten: what one knows, all know. */
  private engaged(o: Combatant): boolean { return this.party.all.some((c) => c.alive && (o.lock === c || (o.brain !== null && o.notices(c)))); }

  protected override chooseTarget(world: CombatWorld, self: Combatant): Combatant | null {
    const order = this.order; if (order?.target?.alive) return order.target;
    const { leader, all } = this.party, p = this.posture, t = this.role.taste ?? {}, centre = leader.alive ? leader : self; let best: Combatant | null = null, score = Infinity;
    if (self.stat('sight') <= 0) return null;
    for (const o of world.enemiesOf(self)) {
      const away = flatDistance(o.position, centre.position), after = o.lock !== null && all.includes(o.lock);
      if (o.stat('visibility') <= 0 || away > p.range + (o === this.target ? 3 : 0) || !this.engaged(o) || (p.onlyThreats && !after)) continue;
      const crowd = all.filter((c) => c !== self && c !== leader && c.alive && c.lock === o).length;
      const s = flatDistance(self.position, o.position) - (o === this.target ? 2.5 : 0) - (leader.lock === o ? t.leader ?? 0 : 0) - (after && o.lock !== self ? t.loose ?? 0 : 0) - (o.lock === self ? t.mine ?? 1 : 0)
        - (o.state === 'broken' ? t.broken ?? 1 : 0) - (1 - o.health / o.stat('maxHealth')) * (t.weak ?? 0) - away * (t.far ?? 0) + crowd * (t.crowd ?? 2);
      if (s < score) { score = s; best = o; }
    }
    if (best) self.awareness.set(best.id, 1);
    return best;
  }
  /** The assassin wants the opposite of the others: not to be seen. */
  protected override badPlace(world: CombatWorld, _self: Combatant, target: Combatant, yaw: number): boolean {
    if (!this.role.behind || target.state === 'broken' || target.state === 'stun') return false;
    return Math.abs(angleDelta(target.yaw, yaw)) > 1.1 && world.time < (this.plan?.giveUp ?? 0) - 0.9;
  }

  protected override duty(world: CombatWorld, self: Combatant): boolean {
    if (this.leaveDanger(world, self)) return true;
    if (this.obey(world, self)) return true;
    return this.lift(world, self);
  }
  /** Out of the areas that are about to hurt. */
  private leaveDanger(world: CombatWorld, self: Combatant): boolean {
    const z = world.zones.find((o) => o.owner.team !== self.team && !o.definition.band && flatDistance(o.position, self.position) < o.definition.radius + self.radius + 0.3); if (!z) return false;
    self.intent.sprint = true; steer(world, self, flatDistance(z.position, self.position) < 0.1 ? self.yaw : yawTo(z.position, self.position), 1); return true;
  }
  private obey(world: CombatWorld, self: Combatant): boolean {
    const o = this.order; if (!o) return false;
    // done, too late or without a target
    if (self.cooldowns.has(ABILITY) || world.time > o.until || (o.target && !o.target.alive)) { this.order = null; return false; }
    if (o.target && (flatDistance(self.position, o.target.position) - o.target.radius > (o.ability.aim === 'enemy' ? o.ability.range * 0.85 : o.ability.near ?? 99) || !world.arena.clear(self.center, o.target.center))) { self.intent.sprint = true; steer(world, self, yawTo(self.position, o.target.position), 1); return true; }
    self.press({ type: 'ability' }); return true;
  }
  private lift(world: CombatWorld, self: Combatant): boolean {
    const { all } = this.party; let r = this.rescue; if (r && !r.fallen) r = this.rescue = null;
    if (!r) {
      // the nearest one that is free goes, and healers go first
      const cost = (c: Combatant, to: Combatant): number => flatDistance(c.position, to.position) - (c.role === 'healer' ? 6 : 0);
      for (const f of all) { if (!f.fallen || all.some((c) => c.alive && (c.helping?.target === f || (c.brain as CompanionBrain | null)?.rescue === f))) continue; const free = all.filter((c) => c.alive && c.brain instanceof CompanionBrain && !c.brain.rescue).sort((a, b) => cost(a, f) - cost(b, f)); if (free[0] === self) { this.rescue = r = f; break; } }
    }
    if (!r) return false;
    if (self.helping) return true;
    if (goTo(world, self, r.position, 1, 1.3)) self.press({ type: 'revive' }); else self.intent.sprint = flatDistance(self.position, r.position) > 3;
    return true;
  }

  // ---- out of the fight ----
  private spot(): Vec3 { const { leader } = this.party, [side, ahead] = PLACES[this.place % PLACES.length]!, [x, z] = forward(leader.yaw), p = leader.position; return { x: p.x - z * side + x * ahead, y: p.y, z: p.z + x * side + z * ahead }; }
  protected override search(world: CombatWorld, self: Combatant, dt: number): void { this.mode = 'idle'; this.idle(world, self, dt); }
  protected override idle(world: CombatWorld, self: Combatant, _dt: number): void {
    const { leader } = this.party, d = flatDistance(self.position, leader.position), to = this.spot(); this.mode = 'idle'; hiveOf(world).release(self);
    if (!leader.alive) return;
    if (d > COMPANION_RULES.lost) { const [x, z] = world.arena.pushOut(to.x, to.z, self.radius, leader.position.y + 0.4, leader.position.y + self.height); self.position.x = x; self.position.z = z; self.position.y = world.arena.floor(x, z, leader.position.y + 1); return; }
    // does not chase its place for every small step or turn of the leader
    const off = flatDistance(self.position, to), walking = Math.hypot(leader.velocity.x, leader.velocity.z) > 0.6; self.intent.crouch = leader.crouching && !leader.helping;
    if (off < 0.6 || (!walking && d < 3.6 && d > 1.1)) { this.settled = true; return; }
    if (this.settled && off < 1.6) return; this.settled = false;
    self.intent.sprint = !self.intent.crouch && (d > COMPANION_RULES.hurry || leader.sprinting); goTo(world, self, to, Math.min(1, 0.45 + off * 0.25), 0.4);
  }
  private settled = true;
}
