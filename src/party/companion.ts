import { BEHAVIOURS } from '../ai/behaviours.js';
import { DEFAULT_STYLE, FighterBrain, type BrainStyle } from '../ai/brain.js';
import { AttackPicker } from '../ai/picker.js';
import { hiveOf } from '../ai/hive.js';
import { goTo, steer } from '../ai/steering.js';
import { ABILITY, type AbilityDefinition } from '../core/ability.js';
import type { Combatant } from '../core/combatant.js';
import { angleDelta, flatDistance, forward, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import type { Party } from './party.js';
import { postures, type PostureDefinition, type RoleDefinition } from './roles.js';
import { conditions, responses, RULE_LIMITS, type Rule } from './rules.js';

/** Places around the leader, metres: to its side and behind, out of the way of the camera. */
export const PLACES = [[-2.1, -0.5], [2.1, -0.5], [-3.7, -1.3]] as const;
type Arms = Pick<RoleDefinition, 'attacks' | 'brain'>;
const GUNS: Arms = { attacks: ['gun_burst', 'gun_spray', 'kick_away'], brain: 'ranged' }, BOW: Arms = { attacks: ['arrow_shot', 'arrow_fan', 'arrow_volley', 'kick_away', 'heavy_arrow'], brain: 'ranged' }, MAGIC: Arms = { attacks: ['hex_bolts', 'fireball', 'kick_away', 'heavy_hex'], brain: 'caster' };
/** How a companion fights with each weapon when it is not the one of its role. Add the ones of your game. */
export const ARMS: Record<string, Arms> = {
  sword1H: { attacks: ['blade_cut', 'blade_backhand', 'blade_overhead', 'heavy_cleave'], brain: 'melee' }, sword2H: { attacks: ['blade_cut', 'blade_backhand', 'blade_combo', 'blade_overhead', 'heavy_cleave'], brain: 'melee' },
  axe2H: { attacks: ['blade_overhead', 'blade_whirl', 'heavy_crush'], brain: 'melee' }, spear: { attacks: ['pike_thrust', 'pike_dash', 'blade_whirl', 'heavy_pierce'], brain: 'melee' }, dagger: { attacks: ['stab_flurry', 'blade_backhand', 'heavy_frenzy'], brain: 'skirmisher' },
  shield: { attacks: ['shield_bash', 'kick_away'], brain: 'melee' }, bow: BOW, crossbow: BOW, staff: MAGIC, wand: MAGIC,
  pistol: GUNS, smg: GUNS, rifle: GUNS, minigun: GUNS, rocketLauncher: GUNS, shotgun: { attacks: ['gun_buckshot', 'kick_away'], brain: 'melee' }, sniper: { attacks: ['heavy_snipe', 'gun_burst', 'kick_away'], brain: 'ranged' },
};
/** Metres: runs to catch up, gives up walking and appears near the leader. */
export const COMPANION_RULES = { hurry: 6, lost: 30, orderTime: 5 };

/** Fights beside a leader: follows, chooses whom to fight by its role, lifts the fallen and obeys orders. */
export class CompanionBrain extends FighterBrain {
  posture: PostureDefinition = postures.get('balanced');
  /** "If… then…", the first ones first. Set them with `party.setRules`. */
  rules: readonly Rule[] = [];
  /** Posture that a rule asked for, while it lasts. */
  stance: PostureDefinition | null = null;
  /** Told to use its ability: gets near enough and does it. */
  order: { ability: AbilityDefinition; target: Combatant | null; until: number } | null = null;
  /** Going to lift this one. */
  rescue: Combatant | null = null;
  private usual: BrainStyle;
  constructor(readonly party: Party, readonly role: RoleDefinition) {
    super(role.attacks, { ...DEFAULT_STYLE, ...BEHAVIOURS[role.brain], ...role.style, wander: 0 }); this.usual = { ...this.style };
  }
  /** Fights with what is in the hands, that may not be the weapon of its role. */
  arm(self: Combatant): void {
    // someone who can put a firearm away fights better with the other weapon
    if (self.gun && self.role !== 'marksman') { const other = self.loadout.findIndex((l) => l.weapon && !l.weapon.gun); if (other >= 0) self.press({ type: 'swap', slot: other }); }
    this.armed = null;
  }
  private armed: string | null = null;
  private suit(self: Combatant): void {
    const id = self.weapon?.id ?? ''; if (id === this.armed) return; const own = id === this.role.weapon, a = own ? this.role : ARMS[id] ?? (self.gun ? ARMS['rifle']! : self.weapon?.ranged ? ARMS['bow']! : ARMS['sword2H']!); this.armed = id;
    this.plan = null; this.picker = new AttackPicker(a.attacks); this.usual = { ...DEFAULT_STYLE, ...BEHAVIOURS[a.brain], ...(own ? this.role.style : {}), wander: 0 }; this.setPosture(this.posture.id);
  }
  /** The player leaves this body to it, or takes it. */
  settle(world: CombatWorld, self: Combatant): void { this.order = null; this.rescue = null; this.target = null; this.preferred = null; this.fleeing = 0; this.setStance(null); this.settled = false; this.dropPlan(world, self); hiveOf(world).release(self); }
  override think(world: CombatWorld, self: Combatant, dt: number): void {
    this.suit(self);
    // on foot, and out of the cover the player left it in
    if (self.mount) { const i = self.intent; i.x = i.z = 0; i.sprint = i.guard = i.trigger = false; if (!self.buffered) self.press({ type: 'mount' }); return; }
    if (self.cover && !self.buffered) self.press({ type: 'cover' });
    if (self.alive) { this.party.watch(); this.consult(world, self); }
    super.think(world, self, dt);
  }
  setPosture(id: string): void { this.posture = postures.get(id); this.adopt(); }
  private setStance(p: PostureDefinition | null): void { if (p === this.stance) return; this.stance = p; this.adopt(); }

  // ---- rules ----
  private consulted = 0; private preferred: { who: Combatant; until: number } | null = null; private fleeing = 0; private rested = 0;
  /** The first rule that happens and can be done, wins. Postures are apart: the first one that happens counts, whatever the others do. */
  private consult(world: CombatWorld, self: Combatant): void {
    if (world.time < this.consulted) return; this.consulted = world.time + RULE_LIMITS.every; let stance: PostureDefinition | null = null, done = this.party.tactic?.definition.ambush === true;
    const c = { world, self, party: this.party, brain: this };
    for (const rule of this.rules) {
      const then = responses.get(rule.then); if (then.stance ? stance : done) continue; const found = conditions.get(rule.when).find(c); if (!found) continue;
      if (then.stance) stance = postures.get(then.stance); else if (then.act?.(c, found === true ? null : found)) done = true;
    }
    this.setStance(stance);
  }
  /** Its ability on this one, or on whom it is fighting. False when it cannot now. */
  use(world: CombatWorld, self: Combatant, who: Combatant | null): boolean {
    const a = self.ability; if (this.order) return true; if (!a || self.cooldowns.has(ABILITY) || self.helping) return false; let target: Combatant | null = null;
    if (a.aim === 'enemy' || a.near !== undefined) { target = who && who.team !== self.team ? who : this.target; if (!target?.alive || flatDistance(target.position, self.position) > RULE_LIMITS.sight) return false; }
    else if (who && who.team === self.team && a.range > 0 && flatDistance(who.position, self.position) > a.range) return false;
    this.order = { ability: a, target, until: world.time + COMPANION_RULES.orderTime }; return true;
  }
  /** Fights this one for a moment; asked again, goes on. */
  prefer(world: CombatWorld, who: Combatant): boolean { this.preferred = { who, until: world.time + RULE_LIMITS.every * 3 }; return true; }
  /** Leaves the fight for a moment. */
  fallBack(world: CombatWorld): boolean { if (world.time < this.fleeing) return true; if (world.time < this.rested) return false; this.fleeing = world.time + RULE_LIMITS.flee; this.rested = this.fleeing + RULE_LIMITS.rest; return true; }
  private flee(world: CombatWorld, self: Combatant): boolean {
    if (world.time >= this.fleeing) return false; const near = world.enemiesOf(self).filter((o) => flatDistance(o.position, self.position) < 7).sort((a, b) => flatDistance(a.position, self.position) - flatDistance(b.position, self.position))[0];
    if (!near) return false; self.intent.sprint = true; if (flatDistance(self.position, this.anchor.position) > 11) goTo(world, self, this.spot(), 1, 0.4); else steer(world, self, yawTo(near.position, self.position), 1); return true;
  }
  /** Those who fight from afar. */
  private get shoots(): boolean { return this.usual.distance[0] >= 6; }
  protected override pause(world: CombatWorld, self: Combatant): number { return super.pause(world, self) * (this.party.tactic?.definition.suppress && this.shoots ? 0.6 : 1); }

  private adopt(): void {
    const p = this.stance ?? this.posture, u = this.usual, chance = (v: number): number => Math.min(0.85, Math.max(0, v + (v > 0 ? p.defend : 0)));
    Object.assign(this.style, u, p.style, { pause: u.pause * p.pause, parry: chance(u.parry), block: chance(u.block), dodge: chance(u.dodge) });
  }
  /** A new tactic: thinks again whom to fight. */
  regard(): void { this.target = null; this.settled = false; }
  /** The point the group stays around, and where it looks. */
  private get anchor(): { position: Vec3; yaw: number } { const { tactic, leader } = this.party; return tactic?.place ? { position: tactic.place, yaw: tactic.place.yaw } : leader; }
  /** Nobody of the group is forgotten: what one knows, all know. */
  private engaged(o: Combatant): boolean { return this.party.all.some((c) => c.alive && (o.lock === c || (o.brain !== null && o.notices(c)))); }

  protected override chooseTarget(world: CombatWorld, self: Combatant): Combatant | null {
    const order = this.order; if (order?.target?.alive) return order.target;
    if (this.party.tactic?.definition.ambush) return null; const { leader, all, tactic } = this.party, p = this.stance ?? this.posture, t = this.role.taste ?? {}, d = tactic?.definition, centre = tactic?.place ? { position: tactic.place } : leader.alive ? leader : self, range = d?.range ?? p.range;
    if (d?.focus && tactic!.target?.alive && tactic!.target.stat('visibility') > 0 && self.stat('sight') > 0) { self.awareness.set(tactic!.target.id, 1); return tactic!.target; }
    const own = this.preferred; if (own && own.until > world.time && own.who.alive && own.who.stat('visibility') > 0 && self.stat('sight') > 0 && (!d?.around || flatDistance(own.who.position, centre.position) <= range)) { self.awareness.set(own.who.id, 1); return own.who; }
    let best: Combatant | null = null, score = Infinity;
    if (self.stat('sight') <= 0) return null;
    for (const o of world.enemiesOf(self)) {
      const away = flatDistance(o.position, centre.position), after = o.lock !== null && all.includes(o.lock);
      if (o.stat('visibility') <= 0 || away > range + (o === this.target ? 3 : 0) || !this.engaged(o) || (!after && (d ? d.suppress && !this.shoots : p.onlyThreats))) continue;
      const crowd = all.filter((c) => c !== self && (d?.spread || c !== leader) && c.alive && c.lock === o).length;
      const s = flatDistance(self.position, o.position) - (o === this.target ? 2.5 : 0) - (leader.lock === o ? t.leader ?? 0 : 0) - (after && o.lock !== self ? t.loose ?? 0 : 0) - (o.lock === self ? t.mine ?? 1 : 0)
        - (o.state === 'broken' ? t.broken ?? 1 : 0) - (1 - o.health / o.stat('maxHealth')) * (t.weak ?? 0) - away * (t.far ?? 0) + crowd * (d?.spread ? 40 : t.crowd ?? 2)
        // who has its eyes on someone else shows its back; who is after the leader has to be held
        - (d?.flank && o.lock !== self && o.lock ? 6 : 0) - (d?.suppress && o.lock === leader ? 8 : 0);
      if (s < score) { score = s; best = o; }
    }
    if (best) self.awareness.set(best.id, 1);
    return best;
  }
  /** The assassin wants the opposite of the others: not to be seen. */
  protected override badPlace(world: CombatWorld, self: Combatant, target: Combatant, yaw: number): number {
    const flank = this.party.tactic?.definition.flank && !this.shoots && target.lock !== self; if (!(this.role.behind || flank) || target.state === 'broken' || target.state === 'stun') return 0;
    return Math.abs(angleDelta(target.yaw, yaw)) > 1 && world.time < (this.plan?.giveUp ?? 0) - 0.5 ? -1 : 0;
  }

  protected override duty(world: CombatWorld, self: Combatant): boolean {
    if (this.leaveDanger(world, self)) return true;
    if (this.obey(world, self)) return true;
    if (this.flee(world, self)) return true;
    if (this.lift(world, self)) return true;
    return this.comeBack(world, self);
  }
  /** Out of the areas that are about to hurt. */
  private leaveDanger(world: CombatWorld, self: Combatant): boolean {
    const z = world.zones.find((o) => o.owner.team !== self.team && !o.definition.band && flatDistance(o.position, self.position) < o.definition.radius + self.radius + 0.3); if (!z) return false;
    self.intent.sprint = true; steer(world, self, flatDistance(z.position, self.position) < 0.1 ? self.yaw : yawTo(z.position, self.position), 1); return true;
  }
  /** With the group told to stay together: not far from there. */
  private comeBack(world: CombatWorld, self: Combatant): boolean {
    const d = this.party.tactic?.definition; if (!d?.around || !d.leash) { this.coming = false; return false; } const away = flatDistance(self.position, this.anchor.position);
    if (away > d.leash) this.coming = true; else if (away < d.leash * 0.6) this.coming = false; if (!this.coming) return false;
    self.intent.sprint = true; goTo(world, self, this.spot(), 1, 0.4); return true;
  }
  private coming = false;
  private obey(world: CombatWorld, self: Combatant): boolean {
    const o = this.order; if (!o) return false;
    // done, too late or without a target
    if (self.cooldowns.has(ABILITY) || world.time > o.until || (o.target && !o.target.alive)) { this.order = null; return false; }
    if (o.target && (flatDistance(self.position, o.target.position) - o.target.radius > (o.ability.aim === 'enemy' ? o.ability.range * 0.85 : o.ability.near ?? 99) || !world.arena.clear(self.center, o.target.center))) { self.intent.sprint = true; steer(world, self, yawTo(self.position, o.target.position), 1); return true; }
    self.press({ type: 'ability' }); return true;
  }
  private lift(world: CombatWorld, self: Combatant): boolean {
    if (self.helping) return true;
    const { all } = this.party; let r = this.rescue; if (r && !r.fallen) r = this.rescue = null;
    if (!r) {
      // the nearest one that is free goes, and healers go first
      const cost = (c: Combatant, to: Combatant): number => flatDistance(c.position, to.position) - (c.role === 'healer' ? 6 : 0);
      for (const f of all) { if (!f.fallen || all.some((c) => c.alive && (c.helping?.target === f || (c.brain as CompanionBrain | null)?.rescue === f))) continue; const free = all.filter((c) => c.alive && c.brain instanceof CompanionBrain && !c.brain.rescue).sort((a, b) => cost(a, f) - cost(b, f)); if (free[0] === self) { this.rescue = r = f; break; } }
    }
    if (!r) return false;
    if (goTo(world, self, r.position, 1, 1.3)) self.press({ type: 'revive' }); else self.intent.sprint = flatDistance(self.position, r.position) > 3;
    return true;
  }

  // ---- out of the fight ----
  private spot(): Vec3 { const { position: p, yaw } = this.anchor, [side, ahead] = PLACES[Math.max(0, this.party.companions.findIndex((c) => c.brain === this)) % PLACES.length]!, [x, z] = forward(yaw); return { x: p.x - z * side + x * ahead, y: p.y, z: p.z + x * side + z * ahead }; }
  protected override search(world: CombatWorld, self: Combatant, dt: number): void { this.mode = 'idle'; this.idle(world, self, dt); }
  protected override idle(world: CombatWorld, self: Combatant, _dt: number): void {
    const { leader } = this.party, held = this.party.tactic?.place ?? null, d = flatDistance(self.position, this.anchor.position), to = this.spot(); this.mode = 'idle'; hiveOf(world).release(self);
    if (!leader.alive) return;
    if (d > COMPANION_RULES.lost && !held) { const [x, z] = world.arena.pushOut(to.x, to.z, self.radius, leader.position.y + 0.4, leader.position.y + self.height); self.position.x = x; self.position.z = z; self.position.y = world.arena.floor(x, z, leader.position.y + 1); return; }
    // does not chase its place for every small step or turn of the leader
    const off = flatDistance(self.position, to), walking = !held && Math.hypot(leader.velocity.x, leader.velocity.z) > 0.6; self.intent.crouch = (leader.crouching && !leader.helping) || (this.party.tactic?.definition.ambush === true && off < 1.6);
    if (off < 0.6 || (!walking && d < 3.6 && d > 1.1)) { this.settled = true; return; }
    if (this.settled && off < 1.6) return; this.settled = false;
    self.intent.sprint = !self.intent.crouch && (d > COMPANION_RULES.hurry || (!held && leader.sprinting)); goTo(world, self, to, Math.min(1, 0.45 + off * 0.25), 0.4);
  }
  private settled = true;
}
