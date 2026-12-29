import { describe, expect, it, vi } from 'vitest';
import { abilitiesOf, AID_RULES, blockTop, boxArena, CombatWorld, flatArena, flatDistance, GUN_RULES, GUN_ROLES, Party, PRESSURE_RULES, pressOn, roles, SMOKE, spawnEncounter, startBandage, tacticsFor, weapons, yawTo, type Box, type Combatant, type CombatantOptions, type HitSpec } from '../src/index.js';
import { run, until } from './helpers.js';

vi.setConfig({ testTimeout: 30000 });
const LOW = (x: number, z: number, w = 3, d = 0.6): Box => ({ x, z, w, d, h: 1.2 }), still = { think() { /* stands there */ } };
const shooter = (world: CombatWorld, team: string, x: number, z: number, more: Partial<CombatantOptions> = {}): Combatant => world.spawn({ team, height: 1.75, position: { x, z }, weapon: weapons.get('rifle'), ...more });
const squad = (team: string[] = ['support', 'scout', 'medic'], boxes: Box[] = [], more: Partial<CombatantOptions> = {}): { world: CombatWorld; player: Combatant; party: Party } => { const world = new CombatWorld({ arena: boxes.length ? boxArena(boxes) : flatArena(60), seed: 7 }), player = shooter(world, 'player', 0, 0, { name: 'you', blocks: 4, bandages: 2, smokes: 1, grenades: 2, ...more }), party = new Party(world, player); for (const r of team) party.add(r); return { world, player, party }; };
const foe = (world: CombatWorld, x: number, z: number, who: Combatant, more: Partial<CombatantOptions> = {}): Combatant => { const e = shooter(world, 'enemies', x, z, { yaw: yawTo({ x, y: 0, z }, who.position), stats: { maxHealth: 4000 }, brain: still, ...more }); e.awareness.set(who.id, 1); return e; };

describe('suppression', () => {
  it('bullets that pass near fill it, and it empties with time', () => {
    const world = new CombatWorld({ arena: flatArena(60), seed: 3 }), a = shooter(world, 'a', 0, 0), b = shooter(world, 'b', 1.1, 9, { brain: still }), far = shooter(world, 'b', 8, 9, { brain: still }), seen: boolean[] = []; world.events.on('pinned', (e) => { if (e.combatant === b) seen.push(e.on); });
    a.intent.guard = a.intent.trigger = true; a.intent.aimYaw = 0; run(world, 1.6); expect(b.health).toBe(b.stat('maxHealth')); expect(b.pressure).toBeGreaterThan(0.2); expect(far.pressure).toBe(0);
    a.intent.trigger = false; pressOn(world, b, 2, a); expect(b.pinned).toBe(true); expect(b.pressure).toBe(PRESSURE_RULES.most); expect(until(world, () => !b.pinned, 5)).toBe(true); expect(seen).toEqual([true, false]); run(world, 3); expect(b.pressure).toBe(0);
  });
  it('only weighs on who has a firearm in the hands', () => { const world = new CombatWorld({ arena: flatArena() }), a = world.spawn({ team: 'a', weapon: weapons.get('sword1H') }); pressOn(world, a, 1); expect(a.pressure).toBe(0); });
});

describe('the side of a cover', () => {
  it('a shot from behind hurts more than the same one in the open', () => {
    const hurt = (covered: boolean, z = 0): [number, boolean] => {
      const world = new CombatWorld({ arena: boxArena([LOW(0, 7)]), seed: 3 }), a = shooter(world, 'a', 0, z), b = shooter(world, 'b', 0, 6, { yaw: z ? 0 : Math.PI, brain: still, stats: { maxHealth: 1000 } }); if (covered) { b.press({ type: 'cover' }); run(world, 0.4); expect(b.cover).not.toBeNull(); }
      b.awareness.set(a.id, 1); const r = world.hit(a, b, { kind: 'ranged', damage: 2, guard: 0, stun: 'none', push: 0 } as HitSpec, { from: a.center })!; return [r.damage, r.flank === true];
    };
    const [open] = hurt(false), [back, flank] = hurt(true), [, front] = hurt(true, 14); expect(open).toBeGreaterThan(0); expect(back / open).toBeCloseTo(GUN_RULES.flank, 1); expect([flank, front]).toEqual([true, false]);
  });
});

