import { describe, expect, it } from 'vitest';
import { CombatWorld, enemies, flatArena, flatDistance, Party, PARTY_RULES, placeOf, PartySwitcher, SLOW_RULES, spawnEnemy, tacticsFor, type Combatant, type SwitchInput } from '../src/index.js';
import { run, until } from './helpers.js';

const setup = (team = ['guardian', 'duelist', 'marksman']): { world: CombatWorld; player: Combatant; party: Party } => { const world = new CombatWorld({ arena: flatArena(60), seed: 5 }), player = world.spawn({ team: 'player', name: 'you' }), party = new Party(world, player); for (const r of team) party.add(r); return { world, player, party }; };
const foe = (world: CombatWorld, x: number, z: number, who: Combatant): Combatant => { const e = spawnEnemy(world, 'bandit', { x, z }, { stats: { maxHealth: 900, maxGuard: 900, power: 0.01, moveSpeed: 0.01 } }); e.awareness.set(who.id, 1); return e; };

describe('tactics', () => {
  it('focus: everyone on the target of the leader, until it falls', () => {
    const { world, player, party } = setup(), a = foe(world, -5, 7, player), b = foe(world, 6, 9, player); void a; world.setLock(player, b); expect(party.command('focus')).toBe(true); run(world, 1); expect(party.companions.map((c) => c.lock)).toEqual([b, b, b]);
    world.damage(b, 9999, null); expect(party.tactic).toBeNull(); run(world, 1); expect(party.companions.every((c) => c.lock === a)).toBe(true);
  });
  it('focus on someone else only changes the target; on the same one, ends', () => { const { world, player, party } = setup(), a = foe(world, -3, 7, player), b = foe(world, 3, 7, player); world.setLock(player, a); party.command('focus'); world.setLock(player, b); party.command('focus'); expect(party.tactic!.target).toBe(b); party.command('focus'); expect(party.tactic).toBeNull(); });
  it('focus without anyone in front is denied', () => { const { world, party } = setup(), denied: string[] = []; world.events.on('denied', (e) => denied.push(e.reason)); expect(party.command('focus')).toBe(false); expect(denied).toEqual(['target']); });
  it('spread: each one takes a different enemy', () => { const { world, player, party } = setup(); for (const x of [-5, -1, 3, 7]) foe(world, x, 8, player); party.command('spread'); run(world, 2); expect(new Set(party.companions.map((c) => c.lock?.id)).size).toBe(3); });
  it('regroup: they leave the fight and come back to the leader', () => {
    const { world, player, party } = setup(); foe(world, 0, 13, player); run(world, 4); expect(Math.max(...party.companions.map((c) => flatDistance(c.position, player.position)))).toBeGreaterThan(5); party.command('regroup'); run(world, 4);
    for (let i = 0; i < 5; i++) { run(world, 0.5); for (const c of party.companions) expect(flatDistance(c.position, player.position)).toBeLessThan(5.2); }
    party.command('regroup'); expect(party.tactic).toBeNull(); run(world, 4); expect(party.companions.some((c) => flatDistance(c.position, player.position) > 5)).toBe(true);
  });
  it('hold: they stay there when the leader leaves, and still defend the place', () => {
    const { world, player, party } = setup(); party.command('hold'); player.intent.z = -1; run(world, 5); player.intent.z = 0; run(world, 1); expect(flatDistance(player.position, { x: 0, z: 0 } as never)).toBeGreaterThan(10);
    for (const c of party.companions) expect(Math.hypot(c.position.x, c.position.z)).toBeLessThan(6); const e = foe(world, 0, 5, party.companions[0]!); expect(until(world, () => e.health < 900, 8)).toBe(true);
  });
  it('someone fallen is still lifted', () => { const { world, party } = setup(); party.command('hold'); const c = party.companions[1]!; world.damage(c, 999, null); expect(until(world, () => c.alive, 10)).toBe(true); });
});
describe('the wheel of tactics', () => {
  const make = () => { let on = '' as string; const p = setup(), input: { -readonly [K in keyof SwitchInput]: SwitchInput[K] } = { enabled: true, look: { yaw: 0, pitch: 0 }, holds: (a) => on === a, onPick: null }, s = new PartySwitcher(p.party, input); return { ...p, input, s, press: (a: string) => { on = a; }, go: (t: number) => { let k = 1; for (let i = 0; i < t * 60; i++) k = s.update(1 / 60); return k; } }; };
  it('a tap is focus', () => { const { world, player, party, press, go } = make(); const e = foe(world, 0, 6, player); world.setLock(player, e); press('tactics'); go(0.1); press(''); go(0.1); expect(party.tactic!.target).toBe(e); expect(go(1)).toBe(1); });
  it('held, it slows time and chooses by direction or number', () => {
    const { party, press, go, input, s } = make(); press('tactics'); expect(go(0.5)).toBe(SLOW_RULES.speed); input.look.yaw = 0.2; go(0.02); expect(s.tactics.marked!.id).toBe('cover_fire'); input.look.yaw = -0.4; go(0.02); expect(s.tactics.marked!.id).toBe('regroup'); press(''); go(0.05); expect(party.tactic!.definition.id).toBe('regroup'); party.command('regroup');
    press('tactics'); go(0.3); input.onPick!(2); expect(party.tactic!.definition.id).toBe('regroup'); expect(input.onPick).toBeNull(); press(''); go(0.1); expect(party.tactic!.definition.id).toBe('regroup');
  });
  it('one choice at a time', () => { const { press, go, s } = make(); press('tactics'); go(0.4); expect([s.choosing, s.tactics.choosing]).toEqual([false, true]); press('switch'); go(0.4); expect([s.choosing, s.tactics.choosing]).toEqual([true, false]); });
  it('has seven, and few options stay up, right, down and left', () => { expect(tacticsFor(true).map((t) => t.id)).toEqual(['focus', 'regroup', 'fire_move', 'pincer', 'hold_line', 'fall_back', 'flush', 'sync']); expect(tacticsFor(false).map((t) => t.id)).toEqual(['focus', 'spread', 'regroup', 'hold', 'flank', 'cover_fire', 'ambush']); expect([0, 1, 2, 3].map((n) => Math.round((placeOf(n, 3) * 180) / Math.PI))).toEqual([0, 90, 180, 270]); });
});
describe('a boss against a group', () => {
  it('measures up to how many there are, whoever comes first', () => {
    const base = enemies.get('fallen_knight').stats.maxHealth!, k = 1 + 3 * PARTY_RULES.boss.health; const { world } = setup(), after = spawnEnemy(world, 'fallen_knight', { z: 8 }); expect(after.stat('maxHealth')).toBeCloseTo(base * k); expect(after.health).toBeCloseTo(base * k);
    const w = new CombatWorld({ arena: flatArena(60), seed: 5 }), p = w.spawn({ team: 'player' }), early = spawnEnemy(w, 'fallen_knight', { z: 8 }), group = new Party(w, p); expect(early.stat('maxHealth')).toBe(base); for (const r of ['guardian', 'duelist', 'marksman']) group.add(r); expect(early.stat('maxHealth')).toBeCloseTo(base * k); expect(spawnEnemy(w, 'bandit', {}).stat('maxHealth')).toBe(enemies.get('bandit').stats.maxHealth);
  });
  it('calls for help only when it is outnumbered', () => {
    for (const team of [[], ['guardian', 'duelist', 'marksman']]) { const { world, player } = setup(team); let called = 0; world.summoner = () => { called++; }; const b = spawnEnemy(world, 'fallen_knight', { z: 5 }); b.awareness.set(player.id, 1); for (const c of world.combatants) c.base.maxHealth = c.health = Math.max(c.health, 9999); b.base.maxHealth = 1000; b.health = 600; run(world, 12); expect(called > 0).toBe(team.length > 0); }
  });
});
