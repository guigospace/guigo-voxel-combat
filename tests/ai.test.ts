import { describe, expect, it } from 'vitest';
import { angleDelta, attacks, CombatWorld, flatArena, flatDistance, spawnEnemy, yawTo, type Combatant } from '../src/core/index.js';
import { BRAIN_RULES, hiveOf, isSupport, spawnEncounter, tokenOf } from '../src/enemies/index.js';
import '../src/weapons/index.js';
import { effects } from '../src/core/effect.js';
import { run, until, weapon } from './helpers.js';

const make = (seed = 1): CombatWorld => new CombatWorld({ arena: flatArena(), seed });
const player = (world: CombatWorld, z = 0, more = {}): Combatant => world.spawn({ team: 'player', height: 1.75, position: { x: 0, z }, stats: { maxHealth: 1e5 }, ...more });
/** Walks behind the enemy, whose back is turned. */
const sneakUp = (crouch: boolean): boolean => {
  const world = make(), p = player(world, -9), e = spawnEnemy(world, 'spearman', { z: 0 }); (e.brain as unknown as { style: { wander: number } }).style.wander = 0;
  p.intent.crouch = crouch; p.intent.sprint = !crouch; p.intent.z = 1;
  let noticed = false; world.events.on('alert', (a) => { noticed ||= a.noticed; });
  until(world, () => noticed || flatDistance(p.position, e.position) < 1.2, 15);
  p.intent.z = 0; run(world, 0.2);
  return noticed || (e.awareness.get(p.id) ?? 0) >= 1;
};

describe('senses', () => {
  it('notices who walks in front, not who is far away', () => {
    const world = make(), p = player(world, -6), e = spawnEnemy(world, 'bandit', { z: 0 }, { yaw: Math.PI });
    expect(until(world, () => e.notices(p), 3)).toBe(true);
    const far = make(), q = player(far, -30), f = spawnEnemy(far, 'bandit', { z: 0 }, { yaw: Math.PI }); run(far, 3); expect(f.notices(q)).toBe(false);
  });
  it('does not notice who comes crouched from behind', () => { expect(sneakUp(true)).toBe(false); });
  it('looks for who it heard running', () => {
    const world = make(), p = player(world, -5), e = spawnEnemy(world, 'spearman', { z: 0 }); p.intent.sprint = true; p.intent.x = 1; run(world, 1);
    expect(e.awareness.get(p.id) ?? 0).toBeGreaterThan(0.2);
  });
  it('does not see through walls', () => {
    const world = new CombatWorld({ arena: { ...flatArena(), clear: () => false } }), p = player(world, -4), e = spawnEnemy(world, 'bandit', {}, { yaw: Math.PI }); run(world, 3);
    expect(e.notices(p)).toBe(false);
  });
  it('warns allies, and loses who disappears', () => {
    const world = make(), p = player(world, -6), a = spawnEnemy(world, 'bandit', { z: 0 }, { yaw: Math.PI }), b = spawnEnemy(world, 'spearman', { x: 5, z: 2 });
    expect(until(world, () => a.notices(p), 3)).toBe(true); expect(until(world, () => b.notices(p), 2)).toBe(true);
    p.base.visibility = 0; run(world, 0.2); expect(a.notices(p)).toBe(false); expect(a.lock).toBe(null);
  });
  it('blind, goes to where it believes you are', () => {
    effects.replace({ id: 't_blind', name: '', kind: 'debuff', tags: [], duration: 6, multiply: { sight: 0 } });
    const world = make(), p = player(world, -6), e = spawnEnemy(world, 'bandit', {}, { yaw: Math.PI }); until(world, () => e.notices(p), 3);
    world.applyEffect(e, 't_blind', p); run(world, 0.1); expect(e.lock).toBe(null); p.position.x = 15; let swings = 0; world.events.on('attackStart', (s) => { if (s.attacker === e) swings++; });
    run(world, 4); expect(swings).toBeGreaterThan(0); expect(p.health).toBe(1e5);
  });
});