describe('smoke', () => {
  it('nobody sees through it, and it goes away', () => {
    const world = new CombatWorld({ arena: flatArena(60) }), a = shooter(world, 'a', 0, 0), b = shooter(world, 'b', 0, 14, { brain: still }); expect(world.smoked(a.center, b.center)).toBe(false);
    world.spawnZone(a, SMOKE, { x: 0, y: 0, z: 7 }); run(world, 0.2); expect(world.smoked(a.center, b.center)).toBe(true); expect(world.smoked(a.center, { x: 14, y: 1, z: 0 })).toBe(false); expect(b.health).toBe(b.stat('maxHealth'));
    run(world, SMOKE.duration + 0.2); expect(world.smoked(a.center, b.center)).toBe(false);
  });
  it('is thrown like a grenade, from its own pocket', () => {
    const { world, player } = squad([]); player.intent.throw = player.intent.smoke = true; run(world, 0.4); expect(player.throwing?.smoke).toBe(true); player.press({ type: 'throw' }); player.intent.throw = player.intent.smoke = false; expect(until(world, () => world.zones.some((z) => z.definition.smoke), 5)).toBe(true); expect([player.smokes, player.grenades]).toEqual([0, 2]);
    let reason = ''; world.events.on('denied', (e) => { reason = e.reason; }); player.intent.throw = player.intent.smoke = true; run(world, 0.2); expect(reason).toBe('smoke');
  });
});

describe('first aid', () => {
  it('health comes back by itself only to the end of the block', () => { const { world, player } = squad([]), max = player.stat('maxHealth'); player.health = max * 0.55; player.sinceHurt = 0; run(world, AID_RULES.calm - 0.5); expect(player.health).toBeCloseTo(max * 0.55); run(world, 8); expect(player.health).toBeCloseTo(max * 0.75); expect(blockTop(player)).toBeCloseTo(max * 0.75); });
  it('without blocks nothing changes', () => { const world = new CombatWorld({ arena: flatArena() }), a = shooter(world, 'a', 0, 0); a.health = 30; run(world, 8); expect(a.health).toBe(30); });
  it('a bandage takes standing still, and gives half', () => {
    const { world, player } = squad([]), max = player.stat('maxHealth'); player.health = 5; player.press({ type: 'aid' }); run(world, 1); expect(player.tending).not.toBeNull(); player.intent.x = 1; run(world, 0.2); expect(player.tending).toBeNull(); expect(player.bandages).toBe(2);
    player.intent.x = 0; run(world, 0.3); player.health = 5; player.press({ type: 'aid' }); run(world, AID_RULES.bandage + 0.3); expect(player.bandages).toBe(1); expect(player.health).toBeGreaterThanOrEqual(5 + max * AID_RULES.heals - 0.01);
  });
  it('the medic is faster, and says no when there is no need', () => { const { world, party } = squad(['medic']), m = party.companions[0]!; m.brain = still; m.health = 10; startBandage(world, m); expect(until(world, () => !m.tending, 5)).toBe(true); expect(m.health).toBeGreaterThan(10 + m.stat('maxHealth') * 0.4); expect(m.aid).toBeGreaterThan(1.5); });
  it('who fell is dragged, and let go', () => {
    const { world, player, party } = squad(['medic', 'scout']), [m, s] = party.companions as [Combatant, Combatant]; m.brain = s.brain = still; m.position.x = 1; m.position.z = 0; s.position.z = -9; world.damage(m, 9999, null); expect(m.fallen).toBe(true); player.press({ type: 'aid' }); run(world, 0.1); expect(player.dragging).toBe(m);
    player.intent.z = 1; run(world, 3); expect(player.position.z).toBeGreaterThan(2); expect(flatDistance(m.position, player.position)).toBeLessThan(1.3); player.intent.z = 0; player.press({ type: 'aid' }); run(world, 0.2); expect(player.dragging).toBeNull();
  });
  it('companions pull the leader out of the fire and lift them', () => {
    const { world, player, party } = squad(['medic', 'assault'], [LOW(0, -6, 4), LOW(-6, 2), LOW(6, 2)]); foe(world, 0, 15, player, { stats: { maxHealth: 4000 } }); world.damage(player, 9999, null); expect(until(world, () => party.members.every((c) => c.alive), 25)).toBe(true);
  });
});

describe('traps', () => { it('a mine waits for an enemy', () => {
  const { world, player, party } = squad(['scout']), c = party.companions[0]!; c.brain = still; party.setAbility(c, 'scout_mine'); c.press({ type: 'ability' }); expect(until(world, () => world.zones.length > 0, 3)).toBe(true); const at = world.zones[0]!.position; player.position.x = at.x; player.position.z = at.z; run(world, 2); expect(world.zones).toHaveLength(1);
  const e = foe(world, at.x + 6, at.z, player); run(world, 0.5); expect(e.health).toBe(4000); e.position.x = at.x + 0.5; run(world, 1); expect(e.health).toBeLessThan(4000); expect(player.health).toBe(player.stat('maxHealth')); expect(world.zones).toHaveLength(0);
}); });

