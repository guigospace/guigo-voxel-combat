import { describe, expect, it } from 'vitest';
import { CombatWorld, flatArena, flatDistance, Party, PARTY_RULES, PartySwitcher, SLOW_RULES, SlowMotion, spawnEnemy, spawnMount, weapons, type Combatant, type CombatantOptions, type SwitchInput } from '../src/index.js';
import { run, until } from './helpers.js';

const setup = (o: Partial<CombatantOptions> = {}, team = ['guardian', 'assassin', 'healer']): { world: CombatWorld; player: Combatant; party: Party } => { const world = new CombatWorld({ arena: flatArena(60), seed: 3 }), player = world.spawn({ team: 'player', name: 'you', ...o }), party = new Party(world, player); for (const r of team) party.add(r); return { world, player, party }; };
const foe = (world: CombatWorld, z: number, who: Combatant): Combatant => { const e = spawnEnemy(world, 'bandit', { z }, { stats: { maxHealth: 900, maxGuard: 300, power: 0.01, moveSpeed: 0.01 } }); e.awareness.set(who.id, 1); return e; };

describe('passing to another character', () => {
  it('one gets the player and the other a brain, each with its strength', () => {
    const { world, player, party } = setup({}), [a] = party.companions, power = player.base.power, less = a!.base.power, events: string[] = []; world.events.on('control', (e) => events.push(`${e.from.name}>${e.combatant.name}`));
    expect(party.control(a!)).toBe(true); expect(party.leader).toBe(a); expect(a!.brain).toBeNull(); expect(player.brain).not.toBeNull(); expect(a!.base.power).toBeCloseTo(less / PARTY_RULES.handicap); expect(player.base.power).toBeCloseTo(power * PARTY_RULES.handicap);
    // it stays in the same place of the group, so the buttons of the others do not change
    expect(party.companions[0]).toBe(player); expect(party.members[0]).toBe(player); expect(party.control(a!)).toBe(false);
    party.control(player); expect(player.base.power).toBeCloseTo(power); expect(a!.base.power).toBeCloseTo(less); expect(events).toEqual(['you>Bruna', 'Bruna>you']);
  });
  it('the one left behind follows, and lets go of what the player was holding', () => {
    const { world, player, party } = setup(); player.intent.guard = player.intent.prone = player.intent.charge = true; party.control(party.companions[0]!); expect(player.intent.prone || player.intent.charge).toBe(false);
    party.leader.intent.z = 1; run(world, 4); party.leader.intent.z = 0; run(world, 2); expect(flatDistance(player.position, party.leader.position)).toBeLessThan(4.5);
  });
  for (const id of ['sword1H', 'spear', 'axe2H', 'bow', 'crossbow', 'staff', 'pistol', 'rifle', 'shotgun', 'sniper', 'minigun', 'rocketLauncher']) it(`fights alone with ${id}`, () => {
    const { world, player, party } = setup({ weapon: weapons.get(id) }, ['healer']); party.control(party.companions[0]!); const e = foe(world, 7, party.leader); let hurt = 0; world.events.on('hit', (h) => { if (h.attacker === player) hurt += h.damage + h.guardDamage; }); party.leader.position.z = -3;
    until(world, () => hurt > 5, 20); expect(hurt).toBeGreaterThan(5); expect(e.alive).toBe(true);
  });
  it('keeps the firearm the player was using, and gets off the horse', () => {
    const { world, player, party } = setup({ loadout: [{ weapon: weapons.get('rifle') }, { weapon: weapons.get('sword1H') }] }, ['healer']); spawnMount(world, 'horse', { x: 1 }, { owner: player }); player.press({ type: 'mount' }); expect(until(world, () => player.mount !== null, 3)).toBe(true); run(world, 1);
    party.control(party.companions[0]!); expect(until(world, () => player.mount === null, 5)).toBe(true); run(world, 2); expect(player.weapon?.id).toBe('rifle');
  });
  it('when who is played falls, the player passes to the next one, and only loses with all of them', () => {
    const { world, player, party } = setup(); world.damage(player, 999, null); expect(party.leader).toBe(player); run(world, PARTY_RULES.passDelay + 0.1); expect(party.leader).toBe(party.members[1]); expect(party.leader.brain).toBeNull();
    expect(until(world, () => player.alive, 10)).toBe(true); expect(player.brain).not.toBeNull(); expect(party.leader).toBe(party.members[1]);
    for (const c of party.members) world.damage(c, 999, null); run(world, 3); expect(party.defeated).toBe(true); expect(party.leader).toBe(party.members[1]);
  });
  it('does not pass to who is on the ground', () => { const { world, party } = setup(), a = party.companions[0]!; world.damage(a, 999, null); expect(party.control(a)).toBe(false); expect(party.next()).toBe(party.members[2]); });
});

