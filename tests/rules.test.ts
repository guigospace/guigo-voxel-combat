import { beforeAll, describe, expect, it } from 'vitest';
import { attacks, effects, shot, type HitResult } from '../src/index.js';
import { duel, run, testAttacks, until, weapon } from './helpers.js';

beforeAll(() => { for (const a of testAttacks()) attacks.replace(a); });
const sword = weapon('sword', { tier: 2 }), dagger = weapon('dagger', { tier: 1, sneak: 3.5 }), axe = weapon('axe', { tier: 4 }), shield = weapon('shield', { tier: 2 }, { shield: true, block: 0.9 });

describe('attacks', () => {
  it('hits once, at the moment of contact', () => {
    const { world, a, b } = duel({ weapon: sword }), hits: number[] = [];
    world.events.on('hit', () => hits.push(world.time));
    a.press({ type: 'light' }); run(world, 1);
    expect(hits).toHaveLength(1); expect(hits[0]).toBeCloseTo(0.15, 1); expect(b.health).toBe(90);
  });
  it('mashing is slower than pressing in the window', () => {
    const third = (mash: boolean): number => {
      const { world, a, b } = duel({ weapon: sword }, { stats: { maxHealth: 1e4, weight: 100, poise: 9 } }); let n = 0;
      world.events.on('hit', () => n++); a.lock = b;
      until(world, () => { if (mash || (!a.attack && !a.buffered) || (a.attack && a.attack.time > 0.02 && !a.buffered)) a.press({ type: 'light' }); return n >= 4; });
      return world.time;
    };
    expect(third(true)).toBeGreaterThan(third(false) * 1.15);
  });
  it('locking and attacking at the same instant does both', () => {
    const { world, a, b } = duel({ weapon: sword }); a.press({ type: 'lock' }); a.press({ type: 'light' }); run(world, 0.05);
    expect(a.lock).toBe(b); expect(a.attack).not.toBeNull();
  });
  it('costs stamina and leaves who spends it all weaker', () => {
    const { world, a } = duel({ weapon: sword }); a.stamina = 5;
    a.press({ type: 'light' }); run(world, 0.1);
    expect(a.exhausted).toBe(true);
  });
  it('plunges: the contact waits for the ground', () => {
    const { world, a, b } = duel({ weapon: sword }); a.press({ type: 'jump' }); run(world, 0.3);
    expect(a.position.y).toBeGreaterThan(0.8);
    a.press({ type: 'heavy' }); let y = 1; world.events.on('hit', () => { y = a.position.y; }); run(world, 1);
    expect(b.health).toBeLessThan(100); expect(y).toBe(0);
  });
  it('does not hit through dodges, and a last-moment dodge pays', () => {
    const { world, a, b } = duel({ weapon: sword }, { mana: 0 } as object); let perfect = false;
    world.events.on('dodge', (e) => { perfect ||= e.perfect; });
    a.press({ type: 'light' }); run(world, 0.1); const mana = b.mana; b.press({ type: 'dodge' }); run(world, 0.4);
    expect(b.health).toBe(100); expect(perfect).toBe(true); expect(b.mana).toBeGreaterThan(mana + 9); expect(b.counter).toBeGreaterThan(0);
  });
});

describe('parry', () => {
  const parry = (attacker: typeof sword, defender: typeof sword, offhand?: typeof shield): HitResult => {
    const { world, a, b } = duel({ weapon: attacker }, { weapon: defender, offhand: offhand ?? null }); let result: HitResult | undefined;
    for (const k of ['hit', 'block', 'parry'] as const) world.events.on(k, (r) => { result ??= r; });
    a.press({ type: 'light' }); run(world, 0.08); b.intent.guard = true; run(world, 0.3);
    return result!;
  };
  it('stops more damage the lighter the other weapon is', () => {
    const [lower, same, higher] = [parry(dagger, sword), parry(sword, sword), parry(axe, sword)];
    for (const r of [lower, same, higher]) expect(r.outcome).toBe('parry');
    expect(lower.damage).toBeCloseTo(1.5); expect(same.damage).toBeCloseTo(4); expect(higher.damage).toBeCloseTo(7);
    expect(lower.parryStrength).toBeGreaterThan(same.parryStrength); expect(same.parryStrength).toBeGreaterThan(higher.parryStrength);
  });
  it('with a shield is total, whatever the weapon', () => { const r = parry(axe, sword, shield); expect(r.damage).toBe(0); expect(r.parryStrength).toBe(1); expect(r.attacker.state).toBe('stun'); });
  it('late is a plain block', () => {
    const { world, a, b } = duel({ weapon: sword }, { weapon: sword }); b.intent.guard = true; run(world, 0.5); a.press({ type: 'light' }); run(world, 0.5);
    expect(b.health).toBeCloseTo(95); expect(b.stamina).toBeLessThan(100);
  });
  it('does not work from behind', () => {
    const { world, a, b } = duel({ weapon: sword }, { weapon: sword, offhand: shield, yaw: 0 }); a.press({ type: 'light' }); run(world, 0.08); b.intent.guard = true; run(world, 0.3);
    expect(b.health).toBe(90);
  });
  it('with a shield sends projectiles back', () => {
    attacks.replace(shot('t_shot', { windup: 0.1, damage: 1, projectile: { speed: 10, radius: 0.1, life: 3, look: 'arrow' } }));
    const { world, a, b } = duel({}, { offhand: shield, position: { z: 5 } }); a.lock = b;
    world.events.on('projectile', () => {}); a.press({ type: 'attack', attack: 't_shot' });
    until(world, () => (world.projectiles[0]?.position.z ?? 0) > 4); b.intent.guard = true; run(world, 1);
    expect(b.health).toBe(100); expect(a.health).toBeLessThan(100);
  });
});

describe('guard, stealth and effects', () => {
  it('breaks the guard and allows the finisher', () => {
    const { world, a, b } = duel({ weapon: sword }); b.guard = 5; b.guardDelay = 9; let broken = false; world.events.on('guardBreak', () => { broken = true; });
    a.press({ type: 'light' }); run(world, 0.4);
    expect(broken).toBe(true); expect(b.state).toBe('broken');
    a.press({ type: 'heavy' }); run(world, 1); expect(b.health).toBeCloseTo(90 - 30, 0);
  });
  it('rewards attacking who has not noticed', () => {
    const { world, a, b } = duel({ weapon: dagger }, { brain: { think() {} } }); a.intent.crouch = true; run(world, 0.1);
    a.press({ type: 'light' }); run(world, 0.5);
    expect(b.health).toBeCloseTo(65); expect(b.notices(a)).toBe(true);
  });
  it('applies and removes modifiers', () => {
    effects.replace({ id: 't_heavy', name: '', kind: 'debuff', tags: ['weight'], duration: 1, add: { tier: -1 }, multiply: { moveSpeed: 0.5 }, noJump: true });
    const { world, a, b } = duel({ weapon: sword }); world.applyEffect(a, 't_heavy', b);
    expect(a.stat('tier')).toBe(1); expect(a.forbids('noJump')).toBe(true); run(world, 1.1); expect(a.stat('tier')).toBe(2);
  });
  it('is deterministic', () => {
    const play = (): string => { const { world, a, b } = duel({ weapon: sword }, { weapon: axe }); for (let i = 0; i < 200; i++) { if (i % 17 === 0) a.press({ type: 'light' }); if (i % 41 === 0) b.press({ type: 'heavy' }); world.step(); } return JSON.stringify([a.position, b.position, a.health, b.health]); };
    expect(play()).toBe(play());
  });
});
