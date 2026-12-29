import { describe, expect, it } from 'vitest';
import { boxArena, CombatWorld, flatDistance, grenadeAim, spawnEnemy, throwPath, THROW_RULES, weapons, type Box, type Combatant } from '../src/index.js';
import { run } from './helpers.js';

const LOW = (x: number, z: number, w = 3, d = 0.6): Box => ({ x, z, w, d, h: 1.2 });
const still = { think() { /* nothing */ } };
const thrower = (world: CombatWorld, more = {}): Combatant => world.spawn({ team: 'player', height: 1.75, weapon: weapons.get('rifle'), stats: { maxHealth: 1000 }, grenades: 3, ...more });
const foe = (world: CombatWorld, x: number, z: number): Combatant => world.spawn({ team: 'enemies', height: 1.75, position: { x, z }, stats: { maxHealth: 40 }, brain: still });
/** Looks at a point of the ground at this distance. */
const look = (c: Combatant, distance: number): void => { c.intent.aimPitch = -Math.atan2(THROW_RULES.eye, distance); };

describe('fast bullets and walls', () => {
  // the wall sits at a different part of a step each time
  it.each([0, 0.2, 0.4, 0.6, 0.8, 1, 1.2])('a precise shot does not go through what hides the body (%d m)', (more) => {
    const world = new CombatWorld({ arena: boxArena([LOW(0, 1)]) }), p = thrower(world), e = spawnEnemy(world, 'marksman', { z: 14 + more }, { yaw: Math.PI, brain: still });
    p.press({ type: 'cover' }); run(world, 0.5); expect(p.crouching).toBe(true); let hits = 0; world.events.on('hit', () => hits++); world.setLock(e, p); e.press({ type: 'attack', attack: 'heavy_snipe' }); run(world, 4); expect(hits).toBe(0);
  });
  it('still hits who stands in the open', () => {
    const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world), e = spawnEnemy(world, 'marksman', { z: 14 }, { yaw: Math.PI, brain: still }); let hits = 0; world.events.on('hit', () => hits++); world.setLock(e, p); e.press({ type: 'attack', attack: 'heavy_snipe' }); run(world, 4); expect(hits).toBe(1);
  });
});

describe('hiding after a shot', () => {
  it('is down again a moment after the last bullet', () => {
    const world = new CombatWorld({ arena: boxArena([LOW(0, 1)]) }), p = thrower(world); p.press({ type: 'cover' }); run(world, 0.4); p.intent.trigger = true; run(world, 0.6); expect(p.crouching).toBe(false);
    p.intent.trigger = false; run(world, 0.2); expect(p.crouching).toBe(true); run(world, 0.1); expect(p.cover!.out).toBe(0);
  });
});

describe('the lock passes on', () => {
  it('to the enemy nearest to where the last one was', () => {
    const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world), a = foe(world, 0, 6), b = foe(world, 2, 6), c = foe(world, 0, -6); world.setLock(p, a); world.kill(a, p); expect(p.lock).toBe(b); world.kill(b, p); expect(p.lock).toBe(c); world.kill(c, p); expect(p.lock).toBeNull();
  });
  it('waits a little for one that is hidden, unless the player lets go', () => {
    const scene = (): { world: CombatWorld; p: Combatant; b: Combatant } => { const world = new CombatWorld({ arena: boxArena([{ x: 5, z: 6, w: 3, d: 0.5, h: 2.4 }]) }), p = thrower(world), a = foe(world, 0, 6), b = foe(world, 6, 8); world.setLock(p, a); world.kill(a, p); return { world, p, b }; };
    const one = scene(); expect(one.p.lock).toBeNull(); run(one.world, 0.5); one.b.position.x = -2; run(one.world, 0.1); expect(one.p.lock).toBe(one.b);
    const two = scene(); run(two.world, 5); two.b.position.x = -2; run(two.world, 0.2); expect(two.p.lock).toBeNull();
  });
  it('not for enemies, whose brains choose', () => { const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world), q = thrower(world, { position: { x: 2 } }), e = foe(world, 0, 6); world.setLock(e, p); world.kill(p, e); expect(e.lock).toBeNull(); expect(q.alive).toBe(true); });
});

