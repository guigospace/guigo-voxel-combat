import { describe, expect, it } from 'vitest';
import { abilities, ABILITIES, abilitiesOf, ABILITY, CombatWorld, createBrain, flatArena, flatDistance, leaderOptions, Party, postures, ROLES, RULES, spawnEncounter, spawnEnemy, type Combatant } from '../src/index.js';
import { run, until } from './helpers.js';

const setup = (seed = 1): { world: CombatWorld; player: Combatant; party: Party } => { const world = new CombatWorld({ arena: flatArena(60), seed }), player = world.spawn({ team: 'player', name: 'you' }); return { world, player, party: new Party(world, player) }; };
/** A foe that stays where it is and endures. */
const target = (world: CombatWorld, x: number, z: number, brain = false): Combatant => { const e = spawnEnemy(world, 'bandit', { x, z }, { yaw: Math.PI, stats: { maxHealth: 400, maxGuard: 200, power: 0.01, moveSpeed: 0.01 } }); if (!brain) e.brain = null; return e; };

describe('threat', () => {
  const duo = (): { world: CombatWorld; near: Combatant; far: Combatant; foe: Combatant } => { const world = new CombatWorld({ arena: flatArena() }), near = world.spawn({ team: 'a', position: { z: 3 } }), far = world.spawn({ team: 'a', position: { x: 2, z: 5 } }), foe = world.spawn({ team: 'b', brain: createBrain('melee', ['bite'], { wander: 0 }) }); for (const c of [near, far]) foe.awareness.set(c.id, 1); run(world, 0.1); return { world, near, far, foe }; };
  it('goes after who hurts it, and not only after the nearest', () => {
    const { world, near, far, foe } = duo(); expect(foe.lock).toBe(near);
    world.damage(foe, 15, far); run(world, 0.1); expect(foe.lock).toBe(far); expect(foe.threat.get(far.id)).toBeGreaterThan(14);
  });
  it('healing also draws attention, and it fades', () => {
    const { world, near, far, foe } = duo(); near.health = 40; world.heal(near, 40, far); expect(foe.threat.get(far.id)).toBeCloseTo(40 * RULES.threatHeal); const before = foe.threat.get(far.id)!; foe.brain = null; run(world, 5); expect(foe.threat.get(far.id)).toBeLessThan(before * 0.8);
  });
  it('the guardian draws more, the assassin less', () => { expect(leaderOptions('guardian').stats!.threat).toBeGreaterThan(1); expect(leaderOptions('assassin').stats!.threat).toBeLessThan(1); });
});

describe('companions', () => {
  it('there are at most three, and each role has five abilities of its own', () => {
    const { party } = setup(); for (const r of ['guardian', 'mage', 'healer']) party.add(r); expect(() => party.add('duelist')).toThrow(/at most 3/);
    expect(ROLES).toHaveLength(6); for (const r of ROLES) { expect(abilitiesOf(r.id)).toHaveLength(5); expect(r.attacks.length).toBeGreaterThan(2); }
  });
  it('follow the leader, and appear beside it when left behind', () => {
    const { world, player, party } = setup(), c = party.add('duelist'); player.intent.z = 1; run(world, 4); player.intent.z = 0; run(world, 2); expect(flatDistance(c.position, player.position)).toBeLessThan(4);
    player.position.x = 50; run(world, 0.2); expect(flatDistance(c.position, player.position)).toBeLessThan(6);
  });
  it('fight without anyone asking, without hurting the group', () => {
    const { world, player, party } = setup(3); for (const r of ['guardian', 'assassin', 'mage']) party.add(r); let own = 0; world.events.on('hit', (h) => { if (h.attacker.party && h.target.party && h.damage > 0) own++; });
    const foes = [target(world, 0, 6, true), target(world, 2, 7, true)]; for (const f of foes) f.awareness.set(player.id, 1); run(world, 12); expect(foes.reduce((s, f) => s + 400 - f.health, 0)).toBeGreaterThan(40); expect(own).toBe(0);
  });
  it('postures say how far they go and whom they fight', () => {
    const chase = (posture: string): boolean => { const { world, player, party } = setup(), c = party.add('duelist', { posture }), foe = target(world, 0, 12, true); foe.awareness.set(player.id, 1); let went = false; for (let i = 0; i < 240; i++) { foe.position.z = 12; foe.position.x = 0; world.step(); went ||= c.lock === foe; } return went; };
    expect(chase('aggressive')).toBe(true); expect(chase('balanced')).toBe(true); expect(chase('defensive')).toBe(false); expect(chase('follow')).toBe(false); expect(postures.list()).toHaveLength(5);
  });
  it('the assassin hurts more from behind', () => {
    const hurt = (yaw: number): number => { const { world, party } = setup(), c = party.add('assassin'); c.brain = null; const foe = target(world, 0, 0); foe.position.x = c.position.x; foe.position.z = c.position.z + 1.2; foe.yaw = yaw; c.yaw = 0; foe.awareness.set(c.id, 1); foe.guard = 200; c.press({ type: 'attack', attack: 'blade_cut' }); run(world, 1.5); return 400 - foe.health; };
    expect(hurt(0)).toBeCloseTo(hurt(Math.PI) * 1.6, 0);
  });
});

