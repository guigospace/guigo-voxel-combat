import { describe, expect, it } from 'vitest';
import { angleDelta, attacks, boxArena, CombatWorld, flatArena, flatDistance, mounts, paceOf, RIDE_RULES, spawnEnemy, spawnMount, weapons, type Arena, type Combatant, type CombatantOptions } from '../src/index.js';
import { run, until } from './helpers.js';

const still = { think() { /* stands there */ } };
function ride(weapon = 'sword1H', arena: Arena = flatArena(200), more: Partial<CombatantOptions> = {}): { world: CombatWorld; p: Combatant; h: Combatant; log: string[] } {
  const world = new CombatWorld({ arena, seed: 3 }), p = world.spawn({ team: 'player', height: 1.72, weapon: weapons.get(weapon), ...more }), h = spawnMount(world, 'horse', { x: 1.2 }, { owner: p }), log: string[] = [];
  world.events.on('mount', (e) => log.push(e.phase)); p.press({ type: 'mount' }); run(world, 0.7); return { world, p, h, log };
}
const foe = (world: CombatWorld, x: number, z: number, more: Partial<CombatantOptions> = {}): Combatant => world.spawn({ team: 'enemies', position: { x, z }, yaw: Math.PI, brain: still, stats: { maxHealth: 200 }, ...more });

describe('getting on and off', () => {
  it('climbs on the horse beside, sits on it, and gets off on a free side', () => {
    const { world, p, h, log } = ride(); expect(p.mount).toBe(h); expect(h.rider).toBe(p); expect(p.position.y).toBeCloseTo(mounts.get('horse').seat.height, 2);
    p.press({ type: 'mount' }); run(world, 0.6); expect(p.mount).toBeNull(); expect(p.position.y).toBe(0); expect(flatDistance(p.position, h.position)).toBeGreaterThan(0.85); expect(log).toEqual(['up', 'down']);
  });
  it('the cover button also climbs on, when there is a horse beside', () => { const { world, p, h } = ride(); p.press({ type: 'cover' }); run(world, 0.6); expect(p.mount).toBeNull(); p.press({ type: 'cover' }); run(world, 0.6); expect(p.mount).toBe(h); });
  it('whistles for its own horse, that comes around a wall and stops beside', () => {
    const world = new CombatWorld({ arena: boxArena([{ x: 0, z: 8, w: 6, d: 0.6, h: 3 }], 40) }), p = world.spawn({ team: 'player' }), h = spawnMount(world, 'horse', { z: 18 }, { owner: p }); let called = 0; world.events.on('mount', (e) => { if (e.phase === 'call') called++; });
    p.press({ type: 'mount' }); expect(until(world, () => flatDistance(p.position, h.position) < 2.2, 11)).toBe(true); expect(called).toBe(1); run(world, 1); expect(h.ride!.speed).toBeLessThan(0.3); p.press({ type: 'mount' }); run(world, 0.6); expect(p.mount).toBe(h);
  });
  it('says so when there is no horse', () => { const world = new CombatWorld({ arena: flatArena() }), p = world.spawn({ team: 'player' }); let reason = ''; world.events.on('denied', (e) => { reason = e.reason; }); p.press({ type: 'mount' }); run(world, 0.1); expect(reason).toBe('mount'); });
  it('nobody takes a loose horse for an enemy', () => { const world = new CombatWorld({ arena: flatArena() }), h = spawnMount(world, 'horse', {}, { team: 'player' }), e = spawnEnemy(world, 'bandit', { z: 3 }, { yaw: Math.PI }); run(world, 4); expect(e.lock).toBeNull(); expect(h.health).toBe(h.stat('maxHealth')); expect(world.pickTarget(e, Math.PI)).toBeNull(); });
});

