import { describe, expect, it } from 'vitest';
import { boxArena, CombatWorld, enemies, flatArena, flatDistance, RIDE_RULES, spawnEnemy, spawnMount, weapons, type Combatant, type CombatantOptions } from '../src/index.js';
import { run, until } from './helpers.js';

const make = (seed = 3): CombatWorld => new CombatWorld({ arena: flatArena(200), seed });
/** A player at a gallop towards +Z, from `from` metres before the origin. */
function gallop(world: CombatWorld, from = 26, more: Partial<CombatantOptions> = {}): { p: Combatant; h: Combatant } {
  const p = world.spawn({ team: 'player', position: { z: -from }, height: 1.72, weapon: weapons.get('sword1H'), stats: { maxHealth: 400 }, ...more }), h = spawnMount(world, 'horse', { x: 1.2, z: -from }, { owner: p });
  p.press({ type: 'mount' }); until(world, () => p.mount !== null, 1); h.position.x = 0; h.yaw = 0; p.intent.z = 1; p.intent.sprint = true; return { p, h };
}
/** How many of these a gallop knocks down, in 24 tries. */
function trampled(kind: string, aware: boolean): number {
  let n = 0; for (let seed = 1; seed <= 24; seed++) { const world = make(seed), { p } = gallop(world), e = spawnEnemy(world, kind, {}, { yaw: aware ? Math.PI : 0, stats: { ...enemies.get(kind).stats, moveSpeed: 0.01, ...(aware ? {} : { sight: 0.01 }) } }); if (aware) e.awareness.set(p.id, 1); let hit = false; world.events.on('hit', (h) => { if (h.target === e && h.stun === 'knockdown') hit = true; }); run(world, 5); if (hit) n++; } return n;
}

describe('who is on foot when somebody comes at a gallop', () => {
  it('often gets out of the way when it sees it, and never when it does not', () => { const seen = trampled('bandit', true), blind = trampled('bandit', false); expect(blind).toBeGreaterThanOrEqual(22); expect(seen).toBeLessThan(18); expect(seen).toBeGreaterThan(3); });
  it('a spear held firm throws the rider', () => {
    let thrown = 0; for (let seed = 1; seed <= 16; seed++) { const world = make(seed), { p } = gallop(world), e = spawnEnemy(world, 'spearman', {}, { yaw: Math.PI }); e.awareness.set(p.id, 1); world.events.on('mount', (m) => { if (m.phase === 'thrown' && m.combatant === p) thrown++; }); run(world, 4.5); } expect(thrown).toBeGreaterThan(4); expect(thrown).toBeLessThan(16);
  });
  it('the spear is not for who comes on foot', () => { const world = make(), p = world.spawn({ team: 'player', stats: { maxHealth: 5000 } }); spawnEnemy(world, 'spearman', { z: 5 }, { yaw: Math.PI }).awareness.set(p.id, 1); let used = 0; world.events.on('attackStart', (a) => { if (a.attack.id === 'pike_brace') used++; }); run(world, 25); expect(used).toBe(0); });
});

