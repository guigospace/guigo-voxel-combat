import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from 'guigo-voxel-character-creator';
import { CombatWorld, flatArena, MOTIONS, STEP, type BodySpec, type Combatant, type WeaponDefinition } from '../src/core/index.js';
import { createActor } from '../src/three/actor/index.js';

const WEAPONS = ['', 'sword1H', 'dagger', 'spear', 'sword2H', 'axe2H', 'bow', 'crossbow', 'staff', 'wand', 'shield'], CREATURES = ['quadruped', 'dragon', 'bird', 'serpent', 'octopus'];
const held = (id: string): WeaponDefinition | null => (id ? { id, name: id, model: id, hands: id === 'bow' || id === 'shield' ? 'left' : id === 'sword2H' || id === 'axe2H' || id === 'crossbow' ? 'two' : 'one', stats: {}, block: 0.5, moves: { light: [], heavy: [], airLight: '', airHeavy: '', sneak: '', dash: '', finisher: '' } } : null);
const person: BodySpec = { kind: 'character', config: { ...DEFAULT_CONFIG } as Record<string, unknown> };
function stage(body: BodySpec, weapon = '') { const world = new CombatWorld({ arena: flatArena() }), c = world.spawn({ team: 'a', height: 1.6, weapon: held(weapon), brain: null }); return { world, c, actor: createActor(c, body) }; }
const start = (c: Combatant, motion: string, windup = 0.4, active = 0.1, recovery = 0.4): void => { c.state = 'attack'; c.attack = { definition: { id: 'x', name: 'x', motion, windup, active, recovery, steps: [], stamina: 0 }, time: -windup, running: new Map(), started: new Set(), finished: new Set(), rushed: false, contacted: false, level: 1, power: 1 }; };
const stop = (c: Combatant): void => { c.attack = null; c.state = 'free'; };
type Stage = ReturnType<typeof stage>;
function finite(s: Stage, what: string): void { s.actor.group.traverse((o) => { for (const v of o.matrixWorld.elements) if (!Number.isFinite(v)) throw new Error(`${what}: ${o.name} is not finite`); }); }
const box = new Box3(), bones = ['CanelaD', 'CanelaE'];
const feet = (s: Stage): number => Math.min(...bones.map((n) => { const b = s.actor.group.getObjectByName(n)!; return box.setFromObject(b, true).min.y; }));

describe('people', () => {
  it.each(WEAPONS)('plays every motion with "%s"', (weapon) => {
    const s = stage(person, weapon); let lowest = 1, worst = '';
    for (const motion of MOTIONS) {
      start(s.c, motion);
      for (let t = -0.4, i = 0; t < 0.5; t += STEP, i++) { s.c.attack!.time = t; s.actor.update(STEP); if (i % 6 === 0) { finite(s, motion); const y = feet(s); if (y < lowest) { lowest = y; worst = motion; } } }
      stop(s.c); for (let i = 0; i < 10; i++) s.actor.update(STEP);
    }
    expect(lowest, worst).toBeGreaterThan(-0.09); s.actor.dispose();
  });
  it.each([['sword1H', 'slashRight'], ['sword1H', 'slashLeft'], ['sword1H', 'overhead'], ['sword2H', 'heavySlash'], ['axe2H', 'overhead'], ['spear', 'slashRight'], ['dagger', 'slashRight']])('%s %s is fastest around contact', (weapon, motion) => {
    const s = stage(person, weapon), base = new Vector3(), tip = new Vector3(), last = new Vector3(); let near = 0, before = 0; for (let i = 0; i < 20; i++) s.actor.update(STEP);
    start(s.c, motion, 0.6); s.actor.strikeSegment(base, last);
    for (let t = -0.6; t < 0.3; t += STEP) { s.c.attack!.time = t; s.actor.update(STEP); s.actor.strikeSegment(base, tip); const v = tip.distanceTo(last) / STEP; last.copy(tip); if (Math.abs(t) < 0.12) near = Math.max(near, v); else if (t < -0.2 && t > -0.35) before = Math.max(before, v); }
    expect(near).toBeGreaterThan(8); expect(near).toBeGreaterThan(before * 3);
  });
  it('holds the pose of an attack while it is frozen', () => {
    const s = stage(person, 'sword1H'), a = new Vector3(), b = new Vector3(), base = new Vector3(); start(s.c, 'slashRight'); for (let t = -0.4; t < 0; t += STEP) { s.c.attack!.time = t; s.actor.update(STEP); }
    s.c.freeze = 0.1; s.actor.update(STEP); s.actor.strikeSegment(base, a); for (let i = 0; i < 5; i++) s.actor.update(STEP); s.actor.strikeSegment(base, b); expect(a.distanceTo(b)).toBeLessThan(0.05);
  });
  it('changes state without jumps', () => {
    const s = stage(person, 'sword1H'), names = ['BracoD', 'BracoE', 'PernaD', 'PernaE', 'Tronco', 'Cabeca'].map((n) => s.actor.group.getObjectByName(n)!), last = names.map((o) => o.quaternion.clone()); let worst = 0, where = '';
    const frames = (n: number, what: string, each?: () => void): void => { for (let i = 0; i < n; i++) { each?.(); s.actor.update(STEP); names.forEach((o, k) => { const a = o.quaternion.angleTo(last[k]!); if (a > worst) { worst = a; where = `${what} ${o.name} frame ${i}`; } last[k]!.copy(o.quaternion); }); } };
    frames(10, 'idle'); s.c.velocity.z = 4; frames(20, 'run'); s.c.guarding = true; frames(12, 'guard'); s.c.guarding = false; s.c.velocity.z = 0;
    start(s.c, 'slashRight'); frames(30, 'attack', () => { s.c.attack!.time += STEP; }); start(s.c, 'overhead', 0.3); frames(20, 'combo', () => { s.c.attack!.time += STEP; });
    s.c.attack = null; s.world.stagger(s.c, 'stagger', Math.PI, 0); frames(20, 'stagger', () => s.world.step()); s.world.kill(s.c, null); frames(60, 'death', () => s.world.step());
    expect(worst, where).toBeLessThan(1.1);
  });
});

