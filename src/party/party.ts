import { hiveOf } from '../ai/hive.js';
import { abilities, ABILITY } from '../core/ability.js';
import { enemies } from '../core/enemy.js';
import type { Combatant, CombatantOptions } from '../core/combatant.js';
import { idleIntent, angleDelta, flatDistance, forward, yawTo } from '../core/types.js';
import { weapons } from '../core/weapon.js';
import type { CombatWorld } from '../core/world.js';
import { abilitiesOf } from './abilities.js';
import { CompanionBrain, COMPANION_RULES, PLACES } from './companion.js';
import { roles } from './roles.js';
import { cleanRules, type Rule } from './rules.js';
import { tactics, type ActiveTactic } from './tactics.js';

export const PARTY_RULES = { /** At most, besides the leader. */ companions: 3, /** Extra damage of assassins from behind, and the half angle that counts as behind, radians. */ backstab: 0.6, backAngle: 1.05, /** Extra damage of everyone from behind while flanking. */ flank: 0.3, /** Whoever nobody plays has this part of its strength. */ handicap: 0.65, /** Seconds after the leader falls until the player passes to someone else. */ passDelay: 1.3, /** What a boss gains for each companion: 0.5 is 50% more. */ boss: { health: 0.5, guard: 0.5, power: 0 } };
/** Seconds: to get in place before it can spring, that it waits at most, and that each one stays unseen after springing. */
export const AMBUSH = { arm: 1.5, longest: 25, surprise: 4 };
export interface CompanionOptions { ability?: string; posture?: string; /** "If… then…", up to three. */ rules?: readonly Rule[]; options?: Partial<CombatantOptions> }

/**
 * Who fights beside a leader.
 *
 *   const party = new Party(world, player);
 *   party.add('healer', { ability: 'healer_mend', posture: 'support' });
 *   party.order(0);   // the first companion uses its ability
 */
export class Party {
  /** Everyone, always in the same order: who started leading, then the ones added. */
  readonly members: Combatant[] = [];
  /** Who the player is not playing. */
  readonly companions: Combatant[] = [];
  private readonly undo: (() => void)[];
  /** Kept even while something else drives the body. */
  private readonly brains = new Map<Combatant, CompanionBrain>();
  constructor(readonly world: CombatWorld, public leader: Combatant) {
    this.members.push(leader); this.brains.set(leader, new CompanionBrain(this, roles.get(leader.role || 'duelist')));
    this.undo = [world.events.on('spawn', ({ combatant }) => this.toughen(combatant)), world.events.on('death', ({ combatant }) => { if (this.tactic?.target === combatant) this.end(); if (combatant === this.leader) world.after(PARTY_RULES.passDelay, () => { if (combatant !== this.leader || combatant.alive) return; const to = this.next(); if (to) this.control(to); }); }), world.events.on('hit', (h) => {
      // from behind, those who live of surprises hurt more
      if (this.tactic?.definition.suppress && h.attacker !== this.leader && this.companions.includes(h.attacker) && (h.spec.kind === 'ranged' || h.spec.kind === 'magic') && !h.killed && h.target.team !== this.leader.team) world.applyEffect(h.target, 'pinned', h.attacker);
      const more = h.attacker.role === 'assassin' ? PARTY_RULES.backstab : this.tactic?.definition.flank ? PARTY_RULES.flank : 0;
      if (!more || h.spec.damage <= 0 || h.damage <= 0 || h.killed || !this.all.includes(h.attacker) || Math.abs(angleDelta(h.target.yaw, yawTo(h.attacker.position, h.target.position))) > PARTY_RULES.backAngle) return;
      world.damage(h.target, h.damage * more, h.attacker);
    })];
  }
  /** The leader first. */
  get all(): Combatant[] { return [this.leader, ...this.companions]; }
  /** Nobody is left standing. */
  get defeated(): boolean { return !this.all.some((c) => c.alive); }