describe('grenades', () => {
  it('aims while held, throws when let go, and lands where it said', () => {
    for (const distance of [4, 9, 15, 19]) {
      const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world); look(p, distance); p.intent.throw = true; run(world, 1); expect(p.throwing?.phase).toBe('aim'); expect(world.projectiles).toHaveLength(0); expect(p.grenades).toBe(3);
      const said = throwPath(world, p)!.end; expect(said.z).toBeCloseTo(distance, 0); let landed = { x: 99, y: 0, z: 99 }; world.events.on('zone', ({ zone }) => { landed = { ...zone.position }; });
      p.intent.throw = false; p.press({ type: 'throw' }); run(world, 3); expect(flatDistance(landed, said)).toBeLessThan(0.05); expect(p.grenades).toBe(2); expect(p.throwing).toBeNull();
    }
  });
  it('a tap, another aim or a pause throws nothing', () => {
    const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world); let why = ''; world.events.on('denied', (e) => { why = e.reason; }); look(p, 8);
    p.intent.throw = true; run(world, 0.05); p.intent.throw = false; p.press({ type: 'throw' }); run(world, 0.5); expect(why).toBe('hold');
    p.intent.throw = true; run(world, 0.5); p.intent.guard = true; run(world, 0.1); expect(p.throwing).toBeNull(); run(world, 0.3); expect(p.throwing).toBeNull(); p.intent.throw = p.intent.guard = false; p.press({ type: 'throw' }); run(world, 0.5);
    p.intent.throw = true; run(world, 0.5); p.intent.throw = false; run(world, 0.5); expect(p.throwing).toBeNull(); expect(p.grenades).toBe(3); expect(world.projectiles).toHaveLength(0);
    p.grenades = 0; p.intent.throw = true; run(world, 0.2); expect(why).toBe('grenade'); expect(p.throwing).toBeNull();
  });
  it('warns who will be caught, and hurts exactly those', () => {
    const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world), near = foe(world, 2, 11), far = foe(world, 7, 10); look(p, 10); p.intent.throw = true; run(world, 0.4); expect(throwPath(world, p)!.caught).toEqual([near]);
    p.intent.throw = false; p.press({ type: 'throw' }); run(world, 3); expect(near.health).toBeLessThan(40); expect(far.health).toBe(40);
  });
  it('hurts the same with any weapon in the hands', () => {
    const [a, b] = ['rifle', 'axe2H'].map((id) => { const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world, { weapon: weapons.get(id) }), e = foe(world, 0, 10); e.base.maxHealth = e.health = 1000; look(p, 10); p.intent.throw = true; run(world, 0.4); p.intent.throw = false; p.press({ type: 'throw' }); let zone = 0; world.events.on('hit', (h) => { if (h.spec.stun === 'launch') zone = h.damage; }); run(world, 3); return zone; }); expect(a).toBeGreaterThan(20); expect(a).toBeCloseTo(b!, 3);
  });
  it('goes over a low wall without showing the body, to the one who is locked', () => {
    const world = new CombatWorld({ arena: boxArena([LOW(0, 1), LOW(0, 11)]) }), p = thrower(world), e = foe(world, 0, 12); e.crouching = true; p.press({ type: 'cover' }); run(world, 0.4); world.setLock(p, e); p.intent.throw = true;
    for (let i = 0; i < 40; i++) { world.step(); expect(p.crouching).toBe(true); } expect(grenadeAim(p).distance).toBeGreaterThan(11); p.intent.throw = false; p.press({ type: 'throw' }); run(world, 3); expect(e.health).toBeLessThan(40);
  });
  it('steps out of a tall wall to throw', () => {
    const world = new CombatWorld({ arena: boxArena([{ x: 0, z: 1, w: 3, d: 0.5, h: 2.4 }]) }), p = thrower(world, { position: { x: 1.1 } }); p.press({ type: 'cover' }); run(world, 0.4); look(p, 12); p.intent.throw = true; run(world, 0.5); expect(p.cover?.peek).toBe('left'); expect(throwPath(world, p)!.end.z).toBeGreaterThan(10);
  });
  it('being interrupted keeps the grenade', () => { const world = new CombatWorld({ arena: boxArena([]) }), p = thrower(world); look(p, 9); p.intent.throw = true; run(world, 0.4); world.stagger(p, 'stagger', 0, 0); run(world, 0.05); expect(p.throwing).toBeNull(); expect(p.grenades).toBe(3); });
});
