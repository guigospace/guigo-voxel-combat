import { describe, expect, it } from 'vitest';
import { attacks, CombatWorld, enemies, flatArena, MOTIONS, spawnEnemy, type Combatant } from '../src/core/index.js';
import { ATTACK_LIBRARY, BEHAVIOURS, CONDITIONS, createSummoner, encounters, ENEMIES, isSupport, rangeOf, spawnEncounter } from '../src/enemies/index.js';
import '../src/weapons/index.js';
import { until } from './helpers.js';

const LIBRARY = Object.values(ATTACK_LIBRARY).flat();
const player = (world: CombatWorld, z = 0, more = {}): Combatant => world.spawn({ team: 'player', height: 1.75, position: { x: 0, z }, stats: { maxHealth: 1e5 }, ...more });

describe('attack library', () => {
  it('is large, readable and warns honestly', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(35);
    for (const a of LIBRARY) {
      expect(a.windup, a.id).toBeGreaterThanOrEqual(0.45); expect(a.windup, a.id).toBeLessThanOrEqual(1.1); expect(a.ai, a.id).toBeDefined(); expect(MOTIONS).toContain(a.motion);
      if (isSupport(a)) continue;
      const hits = a.steps.flatMap((s) => (s.do === 'strike' ? [s.hit] : s.do === 'projectile' ? [s.projectile.hit] : s.do === 'zone' ? [s.zone.hit] : []));
      expect(hits.length, a.id).toBeGreaterThan(0);
      expect(a.telegraph, a.id).toBe(hits.some((h) => h.parryable ?? true) ? 'parry' : 'dodge');
    }
  });
  it.each(LIBRARY.filter((a) => !isSupport(a)).map((a) => a.id))('%s connects with a dummy inside its range', (id) => {
    const world = new CombatWorld({ arena: flatArena() }), a = world.spawn({ team: 'x', height: 1.75 }), dummy = player(world), r = rangeOf(a, dummy, attacks.get(id)); let hit = false;
    // behind for tails, in front for the rest
    dummy.position.z = (r.min + r.max) / 2; if (attacks.get(id).tags?.includes('back')) a.yaw = Math.PI;
    world.events.on('hit', (h) => { hit ||= h.target === dummy; }); world.setLock(a, dummy); a.press({ type: 'attack', attack: id });
    expect(until(world, () => hit, 4)).toBe(true);
  });
  it('is shared: most attacks of the enemies are used by more than one', () => {
    const used = new Map<string, number>(); for (const e of ENEMIES) for (const a of e.attacks) used.set(a, (used.get(a) ?? 0) + 1);
    expect([...used.values()].filter((n) => n > 1).length).toBeGreaterThanOrEqual(15);
  });
});

describe('enemies', () => {
  it('only name things that exist', () => { for (const e of ENEMIES) { for (const a of e.attacks) attacks.get(a); expect(BEHAVIOURS).toHaveProperty(e.brain); } expect(new Set(ENEMIES.map((e) => (e.body.kind === 'creature' ? e.body.type : 'person'))).size).toBe(6); });
  it.each(ENEMIES.map((e) => e.id))('%s finds, reaches and hurts someone standing still', (id) => {
    const world = new CombatWorld({ arena: flatArena(), seed: 3 }), p = player(world); world.summoner = createSummoner(world);
    const e = spawnEnemy(world, id, { z: 8 }, { yaw: Math.PI }); let hits = 0, total = 0;
    world.events.on('hit', (h) => { if (h.target === p && h.attacker === e) { hits++; total += h.damage; } });
    // hidden ones wait for who comes near
    if (enemies.get(id).brain === 'ambusher') p.position.z = 4.5;
    expect(until(world, () => hits >= 3, 25)).toBe(true); expect(total / hits).toBeLessThan(26);
  });
  it('conditions have an end', () => { for (const c of CONDITIONS) expect(c.duration).toBeGreaterThan(0); });
  it('encounters spawn whole, and the shaman calls wolves', () => {
    for (const e of encounters.list()) { const world = new CombatWorld({ arena: flatArena() }); expect(spawnEncounter(world, e.id, { z: 5 })).toHaveLength(e.enemies.length); }
    const world = new CombatWorld({ arena: flatArena() }); player(world); world.summoner = createSummoner(world); spawnEnemy(world, 'shaman', { z: 8 }, { yaw: Math.PI });
    expect(until(world, () => world.combatants.some((c) => c.kind === 'wolf'), 40)).toBe(true);
  });
});
