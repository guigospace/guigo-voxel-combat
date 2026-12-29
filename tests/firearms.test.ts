import { describe, expect, it } from 'vitest';
import { addAmmo, CombatWorld, flatArena, FIREARMS, GUN_RULES, scoped, sights, spreadOf, weapons, type Combatant, type CombatantOptions } from '../src/index.js';
import { run } from './helpers.js';

const setup = (id: string, distance = 6, more: Partial<CombatantOptions> = {}): { world: CombatWorld; a: Combatant; b: Combatant; shots: number[] } => {
  const world = new CombatWorld({ arena: flatArena(200) }), a = world.spawn({ team: 'a', height: 1.7, weapon: weapons.get(id), ...more });
  const b = world.spawn({ team: 'b', height: 1.7, position: { z: distance }, yaw: Math.PI, stats: { maxHealth: 1e5, maxGuard: 1e6, poise: 9, weight: 1e6 } }), shots: number[] = [];
  world.events.on('shot', () => shots.push(world.time));
  return { world, a, b, shots };
};
/** Points at a height of the target. */
const point = (a: Combatant, b: Combatant, part: number): void => { const d = Math.hypot(b.position.x - a.position.x, b.position.z - a.position.z) - a.radius - 0.3; a.intent.aimYaw = Math.atan2(b.position.x - a.position.x, b.position.z - a.position.z); a.intent.aimPitch = Math.atan2(b.position.y + b.height * part - a.position.y - a.height * 0.78, d); };

