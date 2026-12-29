import { describe, expect, it } from 'vitest';
import { abilities, abilitiesOf, CombatWorld, createMagicSystem, DUO_RULES, duos, enemies, flatArena, flatDistance, leaderOptions, paceOf, Party, seated, spawnEnemy, spawnMount, weapons, type Combatant, type CombatantOptions } from '../src/index.js';
import { run, until } from './helpers.js';

const make = (seed = 3): CombatWorld => { const w = new CombatWorld({ arena: flatArena(200), seed }); w.use(createMagicSystem()); return w; };
function rider(world: CombatWorld, team: string, x: number, z: number, yaw = 0, more: Partial<CombatantOptions> = {}): { c: Combatant; h: Combatant } {
  const c = world.spawn({ team, position: { x, z }, yaw, height: 1.72, weapon: weapons.get('sword1H'), stats: { maxHealth: 300 }, ...more }), h = spawnMount(world, 'horse', { x: x + 1.2, z }, { owner: c, yaw });
  c.press({ type: 'mount' }); until(world, () => c.mount !== null && c.mountTime <= 0, 2); h.position.x = x; h.position.z = z; h.yaw = c.yaw = yaw; run(world, 0.05); return { c, h };
}

describe('magic and mounts', () => {
  it('what slows the rider slows both, and what hastens it too', () => {
    const speed = (effect: string | null): number => { const w = make(), { c, h } = rider(w, 'player', 0, 0), foe = w.spawn({ team: 'x', position: { x: 60 } }); c.intent.z = 1; if (effect) w.applyEffect(c, effect, foe, 9); run(w, 3); return h.ride!.speed; };
    expect(speed('chill')).toBeLessThan(speed(null) * 0.8); expect(speed('hastened')).toBeGreaterThan(speed(null) * 1.05); expect(speed('torpor')).toBeLessThan(0.1);
  });
  it('Peso keeps the mount on the ground', () => { const w = make(), { c, h } = rider(w, 'player', 0, 0); w.applyEffect(c, 'heavy', null); c.press({ type: 'jump' }); run(w, 0.1); expect(h.grounded).toBe(true); });
  it('the hook pulls who rides out of the saddle', () => { const w = make(), p = w.spawn({ team: 'player', spells: ['bond'] }), { c } = rider(w, 'x', 0, 8, Math.PI); w.setLock(p, c); w.applyEffect(p, 'hook', p); run(w, 1); expect(c.mount).toBeNull(); expect(flatDistance(c.position, p.position)).toBeLessThan(3.5); });
  it('the thread never ties a rider to its own mount', () => { const w = make(), p = w.spawn({ team: 'player' }), { c, h } = rider(w, 'x', 0, 8), b = w.spawn({ team: 'x', position: { x: 3, z: 8 } }); w.applyEffect(c, 'bound', p); run(w, 0.2); expect(h.effect('bound')).toBeUndefined(); expect(b.effect('bound')).toBeDefined(); });
  it('panic throws the rider, so nobody fights its own horse', () => { const w = make(), p = w.spawn({ team: 'player', position: { x: 30 } }), { c, h } = rider(w, 'x', 0, 0); w.applyEffect(c, 'panic', p); run(w, 1); expect(c.mount).toBeNull(); expect(h.alive).toBe(true); });
  it('a pull moves the mount, less than somebody on foot', () => {
    const w = make(), { c } = rider(w, 'x', 5, 0), foot = w.spawn({ team: 'x', position: { x: -5 } }), at = w.spawn({ team: 'player', weapon: weapons.get('staff') }); w.setLock(at, null);
    w.startAttack(at, { ...abilities.get('mage_vortex').attack, steps: [{ do: 'gather', time: 0, radius: 9, seconds: 0.6, place: 'self' } as never] }); run(w, 1.6); expect(flatDistance(foot.position, at.position)).toBeLessThan(2); expect(c.mount).not.toBeNull(); expect(flatDistance(c.position, at.position)).toBeLessThan(4.7); expect(flatDistance(c.position, at.position)).toBeGreaterThan(2);
  });
});

