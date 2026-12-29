import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { boxArena, CombatWorld, createMagicSystem, enemies, flatArena, flatDistance, heightOf, mounts, Party, spawnEncounter, spawnEnemy, spawnMount, weapons, type Arena, type Combatant, type CombatantOptions } from '../src/index.js';
import { createActor } from '../src/three/actor/index.js';
import { run, until } from './helpers.js';

const still = { think() { /* stands there */ } };
const make = (arena: Arena = flatArena(300), seed = 4): CombatWorld => { const w = new CombatWorld({ arena, seed }); w.use(createMagicSystem()); return w; };
function up(world: CombatWorld, id: string, more: Partial<CombatantOptions> = {}): { p: Combatant; m: Combatant } {
  const p = world.spawn({ team: 'player', height: 1.72, weapon: weapons.get('sword1H'), stats: { maxHealth: 300 }, ...more }), m = spawnMount(world, id, { x: 1.3 }, { owner: p }); p.press({ type: 'mount' }); run(world, 0.7); expect(p.mount).toBe(m); return { p, m };
}
const foe = (world: CombatWorld, x: number, z: number, more: Partial<CombatantOptions> = {}): Combatant => world.spawn({ team: 'enemies', height: 1.7, position: { x, z }, yaw: Math.PI, brain: still, stats: { maxHealth: 400 }, ...more });
const climb = (world: CombatWorld, p: Combatant, high: number): void => { p.press({ type: 'jump' }); run(world, 0.1); p.intent.rise = 1; expect(until(world, () => heightOf(world, p) >= high, 9)).toBe(true); p.intent.rise = 0; };

describe('the wolf', () => {
  it('bites by itself who is in front, and not who is behind', () => {
    const w = make(), { p, m } = up(w, 'dire_wolf'), a = foe(w, m.position.x, 2.2), b = foe(w, m.position.x, -2.2); run(w, 4); expect(a.health).toBeLessThan(390); expect(b.health).toBe(400); expect(p.attack).toBeNull();
  });
  it('turns tighter than a horse at a gallop', () => {
    const wide = (id: string): number => { const w = make(), { p, m } = up(w, id); p.intent.z = 1; p.intent.sprint = true; run(w, 2.5); const z = m.position.z; p.intent.z = 0; p.intent.x = 1; let most = 0; for (let i = 0; i < 90; i++) { w.step(); most = Math.max(most, m.position.z - z); } return most; };
    expect(wide('dire_wolf')).toBeLessThan(wide('horse') * 0.8);
  });
  it('fights beside who got down, and then comes back', () => {
    const w = make(), { p, m } = up(w, 'dire_wolf'); p.press({ type: 'mount' }); run(w, 0.8); expect(p.mount).toBeNull(); const e = foe(w, 5, 3); w.setLock(p, e); run(w, 6); expect(e.health).toBeLessThan(400); expect(flatDistance(m.position, e.position)).toBeLessThan(3);
    w.damage(e, 9999, p); p.position.x = -14; run(w, 6); expect(flatDistance(m.position, p.position)).toBeLessThan(6);
  });
  it('a horse stays where it was left', () => { const w = make(), { p, m } = up(w, 'horse'); p.press({ type: 'mount' }); run(w, 0.8); const at = { ...m.position }; p.position.x = -14; run(w, 4); expect(flatDistance(m.position, at)).toBeLessThan(0.3); });
});

