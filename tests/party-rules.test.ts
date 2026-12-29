import { describe, expect, it } from 'vitest';
import { abilities, ABILITY, AMBUSH, angleDelta, cleanRules, CombatWorld, conditions, createMagicSystem, flatArena, flatDistance, Party, responses, roles, RULE_ADVICE, ruleFits, spawnEnemy, yawTo, type Combatant, type Rule } from '../src/index.js';
import { run, until } from './helpers.js';

const setup = (...team: string[]): { world: CombatWorld; player: Combatant; party: Party } => { const world = new CombatWorld({ arena: flatArena(60), seed: 5 }); world.use(createMagicSystem()); const player = world.spawn({ team: 'player', name: 'you' }), party = new Party(world, player); for (const r of team) party.add(r); return { world, player, party }; };
const foe = (world: CombatWorld, x: number, z: number, who: Combatant, still = true, kind = 'bandit'): Combatant => { const e = spawnEnemy(world, kind, { x, z }, { stats: { maxHealth: 5000, maxGuard: 5000, power: 0.01, ...(still ? { moveSpeed: 0.01 } : {}) } }); e.awareness.set(who.id, 1); return e; };
const rule = (when: string, then: string): Rule => ({ when, then });
const used = (world: CombatWorld): string[] => { const out: string[] = []; world.events.on('attackStart', (e) => { if (e.attacker.party && abilities.has(e.attack.id)) out.push(e.attacker.role); }); return out; };

describe('rules of companions', () => {
  it('without rules, abilities wait for the player', () => { const { world, player, party } = setup('duelist'); foe(world, 0, 5, player); const n = used(world); run(world, 8); expect(n).toEqual([]); expect(party.brainOf(party.companions[0]!).rules).toEqual([]); });
  it('uses the ability when it happens, and only then', () => {
    const { world, player, party } = setup('healer'), c = party.companions[0]!; party.setRules(0, [rule('group_hurt', 'ability')]); foe(world, 0, 9, player); run(world, 3); expect(c.cooldowns.has(ABILITY)).toBe(false); player.health = 30; expect(until(world, () => player.health > 50, 5)).toBe(true); expect(c.cooldowns.has(ABILITY)).toBe(true);
  });
  it('the first that can be done wins', () => { const { world, player, party } = setup('duelist'), c = party.companions[0]!, near = foe(world, 1, 5, player), weak = foe(world, 8, 9, player); weak.health = 100; party.setRules(0, [rule('foe_weak', 'attack'), rule('fighting', 'attack')]); run(world, 1); expect(c.lock).toBe(weak); party.setRules(0, []); weak.health = 5000; run(world, 3); expect(near.alive).toBe(true); });
  it('protects who is hurt', () => { const { world, player, party } = setup('guardian'), c = party.companions[0]!; const other = foe(world, -2.5, 3, c), after = foe(world, 7, 4, player); run(world, 1); world.setLock(after, player); other.taunt = c; after.taunt = player; player.health = 40; party.setRules(0, [rule('leader_hurt', 'protect')]); run(world, 1); expect(c.lock).toBe(after); });
  it('falls back for a moment, not forever', () => { const { world, party } = setup('assassin'), c = party.companions[0]!; const e = foe(world, c.position.x, 2, c), d0 = flatDistance(c.position, e.position); c.health = 20; party.setRules(0, [rule('self_hurt', 'retreat')]); run(world, 1.5); expect(flatDistance(c.position, e.position)).toBeGreaterThan(d0 + 2); expect(until(world, () => flatDistance(c.position, e.position) < 3, 6)).toBe(true); });
  it('changes posture while it lasts and lets the next rules act', () => { const { world, player, party } = setup('healer'), c = party.companions[0]!, b = party.brainOf(c); foe(world, 0, 9, player); c.health = 20; party.setRules(0, [rule('self_hurt', 'defend'), rule('group_hurt', 'ability')]); run(world, 0.5); expect(b.stance?.id).toBe('defensive'); expect(until(world, () => c.cooldowns.has(ABILITY), 4)).toBe(true); c.health = c.stat('maxHealth'); run(world, 0.5); expect([b.stance, b.posture.id]).toEqual([null, 'balanced']); });
  it('what does not fit is left out, and at most three stay', () => { expect(cleanRules([rule('foe_weak', 'protect'), rule('nope', 'ability'), rule('self_hurt', 'attack'), ...Array.from({ length: 5 }, () => rule('fighting', 'ability'))])).toHaveLength(3); });
  it('every role has advice that fits, and every condition has a response', () => { for (const r of roles.list()) expect(cleanRules(RULE_ADVICE[r.id]!)).toHaveLength(3); for (const c of conditions.list()) expect(responses.list().some((x) => ruleFits(c.id, x.id))).toBe(true); });
  it('all together, in a real fight, nothing breaks', () => { const { world, player, party } = setup('guardian', 'marksman', 'healer'); party.companions.forEach((c, i) => party.setRules(i, RULE_ADVICE[c.role]!)); for (const x of [-4, -1, 2, 5]) foe(world, x, 9, player, false, x === 2 ? 'bandit_archer' : 'bandit'); const n = used(world); run(world, 15); expect(n.length).toBeGreaterThan(1); });
});