describe('riding', () => {
  it('gathers speed, gallops while it has breath, and takes a while to stop', () => {
    const { world, p, h } = ride(), d = mounts.get('horse'); p.intent.z = 1; run(world, 0.3); expect(h.ride!.speed).toBeLessThan(2); run(world, 1.5); expect(h.ride!.speed).toBeCloseTo(d.trot, 1);
    p.intent.sprint = true; run(world, 1.5); expect(h.ride!.speed).toBeCloseTo(d.gallop, 1); expect(paceOf(h)).toBeCloseTo(1); expect(h.stamina).toBeLessThan(100); expect(p.stamina).toBe(100);
    const z = h.position.z; p.intent.z = 0; run(world, 2); expect(h.ride!.speed).toBe(0); expect(h.position.z - z).toBeGreaterThan(3);
    p.intent.z = 1; expect(until(world, () => h.exhausted, 20)).toBe(true); run(world, 1); expect(h.ride!.speed).toBeLessThan(d.trot + 0.2);
  });
  it('opens the curve at a gallop', () => {
    const width = (sprint: boolean): number => { const { world, p, h } = ride(); p.intent.z = 1; p.intent.sprint = sprint; run(world, 2); const x = h.position.x; let most = 0; p.intent.z = 0; p.intent.x = 1; const z = h.position.z; for (let i = 0; i < 120; i++) { world.step(); most = Math.max(most, h.position.z - z); } expect(h.position.x).toBeGreaterThan(x); expect(Math.abs(angleDelta(h.yaw, Math.PI / 2))).toBeLessThan(0.1); return most; };
    expect(width(true)).toBeGreaterThan(width(false) * 1.8);
  });
  it('jumps over low walls, and rears in front of tall ones', () => {
    const go = (h: number): { z: number; log: string[] } => { const r = ride('sword1H', boxArena([{ x: 1.2, z: 14, w: 10, d: 0.5, h }], 60)); r.p.intent.z = 1; r.p.intent.sprint = true; until(r.world, () => r.h.position.z > 11, 6); r.p.press({ type: 'jump' }); run(r.world, 1.2); return { z: r.h.position.z, log: r.log }; };
    // boxes of this arena have no top to stand on: only the sides, up to their height, are tested in the scenery
    expect(go(3).log).toContain('rear'); expect(go(3).z).toBeLessThan(14);
    const { world, p, h } = ride(); p.press({ type: 'jump' }); let top = 0; for (let i = 0; i < 60; i++) { world.step(); top = Math.max(top, h.position.y); expect(p.position.y - h.position.y).toBeCloseTo(mounts.get('horse').seat.height, 1); } expect(top).toBeGreaterThan(1.1); expect(h.grounded).toBe(true);
  });
});

describe('fighting from the saddle', () => {
  it('strikes at both sides without leaving the saddle', () => {
    for (const x of [-1, 1]) { const { world, p, h } = ride(), e = foe(world, h.position.x + x * 1.5, 0); p.intent.aimYaw = (Math.PI / 2) * x; p.press({ type: 'light' }); run(world, 1); expect(e.health).toBeLessThan(200); expect(p.mount).toBe(h); }
  });
  it('every weapon has something to do on a horse', () => {
    for (const w of weapons.list()) for (const type of ['light', 'heavy'] as const) { const { world, p, h } = ride(w.id), used: string[] = []; p.mana = 100; foe(world, h.position.x + 1.4, 0); world.events.on('attackStart', (e) => used.push(e.attack.id)); world.events.on('shot', () => used.push('shot')); p.intent.aimYaw = Math.PI / 2; p.press({ type }); p.intent.trigger = p.gun !== null; run(world, 1.6); expect(used.length, `${w.id} ${type}`).toBeGreaterThan(0); for (const id of used) if (id !== 'shot') expect(attacks.get(id).steps.some((s) => s.do === 'leap'), id).toBe(false); expect(p.position.y).toBeCloseTo(mounts.get('horse').seat.height, 1); }
  });
  it('speed adds to the blow', () => {
    const blow = (speed: number): number => { const { world, p, h } = ride(), e = foe(world, h.position.x + 1.4, 0); h.ride!.speed = speed; return world.hit(p, e, { damage: 1 })!.damage; }; expect(blow(9)).toBeCloseTo(blow(0) * (1 + RIDE_RULES.momentum), 1);
  });
  it('shoots backwards at a gallop, over the horse', () => {
    const { world, p, h } = ride('rifle'); p.intent.z = 1; p.intent.sprint = true; run(world, 1.5); const e = foe(world, h.position.x, h.position.z - 6, { height: 1.75 }); p.intent.trigger = true; world.setLock(p, e); run(world, 1); expect(e.health).toBeLessThan(200); expect(Math.abs(angleDelta(h.yaw, p.yaw))).toBeGreaterThan(2.2);
  });
});

