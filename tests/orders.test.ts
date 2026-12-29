import { describe, expect, it, vi } from 'vitest';
import { boxArena, CombatWorld, CommandView, flatArena, flatDistance, Party, VIEW_COMMANDS, weapons, yawTo, type Box, type Combatant, type CombatantOptions } from '../src/index.js';
import { run, until } from './helpers.js';

vi.setConfig({ testTimeout: 30000 });
const still = { think() { /* stands there */ } }, at = (x: number, z: number) => ({ x, y: 0, z });
const group = (team: string[], boxes: Box[] = [], more: Partial<CombatantOptions> = {}) => { const world = new CombatWorld({ arena: boxes.length ? boxArena(boxes) : flatArena(80), seed: 5 }), player = world.spawn({ team: 'player', name: 'Cora', height: 1.72, weapon: weapons.get('sword1H'), ...more }), party = new Party(world, player); for (const r of team) party.add(r); return { world, player, party, all: party.companions as [Combatant, Combatant, Combatant] }; };
const foe = (world: CombatWorld, x: number, z: number, more: Partial<CombatantOptions> = {}): Combatant => world.spawn({ team: 'enemies', name: 'Alvo', height: 1.75, position: at(x, z), yaw: yawTo(at(x, z), at(0, 0)), stats: { maxHealth: 4000 }, brain: still, ...more });
const orderOf = (party: Party, c: Combatant): string | undefined => party.brainOf(c).orders.current?.definition.id;

describe('orders to one companion', () => {
  it('goes to a place, and stays there when the leader leaves', () => {
    const { world, player, party, all: [a, b] } = group(['guardian', 'duelist']); run(world, 0.3); expect(party.assign('move', { who: [a], at: at(12, 6) }).who).toEqual([a]);
    expect(until(world, () => flatDistance(a.position, at(12, 6)) < 0.7, 8)).toBe(true); player.position.x = -14; run(world, 6); expect(flatDistance(a.position, at(12, 6))).toBeLessThan(1); expect(flatDistance(b.position, player.position)).toBeLessThan(5);
    party.recall([a]); expect(until(world, () => flatDistance(a.position, player.position) < 5, 12)).toBe(true);
  });
  it('goes round a wall', () => { const { world, party, all: [a] } = group(['guardian'], [{ x: 0, z: 6, w: 14, d: 1, h: 3 }]); party.assign('move', { at: at(0, 11) }); expect(until(world, () => flatDistance(a.position, at(0, 11)) < 0.8, 14)).toBe(true); });
  it('moving does not stop to fight, advancing does', () => {
    const how = (id: string): boolean => { const { world, party, all: [a] } = group(['duelist']), e = foe(world, 3, 7); e.awareness.set(a.id, 1); e.lock = a; run(world, 0.1); party.assign(id, { at: at(0, 16) }); let fought = false; until(world, () => { fought ||= a.attack !== null; return flatDistance(a.position, at(0, 16)) < 0.8; }, 6); return fought; };
    expect(how('move')).toBe(false); expect(how('advance')).toBe(true);
  });
  it('attacks who it is told, whatever the others do, until it falls', () => {
    const { world, party, all: [a, b] } = group(['duelist', 'guardian']), near = foe(world, 1, 5), far = foe(world, -4, 11, { stats: { maxHealth: 40 } }); for (const e of [near, far]) { e.awareness.set(a.id, 1); e.lock = party.leader; }
    party.command('focus', { target: near }); expect(party.tactic?.target).toBe(near); party.assign('attack', { who: [a], target: far }); run(world, 0.5); expect(a.lock).toBe(far); expect(b.lock).toBe(near);
    expect(until(world, () => !far.alive, 30)).toBe(true); run(world, 1.5); expect(orderOf(party, a)).toBeUndefined(); expect(a.lock).toBe(near);
  });
  it('waits without attacking, answers, or attacks at will', () => {
    const { world, party, all: [a] } = group(['duelist']), e = foe(world, 0, 5); e.awareness.set(a.id, 1); e.lock = a; party.stay(); party.setFire([a], 'hold'); let fought = false; const see = (): boolean => (fought ||= a.attack !== null);
    until(world, () => { see(); return false; }, 4); expect(fought).toBe(false); expect(a.lock).toBeNull(); party.setFire([a], 'return'); until(world, () => { see(); return false; }, 3); expect(fought).toBe(false);
    world.damage(a, 1, e); expect(until(world, see, 4)).toBe(true); party.assign('attack', { target: e }); party.setFire([a], 'hold'); fought = false; expect(until(world, see, 5)).toBe(true);
  });
  it('one thing after the other', () => {
    const { world, party, all: [a] } = group(['duelist']), seen: string[] = []; world.events.on('order', (o) => { if (o.phase === 'done') seen.push(o.order!); }); const e = foe(world, 8, 8, { stats: { maxHealth: 30 } });
    party.assign('move', { at: at(6, 0) }); party.assign('attack', { target: e, queue: true }); party.assign('move', { at: at(0, 9), queue: true }); expect(until(world, () => seen.length === 3, 40)).toBe(true); expect(seen).toEqual(['move', 'attack', 'move']); run(world, 2); expect(flatDistance(a.position, at(0, 9))).toBeLessThan(1.2);
  });
  it('waits for the sign, each one its own', () => {
    const { world, party, all: [a, b] } = group(['duelist', 'guardian']); run(world, 0.2); party.stay(); party.assign('move', { who: [a], at: at(8, 0), signal: true }); party.assign('move', { who: [b], at: at(-8, 0), signal: true }); expect(party.poised).toBe(true); const from = { ...a.position };
    run(world, 2); expect(flatDistance(a.position, from)).toBeLessThan(1); expect(party.go()).toBe(true); expect(party.poised).toBe(false); run(world, 5); expect(a.position.x).toBeGreaterThan(7); expect(b.position.x).toBeLessThan(-7); expect(party.go()).toBe(false);
  });
  it('a tactic of the group, or another character, takes the place of the orders', () => {
    const { world, party, all: [a] } = group(['duelist', 'guardian']); party.assign('move', { at: at(9, 0) }); party.command('regroup'); expect(party.brainOf(a).orders.any).toBe(false);
    party.assign('move', { at: at(9, 0) }); party.control(a); expect(party.brainOf(a).orders.any).toBe(false); expect(world.combatants).toHaveLength(3);
  });
});

