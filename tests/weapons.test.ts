import { describe, expect, it } from 'vitest';
import { attacks, CombatWorld, flatArena, MOTIONS, weapons, type Combatant, type Command, type WeaponDefinition } from '../src/index.js';
import { WEAPONS } from '../src/weapons/index.js';
import { run } from './helpers.js';

const MELEE = ['dagger', 'sword1H', 'spear', 'sword2H', 'axe2H', 'shield'], FAR = ['bow', 'crossbow', 'staff', 'wand'];
const movesOf = (w: WeaponDefinition): string[] => { const { light, heavy, ...rest } = w.moves; return [...light, ...heavy, ...Object.values(rest)]; };
const setup = (id: string, distance: number): { world: CombatWorld; a: Combatant; b: Combatant } => {
  const world = new CombatWorld({ arena: flatArena() }), a = world.spawn({ team: 'a', weapon: weapons.get(id) });
  const b = world.spawn({ team: 'b', position: { z: distance }, yaw: Math.PI, stats: { maxHealth: 1e5, maxGuard: 1e6, poise: 9, weight: 1e6 } });
  a.lock = b; return { world, a, b };
};
/** Damage per second of the light combo pressed at the right moment, without the limit of the stamina. */
function sustainedDps(id: string, distance: number): number {
  const { world, a, b } = setup(id, distance), seconds = 12;
  for (let t = 0; t < seconds * 60; t++) { a.stamina = 100; a.mana = 100; a.intent.charge = a.chargeLevel === null || a.chargeLevel < 1; if (!a.buffered && (!a.attack || a.attack.time > 0)) a.press({ type: 'charge' }); world.step(); }
  return (1e5 - b.health) / seconds;
}
const intended = (id: string, move: string): number => (FAR.includes(id) && attacks.get(move).steps.some((s) => s.do === 'projectile') ? 5 : id === 'spear' ? 2 : 1.4);

describe('arsenal', () => {
  it('has the ten weapons in the order of the hierarchy', () => {
    expect(Object.fromEntries(WEAPONS.map((w) => [w.id, w.stats.tier]))).toEqual({ dagger: 1, wand: 1, bow: 1, crossbow: 1, sword1H: 2, spear: 2, staff: 2, shield: 2, sword2H: 3, axe2H: 4 });
  });
  it('gives the player the pace of the plan', () => {
    for (const w of WEAPONS) {
      for (const id of w.moves.light) { expect(attacks.get(id).windup, id).toBeGreaterThanOrEqual(0.12); expect(attacks.get(id).windup, id).toBeLessThanOrEqual(0.2); }
      for (const id of w.moves.heavy) { expect(attacks.get(id).windup, id).toBeGreaterThanOrEqual(0.3); expect(attacks.get(id).windup, id).toBeLessThanOrEqual(0.4); }
      const last = attacks.get(w.moves.light.at(-1)!), first = attacks.get(w.moves.light[0]!);
      if (first !== last && w.id !== 'crossbow') expect(last.recovery, w.id).toBeGreaterThan(first.recovery);
      const average = w.moves.light.reduce((n, id) => n + attacks.get(id).stamina, 0) / w.moves.light.length, hits = 100 / average;
      expect(hits, w.id).toBeGreaterThan(w.id === 'axe2H' ? 4.5 : 6.9); expect(hits, w.id).toBeLessThan(w.id === 'axe2H' ? 6 : 10.1);
    }
  });
  it('only uses known motions', () => { for (const w of WEAPONS) for (const id of movesOf(w)) expect(MOTIONS, id).toContain(attacks.get(id).motion); });

  it.each(WEAPONS.flatMap((w) => movesOf(w).filter((m) => !m.includes('_air')).map((m) => [w.id, m] as const)))('%s: %s hits at its distance', (id, move) => {
    const { world, a, b } = setup(id, intended(id, move));
    a.press({ type: 'attack', attack: move }); run(world, 1.6);
    expect(b.health).toBeLessThan(1e5);
  });
  it.each(WEAPONS.flatMap((w) => (['light', 'heavy'] as const).map((k) => [w.id, k] as const)))('%s: %s in the air', (id, kind) => {
    const { world, a, b } = setup(id, intended(id, kind === 'light' ? `${id}_airLight` : `${id}_airHeavy`)), used: string[] = [];
    world.events.on('attackStart', (e) => used.push(e.attack.id));
    a.press({ type: 'jump' }); run(world, 0.25); a.press({ type: kind } as Command); run(world, 2);
    expect(used).toEqual([kind === 'light' ? `${id}_airLight` : `${id}_airHeavy`]); expect(b.health).toBeLessThan(1e5);
  });
  it('aimed shots go where the camera points, not to the nearest enemy', () => {
    const { world, a } = setup('bow', 6); a.lock = null; a.intent.guard = true; a.intent.aimYaw = 0.9; run(world, 0.4);
    let yaw = 0; world.events.on('projectile', ({ projectile: p }) => { yaw = Math.atan2(p.velocity.x, p.velocity.z); });
    a.press({ type: 'light' }); run(world, 0.4);
    expect(yaw).toBeCloseTo(0.9, 2);
  });
  it('balances damage, range and risk', () => {
    const dps = Object.fromEntries([...MELEE.map((id) => [id, sustainedDps(id, id === 'spear' ? 2 : 1.3)]), ...FAR.map((id) => [id, sustainedDps(id, 5)])]) as Record<string, number>;
    if (process.env['DPS']) console.log(dps);
    for (const id of MELEE) { expect(dps[id]!, id).toBeGreaterThan(dps['sword1H']! * 0.8); expect(dps[id]!, id).toBeLessThan(dps['sword1H']! * 1.25); }
    for (const id of FAR) { expect(dps[id]!, id).toBeGreaterThan(dps['sword1H']! * 0.45); expect(dps[id]!, id).toBeLessThan(dps['sword1H']! * 0.85); }
    expect(dps['dagger']!).toBeGreaterThan(dps['spear']!);
  });
});