describe('fighting', () => {
  it('takes turns: never more attackers than tokens', () => {
    const world = make(5), p = player(world); for (let i = 0; i < 6; i++) spawnEnemy(world, i % 2 ? 'bandit' : 'wolf', { x: Math.sin(i) * 5, z: Math.cos(i) * 5 }, { yaw: i + Math.PI });
    spawnEnemy(world, 'bandit_archer', { z: 9 }, { yaw: Math.PI }); spawnEnemy(world, 'bandit_archer', { z: -9 });
    let most = 0, ranged = 0, started = 0; world.events.on('attackStart', () => started++);
    for (let i = 0; i < 60 * 25; i++) {
      world.step(); const now = world.combatants.filter((c) => c.team === 'enemies' && c.attack && !isSupport(c.attack.definition));
      most = Math.max(most, now.filter((c) => tokenOf(c.attack!.definition) === 'melee').length); ranged = Math.max(ranged, now.filter((c) => tokenOf(c.attack!.definition) === 'ranged').length);
    }
    expect(started).toBeGreaterThan(10); expect(most).toBeLessThanOrEqual(BRAIN_RULES.meleeTokens); expect(ranged).toBeLessThanOrEqual(BRAIN_RULES.rangedTokens); expect(hiveOf(world).count(p, 'melee')).toBeLessThanOrEqual(2);
  });
  it('archers keep away', () => {
    const world = make(), p = player(world), e = spawnEnemy(world, 'bandit_archer', { z: 4 }, { yaw: Math.PI }); run(world, 8);
    expect(flatDistance(p.position, e.position)).toBeGreaterThan(4.5);
  });
  it('a guard with a shield blocks part of what comes', () => {
    for (const a of ['t_light', 't_light2']) attacks.replace({ ...attacks.get('blade_cut'), id: a, windup: 0.18, recovery: 0.3 });
    const world = make(2), p = player(world, 0, { weapon: weapon('sword') }), e = spawnEnemy(world, 'shield_guard', { z: 1.5 }, { yaw: Math.PI, stats: { maxHealth: 5000, maxGuard: 5000 } }); let blocked = 0; e.awareness.set(p.id, 1);
    for (const k of ['block', 'parry'] as const) world.events.on(k, (r) => { if (r.target === e) blocked++; });
    p.lock = e; for (let i = 0; i < 60 * 20; i++) { if (!p.attack && p.state === 'free') p.press({ type: 'light' }); world.step(); }
    expect(blocked).toBeGreaterThan(3);
  });
  it('honours a taunt', () => {
    const world = make(), p = player(world, -5), decoy = player(world, 5), e = spawnEnemy(world, 'bandit', {}, { yaw: Math.PI }); until(world, () => e.lock === p, 3); e.taunt = decoy; run(world, 0.1);
    expect(e.lock).toBe(decoy);
  });
  it('bosses change phase with a roar', () => {
    const world = make(), p = player(world), e = spawnEnemy(world, 'fallen_knight', { z: 5 }, { yaw: Math.PI }); until(world, () => e.notices(p), 3); e.health = e.stat('maxHealth') * 0.6; let roar = false;
    world.events.on('attackStart', (s) => { roar ||= s.attack.id === 'dread_roar'; }); expect(until(world, () => roar, 6)).toBe(true);
  });
  it('is deterministic', () => {
    const play = (): string => { const world = make(9); player(world, -5); spawnEncounter(world, 'bandit_camp', { z: 3 }); run(world, 15); return JSON.stringify(world.combatants.map((c) => [c.position, c.health])); };
    expect(play()).toBe(play());
  });
});

describe('groups', () => {
  it('spaces the attacks on the same target, and nobody starts one from behind', () => {
    const world = new CombatWorld({ arena: flatArena() }), me = world.spawn({ team: 'player', stats: { maxHealth: 1e5 } }), starts: number[] = []; let behind = 0;
    for (const [x, z] of [[0, 3], [2, -2], [-2, -2], [3, 0]] as const) { const e = spawnEnemy(world, 'bandit', { x, z }); e.awareness.set(me.id, 1); }
    world.events.on('attackStart', ({ attacker }) => { starts.push(world.time); if (Math.abs(angleDelta(me.yaw, yawTo(me.position, attacker.position))) > 1.6) behind++; });
    for (let i = 0; i < 60 * 30; i++) { me.yaw = 0; world.step(); }
    expect(starts.length).toBeGreaterThan(8); expect(behind).toBe(0);
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThan(0.95);
  });
});
