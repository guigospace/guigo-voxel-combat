import { describe, expect, it, vi } from 'vitest';
import { angleDelta, CombatWorld, coverMapOf, flatDistance, forgetCover, GunnerBrain, judgeCover, spawnEnemy, spawnEncounter, weapons, yawTo, boxArena as boxes, type Box, type Combatant } from '../src/index.js';
import { run, until } from './helpers.js';

const LOW = (x: number, z: number, w = 3, d = 0.6): Box => ({ x, z, w, d, h: 1.2 }), TALL = (x: number, z: number, w = 3, d = 0.5): Box => ({ x, z, w, d, h: 2.4 });
const shooter = (world: CombatWorld, x: number, z: number, more = {}): Combatant => world.spawn({ team: 'player', height: 1.75, position: { x, z }, stats: { maxHealth: 100 }, weapon: weapons.get('rifle'), ...more });

// whole fights: seconds of processor each, more when other tests run at the same time
vi.setConfig({ testTimeout: 20000 });
describe('cover of the player', () => {
  it('presses against a low wall, crouches, stands up to shoot and hides again', () => {
    const world = new CombatWorld({ arena: boxes([LOW(0, 1)]) }), p = shooter(world, 0, 0); let shots = 0, early = 0; world.events.on('shot', () => { shots++; if (p.crouching) early++; });
    p.press({ type: 'cover' }); run(world, 0.4); expect(p.cover?.low).toBe(true); expect(p.crouching).toBe(true); expect(Math.abs(angleDelta(p.cover!.yaw, 0))).toBeLessThan(0.15);
    p.intent.guard = p.intent.trigger = true; run(world, 0.8); expect(p.crouching).toBe(false); expect(shots).toBeGreaterThan(3); expect(early).toBe(0);
    p.intent.guard = p.intent.trigger = false; run(world, 1); expect(p.crouching).toBe(true); expect(p.cover).not.toBeNull();
  });
  it('steps past the edge of a tall wall, and comes back', () => {
    const world = new CombatWorld({ arena: boxes([TALL(0, 1)]) }), p = shooter(world, 1.1, 0); p.press({ type: 'cover' }); run(world, 0.4); const x = p.position.x; expect(p.cover?.low).toBe(false);
    p.intent.guard = true; run(world, 0.5); expect(p.cover?.peek).toBe('left'); expect(p.position.x).toBeGreaterThan(x + 0.3); p.intent.guard = false; run(world, 0.5); expect(p.position.x).toBeCloseTo(x, 1);
  });
  it('slides along the wall without showing itself past the end, and leaves by walking away, running or dodging', () => {
    const world = new CombatWorld({ arena: boxes([LOW(0, 1)]) }), p = shooter(world, 0, 0); p.press({ type: 'cover' }); run(world, 0.3);
    p.intent.x = 1; run(world, 3); expect(p.position.x).toBeGreaterThan(0.8); expect(p.position.x).toBeLessThan(1.5); expect(p.cover).not.toBeNull();
    p.intent.x = 0; p.intent.z = -1; run(world, 0.4); expect(p.cover).toBeNull();
    p.intent.z = 0; p.position.x = 0; p.position.z = 0; p.press({ type: 'cover' }); run(world, 0.2); expect(p.cover).not.toBeNull(); p.press({ type: 'dodge' }); run(world, 0.1); expect(p.cover).toBeNull();
  });
  it('says so when there is nothing near', () => { const world = new CombatWorld({ arena: boxes([]) }), p = shooter(world, 0, 0); let reason = ''; world.events.on('denied', (e) => { reason = e.reason; }); p.press({ type: 'cover' }); run(world, 0.1); expect(reason).toBe('cover'); expect(p.cover).toBeNull(); });
  it('stops the bullets of who is on the other side', () => {
    const world = new CombatWorld({ arena: boxes([LOW(0, 1)]), seed: 5 }), p = shooter(world, 0, 0, { stats: { maxHealth: 1000 } }), e = world.spawn({ team: 'enemies', height: 1.75, position: { z: 9 }, yaw: Math.PI, weapon: weapons.get('smg'), brain: { think() { /* still */ } } });
    p.press({ type: 'cover' }); run(world, 0.4); world.setLock(e, p); let hits = 0; world.events.on('hit', () => hits++);
    for (let n = 0; n < 4; n++) { e.press({ type: 'attack', attack: 'gun_burst' }); run(world, 2.2); } expect(hits).toBe(0);
    // coming out to shoot shows the head
    p.intent.guard = true; run(world, 0.3); e.press({ type: 'attack', attack: 'gun_burst' }); run(world, 2.2); expect(hits).toBeGreaterThan(0);
  });
  it('reloads hidden even with the trigger held', () => {
    const world = new CombatWorld({ arena: boxes([LOW(0, 1)]) }), p = shooter(world, 0, 0); p.press({ type: 'cover' }); run(world, 0.3); p.gun!.ammo = 1; p.intent.trigger = true; run(world, 1.6); expect(p.gun!.reload).toBeGreaterThan(0); expect(p.crouching).toBe(true);
  });
});