describe('dodging in the saddle', () => {
  it('takes both out of a blow and hops aside', () => {
    const w = make(), { c, h } = rider(w, 'player', 0, 0), e = w.spawn({ team: 'x', position: { z: 2 }, yaw: Math.PI }); let perfect = false; w.events.on('dodge', (d) => { if (d.perfect) perfect = true; }); c.intent.x = 1; c.press({ type: 'dodge' }); run(w, 0.05); expect(c.state).toBe('dodge'); const health = [c.health, h.health];
    expect(w.hit(e, c, { damage: 3 })).toBeNull(); expect(w.hit(e, h, { damage: 3 })).toBeNull(); expect(perfect).toBe(true); c.intent.x = 0; run(w, 0.5); expect([c.health, h.health]).toEqual(health); expect(h.position.x).toBeGreaterThan(1.2); expect(c.state).toBe('free'); expect(c.mount).toBe(h); expect(w.hit(e, c, { damage: 1 })).not.toBeNull();
  });
  it('keeps the gallop going, and costs breath to both', () => { const w = make(), { c, h } = rider(w, 'player', 0, 0); c.intent.z = 1; c.intent.sprint = true; run(w, 3); const pace = paceOf(h), a = c.stamina, b = h.stamina; c.intent.x = -0.7; c.press({ type: 'dodge' }); run(w, 0.1); expect(c.stamina).toBeLessThan(a - 15); expect(h.stamina).toBeLessThan(b - 5); c.intent.x = 0; run(w, 0.4); expect(paceOf(h)).toBeGreaterThan(pace * 0.85); expect(h.position.x).toBeLessThan(-1); });
  it('enemies on horseback do it sometimes', () => {
    let n = 0; for (let seed = 1; seed <= 6; seed++) { const w = make(seed), p = w.spawn({ team: 'player', weapon: weapons.get('sword1H'), stats: { maxHealth: 9000, power: 0.1 } }), e = spawnEnemy(w, 'rider', { z: 12 }, { yaw: Math.PI, stats: { ...enemies.get('rider').stats, maxHealth: 9000 } }); e.awareness.set(p.id, 1); w.events.on('dodge', (d) => { if (d.combatant === e && !d.perfect && e.mount) n++; }); for (let i = 0; i < 40 * 60; i++) { if (flatDistance(p.position, e.position) < 4 && !p.attack) { w.setLock(p, e); p.press({ type: 'light' }); } w.step(); } } expect(n).toBeGreaterThan(0);
  });
});

describe('abilities on horseback', () => {
  it.each(abilities.list().map((a) => a.id))('%s works from the saddle, or with a leap off it', (id) => {
    const a = abilities.get(id), w = make(), gun = leaderOptions(a.role).weapon?.gun, { c } = rider(w, 'player', 0, 0, 0, { ...leaderOptions(a.role), ability: a, stats: { maxHealth: 300, maxStamina: 200 } }), e = spawnEnemy(w, 'dummy', { z: a.near ? Math.min(2.2, a.near) : Math.min(a.range * 0.6, 7) || 3 }, { yaw: Math.PI }), before = e.health; void gun;
    let hit = 0, effect = 0; w.events.on('hit', (h) => { if (h.target === e) hit++; }); w.events.on('effectStart', () => { effect++; }); w.events.on('zoneEnd', () => { effect++; }); w.events.on('heal', () => { effect++; }); w.events.on('ammo', () => { effect++; });
    w.setLock(c, e); c.health = 100; c.press({ type: 'ability' }); run(w, 0.1); expect(c.attack?.definition.id).toBe(a.attack.id); expect(c.mount !== null).toBe(seated(a.attack)); run(w, 4.5);
    if (a.attack.steps.some((s) => ['strike', 'projectile', 'execute', 'chain'].includes(s.do))) expect(hit).toBeGreaterThan(0); else expect(effect + w.zones.length + (a.attack.steps.some((s) => (s.do as string) === 'supply') ? c.grenades + c.smokes : 0)).toBeGreaterThan(0); expect(before).toBeGreaterThan(0); expect(c.alive).toBe(true);
  });
  it('a leap off the saddle does not send the group down, unless the leader stays on foot', () => {
    const w = make(), { c } = rider(w, 'player', 0, 0, 0, leaderOptions('duelist')), party = new Party(w, c), g = party.add('guardian', { mount: 'horse' }); c.ability = abilitiesOf('duelist').find((a) => a.id === 'duelist_flash')!; const e = spawnEnemy(w, 'dummy', { z: 6 }, { yaw: Math.PI }); expect(until(w, () => g.mount !== null, 6)).toBe(true);
    w.setLock(c, e); c.press({ type: 'ability' }); run(w, 1); expect(c.mount).toBeNull(); expect(party.riding).toBe(true); run(w, 6); expect(party.riding).toBe(false);
  });
});

describe('the combined attack on horseback', () => {
  it.each(duos.list().map((d) => d.id))('ends with the finisher of %s', (id) => {
    const role = id, w = make(), options = leaderOptions(role), { c } = rider(w, 'player', 0, 0, 0, options), party = new Party(w, c), mate = party.add(options.weapon?.gun ? 'support' : 'guardian', { mount: 'horse' }), e = spawnEnemy(w, 'dummy', { z: 7 }, { yaw: Math.PI }); expect(until(w, () => mate.mount !== null, 6)).toBe(true);
    let finish = false, hits = 0; w.events.on('duo', (d) => { if (d.phase === 'finish') finish = true; }); w.events.on('hit', (h) => { if (h.target === e && h.attacker === c) hits++; }); w.setLock(c, e); party.union.value = 1; expect(party.union.strike(mate)).toBe(true); run(w, DUO_RULES.longest + 1.5); expect(finish).toBe(true); expect(hits).toBeGreaterThan(0); expect(party.union.running).toBeNull(); expect(c.alive && mate.alive).toBe(true);
  });
});