describe('slow motion', () => {
  it('lasts as long as its bar, and comes back when nobody holds it', () => {
    const s = new SlowMotion(); let t = 0; const go = (seconds: number, on: boolean): void => { for (let i = 0; i < seconds * 60; i++) { s.update(1 / 60, on); t++; } };
    go(1, true); expect(s.scale).toBe(SLOW_RULES.speed); go(SLOW_RULES.seconds, true); expect(s.scale).toBe(1); expect(s.left).toBe(0); go(1, true); expect(s.active).toBe(false); go(2, false); expect(s.left).toBeCloseTo(2 * SLOW_RULES.recharge, 1); go(0.5, true); expect(s.active).toBe(true); expect(t).toBeGreaterThan(0);
  });
});

describe('choosing', () => {
  const pad = (): { input: { -readonly [K in keyof SwitchInput]: SwitchInput[K] }; press: (on: boolean) => void } => { let on = false; return { input: { enabled: true, look: { yaw: 0, pitch: 0 }, holds: () => on, onPick: null }, press: (v) => { on = v; } }; };
  const make = (): ReturnType<typeof setup> & ReturnType<typeof pad> & { s: PartySwitcher; go: (seconds: number) => number } => { const p = setup(), i = pad(), s = new PartySwitcher(p.party, i.input); return { ...p, ...i, s, go: (seconds) => { let k = 1; for (let n = 0; n < seconds * 60; n++) k = s.update(1 / 60); return k; } }; };
  it('a tap goes to the next, with a moment of slow motion', () => { const { party, press, go } = make(); press(true); go(0.1); press(false); expect(go(0.2)).toBeLessThan(0.5); expect(party.leader).toBe(party.members[1]); expect(go(1)).toBe(1); });
  it('holding chooses with a movement, that does not turn the camera', () => {
    const { party, input, press, s, go } = make(); press(true); expect(go(0.5)).toBe(SLOW_RULES.speed); expect(s.choosing).toBe(true); input.look.yaw = 0.1; go(1 / 60); expect(input.look.yaw).toBe(0); expect(s.marked).toBe(party.members[3]); input.look.yaw = -0.3; go(1 / 60); expect(s.marked).toBe(party.members[1]);
    press(false); go(1 / 60); expect(party.leader).toBe(party.members[1]); expect(s.choosing).toBe(false); expect(input.onPick).toBeNull();
  });
  it('the numbers choose too, and letting go without choosing changes nothing', () => {
    const { party, input, press, go } = make(); press(true); go(0.5); press(false); go(0.1); expect(party.leader).toBe(party.members[0]); press(true); go(0.3); input.onPick!(2); go(0.1); expect(party.leader).toBe(party.members[2]); press(false); go(0.1); expect(party.leader).toBe(party.members[2]);
  });
  it('a pause cancels it', () => { const { party, input, press, s, go } = make(); press(true); go(0.3); input.look.pitch = -0.2; go(1 / 60); input.enabled = false; go(0.1); expect(s.choosing).toBe(false); expect(party.leader).toBe(party.members[0]); });
});