describe('enemies on horseback', () => {
  it('come mounted, and keep riding while they fight', () => {
    for (const id of ['rider', 'lancer', 'horse_archer', 'outrider']) {
      const world = make(), p = world.spawn({ team: 'player', stats: { maxHealth: 9000 } }), e = spawnEnemy(world, id, { z: 18 }, { yaw: Math.PI }); expect(e.mount, id).toBe(e.steed); expect(e.mount!.team).toBe('enemies'); e.awareness.set(p.id, 1); let hits = 0; world.events.on('hit', (h) => { if (h.attacker === e) hits++; }); run(world, 25); expect(hits, id).toBeGreaterThan(1); expect(e.mount, id).toBe(e.steed);
    }
  });
  it('the lance is only for the saddle', () => { const world = make(), p = world.spawn({ team: 'player', stats: { maxHealth: 9000 } }), e = spawnEnemy(world, 'lancer', { z: 6 }, { yaw: Math.PI }); world.damage(e.steed!, 9999, null); expect(e.mount).toBeNull(); e.awareness.set(p.id, 1); let used = 0; world.events.on('attackStart', (a) => { if (a.attack.id === 'lance_charge') used++; }); run(world, 20); expect(used).toBe(0); expect(e.alive).toBe(true); });
  it('a perfect parry throws who strikes at a gallop', () => {
    const world = make(), p = world.spawn({ team: 'player', position: { x: 1.2 }, weapon: weapons.get('sword1H'), offhand: weapons.get('shield') }), e = spawnEnemy(world, 'rider', { z: 1 }, { yaw: Math.PI }); e.brain = null; e.mount!.ride!.speed = 8; p.yaw = Math.atan2(e.position.x - p.position.x, e.position.z - p.position.z); p.intent.aimYaw = p.yaw; p.intent.guard = true; world.step();
    const r = world.hit(e, p, { damage: 1, kind: 'light' }); expect(r?.outcome).toBe('parry'); expect(e.mount).toBeNull(); expect(e.state).toBe('stun');
  });
  it('thrown, goes back to its horse when nobody is near', () => {
    const world = make(), p = world.spawn({ team: 'player', position: { z: -30 } }), e = spawnEnemy(world, 'horse_archer', {}, { yaw: Math.PI }); world.stagger(e, 'knockdown', 0, 0, undefined, true); expect(e.mount).toBeNull(); expect(until(world, () => e.mount !== null, 12)).toBe(true); expect(p.alive).toBe(true);
  });
  it('the horse of a dead one can be taken, and the one of who lives cannot', () => {
    const world = make(), p = world.spawn({ team: 'player', position: { x: 1.4 } }), e = spawnEnemy(world, 'rider', {}, { yaw: 0 }), h = e.steed!; e.brain = null; world.stagger(e, 'knockdown', 0, 0, undefined, true); p.press({ type: 'mount' }); run(world, 0.3); expect(p.mount).toBeNull();
    world.damage(e, 9999, p); p.press({ type: 'mount' }); run(world, 0.6); expect(p.mount).toBe(h); expect(h.team).toBe('player'); expect(p.steed).toBe(h); p.press({ type: 'mount' }); run(world, 0.6); p.press({ type: 'mount' }); run(world, 0.6); expect(p.mount).toBe(h);
  });
  it('ride around walls after who they fight', () => { const world = new CombatWorld({ arena: boxArena([{ x: 0, z: 14, w: 16, d: 1, h: 4 }], 60), seed: 2 }), p = world.spawn({ team: 'player', stats: { maxHealth: 9000 } }), e = spawnEnemy(world, 'rider', { z: 26 }, { yaw: Math.PI }); let near = 99; for (let i = 0; i < 25 * 60; i++) { e.awareness.set(p.id, 1); world.step(); near = Math.min(near, flatDistance(e.position, p.position)); } expect(near).toBeLessThan(3); expect(RIDE_RULES.reach).toBeGreaterThan(0); });
  it('an arrow at who gallops across goes to where it is going to be', () => {
    const world = make(), a = world.spawn({ team: 'player', weapon: weapons.get('bow') }), e = spawnEnemy(world, 'rider', { x: -8, z: 14 }, { yaw: Math.PI / 2 }); e.brain = null; e.mount!.yaw = Math.PI / 2; e.mount!.ride!.speed = 8; e.intent.x = 1; e.intent.sprint = true; run(world, 0.2); world.setLock(a, e);
    const { yaw } = world.aimOf(a, { speed: 20, radius: 0.1, life: 3, look: 'arrow', hit: { damage: 1 } }), still = Math.atan2(e.position.x, e.position.z); expect(yaw).toBeGreaterThan(still + 0.2);
  });
  it('see a fence they could look through, and jump over it or go around', () => {
    // two rails with gaps, as wide as a house: too high to jump in the second one
    for (const rails of [[0.3, 0.7], [0.3, 0.9, 1.6]]) for (const id of ['rider', 'horse_archer', 'spearman']) {
      const flat = flatArena(200), inside = (x: number, z: number, r: number): boolean => Math.abs(x) < 4.5 + r && Math.abs(z - 9) < 0.08 + r, low = (a: number, b: number): boolean => rails.some((h) => h + 0.05 > a && h - 0.05 < b);
      const world = new CombatWorld({ arena: { floor: flat.floor, pushOut: (x, z, r, a, b) => (inside(x, z, r) && low(a, b) ? [x, z > 9 ? 9.08 + r : 8.92 - r] : [x, z]), clear: (a, b) => { if ((a.z - 9) * (b.z - 9) > 0) return true; const k = (9 - a.z) / (b.z - a.z || 1e-6), y = a.y + (b.y - a.y) * k; return !(Math.abs(a.x + (b.x - a.x) * k) < 4.5 && low(y, y)); } }, seed: 4 });
      const p = world.spawn({ team: 'player', position: { z: -8 }, stats: { maxHealth: 9000 } }), e = spawnEnemy(world, id, { z: 18 }, { yaw: Math.PI }); let hits = 0; world.events.on('hit', (h) => { if (h.attacker === e) hits++; }); for (let i = 0; i < 20 * 60; i++) { e.awareness.set(p.id, 1); world.step(); } expect(hits, `${id} ${rails.length}`).toBeGreaterThan(0); if (id !== 'horse_archer') expect(e.position.z, id).toBeLessThan(9);
    }
  });
});
