import { abilities, ABILITY } from '../core/ability.js';
import type { Combatant, CombatantOptions } from '../core/combatant.js';
import { angleDelta, flatDistance, forward, yawTo } from '../core/types.js';
import { weapons } from '../core/weapon.js';
import type { CombatWorld } from '../core/world.js';
import { abilitiesOf } from './abilities.js';
import { CompanionBrain, COMPANION_RULES, PLACES } from './companion.js';
import { roles } from './roles.js';

export const PARTY_RULES = { /** At most, besides the leader. */ companions: 3, /** Extra damage of assassins from behind, and the half angle that counts as behind, radians. */ backstab: 0.6, backAngle: 1.05 };
export interface CompanionOptions { ability?: string; posture?: string; options?: Partial<CombatantOptions> }

/**
 * Who fights beside a leader.
 *
 *   const party = new Party(world, player);
 *   party.add('healer', { ability: 'healer_mend', posture: 'support' });
 *   party.order(0);   // the first companion uses its ability
 */
export class Party {
  readonly companions: Combatant[] = [];
  private readonly undo: (() => void)[];
  /** Kept even while something else drives the body. */
  private readonly brains = new Map<Combatant, CompanionBrain>();
  constructor(readonly world: CombatWorld, public leader: Combatant) {
    this.undo = [world.events.on('hit', (h) => {
      // from behind, those who live of surprises hurt more
      if (h.attacker.role !== 'assassin' || h.spec.damage <= 0 || h.damage <= 0 || h.killed || !this.all.includes(h.attacker) || Math.abs(angleDelta(h.target.yaw, yawTo(h.attacker.position, h.target.position))) > PARTY_RULES.backAngle) return;
      world.damage(h.target, h.damage * PARTY_RULES.backstab, h.attacker);
    })];
  }
  /** The leader first. */
  get all(): Combatant[] { return [this.leader, ...this.companions]; }
  /** Nobody is left standing. */
  get defeated(): boolean { return !this.all.some((c) => c.alive); }

  add(role: string, { ability, posture, options }: CompanionOptions = {}): Combatant {
    if (this.companions.length >= PARTY_RULES.companions) throw new Error(`party: at most ${PARTY_RULES.companions} companions`);
    const { world, leader } = this, d = roles.get(role), brain = new CompanionBrain(this, d, this.companions.length), n = this.companions.length, [x, z] = forward(leader.yaw), [side, back] = PLACES[n]!, p = leader.position;
    const same = this.companions.filter((c) => c.role === role).length, [px, pz] = world.arena.pushOut(p.x - z * side + x * back, p.z + x * side + z * back, d.radius, p.y + 0.4, p.y + d.height);
    brain.setPosture(posture ?? 'balanced');
    const c = world.spawn({ team: leader.team, name: same ? `${d.companion} ${same + 1}` : d.companion, role, party: true, ability: abilities.get(ability ?? abilitiesOf(role)[0]!.id), position: { x: px, y: p.y, z: pz }, yaw: leader.yaw, height: d.height, radius: d.radius,
      stats: d.stats, weapon: weapons.get(d.weapon), offhand: d.offhand ? weapons.get(d.offhand) : null, spells: d.spells ?? [], brain, ...options });
    leader.party = true; this.brains.set(c, brain); this.companions.push(c); return c;
  }
  /** Asks a companion to use its ability on the target of the leader, or on its own. Says why when it cannot. */
  order(index: number): boolean {
    const c = this.companions[index], a = c?.ability; if (!c || !a) return false; const { world, leader } = this, deny = (reason: 'cooldown' | 'target' | 'ability'): boolean => { world.events.emit('denied', { combatant: c, reason }); return false; };
    if (!c.alive) return deny('ability'); if (c.cooldowns.has(ABILITY)) return deny('cooldown'); let target: Combatant | null = null;
    if (a.aim === 'enemy' || a.near !== undefined) { target = leader.alive ? leader.lock ?? world.pickTarget(leader, leader.intent.aimYaw, 18, 0.5) : null; target ??= c.lock ?? world.enemiesOf(c).filter((o) => o.stat('visibility') > 0 && flatDistance(o.position, c.position) < 18).sort((x, y) => flatDistance(x.position, c.position) - flatDistance(y.position, c.position))[0] ?? null; if (!target) return deny('target'); }
    this.brainOf(c).order = { ability: a, target, until: world.time + COMPANION_RULES.orderTime }; return true;
  }
  setAbility(c: Combatant, id: string): void { c.ability = abilities.get(id); }
  setPosture(index: number, id: string): void { const c = this.companions[index]; if (c) this.brainOf(c).setPosture(id); }
  brainOf(c: Combatant): CompanionBrain { return this.brains.get(c)!; }
  dispose(): void { for (const f of this.undo) f(); }
}