describe('orders to several', () => {
  it('they stand side by side, not on each other', () => { const { world, party, all } = group(['guardian', 'duelist', 'healer']); party.assign('move', { at: at(0, 14) }); run(world, 9); for (const a of all) for (const b of all) if (a !== b) expect(flatDistance(a.position, b.position)).toBeGreaterThan(0.9); expect(all.every((c) => flatDistance(c.position, at(0, 14)) < 3)).toBe(true); });
  it('only one goes to lift, and one bandages', () => {
    const { world, player, party, all: [a, b] } = group(['support', 'medic', 'scout'], [], { weapon: weapons.get('rifle'), blocks: 4, bandages: 2 }); world.damage(a, 9999, null); expect(a.fallen).toBe(true); const r = party.assign('lift', { target: a }); expect(r.who).toHaveLength(1); expect(until(world, () => a.alive, 12)).toBe(true);
    player.health = 20; const h = party.assign('heal', { who: [b], target: player }); expect(h.who).toEqual([b]); expect(until(world, () => player.health > 50, 12)).toBe(true); expect(party.assign('lift', { target: a }).reason).toBe('target');
  });
  it('flank by the two sides, and hit harder from behind', () => { const { world, party, all: [a, b] } = group(['duelist', 'duelist']), e = foe(world, 0, 9); party.assign('flank', { target: e }); const s = [a, b].map((c) => party.brainOf(c).orders.current!.side); expect(s.sort()).toEqual([-1, 1]); run(world, 0.1); expect(party.brainOf(a).tactic?.definition.flank).toBe(true); expect(party.tactic).toBeNull(); });
});

describe('orders with firearms', () => {
  const gun = { weapon: weapons.get('rifle'), blocks: 4, bandages: 2, smokes: 1 };
  it('hides behind what is beside the place, and keeps it', () => {
    const { world, party, all: [a] } = group(['support'], [{ x: 0, z: 10, w: 4, d: 0.6, h: 1.2 }], gun); party.assign('move', { at: at(0, 9.1) }); expect(party.brainOf(a).orders.current?.at?.cover).not.toBeNull(); expect(until(world, () => a.cover !== null, 12)).toBe(true); run(world, 2); expect(a.cover).not.toBeNull();
    const e = foe(world, 0, 24, { weapon: weapons.get('rifle') }); e.awareness.set(a.id, 1); e.lock = a; const from = { ...a.position }; let hit = false; world.events.on('hit', (h) => { if (h.attacker === a) hit = true; }); expect(until(world, () => hit, 15)).toBe(true); expect(flatDistance(a.position, from)).toBeLessThan(4);
  });
  it('throws a grenade and smoke where told, without leaving its place', () => {
    const { world, party, all: [a] } = group(['assault'], [], gun); a.grenades = Math.max(1, a.grenades); a.smokes = 1; run(world, 0.2); party.stay(); const post = { ...a.position }, zones: { x: number; z: number; smoke: boolean }[] = []; world.events.on('zone', ({ zone: z }) => zones.push({ x: z.position.x, z: z.position.z, smoke: Boolean(z.definition.smoke) }));
    expect(party.assign('smoke', { at: at(0, 11) }).reason).toBeNull(); expect(until(world, () => zones.some((z) => z.smoke), 8)).toBe(true); expect(flatDistance(zones.find((z) => z.smoke)! as never, at(0, 11))).toBeLessThan(3);
    party.assign('grenade', { at: at(6, 10) }); expect(until(world, () => zones.some((z) => !z.smoke), 8)).toBe(true); run(world, 1); expect(flatDistance(a.position, post)).toBeLessThan(1.5); expect(party.brainOf(a).orders.post).not.toBeNull(); a.smokes = 0; expect(party.assign('smoke', { at: at(0, 11) }).reason).toBe('smoke');
  });
  it('uses its ability on whom it is told, and swaps weapons', () => {
    const { world, party, all: [a] } = group(['assault'], [], gun), e = foe(world, 0, 12); expect(party.assign('ability', { target: e }).reason).toBeNull(); expect(until(world, () => Boolean(a.attack?.ability), 14)).toBe(true); expect(party.assign('ability', { target: e }).reason).toBe('cooldown');
    const w = a.weapon; party.assign('swap'); expect(until(world, () => a.weapon !== w, 5)).toBe(true); world.remove(e); run(world, 6); expect(a.weapon).not.toBe(w);
  });
  it('takes cover from who sees it', () => { const { world, party, all: [a] } = group(['support'], [{ x: 4, z: 3, w: 3, d: 0.6, h: 1.2 }], gun), e = foe(world, 0, 22, { weapon: weapons.get('rifle') }); e.lock = a; party.assign('cover'); expect(until(world, () => a.cover !== null, 10)).toBe(true); });
});