describe('flank, cover fire and ambush', () => {
  const back = (e: Combatant, c: Combatant): number => Math.abs(angleDelta(e.yaw, yawTo(e.position, c.position)));
  it('flank: blows come from behind more often, and hurt more', () => {
    const measure = (on: boolean): number => { const { world, player, party } = setup('duelist', 'guardian'); const e = foe(world, 0, 4, player); e.taunt = player; if (on) party.command('flank'); let n = 0, behind = 0; world.events.on('hit', (h) => { if (h.target === e && h.attacker !== player && h.spec.damage > 0) { n++; if (back(e, h.attacker) > 1.7) behind++; } }); for (let i = 0; i < 25 * 60; i++) world.update(1 / 60); expect(n).toBeGreaterThan(4); return behind / n; };
    expect(measure(true)).toBeGreaterThan(measure(false) + 0.2);
  });
  it('cover fire: who is hit by a shot gets slow', () => { const { world, player, party } = setup('marksman'); const e = foe(world, 0, 10, player, false); party.command('cover_fire'); expect(until(world, () => Boolean(e.effect('pinned')), 8)).toBe(true); expect(e.stat('moveSpeed')).toBeLessThan(e.base.moveSpeed); });
  it('ambush: nobody sees them until a foe comes near, then they strike by surprise', () => {
    const { world, player, party } = setup('duelist', 'assassin'); const e = foe(world, 0, 16, player); run(world, 0.5); expect(party.command('ambush')).toBe(true); run(world, 4); expect(party.tactic?.definition.id).toBe('ambush'); for (const c of party.companions) { expect(c.stat('visibility')).toBe(0); expect(c.lock).toBeNull(); expect(c.intent.crouch).toBe(true); }
    const seen: string[] = []; world.events.on('hit', (h) => { if (h.target === e && h.attacker.party) seen.push(h.stealth); }); e.position.z = 3; run(world, 0.1); expect(party.tactic).toBeNull(); expect(until(world, () => seen.length > 0, 5)).toBe(true); expect(seen[0]).toBe('unseen'); run(world, AMBUSH.surprise + 0.5); expect(party.companions.every((c) => !c.effect('hidden'))).toBe(true);
    expect(party.command('ambush')).toBe(false); expect(party.waitOf('ambush')).toBeGreaterThan(10);
  });
  it('ambush ends when someone hiding is hit, when another tactic is asked, and after a while', () => {
    const a = setup('duelist'); a.party.command('ambush'); run(a.world, 2); a.world.removeEffect(a.party.companions[0]!, 'hidden'); run(a.world, 0.1); expect(a.party.tactic).toBeNull();
    const b = setup('duelist'); b.party.command('ambush'); b.party.command('regroup'); expect(b.party.tactic!.definition.id).toBe('regroup'); expect(b.party.waitOf('ambush')).toBeGreaterThan(0);
    const c = setup('duelist'); c.party.command('ambush'); run(c.world, AMBUSH.longest + 0.5); expect(c.party.tactic).toBeNull();
  });
});