const FIELD: Box[] = [LOW(0, -9), LOW(-6, 3), LOW(6, 3), LOW(0, 7), TALL(-10, -4, 0.5, 3), TALL(10, -4, 0.5, 3), LOW(-9, 9), LOW(9, 9), TALL(0, 13), LOW(-13, 2, 0.6, 3), LOW(13, 2, 0.6, 3), LOW(4, -3), LOW(-4, -3), LOW(-8, -13), LOW(8, -13)];
const gang = (seed: number, more: Partial<Parameters<typeof shooter>[3]> = {}): { world: CombatWorld; p: Combatant; foes: Combatant[] } => {
  const world = new CombatWorld({ arena: boxes(FIELD), seed }), p = shooter(world, 0, -10, { stats: { maxHealth: 1e6 }, ...more }), foes = ['raider', 'raider', 'breacher', 'marksman'].map((id, n) => spawnEnemy(world, id, { x: -4 + n * 2.6, z: 9.8 + (n % 2) * 1.2 }, { yaw: Math.PI }));
  for (const f of foes) f.awareness.set(p.id, 1); return { world, p, foes };
};
describe('gunners', () => {
  it('finds places that hide and let shoot', () => {
    const world = new CombatWorld({ arena: boxes(FIELD) }), map = coverMapOf(world), threat = { x: 0, y: 0, z: -10 }; let spots = map.near({ x: 0, y: 0, z: 0 }, 16); for (let i = 0; i < 20; i++) spots = map.near({ x: 0, y: 0, z: 0 }, 16);
    const good = spots.filter((s) => { const j = judgeCover(world.arena, { radius: 0.35, height: 1.75 }, s, threat, 1.75); return j.hidden && j.line !== 'none'; }); expect(good.length).toBeGreaterThan(4);
    expect(coverMapOf(world)).toBe(map); forgetCover(world.arena); expect(coverMapOf(world)).not.toBe(map);
    const way = map.path({ x: 0, y: 0, z: -7 }, { x: 0, y: 0, z: -10.6 })!; expect(way.length).toBeGreaterThan(3); expect(way.some((w) => Math.abs(w.x) > 1.6)).toBe(true);
  });
  it.each([1, 2, 3])('take different covers, keep away, surround and reload (seed %i)', (seed) => {
    const { world, p, foes } = gang(seed); let near = 0, hidden = 0, samples = 0, wide = 0, close = 0, reloads = 0, hits = 0; const shots = new Map<number, number>();
    world.events.on('reload', (e) => { if (e.phase === 'start') reloads++; }); world.events.on('hit', (h) => { if (h.target === p) hits++; }); world.events.on('projectile', ({ projectile: b }) => shots.set(b.owner.id, (shots.get(b.owner.id) ?? 0) + 1));
    run(world, 5);
    for (let i = 0; i < 110; i++) {
      run(world, 0.5); samples++; const live = foes, angles = live.map((f) => yawTo(p.position, f.position)); if (live.some((f) => flatDistance(f.position, p.position) < 4)) near++;
      hidden += live.filter((f) => f.cover).length / live.length; wide = Math.max(wide, ...angles.flatMap((a) => angles.map((b) => Math.abs(angleDelta(a, b))))); if (live.some((a) => live.some((b) => a !== b && flatDistance(a.position, b.position) < 1.6))) close++;
    }
    expect(near / samples).toBeLessThan(0.05); expect(hidden / samples).toBeGreaterThan(0.55); expect(wide).toBeGreaterThan(1.4); expect(close / samples).toBeLessThan(0.12); expect(reloads).toBeGreaterThan(2); expect(hits).toBeGreaterThan(5); expect(shots.size).toBe(4);
  });
  it('shoot only what is in the magazine', () => {
    const { world, foes } = gang(4), left = new Map(foes.map((f) => [f, f.gun!.ammo])); let bad = 0;
    world.events.on('projectile', ({ projectile: b }) => { const g = b.owner.gun; if (g && g.ammo < 0) bad++; }); run(world, 20); expect(bad).toBe(0); expect(foes.some((f) => f.gun!.ammo !== left.get(f))).toBe(true);
  });
  it('leave a cover that no longer hides them', () => {
    const { world, p, foes } = gang(6); run(world, 9); const f = foes.find((o) => o.cover)!, brain = f.brain as GunnerBrain, before = brain.spot; for (const o of foes) if (o !== f) world.remove(o);
    const yaw = f.cover!.yaw; p.position.x = f.position.x - Math.sin(yaw) * 6; p.position.z = f.position.z - Math.cos(yaw) * 6;
    expect(until(world, () => brain.spot !== before, 6)).toBe(true);
  });
  it('do not rush someone who hides', () => {
    const { world, p, foes } = gang(7); p.press({ type: 'cover' }); let near = 99; for (let i = 0; i < 100; i++) { run(world, 0.2); near = Math.min(near, ...foes.map((f) => flatDistance(f.position, p.position))); } expect(near).toBeGreaterThan(4);
  });
  it('keep their distance in the open too', () => {
    const world = new CombatWorld({ arena: boxes([]), seed: 2 }), p = shooter(world, 0, 0, { stats: { maxHealth: 1e6 } }), foes = spawnEncounter(world, 'gun_gang', { z: 6 }); for (const f of foes) f.awareness.set(p.id, 1); let hits = 0, near = 0; world.events.on('hit', () => hits++);
    run(world, 4); for (let i = 0; i < 100; i++) { run(world, 0.2); if (foes.some((f) => flatDistance(f.position, p.position) < 4)) near++; } expect(near).toBeLessThan(5); expect(hits).toBeGreaterThan(4);
  });
  it('are quick to think', () => { const { world } = gang(8), t = performance.now(); run(world, 30); expect(performance.now() - t).toBeLessThan(9000); });
});
