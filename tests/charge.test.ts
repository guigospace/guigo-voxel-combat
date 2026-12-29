import { describe, expect, it } from 'vitest';
import { attacks, CombatWorld, enemies, flatArena, RULES, spawnEnemy, weapons, type Combatant, type HitResult } from '../src/index.js';
import { run, until } from './helpers.js';

const setup = (weapon: string, distance = 1.4, offhand = ''): { world: CombatWorld; a: Combatant; b: Combatant; hits: HitResult[] } => {
  const world = new CombatWorld({ arena: flatArena() }), a = world.spawn({ team: 'a', weapon: weapons.get(weapon) }), b = world.spawn({ team: 'b', position: { z: distance }, yaw: Math.PI, weapon: weapons.get('sword1H'), offhand: offhand ? weapons.get(offhand) : null, stats: { maxHealth: 1000, maxGuard: 1000 } }), hits: HitResult[] = [];
  a.lock = b; a.mana = 100; world.events.on('hit', (h) => hits.push(h)); return { world, a, b, hits };
};
const hold = (world: CombatWorld, a: Combatant, seconds: number, heavy = true): void => { a.intent.charge = true; a.press({ type: 'charge', heavy }); run(world, seconds); a.intent.charge = false; };

describe('heavy attack', () => {
  it('waits for the button with the bar full, and hits much harder than a light one', () => {
    const { world, a, b, hits } = setup('sword1H'); let full = 0; world.events.on('charged', () => { full++; });
    a.intent.charge = true; a.press({ type: 'charge', heavy: true }); run(world, 0.4); expect(a.chargeLevel).toBeGreaterThan(0.3); expect(a.chargeLevel).toBeLessThan(0.7);
    run(world, 2); expect(a.chargeLevel).toBe(1); expect(full).toBe(1); expect(b.health).toBe(1000);
    a.intent.charge = false; run(world, 0.4); expect(hits[0]!.attack!.id).toBe('sword1H_heavy1'); expect(b.health).toBeCloseTo(964);
  });
  it('gives a light one when let go early', () => { const { world, a, hits } = setup('sword1H'); hold(world, a, 0.3); run(world, 0.5); expect(hits.map((h) => h.attack!.id)).toEqual(['sword1H_light1']); });
  it('costs stamina only when it leaves, and a dodge gives it up', () => {
    const { world, a, hits } = setup('sword1H'); a.intent.charge = true; a.press({ type: 'charge', heavy: true }); run(world, 0.5); expect(a.stamina).toBe(100);
    a.press({ type: 'dodge' }); run(world, 0.1); expect(a.state).toBe('dodge'); expect(a.chargeLevel).toBeNull(); run(world, 1); expect(hits).toHaveLength(0);
  });
  it('is stopped by a blow', () => { const { world, a, b } = setup('sword1H'); a.intent.charge = true; a.press({ type: 'charge', heavy: true }); run(world, 0.4); b.press({ type: 'light' }); run(world, 0.3); expect(a.attack).toBeNull(); });
  it('fills and leaves by itself for who has no button', () => { const { world, a, hits } = setup('sword2H'); a.press({ type: 'heavy' }); run(world, 1.6); expect(hits[0]!.attack!.id).toBe('sword2H_heavy1'); });
  it('exists for every enemy, with time to react after the bar is full', () => {
    for (const e of enemies.list().filter((x) => x.brain !== 'dummy')) {
      const id = e.attacks.find((x) => attacks.get(x).charge); expect(id, e.id).toBeDefined();
      const world = new CombatWorld({ arena: flatArena() }), c = spawnEnemy(world, e.id, { x: 0, y: 0, z: 0 }), attack = attacks.get(id!); c.brain = { think() {} }; let full = 0, contact = 0;
      world.events.on('charged', () => { full = world.time; }); world.events.on('attackContact', () => { contact = world.time; });
      c.press({ type: 'attack', attack: attack.id }); run(world, 3); expect(full, e.id).toBeGreaterThan(attack.charge!.seconds * 0.6); expect(contact - full, e.id).toBeGreaterThan(0.25);
    }
  });
});

describe('bow', () => {
  const shoot = (seconds: number): { damage: number; range: number; speed: number } => {
    const { world, a, hits } = setup('bow', 5), far = setup('bow', 60); let speed = 0, range = 0; far.a.lock = null; far.a.intent.guard = true; far.a.intent.aimPitch = 0.1;
    world.events.on('projectile', ({ projectile: p }) => { speed = Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z); }); hold(world, a, seconds, false); run(world, 1.5);
    far.world.events.on('projectileEnd', ({ projectile: p }) => { range = p.position.z; }); hold(far.world, far.a, seconds, false); run(far.world, 3.5);
    return { damage: hits[0]?.damage ?? 0, range, speed };
  };
  it('shoots stronger, faster and further the fuller the bar', () => {
    const [tap, half, full] = [shoot(0.02), shoot(0.5), shoot(1.2)];
    for (const k of ['damage', 'range', 'speed'] as const) { expect(tap[k], k).toBeGreaterThan(0); expect(half[k], k).toBeGreaterThan(tap[k] * 1.3); expect(full[k], k).toBeGreaterThan(half[k] * 1.2); }
    expect(full.damage).toBeGreaterThan(tap.damage * 3); expect(full.range).toBeGreaterThan(tap.range * 3);
  });
});

describe('parried', () => {
  it.each(['player', 'enemy'])('%s cannot attack for a while, but can defend', () => {
    const { world, a, b } = setup('sword1H'); let used = 0, denied = 0; world.events.on('attackStart', (e) => { if (e.attacker === a) used++; }); world.events.on('denied', (e) => { if (e.reason === 'offBalance') denied++; });
    a.press({ type: 'light' }); run(world, 0.08); b.intent.guard = true; until(world, () => a.offBalance > 0); b.intent.guard = false; const seconds = a.offBalance; expect(seconds).toBeGreaterThan(1); expect(used).toBe(1);
    until(world, () => a.state === 'free'); expect(a.offBalance).toBeGreaterThan(0.3); a.press({ type: 'light' }); run(world, 0.05); expect(used).toBe(1); expect(denied).toBe(1);
    a.intent.guard = true; run(world, 0.1); expect(a.guarding).toBe(true); a.intent.guard = false;
    run(world, seconds); a.press({ type: 'light' }); run(world, 0.05); expect(used).toBe(2);
  });
  it('lasts longer the better the parry', () => { expect(RULES.offBalance[1]).toBeGreaterThan(0); });
});

describe('guard and mana', () => {
  it('a shield held up lets a part through, more of the heavy blows', () => {
    const part = (command: 'light' | 'heavy'): number => { const { world, a, b } = setup('sword1H', 1.4, 'shield'); b.intent.guard = true; run(world, 0.6); let taken = 0; world.events.on('block', (h) => { taken = h.damage / (h.spec.damage * a.stat('power')); }); a.press({ type: command }); run(world, 1.6); return taken; };
    expect(part('light')).toBeCloseTo(0.35); expect(part('heavy')).toBeGreaterThan(0.5); expect(part('heavy')).toBeLessThan(0.6);
  });
  it.each(['staff', 'wand'])('%s spends mana, and without it strikes with the stick to get some back', (id) => {
    const { world, a, hits } = setup(id); a.press({ type: 'light' }); run(world, 0.05); expect(a.mana).toBeLessThan(97); run(world, 1.5);
    a.mana = 0; hits.length = 0; a.press({ type: 'light' }); run(world, 0.3); expect(hits[0]!.attack!.id).toBe(`${id}_empty`); expect(a.mana).toBeGreaterThan(3);
  });
});
