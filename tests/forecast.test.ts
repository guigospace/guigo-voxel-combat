import { describe, expect, it, vi } from 'vitest';
import { boxArena, CombatWorld, CommandView, flatDistance, foreseeOrder, foreseeTactic, Party, VIEW_COMMANDS, weapons, yawTo, type Box, type Combatant } from '../src/index.js';
import { run } from './helpers.js';

vi.setConfig({ testTimeout: 40000 });
const at = (x: number, z: number) => ({ x, y: 0, z }), still = { think() { /* stands there */ } };
/** Low walls all over the place, each one long enough for two. */
const WALLS: Box[] = [-14, -7, 0, 7, 14].flatMap((x, i) => [-6, 1, 8, 15, 22, 29].map((z, n) => ({ x: x + (n % 2) * 2.5, z: z + (i % 2) * 1.5, w: n % 3 ? 3.4 : 0.8, d: n % 3 ? 0.8 : 3.4, h: 1.1 })));
const scene = (team: string[], guns: boolean, foes: [number, number][] = [[0, 18], [5, 20]]) => {
  const world = new CombatWorld({ arena: boxArena(guns ? WALLS : []), seed: 3 }), player = world.spawn({ team: 'player', name: 'Cora', height: 1.72, position: at(0, -1), weapon: weapons.get(guns ? 'rifle' : 'sword1H') }), party = new Party(world, player); for (const r of team) party.add(r);
  const bad = foes.map(([x, z]) => world.spawn({ team: 'enemies', name: 'Alvo', height: 1.75, position: at(x, z), yaw: yawTo(at(x, z), at(0, 0)), stats: { maxHealth: 9000 }, brain: still })); for (const e of bad) { e.awareness.set(player.id, 1); e.lock = player; } run(world, 1.5); return { world, player, party, bad, all: party.companions as [Combatant, Combatant, Combatant] };
};
/** The nearest each one got to where it was shown. */
const closest = (world: CombatWorld, f: { who: Combatant; at: { x: number; y: number; z: number } }[], seconds: number): number[] => { const best = f.map(() => Infinity); for (let t = 0; t < seconds; t += 0.1) { run(world, 0.1); for (const [i, m] of f.entries()) best[i] = Math.min(best[i]!, flatDistance(m.who.position, m.at)); } return best; };