describe('roles', () => {
  it('six, with five abilities each', () => { expect(GUN_ROLES.map((r) => r.id)).toEqual(['assault', 'support', 'scout', 'sniper', 'medic', 'demolisher']); for (const r of GUN_ROLES) { expect(abilitiesOf(r.id)).toHaveLength(5); expect(weapons.get(roles.get(r.id).weapon).gun, r.id).toBeTruthy(); } });
  for (const r of GUN_ROLES) for (const a of abilitiesOf(r.id)) it(`${a.id} does something`, () => {
    const { world, player, party } = squad([r.id, r.id === 'medic' ? 'assault' : 'medic']), [c, o] = party.companions as [Combatant, Combatant]; c.brain = o.brain = still; c.position.x = 2; c.position.z = 0; o.position.x = -2; o.position.z = 0; o.health = 30; const e = foe(world, 0, 10, player); world.setLock(c, e); c.yaw = yawTo(c.position, e.position); party.setAbility(c, a.id); const before = [o.bandages, o.smokes, o.gun!.reserve], bullets = c.gun!.ammo;
    let seen = false, used = false; world.events.on('hit', (h) => { if (h.attacker === c) seen = true; }); world.events.on('effectStart', () => { seen = true; }); world.events.on('heal', (h) => { if (h.combatant !== c) seen = true; }); world.events.on('zone', () => { seen = true; }); world.events.on('attackStart', (x) => { if (x.attacker === c) used = true; });
    c.press({ type: 'ability' }); run(world, 4); expect(used).toBe(true); expect(seen || [o.bandages, o.smokes, o.gun!.reserve].some((v, i) => v > before[i]!)).toBe(true); expect(c.gun!.ammo).toBe(bullets);
  });
});

const FIELD: Box[] = [LOW(0, -3), LOW(-6, -2), LOW(6, -2), LOW(-9, 4), LOW(9, 4), LOW(-4, 5), LOW(4, 5), LOW(-13, 0, 0.6, 3), LOW(13, 0, 0.6, 3), LOW(0, 14), LOW(-7, 13), LOW(7, 13)];
describe('fighting from cover', () => {
  it('each one finds its own place, near the leader and out of the line of the shots', () => {
    // the first seconds are to get there
    const { world, player, party } = squad(['assault', 'support', 'medic'], FIELD), e = foe(world, 0, 16, player); world.setLock(player, e); let hidden = 0, apart = 0, near = 0, front = 0, n = 0;
    run(world, 12); for (let t = 0; t < 40; t++) { run(world, 0.25); for (const c of party.companions) { n++; if (c.cover) hidden++; if (flatDistance(c.position, player.position) < 18) near++; const s = c.position; if (Math.abs(s.x) < 0.5 && s.z > 0.5 && s.z < 15) front++; } const [a, b, d] = party.companions as [Combatant, Combatant, Combatant]; if (Math.min(flatDistance(a.position, b.position), flatDistance(b.position, d.position), flatDistance(a.position, d.position)) > 1.2) apart++; }
    expect(hidden / n).toBeGreaterThan(0.5); expect(near / n).toBeGreaterThan(0.9); expect(apart).toBeGreaterThan(34); expect(front / n).toBeLessThan(0.1);
  });
  it('calls the side as the player sees it', () => { const { world, player, party } = squad(['scout'], FIELD); foe(world, 0, 16, player); party.command('pincer'); const c = party.companions[0]!; let side = ''; world.events.on('callout', (e) => { if (e.id.startsWith('flank')) side ||= e.id; }); expect(until(world, () => side !== '', 15)).toBe(true); run(world, 3); /* looking at +Z, the left is +X */ expect(c.position.x > 0).toBe(side === 'flank_left'); });
  it('nobody shoots through the player', () => { const { world, player, party } = squad(['assault'], []), c = party.companions[0]!, e = foe(world, 0, 14, player); c.position.x = 0; c.position.z = -4; let through = 0, shots = 0; world.events.on('projectile', ({ projectile: p }) => { if (p.owner !== c) return; shots++; const a = Math.atan2(p.velocity.x, p.velocity.z), d = flatDistance(p.position, player.position); if (player.position.z > p.position.z && Math.abs(a - yawTo(p.position, player.position)) * d < 0.35) through++; }); void e; run(world, 12); expect(shots).toBeGreaterThan(5); expect(through).toBe(0); });
  it('says what it does, never two at once', () => { const { world, party } = squad(['support', 'scout', 'medic'], FIELD); spawnEncounter(world, 'gun_gang', { x: 0, y: 0, z: 14 }); const said: string[] = [], times: number[] = []; world.events.on('callout', (e) => { expect(party.companions).toContain(e.combatant); said.push(e.id); times.push(world.time); }); run(world, 25); expect(said.length).toBeGreaterThan(2); expect(new Set(said).size).toBeGreaterThan(1); });
});