describe('the view from above', () => {
  it('time almost stops while it is open, and comes back', () => { const { party } = group(['guardian']), v = new CommandView(party); expect(v.update(0.1)).toBe(1); expect(v.show()).toBe(true); for (let i = 0; i < 60; i++) v.update(1 / 60); expect(v.scale).toBeCloseTo(0.05); v.hide(); for (let i = 0; i < 60; i++) v.update(1 / 60); expect(v.scale).toBe(1); expect(new CommandView(new Party(new CombatWorld({ arena: flatArena() }), party.leader)).show()).toBe(false); });
  it('the plain click does what is expected of what is under it', () => {
    const { world, player, party, all: [a, b] } = group(['guardian', 'duelist']), e = foe(world, 0, 9), v = new CommandView(party); v.show(0); v.update(1 / 60); v.select(a); v.aim(e.position, e); expect(v.obvious).toBe('attack'); expect(v.smart()).toBe(true); expect(orderOf(party, a)).toBe('attack'); expect(orderOf(party, b)).toBeUndefined();
    v.aim(at(7, 2)); v.smart(); expect(orderOf(party, a)).toBe('move'); v.aim(player.position, player); expect(v.obvious).toBe('guard'); world.damage(b, 9999, null); v.aim(b.position, b); expect(v.obvious).toBe('lift');
    v.select(null); v.aim(at(3, 3)); v.smart(); expect(orderOf(party, a)).toBe('move'); v.recall(); expect(party.brainOf(a).orders.any).toBe(false);
  });
  it('only shows foes that the group sees', () => { const { world, party } = group(['guardian'], [{ x: 0, z: 6, w: 20, d: 1, h: 4 }]), hidden = foe(world, 0, 12), seen = foe(world, 0, -9), v = new CommandView(party); v.show(0); v.update(1 / 60); expect(v.foes).toEqual([seen]); v.aim(hidden.position, hidden); expect(v.foe).toBeNull(); });
  it('jumps from foe to foe and catches who is near the cursor', () => {
    const { world, party } = group(['guardian']), [l, m, r] = [foe(world, 6, 9), foe(world, 0, 5), foe(world, -6, 9)], v = new CommandView(party); v.show(0); v.update(1 / 60); v.nextFoe(1); expect(v.foe).toBe(m); v.nextFoe(1); expect(v.foe).toBe(r); v.nextFoe(1); expect(v.foe).toBe(l); v.nextFoe(-1); expect(v.foe).toBe(r);
    v.slide(3, 0); expect(v.cursor.who).toBeNull(); v.slide(-2.5, 0); v.catch(); expect(v.foe).toBe(r);
  });
  it('the bar asks where when it needs to, and says why not', () => {
    const { world, party, all: [a] } = group(['guardian']), v = new CommandView(party), c = (id: string) => VIEW_COMMANDS.find((o) => o.id === id)!; foe(world, 0, 9); v.show(0); v.update(1 / 60); v.press(c('advance')); expect(v.armed?.id).toBe('advance'); v.aim(at(5, 5)); v.run(v.armed!); expect(orderOf(party, a)).toBe('advance'); expect(v.armed).toBeNull();
    v.press(c('stay')); expect(party.brainOf(a).orders.post).not.toBeNull(); v.run(c('pin')); expect(v.refusal.reason).toBe('target'); v.run(c('union')); expect(v.refusal.reason).toBe('union'); v.press(c('fire')); expect(v.fire).toBe('return');
    v.sign(); expect(v.signal).toBe(true); v.smart(); expect(party.poised).toBe(true); expect(v.sign()).toBe(true); expect(v.signal).toBe(false); expect(party.poised).toBe(false);
  });
  it('sets a tactic of the group in the chosen place', () => { const { party } = group(['guardian', 'duelist']), v = new CommandView(party); v.show(0); v.aim(at(6, 6)); v.tactic(v.tactics.find((t) => t.id === 'hold')!); expect(party.tactic?.place).toMatchObject({ x: 6, z: 6 }); });
});
