import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { CombatWorld, flatArena, FIREARMS, spawnEnemy, weapons, type Combatant } from '../src/index.js';
import { createActor } from '../src/three/actor/index.js';
import { CAMERA_DEFAULTS, CAMERA_PRESETS, CAMERA_SECTIONS, cleanCameraOptions, FollowCamera } from '../src/three/camera/index.js';

const setup = (id: string): { world: CombatWorld; a: Combatant; follow: FollowCamera; camera: PerspectiveCamera; go(s: number): void } => {
  const world = new CombatWorld({ arena: flatArena(100) }), a = world.spawn({ team: 'a', height: 1.7, weapon: weapons.get(id) }), camera = new PerspectiveCamera(55, 1.6), follow = new FollowCamera(camera, world.arena); follow.snap(a); follow.listen(world, a);
  return { world, a, follow, camera, go(s) { for (let i = 0; i < s * 60; i++) { const aim = follow.aim(a); a.intent.aimYaw = aim.yaw; a.intent.aimPitch = aim.pitch; world.step(); follow.update(1 / 60, a); } } };
};
describe('camera with firearms', () => {
  it('has a mode for each situation', () => {
    const { a, follow, camera, go } = setup('sniper'); go(0.2); expect(follow.mode).toBe('gun'); a.intent.guard = true; go(1.5); expect(follow.mode).toBe('scope'); expect(follow.firstPerson).toBe(true); expect(camera.fov).toBeLessThan(13);
    a.intent.guard = false; a.intent.prone = true; go(1.5); expect(follow.mode).toBe('prone'); expect(camera.position.y).toBeLessThan(1.6); expect(camera.fov).toBeGreaterThan(50);
  });
  it('shots reach what is under the crosshair, near and far, over both shoulders', () => {
    for (const side of [1, -1]) for (const z of [4, 25]) {
      const { world, a, follow, camera, go } = setup('sniper'); a.gun!.sight = 2; follow.options.side = side; const b = world.spawn({ team: 'b', height: 1.7, position: { x: 1, z }, stats: { maxHealth: 1000 } });
      a.intent.guard = true;
      for (let i = 0; i < 4; i++) { go(0.4); follow.yaw = Math.atan2(b.position.x - camera.position.x, b.position.z - camera.position.z); follow.pitch = Math.atan2(1 - camera.position.y, Math.hypot(b.position.x - camera.position.x, b.position.z - camera.position.z)); }
      a.press({ type: 'light' }); go(0.6); expect(b.health, `${side} ${z}`).toBeLessThan(1000);
    }
  });
  it('climbs with the recoil and comes back in part', () => { const { a, follow, go } = setup('shotgun'); go(0.5); const before = follow.pitch; a.press({ type: 'light' }); go(0.05); const top = follow.pitch; expect(top).toBeGreaterThan(before + 0.03); go(1); expect(follow.pitch).toBeLessThan(top); expect(follow.pitch).toBeGreaterThan(before); });
  it('the panel covers every number, and cleans what comes from outside', () => {
    const shown = new Set(CAMERA_SECTIONS.flatMap((s) => s.sliders.map((x) => x.key as string)));
    for (const s of CAMERA_SECTIONS) for (const { key, min, max } of s.sliders) { expect(CAMERA_DEFAULTS[key], key).toBeGreaterThanOrEqual(min); expect(CAMERA_DEFAULTS[key], key).toBeLessThanOrEqual(max); }
    for (const [k, v] of Object.entries(CAMERA_DEFAULTS)) if (typeof v === 'number' && k !== 'side' && k !== 'radius') expect(shown.has(k), k).toBe(true);
    expect(cleanCameraOptions({ distance: 99, height: 'x', nonsense: 1, side: -1, fov: NaN })).toEqual({ distance: 12, side: -1 }); expect(cleanCameraOptions(null)).toEqual({});
    for (const p of Object.values(CAMERA_PRESETS)) expect(cleanCameraOptions(p.options)).toEqual(p.options);
  });
});
describe('bodies with firearms', () => {
  it('draws every gun in every posture, without invalid numbers', () => {
    for (const w of FIREARMS) {
      const world = new CombatWorld({ arena: flatArena(100) }), a = world.spawn({ team: 'a', height: 1.7, loadout: [{ weapon: w }, { weapon: weapons.get('sword1H') }] }), actor = createActor(a, { kind: 'character', config: {} }), scene = new Scene(); scene.add(actor.group);
      const go = (s: number): void => { for (let i = 0; i < s * 60; i++) { world.step(); actor.update(1 / 60); } };
      a.intent.guard = true; go(0.3); a.press({ type: 'light' }); go(0.4); a.press({ type: 'reload' }); go(0.4); a.intent.guard = false; a.intent.prone = true; a.intent.x = 1; go(1); a.press({ type: 'light' }); go(0.3); a.intent.prone = false; go(0.8); a.press({ type: 'heavy' }); go(0.4); a.press({ type: 'swap' }); go(1);
      let bad = 0; actor.group.traverse((o) => { if (![o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.w].every(Number.isFinite)) bad++; }); expect(bad, w.id).toBe(0); expect(actor.group.children.filter((c) => c.visible)).toHaveLength(1); actor.dispose();
    }
  });
  it('enemies shoot at who is far', () => {
    const world = new CombatWorld({ arena: flatArena(100) }), p = world.spawn({ team: 'player', height: 1.7, stats: { maxHealth: 1000 } }); for (const id of ['raider', 'marksman', 'breacher']) spawnEnemy(world, id, { x: 0, y: 0, z: 9 }); for (const c of world.combatants) if (c !== p) c.awareness.set(p.id, 1);
    let shots = 0; world.events.on('projectile', () => { shots++; }); for (let i = 0; i < 600; i++) world.step(); expect(shots).toBeGreaterThan(5); expect(p.health).toBeLessThan(1000);
  });
});