describe('flying', () => {
  it('takes off with a jump, climbs, stays there, and lands when told to', () => {
    const w = make(), { p, m } = up(w, 'great_eagle'); p.press({ type: 'jump' }); run(w, 2); expect(m.ride!.aloft).toBe(true); expect(heightOf(w, p)).toBeGreaterThan(0.8); expect(heightOf(w, p)).toBeLessThan(2.5);
    p.intent.rise = 1; run(w, 2); p.intent.rise = 0; run(w, 1); const h = heightOf(w, p); expect(h).toBeGreaterThan(6); run(w, 2); expect(heightOf(w, p)).toBeCloseTo(h, 0); expect(p.position.y - m.position.y).toBeCloseTo(m.ride!.definition.seat.height, 1);
    p.intent.rise = -1; expect(until(w, () => !m.ride!.aloft, 4)).toBe(true); expect(m.position.y).toBe(0); expect(m.grounded).toBe(true); expect(p.mount).toBe(m);
  });
  it('never passes its ceiling, and is faster in the air', () => {
    const w = make(), { p, m } = up(w, 'great_eagle', {}), f = m.ride!.definition.fly!; m.base.maxStamina = m.stamina = 900; climb(w, p, 8); p.intent.rise = 1; p.intent.z = 1; p.intent.sprint = true; run(w, 5); expect(heightOf(w, p)).toBeLessThan(f.ceiling + 0.8); expect(m.ride!.speed).toBeCloseTo(f.speed, 1);
  });
  it('out of breath it glides down, and rests on the ground', () => {
    const w = make(), { p, m } = up(w, 'great_eagle'); climb(w, p, 6); p.intent.z = 1; p.intent.sprint = true; expect(until(w, () => m.exhausted, 40)).toBe(true); p.intent.rise = 1; expect(until(w, () => !m.ride!.aloft, 12)).toBe(true); p.intent.z = 0; expect(p.health).toBe(300); run(w, 6); expect(m.stamina).toBeGreaterThan(60);
  });
  it('a dive runs people over', () => {
    const w = make(), { p, m } = up(w, 'great_eagle'); climb(w, p, 6); const e = foe(w, m.position.x, 29); p.intent.z = 1; p.intent.sprint = true; until(w, () => m.position.z > 14, 6); p.intent.rise = -1; until(w, () => m.position.z > 32, 4); expect(e.health).toBeLessThan(380); expect(['knockdown', 'launch', 'none']).toContain(e.stun);
  });
  it('jumping off falls on somebody with a blow, unhurt; being thrown from high hurts', () => {
    const w = make(), { p, m } = up(w, 'great_eagle'); climb(w, p, 7); p.press({ type: 'mount' }); run(w, 0.1); expect(p.mount).toBeNull(); expect(p.position.y).toBeGreaterThan(5); p.press({ type: 'heavy' }); run(w, 3); expect(p.position.y).toBe(0); expect(p.health).toBe(300); expect(until(w, () => !m.ride!.aloft, 8)).toBe(true);
    const thrown = (high: number): number => { const v = make(), r = up(v, 'great_eagle'); if (high) climb(v, r.p, high); v.stagger(r.p, 'knockdown', 0, 0, undefined, true); return 300 - r.p.health; }; expect(thrown(8)).toBeGreaterThan(thrown(0) + 12);
  });
  it('a hard wound makes it drop for a moment, and weight brings it down', () => {
    const w = make(), { p, m } = up(w, 'great_eagle'); climb(w, p, 9); const e = foe(w, 40, 0), h = heightOf(w, p); w.hit(e, m, { damage: 3 }, { from: { x: 40, y: 2, z: 0 } }); run(w, 0.7); expect(heightOf(w, p)).toBeLessThan(h - 2); w.applyEffect(p, 'heavy', e); expect(until(w, () => !m.ride!.aloft, 4)).toBe(true); p.press({ type: 'jump' }); run(w, 0.3); expect(m.ride!.aloft).toBe(false);
  });
  it('comes over a wall when called from far', () => {
    const w = make(boxArena([{ x: 0, z: 15, w: 80, d: 1, h: 3 }], 60)), p = w.spawn({ team: 'player' }), m = spawnMount(w, 'great_eagle', { z: 28 }, { owner: p }); p.press({ type: 'mount' }); let flew = false; until(w, () => { flew ||= m.ride!.aloft; return flatDistance(p.position, m.position) < 5; }, 11); run(w, 3); expect(flew).toBe(true); expect(m.ride!.aloft).toBe(false); expect(flatDistance(p.position, m.position)).toBeLessThan(6);
  });
  it('the group flies as high as the leader, and lands with it', () => {
    const w = make(), { p } = up(w, 'great_eagle'), party = new Party(w, p), g = party.add('marksman', { mount: 'great_eagle' }); expect(until(w, () => g.mount !== null, 6)).toBe(true); climb(w, p, 7); p.intent.z = 1; run(w, 4); expect(Math.abs(heightOf(w, g) - heightOf(w, p))).toBeLessThan(2.5); expect(flatDistance(g.position, p.position)).toBeLessThan(18);
    p.intent.z = 0; p.intent.rise = -1; expect(until(w, () => !g.mount!.ride!.aloft, 8)).toBe(true); p.press({ type: 'mount' }); expect(until(w, () => !g.mount, 5)).toBe(true); run(w, 0.7); expect(g.position.y).toBeLessThan(0.1);
  });
});