describe('forecast of a tactic', () => {
  for (const id of ['pincer', 'fire_move', 'hold_line', 'regroup', 'focus']) it(`with firearms they go where ${id} was shown`, () => {
    const { world, party } = scene(['assault', 'support', 'scout'], true), f = foreseeTactic(party, id)!; expect(f.moves).toHaveLength(3); const sure = f.moves.filter((m) => m.sure); expect(sure.length).toBeGreaterThan(1); for (const [i, m] of sure.entries()) for (const o of sure.slice(i + 1)) expect(flatDistance(m.at, o.at)).toBeGreaterThan(1);
    party.command(id); for (const d of closest(world, sure, id === 'fire_move' ? 5.5 : 9)) expect(d).toBeLessThan(1.3);
  });
  it('shows the two sides of a pincer', () => { const { party, bad } = scene(['assault', 'scout'], true, [[0, 18]]), f = foreseeTactic(party, 'pincer')!, x = f.moves.map((m) => m.at.x - bad[0]!.position.x); expect(x[0]! * x[1]!).toBeLessThan(0); });
  it('with blades: the formation, or whom each one goes for', () => {
    const { world, party, bad } = scene(['guardian', 'duelist', 'mage'], false, [[0, 26], [6, 26]]), f = foreseeTactic(party, 'hold', { at: at(-8, 6) })!; expect(f.areas[0]).toMatchObject({ kind: 'stay', at: { x: -8, z: 6 } }); party.command('hold', { at: at(-8, 6) }); for (const d of closest(world, f.moves, 6)) expect(d).toBeLessThan(1.7);
    expect(foreseeTactic(party, 'focus', { target: bad[1]! })!.moves.map((m) => m.target)).toEqual([bad[1], bad[1], bad[1]]);
  });
  it('shares the foes out when dividing', () => { const { party, bad } = scene(['guardian', 'duelist'], false, [[-3, 6], [3, 6]]); expect(new Set(foreseeTactic(party, 'spread')!.moves.map((m) => m.target))).toEqual(new Set(bad)); });
  it('shows smoke, the grenade and who throws them', () => { const { party, bad } = scene(['assault', 'support', 'scout'], true, [[0, 14]]); expect(foreseeTactic(party, 'fall_back')!.areas).toContainEqual(expect.objectContaining({ kind: 'smoke' })); expect(foreseeTactic(party, 'flush', { target: bad[0]! })!.areas).toContainEqual(expect.objectContaining({ kind: 'grenade', by: expect.anything() as Combatant })); });
  it('asked again, only says that it ends', () => { const { party } = scene(['guardian'], false); party.command('regroup'); expect(foreseeTactic(party, 'regroup')).toMatchObject({ ends: true, moves: [] }); });
  it('looking changes nothing', () => {
    const { world, party, all, bad } = scene(['assault', 'support', 'scout'], true), state = (): string => JSON.stringify(all.map((c) => [c.position, c.lock?.id, [...c.awareness], c.grenades, c.smokes, party.brainOf(c).style, party.brainOf(c).orders.queue.length, party.brainOf(c).spot?.position])), before = state(), random = vi.spyOn(world, 'random'), told: string[] = []; for (const e of ['order', 'tactic', 'denied', 'callout'] as const) world.events.on(e, () => told.push(e));
    for (const t of ['pincer', 'fire_move', 'hold_line', 'fall_back', 'flush', 'sync', 'focus', 'regroup']) foreseeTactic(party, t, { target: bad[0]! }); for (const o of ['attack', 'flank', 'pin', 'grenade']) foreseeOrder(party, o, { target: bad[0]!, at: bad[0]!.position }); foreseeOrder(party, 'cover'); expect(state()).toBe(before); expect(random).not.toHaveBeenCalled(); expect(told).toEqual([]); expect(party.tactic).toBeNull();
  });
});
it('leaves a wall at a run, even told to leave it', () => { const { world, player } = scene([], true); player.position.x = -4; player.position.z = 1.7; world.update(1 / 60); player.press({ type: 'cover' }); run(world, 0.3); expect(player.cover).not.toBeNull(); Object.assign(player.intent, { x: -1, z: 0, sprint: true }); player.press({ type: 'cover' }); run(world, 0.3); expect(player.cover).toBeNull(); });
describe('forecast of an order', () => {
  it('flanks through where it was shown', () => { const { world, party, bad, all } = scene(['assault', 'support', 'scout'], true, [[0, 18]]), how = { who: [all[2]], target: bad[0]! }, f = foreseeOrder(party, 'flank', how)!; expect(f.moves[0]).toMatchObject({ who: all[2], does: 'flank', sure: true }); party.assign('flank', how); expect(closest(world, f.moves, 10)[0]).toBeLessThan(1.3); });
  it('takes cover, and moves, where it was shown', () => { const { world, party } = scene(['assault', 'support', 'scout'], true); for (const [id, how] of [['cover', {}], ['move', { at: at(-6, 4) }]] as const) { const f = foreseeOrder(party, id, how)!; expect(f.moves).toHaveLength(3); party.assign(id, how); for (const d of closest(world, f.moves, 9)) expect(d).toBeLessThan(1.3); } });
  it('only one throws the grenade, and nobody without one', () => { const { party, bad } = scene(['assault', 'support', 'scout'], true, [[0, 14]]), f = foreseeOrder(party, 'grenade', { at: bad[0]!.position })!; expect(f.moves).toHaveLength(1); expect(f.areas[0]!.by).toBe(f.moves[0]!.who); for (const c of party.companions) c.grenades = 0; expect(foreseeOrder(party, 'grenade', { at: bad[0]!.position })).toBeNull(); });
});
describe('the view', () => {
  it('falls back away from the foes, wherever the cursor is', () => { const { party, player, bad } = scene(['assault', 'support', 'scout'], true, [[0, 14]]), v = new CommandView(party); v.show(0); v.update(0.1); v.aim(at(0, 6)); v.eyeing = 'tactic_fall_back'; const f = v.preview()!; expect(flatDistance(f.areas[0]!.at, bad[0]!.position)).toBeGreaterThan(flatDistance(player.position, bad[0]!.position)); v.tactic(v.tactics.find((t) => t.id === 'fall_back')!); expect(flatDistance(party.tactic!.place!, f.areas[0]!.at)).toBeLessThan(0.5); });
  it('shows what is being chosen, before choosing it', () => {
    const { party, bad } = scene(['assault', 'support', 'scout'], true), v = new CommandView(party); v.show(0); v.update(0.1); v.aim(at(4, 3)); expect(v.preview()!.moves.map((m) => m.does)).toEqual(['go', 'go', 'go']); v.eyeing = 'tactic_pincer'; expect(v.preview()!.moves.every((m) => m.does === 'flank' || m.does === 'watch')).toBe(true); expect(party.tactic).toBeNull();
    v.eyeing = null; v.armed = VIEW_COMMANDS.find((c) => c.id === 'grenade')!; v.aim(bad[0]!.position, bad[0]!); expect(v.preview()!.areas[0]!.kind).toBe('grenade'); v.pointing = 'none'; expect(v.preview()).toBeNull();
  });
});