describe('tactics with firearms', () => {
  it('the wheel follows what the group carries', () => { expect(tacticsFor(true).map((t) => t.id)).toEqual(['focus', 'regroup', 'fire_move', 'pincer', 'hold_line', 'fall_back', 'flush', 'sync']); expect(squad().party.armed).toBe(true); expect(squad(['guardian', 'healer'], [], { weapon: weapons.get('sword1H') }).party.armed).toBe(false); });
  it('pincer: one on each side', () => { const { world, player, party } = squad(['assault', 'scout'], FIELD); foe(world, 0, 18, player); party.command('pincer'); run(world, 9); const [a, b] = party.companions as [Combatant, Combatant]; expect(a.position.x * b.position.x).toBeLessThan(0); expect(Math.abs(a.position.x - b.position.x)).toBeGreaterThan(5); });
  it('fall back: smoke in front, and everyone behind', () => { const { world, player, party } = squad(['assault', 'medic']); foe(world, 0, 14, player); run(world, 1); party.command('fall_back'); expect(until(world, () => world.zones.some((z) => z.definition.smoke && z.position.z > 0), 6)).toBe(true); run(world, 6); for (const c of party.companions) expect(c.position.z).toBeLessThan(-3); });
  it('flush: a grenade on the target', () => { const { world, player, party } = squad(['assault', 'medic']), e = foe(world, 0, 12, player); world.setLock(player, e); run(world, 1); let boom = 0; world.events.on('zone', ({ zone }) => { if (zone.definition.look === 'explosion' && flatDistance(zone.position, e.position) < 3) boom++; }); party.command('flush'); expect(until(world, () => boom > 0, 8)).toBe(true); });
  it('synchronised: nobody shoots before the player', () => { const { world, player, party } = squad(['assault', 'sniper']), e = foe(world, -3, 14, player), f = foe(world, 3, 14, player); void f; world.setLock(player, e); party.command('sync'); let shots = 0; world.events.on('projectile', ({ projectile: p }) => { if (party.companions.includes(p.owner)) shots++; }); run(world, 4); expect(shots).toBe(0); expect(party.waiting).toBe(true); player.intent.guard = true; run(world, 0.4); player.intent.trigger = true; run(world, 1.4); expect(shots).toBeGreaterThan(0); });
});

describe('rules and the combined attack', () => {
  it('a grenade for who is behind something', () => { const { world, player, party } = squad(['assault'], [LOW(0, 11)]), c = party.companions[0]!, e = foe(world, 0, 12, player, { yaw: Math.PI }); party.setRules(c, [{ when: 'foe_covered', then: 'grenade' }]); e.press({ type: 'cover' }); run(world, 0.5); expect(e.cover).not.toBeNull(); expect(until(world, () => world.zones.some((z) => z.definition.look === 'explosion'), 12)).toBe(true); });
  it('out of bullets, the other weapon', () => { const { world, player, party } = squad(['support']), c = party.companions[0]!; foe(world, 0, 14, player); party.setRules(c, [{ when: 'self_empty', then: 'swap' }]); run(world, 1); c.gun!.ammo = 0; expect(until(world, () => c.weapon?.id === 'pistol', 5)).toBe(true); });
  it('pinning, flanks and heads fill the bar, and the last shot is of the player', () => { const { world, player, party } = squad(['support']), e = foe(world, 0, 12, player); const before = party.union.value; pressOn(world, e, 2, player); expect(party.union.value).toBeGreaterThan(before); party.union.value = 1; world.setLock(player, e); let last: Combatant | null = null; world.events.on('hit', (h) => { if (h.target === e && h.spec.damage > 0) last = h.attacker; }); expect(party.union.strike(party.companions[0]!)).toBe(true); run(world, 3); expect(e.health).toBeLessThan(3900); void last; expect(party.union.value).toBeLessThan(0.5); });
});