describe('creatures', () => {
  it.each(CREATURES)('%s plays every motion and state', (type) => {
    const s = stage({ kind: 'creature', type, config: {} }), base = new Vector3(), tip = new Vector3(), out = new Vector3();
    for (const motion of MOTIONS) { start(s.c, motion, 0.5); for (let t = -0.5; t < 0.5; t += STEP * 2) { s.c.attack!.time = t; s.actor.update(STEP * 2); } finite(s, motion); expect(s.actor.strikeSegment(base, tip), motion).toBe(true); expect(Number.isFinite(s.actor.muzzle(out).x)).toBe(true); stop(s.c); s.actor.update(STEP); }
    for (const kind of ['flinch', 'stagger', 'knockdown', 'launch'] as const) { s.world.stagger(s.c, kind, 1, 0); for (let i = 0; i < 30; i++) { s.world.step(); s.actor.update(STEP); } finite(s, kind); }
    s.world.kill(s.c, null); for (let i = 0; i < 60; i++) { s.world.step(); s.actor.update(STEP); } finite(s, 'death'); s.actor.dispose();
  });
  it('neck poses do not pile up over time', () => {
    const s = stage({ kind: 'creature', type: 'dragon', config: {} }), head = s.actor.group.getObjectByName('Cabeca')!, a = new Vector3(), b = new Vector3(); for (let i = 0; i < 60; i++) s.actor.update(STEP); head.getWorldPosition(a);
    for (let k = 0; k < 6; k++) { start(s.c, 'charge', 0.5); for (let t = -0.5; t < 0.5; t += STEP) { s.c.attack!.time = t; s.actor.update(STEP); } stop(s.c); } for (let i = 0; i < 90; i++) s.actor.update(STEP); head.getWorldPosition(b); expect(a.distanceTo(b)).toBeLessThan(0.15);
  });
});

it('fits the body to the height, flashes and fades without touching other bodies', () => {
  const a = stage(person, 'sword1H'), b = stage(person, 'sword1H'); a.actor.update(STEP); const head = new Box3().setFromObject(a.actor.group.getObjectByName('Cabeca')!); expect(head.max.y).toBeGreaterThan(1.35); expect(head.max.y).toBeLessThan(1.75);
  a.actor.flash(0xff0000, 0.1); a.actor.setOpacity(0.3); let shared = 0; const mine = new Set<unknown>(); a.actor.group.traverse((o) => { const m = (o as { material?: unknown }).material; for (const x of Array.isArray(m) ? m : [m]) if (x) mine.add(x); }); b.actor.group.traverse((o) => { const m = (o as { material?: unknown }).material; for (const x of Array.isArray(m) ? m : [m]) if (x && mine.has(x)) shared++; }); expect(mine.size).toBeGreaterThan(0); expect(shared).toBe(0);
});