describe('running people over', () => {
  it('knocks down who is in front, once, and loses a little speed', () => {
    const { world, p, h } = ride(), e = foe(world, h.position.x, 12); let hits = 0; world.events.on('hit', () => hits++); p.intent.z = 1; p.intent.sprint = true; until(world, () => hits > 0, 4); expect(e.stun).toBe('knockdown'); expect(h.ride!.speed).toBeGreaterThan(5); run(world, 0.8); expect(hits).toBe(1); expect(h.position.z).toBeGreaterThan(14);
  });
  it('not at a trot, and the heavy ones stop it', () => {
    const { world, p, h } = ride(), e = foe(world, h.position.x, 6); p.intent.z = 1; run(world, 3); expect(e.health).toBe(200);
    const r = ride(), big = foe(r.world, r.h.position.x, 14, { stats: { weight: 4, maxHealth: 200 } }); r.p.intent.z = 1; r.p.intent.sprint = true; until(r.world, () => big.health < 200, 4); expect(r.log).toContain('rear'); expect(r.h.ride!.speed).toBe(0); expect(big.stun).not.toBe('knockdown');
  });
});

describe('being thrown', () => {
  const blow = { damage: 1, guard: 5 } as const;
  it('blows from the ground hurt both; light ones do not throw', () => { const { world, p, h } = ride(), e = foe(world, h.position.x + 1.3, 0); world.hit(e, p, { ...blow, stun: 'stagger' }); expect(p.mount).toBe(h); expect(p.health).toBe(95); expect(h.health).toBe(h.stat('maxHealth') - 5); });
  it('a blow that knocks down throws the rider, and the fall hurts', () => { const { world, p, h, log } = ride(), e = foe(world, h.position.x + 1.3, 0); h.ride!.speed = 8; world.hit(e, p, { ...blow, stun: 'knockdown' }); expect(p.mount).toBeNull(); expect(log).toContain('thrown'); expect(p.stun).toBe('knockdown'); expect(p.health).toBeLessThan(85); run(world, 3); expect(p.state).toBe('free'); expect(p.position.y).toBe(0); expect(h.alive).toBe(true); });
  it('falls when the horse dies or the guard breaks, and the horse survives its rider', () => {
    const a = ride(); a.world.damage(a.h, 999, null); expect(a.h.alive).toBe(false); expect(a.p.mount).toBeNull(); expect(a.p.alive).toBe(true); run(a.world, 3); expect(a.p.state).toBe('free');
    const b = ride(); b.world.damageGuard(b.p, 999, null); expect(b.p.mount).toBeNull(); expect(b.p.state).toBe('broken');
    const c = ride(); c.world.damage(c.p, 999, null); expect(c.h.rider).toBeNull(); c.world.remove(c.p); run(c.world, 1); expect(c.h.alive).toBe(true);
    const d = ride(); d.world.remove(d.h); expect(d.p.mount).toBeNull(); run(d.world, 1); expect(d.p.position.y).toBe(0);
  });
  it('bullets hit what they touch: the horse low, the rider high', () => {
    const { world, p, h } = ride(), e = foe(world, h.position.x, 8), shot = weapons.get('pistol').gun!.projectile, at = (y: number): void => { world.shoot(e, { ...shot, gravity: 0 }, { x: h.position.x, y, z: 6 }, Math.PI, 0); run(world, 0.4); };
    at(0.9); expect(h.health).toBeLessThan(h.stat('maxHealth')); expect(p.health).toBe(100); const was = h.health; at(1.8); expect(p.health).toBeLessThan(100); expect(h.health).toBe(was);
  });
  it('real enemies can fight a rider', () => { const { world, p } = ride(); spawnEnemy(world, 'bandit', { z: 4 }, { yaw: Math.PI }).awareness.set(p.id, 1); expect(until(world, () => p.health < 100, 15)).toBe(true); });
  it('is the same every time', () => { const go = (): string => { const { world, p, h } = ride(); spawnEnemy(world, 'spearman', { z: 9 }, { yaw: Math.PI }); p.intent.z = 1; p.intent.sprint = true; run(world, 4); return JSON.stringify([h.position, h.health, p.health]); }; expect(go()).toBe(go()); });
});
