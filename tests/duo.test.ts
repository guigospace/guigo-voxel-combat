import { describe, expect, it } from 'vitest';
import { CombatWorld, createMagicSystem, DUO_RULES, duos, flatArena, flatDistance, Party, PartySwitcher, roles, SLOW_RULES, spawnEnemy, type Combatant, type SwitchInput } from '../src/index.js';
import { run, until } from './helpers.js';

const setup = (role: string, ...team: string[]): { world: CombatWorld; player: Combatant; party: Party; phases: string[]; denied: string[] } => {
  const world = new CombatWorld({ arena: flatArena(60), seed: 5 }); world.use(createMagicSystem()); const player = world.spawn({ team: 'player', name: 'you', role }), party = new Party(world, player); for (const r of team) party.add(r);
  const phases: string[] = [], denied: string[] = []; world.events.on('duo', (e) => phases.push(e.phase)); world.events.on('denied', (e) => denied.push(e.reason)); return { world, player, party, phases, denied };
};
const foe = (world: CombatWorld, x: number, z: number, health = 900): Combatant => spawnEnemy(world, 'bandit', { x, z }, { stats: { maxHealth: health, maxGuard: 200, power: 0.01, moveSpeed: 0.01 } });

describe('combined attack', () => {
  it('every role opens and ends, and every pair hurts a lot and finishes in time', () => {
    for (const a of roles.list()) for (const b of roles.list()) {
      expect(duos.has(a.id)).toBe(true); const { world, party, phases } = setup(a.id, b.id), e = foe(world, 0, 7); party.union.value = 1; expect(party.union.strike(), `${a.id}+${b.id}`).toBe(true); const at = world.time;
      expect(until(world, () => phases.includes('end'), 4), `${a.id}+${b.id}`).toBe(true); expect(phases).toEqual(['start', 'finish', 'end']); expect(world.time - at).toBeLessThan(DUO_RULES.longest - 0.5); run(world, 0.6); expect(900 - e.health, `${a.id}+${b.id}`).toBeGreaterThan(55); expect(party.all.some((c) => c.effect('united'))).toBe(false);
    }
  });
  it('fills with good plays, more with the ones of the leader, and never past full', () => {
    const { world, player, party } = setup('duelist', 'guardian'), c = party.companions[0]!, e = foe(world, 0, 30), g = DUO_RULES.gain; let full = 0; world.events.on('union', () => full++);
    world.events.emit('guardBreak', { combatant: e, by: player }); expect(party.union.value).toBeCloseTo(g.guardBreak); world.events.emit('guardBreak', { combatant: e, by: c }); expect(party.union.value).toBeCloseTo(g.guardBreak * (1 + DUO_RULES.share));
    world.events.emit('guardBreak', { combatant: player, by: e }); expect(party.union.value).toBeCloseTo(g.guardBreak * (1 + DUO_RULES.share)); for (let i = 0; i < 9; i++) world.events.emit('guardBreak', { combatant: e, by: player }); expect([party.union.value, full]).toEqual([1, 1]);
  });
  it('says why it cannot, and keeps the bar', () => {
    const { world, player, party, denied } = setup('duelist', 'guardian'); expect(party.union.strike()).toBe(false); party.union.value = 1; expect(party.union.strike()).toBe(false); foe(world, 0, 6); world.damage(party.companions[0]!, 9999, null); expect(party.union.strike()).toBe(false); expect(denied).toEqual(['union', 'target', 'partner']); expect(party.union.value).toBe(1); void player;
  });
  it('nothing hurts or stops the two meanwhile, and nobody changes places', () => {
    const { world, player, party, phases } = setup('duelist', 'guardian'); const e = foe(world, 0, 6); party.union.value = 1; party.union.strike(); const c = party.companions[0]!; expect(party.control(c)).toBe(false); run(world, 0.2);
    world.hit(e, player, { damage: 9999, stun: 'launch', blockable: false }); world.hit(e, c, { damage: 9999, stun: 'launch', blockable: false }); expect([player.health === player.stat('maxHealth'), c.health === c.stat('maxHealth')]).toEqual([true, true]); expect(until(world, () => phases.includes('end'), 4)).toBe(true); expect(phases).toContain('finish'); expect(party.control(c)).toBe(true);
  });
  it('who falls with the first blow leaves the second to the next one', () => { const { world, party, phases } = setup('duelist', 'guardian'); const weak = foe(world, 0, 5, 5), other = foe(world, 5, 8); party.union.value = 1; party.union.strike(); expect(until(world, () => phases.includes('end'), 4)).toBe(true); expect(weak.alive).toBe(false); expect(other.health).toBeLessThan(840); });
  it('someone far away comes', () => { const { world, party, phases } = setup('guardian', 'duelist'); const c = party.companions[0]!; c.position.z = -30; foe(world, 0, 5); party.union.value = 1; party.union.strike(); expect(flatDistance(c.position, party.leader.position)).toBeLessThan(3); expect(until(world, () => phases.includes('finish'), 2)).toBe(true); });
  it('a tap strikes with the nearest, holding chooses who in slow motion, and an empty bar only warns', () => {
    const { world, party, denied } = setup('duelist', 'guardian', 'mage'); foe(world, 0, 7); let on = false; const input: { -readonly [K in keyof SwitchInput]: SwitchInput[K] } = { enabled: true, look: { yaw: 0, pitch: 0 }, holds: (a) => a === 'duo' && on, onPick: null }, s = new PartySwitcher(party, input), go = (t: number): number => { let k = 1; for (let i = 0; i < t * 60; i++) k = s.update(1 / 60); return k; };
    on = true; go(0.5); expect([denied, s.duo.choosing]).toEqual([['union'], false]); on = false; go(0.1); party.union.value = 1; on = true; expect(go(0.5)).toBe(SLOW_RULES.speed); input.look.pitch = -0.2; go(0.02); expect(s.duo.marked).toBe(party.companions[1]); on = false; go(0.05); expect(party.union.running?.partner).toBe(party.companions[1]);
    run(world, 3); party.union.value = 1; on = true; go(0.1); on = false; go(0.05); expect(party.union.running).not.toBeNull();
  });
});
