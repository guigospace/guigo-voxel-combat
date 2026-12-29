import { createCollisionWorld, createTerrain, resolveScene, type WorldDocument } from 'guigo-voxel-world-creator';
import { beforeAll, expect, it } from 'vitest';
import { createPlace } from '../app/arena/place.js';
import { CombatWorld, coverMapOf, judgeCover, type Arena } from '../src/index.js';
import { createSceneryArena } from '../src/scenery/index.js';

let arena: Arena, doc: WorldDocument, column: { x: number; z: number };
beforeAll(() => {
  doc = createPlace(); const scene = resolveScene(doc);
  arena = createSceneryArena({ terrain: createTerrain(scene.terrain!.spec), solids: createCollisionWorld(scene.models), bounds: { x: 0, z: 0, radius: 26 } });
  const [x, , z] = scene.models.find((m) => m.asset === 'broken-column')!.transform.position; column = { x, z };
}, 30_000);

it('walks on the court and stops at columns and limits', () => {
  expect(arena.floor(0, 0, 6)).toBeCloseTo(5, 0);
  const [x, z] = arena.pushOut(column.x + 0.05, column.z, 0.35, 5.4, 6.7);
  expect(Math.hypot(x - column.x, z - column.z)).toBeGreaterThan(0.5);
  expect(Math.hypot(...arena.pushOut(60, 0, 0.35, 5, 6))).toBeLessThanOrEqual(26);
});
it('blocks sight behind columns only', () => {
  const l = Math.hypot(column.x, column.z), at = (k: number): { x: number; y: number; z: number } => ({ x: column.x * k, y: 5.5, z: column.z * k });
  expect(arena.clear(at(1 - 2 / l), at(1 + 2 / l))).toBe(false);
  expect(arena.clear({ x: 0, y: 6, z: 0 }, { x: 2, y: 6, z: 2 })).toBe(true);
});
it('lands on the ground after a jump', () => {
  const world = new CombatWorld({ arena }), c = world.spawn({ team: 'a', position: { x: 0, y: 5, z: 0 } }), ground = c.position.y;
  c.press({ type: 'jump' }); for (let i = 0; i < 90; i++) world.step();
  expect(c.grounded).toBe(true); expect(c.position.y).toBeCloseTo(ground);
});
it('the barricaded court has places to hide all around', () => {
  const scene = resolveScene(createPlace(true)), field = createSceneryArena({ terrain: createTerrain(scene.terrain!.spec), solids: createCollisionWorld(scene.models), bounds: { x: 0, z: 0, radius: 26 } });
  const threat = { x: 0, y: 5, z: -6.8 }, good = coverMapOf({ arena: field }).near({ x: 0, y: 5, z: 0 }, 17, Infinity).filter((s) => { const j = judgeCover(field, { radius: 0.35, height: 1.74 }, s, threat, 1.72); return j.hidden && j.line !== 'none'; });
  expect(good.length).toBeGreaterThan(15); expect(new Set(good.map((s) => Math.floor((Math.atan2(s.position.x - threat.x, s.position.z - threat.z) + Math.PI) / (Math.PI / 3)))).size).toBeGreaterThanOrEqual(4);
}, 20_000);