  add(role: string, { ability, posture, rules, options }: CompanionOptions = {}): Combatant {
    if (this.companions.length >= PARTY_RULES.companions) throw new Error(`party: at most ${PARTY_RULES.companions} companions`);
    const { world, leader } = this, d = roles.get(role), brain = new CompanionBrain(this, d), n = this.companions.length, [x, z] = forward(leader.yaw), [side, back] = PLACES[n]!, p = leader.position;
    const same = this.companions.filter((c) => c.role === role).length, [px, pz] = world.arena.pushOut(p.x - z * side + x * back, p.z + x * side + z * back, d.radius, p.y + 0.4, p.y + d.height);
    brain.setPosture(posture ?? 'balanced'); brain.rules = cleanRules(rules ?? []);
    const c = world.spawn({ team: leader.team, name: same ? `${d.companion} ${same + 1}` : d.companion, role, party: true, ability: abilities.get(ability ?? abilitiesOf(role)[0]!.id), position: { x: px, y: p.y, z: pz }, yaw: leader.yaw, height: d.height, radius: d.radius,
      stats: d.stats, weapon: weapons.get(d.weapon), offhand: d.offhand ? weapons.get(d.offhand) : null, spells: d.spells ?? [], brain, ...options });
    leader.party = true; this.brains.set(c, brain); this.companions.push(c); this.members.push(c); for (const o of world.combatants) this.toughen(o); return c;
  }
  private readonly bosses = new WeakMap<Combatant, number>();
  /** A boss measures up to the group it has in front of it. */
  private toughen(c: Combatant): void {
    const d = c.team !== this.leader.team && enemies.has(c.kind) ? enemies.get(c.kind) : null, n = this.companions.length, before = this.bosses.get(c) ?? 0; if (!d?.boss || n === before) return; this.bosses.set(c, n);
    const r = { ...PARTY_RULES.boss, ...d.group }, k = (v: number): number => (1 + v * n) / (1 + v * before); c.base.maxHealth *= k(r.health); c.health *= k(r.health); c.base.maxGuard *= k(r.guard); c.guard *= k(r.guard); c.base.guardRegen *= k(r.guard); c.base.power *= k(r.power);
  }
  /** Who comes after the leader and stands. */
  next(): Combatant | null { const m = this.members, at = m.indexOf(this.leader); for (let i = 1; i < m.length; i++) { const c = m[(at + i) % m.length]!; if (c.alive) return c; } return null; }
  /** The player passes to this one; who led goes on alone, in the place it leaves. Tells with the event `control`. */
  control(to: Combatant): boolean {
    const { world, leader: from } = this, at = this.companions.indexOf(to); if (at < 0 || !to.alive || to.team !== from.team) return false;
    this.companions[at] = from; this.leader = to; const calm = (c: Combatant): void => { Object.assign(c.intent, idleIntent(), { aimYaw: c.yaw }); c.buffered = null; };
    this.brainOf(to).settle(world, to); to.brain = null; to.base.power /= PARTY_RULES.handicap; calm(to);
    const brain = this.brainOf(from); hiveOf(world).release(from); brain.settle(world, from); calm(from); from.brain = brain; from.base.power *= PARTY_RULES.handicap; brain.arm(from);
    world.events.emit('control', { combatant: to, from }); return true;
  }
  setRole(c: Combatant, role: string): void { if (c.role === role) return; const old = this.brainOf(c), brain = new CompanionBrain(this, roles.get(role)); brain.setPosture(old.posture.id); brain.rules = old.rules; this.brains.set(c, brain); c.role = role; if (c.brain === old) c.brain = brain; }
  /** What the group is doing together; null when each one decides. */
  tactic: ActiveTactic | null = null;
  /** The whole group fights this way until told otherwise. The one in use, asked again, ends; `focus` on someone else only changes the target. */
  command(id: string): boolean {
    const { world, leader } = this, definition = tactics.get(id), now = this.tactic; let target: Combatant | null = null;
    if (definition.focus) {
      const seen = (o: Combatant): boolean => o.alive && o.stat('visibility') > 0; target = leader.lock && seen(leader.lock) ? leader.lock : world.pickTarget(leader, leader.intent.aimYaw, 22, 0.6) ?? world.enemiesOf(leader).filter((o) => seen(o) && flatDistance(o.position, leader.position) < 22).sort((a, b) => flatDistance(a.position, leader.position) - flatDistance(b.position, leader.position))[0] ?? null;
      if (!target) { world.events.emit('denied', { combatant: leader, reason: 'target' }); return false; }
    }
    if (now?.definition === definition && now.target === target) { this.end(); return true; }
    if (world.time < (this.ready.get(id) ?? 0)) { world.events.emit('denied', { combatant: leader, reason: 'cooldown' }); return false; }
    if (now?.definition.ambush) this.end();
    if (definition.ambush) for (const c of this.companions) if (c.alive) world.applyEffect(c, 'hidden', c, AMBUSH.longest + AMBUSH.surprise);
    this.tactic = { definition, target, place: definition.around === 'place' ? { ...leader.position, yaw: leader.yaw } : null, since: world.time };
    for (const c of this.companions) this.brainOf(c).regard();
    world.events.emit('tactic', { leader, tactic: id, target, place: this.tactic.place, range: definition.range ?? 0 }); return true;
  }
  private readonly ready = new Map<string, number>();
  /** Seconds until this tactic can be used again. */
  waitOf(id: string): number { return Math.max(0, (this.ready.get(id) ?? 0) - this.world.time); }
  /** @internal An ambush springs when someone gets near, when someone hiding is found, or after a while. */
  watch(): void {
    const t = this.tactic; if (!t?.definition.ambush || !t.place) return; const { world } = this, time = world.time - t.since, hidden = this.companions.filter((c) => c.alive), reach = t.definition.range ?? 4.5;
    if (hidden.some((c) => !c.effect('hidden')) || time > AMBUSH.longest || (time > AMBUSH.arm && world.enemiesOf(this.leader).some((o) => flatDistance(o.position, t.place!) < reach))) this.end();
  }
  private end(): void {
    const t = this.tactic; if (t?.definition.cooldown) this.ready.set(t.definition.id, this.world.time + t.definition.cooldown);
    // still unseen for a moment: the first blow of each one is a surprise
    if (t?.definition.ambush) for (const c of this.companions) { const e = c.effect('hidden'); if (e) e.remaining = Math.min(e.remaining, AMBUSH.surprise); this.brainOf(c).regard(); }
    this.tactic = null; this.world.events.emit('tactic', { leader: this.leader, tactic: null, target: null, place: null, range: 0 }); }
  /** Asks a companion to use its ability on the target of the leader, or on its own. Says why when it cannot. */
  order(index: number): boolean {
    const c = this.companions[index], a = c?.ability; if (!c || !a) return false; const { world, leader } = this, deny = (reason: 'cooldown' | 'target' | 'ability'): boolean => { world.events.emit('denied', { combatant: c, reason }); return false; };
    if (!c.alive) return deny('ability'); if (c.cooldowns.has(ABILITY)) return deny('cooldown'); let target: Combatant | null = null;
    if (a.aim === 'enemy' || a.near !== undefined) { target = leader.alive ? leader.lock ?? world.pickTarget(leader, leader.intent.aimYaw, 18, 0.5) : null; target ??= c.lock ?? world.enemiesOf(c).filter((o) => o.stat('visibility') > 0 && flatDistance(o.position, c.position) < 18).sort((x, y) => flatDistance(x.position, c.position) - flatDistance(y.position, c.position))[0] ?? null; if (!target) return deny('target'); }
    this.brainOf(c).order = { ability: a, target, until: world.time + COMPANION_RULES.orderTime }; return true;
  }
  setAbility(c: Combatant, id: string): void { c.ability = abilities.get(id); }
  setPosture(who: number | Combatant, id: string): void { const c = typeof who === 'number' ? this.companions[who] : who; if (c) this.brainOf(c).setPosture(id); }
  /** What a companion does by itself: the first rule that happens and can be done, wins. Works for the leader too, while someone else is played. */
  setRules(who: number | Combatant, rules: readonly Rule[]): void { const c = typeof who === 'number' ? this.companions[who] : who; if (c) this.brainOf(c).rules = cleanRules(rules); }
  brainOf(c: Combatant): CompanionBrain { return this.brains.get(c)!; }
  dispose(): void { for (const f of this.undo) f(); }
}