describe('against and by those who fly', () => {
  it('who has only a blade throws stones up', () => {
    const w = make(), { p, m } = up(w, 'great_eagle'); climb(w, p, 5); const e = spawnEnemy(w, 'bandit', { x: m.position.x, z: 7 }, { yaw: Math.PI }); e.awareness.set(p.id, 1); const used = new Set<string>(); w.events.on('attackStart', (a) => { if (a.attacker === e) used.add(a.attack.id); }); m.stamina = m.base.maxStamina = 900; run(w, 12); expect([...used]).toEqual(['stone_throw']); expect(p.health + m.health).toBeLessThan(300 + m.stat('maxHealth'));
  });
  it.each(['sky_archer', 'sky_lancer', 'wolf_rider'])('%s hurts, and can be reached', (id) => {
    const w = make(), p = w.spawn({ team: 'player', height: 1.72, weapon: weapons.get('sword1H'), stats: { maxHealth: 4000 } }), e = spawnEnemy(w, id, { z: 16 }, { yaw: Math.PI }); e.awareness.set(p.id, 1); let top = 0, low = 0; const air = mounts.get(enemies.get(id).mount!).fly;
    for (let i = 0; i < 45 * 60; i++) { w.step(); const h = heightOf(w, e); top = Math.max(top, h); if (h < 1.6 && flatDistance(e.position, p.position) < 9) low++; } expect(p.health).toBeLessThan(3985); if (air) expect(top).toBeGreaterThan(2); expect(low).toBeGreaterThan(30);
  });
  it.each(['wolf_riders', 'sky_riders'])('the encounter %s runs with a group', (id) => {
    const w = make(flatArena(300), 9), { p } = up(w, 'dire_wolf'), party = new Party(w, p); for (const r of ['guardian', 'marksman', 'healer']) party.add(r, { mount: 'dire_wolf' }); const foes = spawnEncounter(w, id, {}); for (const e of foes) e.awareness.set(p.id, 1); run(w, 40); expect(foes.filter((e) => !e.alive).length).toBeGreaterThan(1);
  });
});

describe('bodies', () => {
  it.each(['dire_wolf', 'raid_wolf', 'great_eagle', 'raid_wyvern'])('sits on the back of the %s, not inside it', (id) => {
    const w = make(), p = w.spawn({ team: 'player', height: 1.72, weapon: weapons.get('sword1H') }), m = spawnMount(w, id, { x: 1.4 }, { owner: p }), body = createActor(m, mounts.get(id).body), hero = createActor(p, { kind: 'character', scale: 1.22, config: {} }), go = (s: number): void => { for (let t = 0; t < s; t += 1 / 60) { w.update(1 / 60); body.update(1 / 60); hero.update(1 / 60); } };
    p.press({ type: 'mount' }); go(1.5); const feet = hero.group.children.find((o) => o.visible)!; expect(Math.abs(feet.position.y - p.position.y)).toBeLessThan(0.1); const saddle = body.group.getObjectByName('Corpo')!.getWorldPosition(new Vector3()); expect(Number.isFinite(saddle.y)).toBe(true);
    expect(Math.abs(mounts.get(id).seat.forward)).toBeLessThan(0.4); if (mounts.get(id).fly) { p.press({ type: 'jump' }); go(1.5); expect(m.ride!.aloft).toBe(true); const f = hero.group.children.find((o) => o.visible)!; expect(Math.abs(f.position.y - p.position.y)).toBeLessThan(0.35); }
  });
});