describe('firearms', () => {
  it('has the seven of the character package, each with a model and sights that exist', () => {
    expect(FIREARMS.map((w) => w.id)).toEqual(['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'rocketLauncher', 'minigun']);
    for (const w of FIREARMS) for (const s of w.gun!.sights) expect(sights.has(s), w.id).toBe(true);
  });
  it('automatic ones respect the rate, and the others shoot once per press', () => {
    const r = setup('rifle'); r.a.intent.trigger = true; run(r.world, 2); expect(r.shots.length).toBeGreaterThanOrEqual(17); expect(r.shots.length).toBeLessThanOrEqual(19);
    const p = setup('pistol'); p.a.intent.trigger = true; run(p.world, 1); expect(p.shots).toHaveLength(1);
    p.a.intent.trigger = false; run(p.world, 0.1); p.a.intent.trigger = true; run(p.world, 0.2); expect(p.shots).toHaveLength(2);
  });
  it('empties the magazine, reloads by itself from the reserve and stops with nothing left', () => {
    const { world, a, shots } = setup('smg'), g = a.gun!; g.reserve = 10; a.intent.trigger = true; run(world, 3.2);
    expect(shots).toHaveLength(32); expect(g.reload).toBeGreaterThanOrEqual(0); run(world, 4); expect(shots).toHaveLength(42); expect(g.ammo + g.reserve).toBe(0);
    let denied = 0; world.events.on('denied', (e) => { if (e.reason === 'ammo') denied++; }); run(world, 0.5); expect(denied).toBeGreaterThan(0);
  });
  it('keeps the rounds of a partial reload, and a stagger cancels it', () => {
    const { world, a } = setup('rifle'), g = a.gun!; g.ammo = 10; a.press({ type: 'reload' }); run(world, 1); expect(g.ammo).toBe(10);
    world.stagger(a, 'stagger', 0); run(world, 0.05); expect(g.reload).toBe(-1); run(world, 2); expect(g.ammo).toBe(10);
    a.press({ type: 'reload' }); run(world, 2.2); expect(g.ammo).toBe(30); expect(g.reserve).toBe(100);
  });
  it('the shotgun takes shell by shell and a shot interrupts', () => {
    const { world, a, shots } = setup('shotgun'), g = a.gun!; g.ammo = 1; a.press({ type: 'reload' }); run(world, 1.1); expect(g.ammo).toBe(3);
    a.press({ type: 'light' }); run(world, 0.2); expect(shots).toHaveLength(1); expect(g.reload).toBe(-1); expect(g.ammo).toBe(2);
  });
  it('is more precise aiming, crouched and lying, and less while moving', () => {
    const { world, a } = setup('rifle', 40), hip = spreadOf(a); a.intent.guard = true; run(world, 0.5); const aim = spreadOf(a); expect(aim).toBeLessThan(hip * 0.3);
    a.intent.crouch = true; run(world, 0.2); const low = spreadOf(a); expect(low).toBeLessThan(aim);
    a.intent.x = 1; run(world, 0.4); expect(spreadOf(a)).toBeGreaterThan(low); a.intent.x = 0; a.intent.crouch = false; a.intent.prone = true; run(world, 1.6); expect(a.prone).toBe(true); expect(spreadOf(a)).toBeLessThan(low);
  });
  it('the head takes more, and distance takes away', () => {
    const hurt = (id: string, distance: number, part: number): number => { const { world, a, b } = setup(id, distance); a.intent.guard = true; point(a, b, part); run(world, 0.6); a.press({ type: 'light' }); run(world, 1.2); return 1e5 - b.health; };
    expect(hurt('sniper', 20, 0.9)).toBeCloseTo(110, 0); expect(hurt('sniper', 20, 0.5)).toBeCloseTo(50, 0);
    expect(hurt('pistol', 40, 0.5)).toBeLessThan(hurt('pistol', 6, 0.5) * 0.7);
  });
  it('shoots while walking, without leaving the free state, and turns to where it shoots', () => {
    const { world, a, shots } = setup('smg'); a.intent.x = 1; a.intent.aimYaw = 0; a.intent.trigger = true; run(world, 1); expect(shots.length).toBeGreaterThan(9); expect(a.position.x).toBeGreaterThan(1); expect(Math.abs(a.yaw)).toBeLessThan(0.1); expect(a.state).toBe('free');
  });
  it('hits with the stock up close, held or not', () => { for (const command of [{ type: 'heavy' }, { type: 'charge', heavy: true }] as const) { const { world, a, b } = setup('rifle', 1.2); a.intent.charge = command.type === 'charge'; a.press(command); run(world, 0.8); expect(1e5 - b.health, command.type).toBeGreaterThan(10); } });
  it('the minigun turns before it shoots', () => { const { world, a, shots } = setup('minigun'); a.intent.trigger = true; run(world, 0.6); expect(shots).toHaveLength(0); run(world, 0.6); expect(shots.length).toBeGreaterThan(5); });
  it('the missile bursts and reaches who is around', () => {
    const { world, a, b } = setup('rocketLauncher', 10), c = world.spawn({ team: 'b', position: { x: 2, z: 11 } }); point(a, b, 0.5); a.intent.guard = true; run(world, 0.4); a.press({ type: 'light' }); run(world, 1); expect(b.health).toBeLessThan(1e5); expect(c.health).toBeLessThan(100);
  });
  it('scopes look through the glass only when the sight is at the eye', () => {
    const { world, a } = setup('sniper'); expect(scoped(a)).toBe(false); a.intent.guard = true; run(world, 0.6); expect(scoped(a)).toBe(true);
    a.press({ type: 'sight' }); a.press({ type: 'sight' }); run(world, 0.1); a.press({ type: 'sight' }); run(world, 0.6); expect(a.gun!.sight).toBe(2); expect(scoped(a)).toBe(false);
  });
  it('whoever falls gives ammunition', () => { const { world, a, b } = setup('rifle'); world.kill(b, a); expect(a.gun!.reserve).toBe(120 + 30 * GUN_RULES.ammoOnKill); addAmmo(world, a, 1e4); expect(a.gun!.reserve).toBe(180); });
  it('changes weapons, and each magazine stays as it was', () => {
    const { world, a, shots } = setup('smg', 6, { loadout: [{ weapon: weapons.get('smg') }, { weapon: weapons.get('sword1H'), offhand: weapons.get('shield') }] });
    a.intent.trigger = true; run(world, 0.5); a.intent.trigger = false; const left = a.gun!.ammo; expect(left).toBeLessThan(32);
    a.press({ type: 'swap' }); run(world, 0.1); expect(a.weapon!.id).toBe('sword1H'); expect(a.offhand!.id).toBe('shield'); expect(a.gun).toBeNull();
    a.press({ type: 'light' }); run(world, 0.2); expect(a.attack).toBeNull(); run(world, 0.4); expect(a.attack?.definition.id).toBe('sword1H_light1');
    run(world, 1); a.press({ type: 'swap', slot: 0 }); run(world, 0.1); expect(a.gun!.ammo).toBe(left); void shots;
  });
});

describe('lying down', () => {
  it('takes a moment, crawls slowly and passes under shots at standing height', () => {
    const { world, a, b } = setup('rifle', 10); a.intent.prone = true; run(world, 0.1); expect(a.prone).toBe(true); a.intent.z = 1; run(world, 0.3); expect(Math.abs(a.position.z)).toBeLessThan(0.05);
    run(world, 1.4); expect(a.position.z).toBeGreaterThan(0.3); expect(a.position.z).toBeLessThan(1.6); a.intent.z = 0;
    b.team = 'c'; world.shoot(b, weapons.get('rifle').gun!.projectile, { x: 0, y: 1.2, z: 6 }, Math.PI, 0); run(world, 0.4); expect(a.health).toBe(100);
    world.shoot(b, weapons.get('rifle').gun!.projectile, { x: 0, y: 0.3, z: 6 }, Math.PI, 0); run(world, 0.4); expect(a.health).toBeLessThan(100); expect(a.prone).toBe(true);
  });
  it('shoots lying; jumping only gets up; a strong blow too', () => {
    const { world, a, shots } = setup('rifle'); a.intent.prone = true; run(world, 1); a.press({ type: 'light' }); run(world, 0.1); expect(shots).toHaveLength(1);
    a.intent.prone = false; a.press({ type: 'jump' }); run(world, 0.2); expect(a.prone).toBe(false); expect(a.grounded).toBe(true); expect(a.position.y).toBe(0);
    a.intent.prone = true; run(world, 1.5); a.intent.prone = false; a.press({ type: 'dodge' }); run(world, 0.7); expect(a.state).toBe('dodge'); run(world, 1);
    a.intent.prone = true; run(world, 1); world.stagger(a, 'knockdown', 0); run(world, 0.05); expect(a.prone).toBe(false);
  });
  it('raycast finds the body in its posture', () => {
    const { world, a, b } = setup('rifle', 10); expect(world.raycast(a, { x: 0, y: 1.3, z: 0 }, 0, 0, 50)).toBeCloseTo(9.65, 1); b.prone = true; expect(world.raycast(a, { x: 0, y: 1.3, z: 0 }, 0, 0, 50)).toBe(50);
  });
});