describe('falling and getting up', () => {
  it('a companion falls, the others lift it, and the group only loses when nobody stands', () => {
    const { world, player, party } = setup(), a = party.add('duelist'), b = party.add('healer'); let up = 0; world.events.on('revive', () => { up++; });
    world.damage(a, 999, null); expect(a.fallen).toBe(true); expect(a.alive).toBe(false); expect(until(world, () => a.alive, 8)).toBe(true); expect(a.health).toBeCloseTo(a.stat('maxHealth') * RULES.reviveHealth, 0);
    world.damage(player, 999, null); expect(party.defeated).toBe(false); expect(until(world, () => player.alive, 8)).toBe(true); expect(up).toBe(2);
    for (const c of [player, a, b]) world.damage(c, 999, null); expect(party.defeated).toBe(true);
  });
  it('the player lifts with the cover button, and stops by moving', () => {
    const { world, player, party } = setup(), a = party.add('duelist'); world.damage(a, 999, null); player.position.x = a.position.x + 1; player.position.z = a.position.z;
    player.press({ type: 'cover' }); run(world, 1); expect(player.helping?.target).toBe(a); player.intent.x = 1; run(world, 0.1); expect(player.helping).toBeNull(); player.intent.x = 0; run(world, 0.3);
    player.press({ type: 'revive' }); run(world, RULES.reviveTime + 0.2); expect(a.alive).toBe(true);
  });
  it('without a party, dying is still dying', () => { const world = new CombatWorld({ arena: flatArena() }), c = world.spawn({ team: 'a' }); world.damage(c, 999, null); expect(c.fallen).toBe(false); expect(world.revive(c)).toBe(false); });
});

describe('abilities', () => {
  it('only one is active, and changing it does not make it ready', () => {
    const { world, player, party } = setup(); party.setAbility(player, 'duelist_fury'); player.press({ type: 'ability' }); run(world, 0.6); expect(player.effect('fury')).toBeTruthy(); const left = player.cooldowns.get(ABILITY)!; expect(left).toBeGreaterThan(20);
    party.setAbility(player, 'healer_ward'); run(world, 1); player.press({ type: 'ability' }); run(world, 1); expect(player.effect('warded')).toBeFalsy(); player.cooldowns.clear(); player.press({ type: 'ability' }); run(world, 1); expect(player.effect('warded')).toBeTruthy();
  });
  it('needs a target when it has one, and says so', () => { const { world, player, party } = setup(); party.setAbility(player, 'mage_chain'); const why: string[] = []; world.events.on('denied', (e) => why.push(e.reason)); player.press({ type: 'ability' }); run(world, 0.1); expect(why).toEqual(['target']); expect(player.cooldowns.has(ABILITY)).toBe(false); });
  it('does not depend on the weapon', () => { const { world, player, party } = setup(); party.setAbility(player, 'duelist_flash'); const foe = target(world, 0, 5); foe.yaw = 0; foe.awareness.set(player.id, 1); player.press({ type: 'ability' }); run(world, 1); expect(400 - foe.health).toBeCloseTo(26, 0); });
  it('nobody spends the ability of a companion but the player', () => { const { world, player, party } = setup(5), c = party.add('mage'), foe = target(world, 0, 6, true); foe.awareness.set(player.id, 1); run(world, 6); expect(c.cooldowns.has(ABILITY)).toBe(false); expect(party.order(0)).toBe(true); run(world, 2); expect(c.cooldowns.has(ABILITY)).toBe(true); expect(party.order(0)).toBe(false); });
  /** What each one must leave behind. */
  const effect: Record<string, [who: 'foe' | 'self' | 'group', id: string]> = {
    guardian_taunt: ['foe', 'provoked'], guardian_rampart: ['group', 'rampart'], guardian_escort: ['group', 'escorted'], duelist_fury: ['self', 'fury'], assassin_vanish: ['self', 'hidden'], assassin_venom: ['self', 'venomous'], assassin_smoke: ['foe', 'smoked'],
    marksman_mark: ['foe', 'marked'], marksman_net: ['foe', 'netted'], healer_ward: ['group', 'warded'], healer_purify: ['group', 'regrowth'], healer_aura: ['self', 'healing_aura'], mage_frost: ['foe', 'chill'], mage_haste: ['group', 'hastened'],
  };
  for (const a of ABILITIES) it(`${a.id} does what it says`, () => {
    const { world, player, party } = setup(2), c = party.add(a.role, { ability: a.id, posture: 'follow' }), foes = [target(world, 0, 5, true), target(world, 1, 5.6, true), target(world, -1, 5.6, true)]; player.health = 30; expect(abilities.get(a.id)).toBe(a);
    let hurt = 0; const seen = new Set<string>(); world.events.on('hit', (h) => { if (h.attack?.id === a.id) hurt += h.damage; }); world.events.on('effectStart', ({ owner, effect: e }) => seen.add(`${owner.id}:${e.definition.id}`));
    expect(party.order(0)).toBe(true); run(world, 5); expect(c.cooldowns.has(ABILITY)).toBe(true);
    const want = effect[a.id];
    if (want) expect((want[0] === 'foe' ? foes : want[0] === 'self' ? [c] : [player]).some((o) => seen.has(`${o.id}:${want[1]}`))).toBe(true); else if (a.role === 'healer') expect(player.health).toBeGreaterThan(60); else expect(hurt).toBeGreaterThan(10);
  });
  it('the call to life lifts from afar', () => { const { world, player, party } = setup(), h = party.add('healer', { ability: 'healer_recall' }); player.position.x = 12; h.position.x = 0; party.brainOf(h).rescue = null; world.damage(player, 999, null); party.order(0); expect(until(world, () => player.alive, 2)).toBe(true); });
  it('the bodyguard takes the blow, and the shield of light absorbs it', () => {
    const { world, player, party } = setup(), g = party.add('guardian'), foe = target(world, 0, 1.2); foe.base.power = 10; g.brain = null; g.position.x = 8;
    const blow = (): number => { const h = player.health; foe.press({ type: 'attack', attack: 'blade_cut' }); run(world, 2); return h - player.health; }, plain = blow(); expect(plain).toBeGreaterThan(3);
    world.applyEffect(player, 'escorted', g); const before = g.health; expect(blow()).toBeLessThan(plain * 0.5); expect(g.health).toBeLessThan(before); world.removeEffect(player, player.effect('escorted')!);
    world.applyEffect(player, 'warded', g); expect(blow()).toBeCloseTo(0);
  });
});

it('a party beats what one alone does not', () => {
  const fight = (team: string[]): boolean => {
    const world = new CombatWorld({ arena: flatArena(60), seed: 4 }), player = world.spawn({ team: 'player', position: { z: -6 }, brain: createBrain('melee', ['blade_cut', 'blade_backhand', 'heavy_cleave'], { parry: 0.3, dodge: 0.3, wander: 0 }) }), party = new Party(world, player); for (const r of team) party.add(r);
    for (const e of spawnEncounter(world, 'bandit_camp', { z: 4 })) e.awareness.set(player.id, 1); while (world.time < 90 && !party.defeated && world.enemiesOf(player).length) { for (let i = 0; i < team.length; i++) if (!party.companions[i]!.cooldowns.has(ABILITY) && !party.brainOf(party.companions[i]!).order) party.order(i); world.step(); }
    return !party.defeated && world.enemiesOf(player).length === 0;
  };
  expect(fight([])).toBe(false); expect(fight(['guardian', 'duelist', 'healer'])).toBe(true);
});
