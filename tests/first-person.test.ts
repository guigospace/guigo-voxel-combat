import { PerspectiveCamera, Scene, Vector3, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { angleDelta, boxArena, CombatWorld, FIREARMS, flatArena, weapons, type Arena, type Combatant } from '../src/index.js';
import { createActor } from '../src/three/actor/index.js';
import { FollowCamera } from '../src/three/camera/index.js';
import type { Actor } from '../src/three/contracts.js';

interface Setup { world: CombatWorld; a: Combatant; follow: FollowCamera; camera: PerspectiveCamera; actor: Actor; go(s: number): void }
const setup = (id: string, arena: Arena = flatArena(100), second?: string): Setup => {
  const world = new CombatWorld({ arena }), loadout = [id, ...(second ? [second] : [])].map((w) => ({ weapon: weapons.get(w) })), a = world.spawn({ team: 'a', height: 1.7, loadout }), camera = new PerspectiveCamera(55, 1.6, 0.1, 500), follow = new FollowCamera(camera, arena);
  const actor = createActor(a, { kind: 'character', config: {} }), scene = new Scene(); scene.add(actor.group); follow.view = 'first'; follow.snap(a); follow.listen(world, a);
  return { world, a, follow, camera, actor, go(s) { for (let i = 0; i < s * 60; i++) { const aim = follow.aim(a); a.intent.aimYaw = aim.yaw; a.intent.aimPitch = aim.pitch; a.intent.face = aim.face; world.step(); actor.update(1 / 60); follow.update(1 / 60, a); actor.look!(follow.eye, 1 / 60); } } };
};
const armsOf = (actor: Actor): Object3D | undefined => { let found: Object3D | undefined; actor.group.traverse((o) => { if (o.name === 'ViewArms' && o.visible && o.parent!.visible) found = o; }); return found; };

describe('first person', () => {
  it('goes to the eyes and comes back, a little at a time', () => {
    const { a, follow, camera, actor, go } = setup('rifle'); go(0.3); expect(follow.mode).toBe('first'); expect(camera.position.y).toBeCloseTo(1.7 * 0.92, 1); expect(Math.hypot(camera.position.x - a.position.x, camera.position.z - a.position.z)).toBeLessThan(0.05); expect(armsOf(actor)).toBeDefined();
    expect(follow.toggleView()).toBe('third'); go(0.05); expect(camera.position.distanceTo(new Vector3(0, camera.position.y, 0))).toBeLessThan(2); go(1); expect(follow.eye).toBeNull(); expect(armsOf(actor)).toBeUndefined(); expect(Math.hypot(camera.position.x, camera.position.z)).toBeGreaterThan(2);
  });
  it('shots reach what is under the crosshair, near and far, from the hip of a steady gun and aiming', () => {
    for (const z of [1.6, 5, 30]) for (const guard of [false, true]) {
      const { world, a, follow, camera, go } = setup('sniper'); a.gun!.sight = 2; a.weapon = { ...a.weapon!, gun: { ...a.weapon!.gun!, spread: { hip: 0, aim: 0, bloom: 0, max: 0, recover: 1 } } }; const b = world.spawn({ team: 'b', height: 1.7, position: { x: 0.4, z }, stats: { maxHealth: 1000 } }); a.intent.guard = guard; go(0.6);
      follow.yaw = Math.atan2(b.position.x - camera.position.x, b.position.z - camera.position.z); follow.pitch = Math.atan2(1.1 - camera.position.y, Math.hypot(b.position.x - camera.position.x, b.position.z - camera.position.z)); go(0.1); a.press({ type: 'light' }); a.intent.trigger = true; go(0.5); expect(b.health, `${z} ${guard}`).toBeLessThan(1000);
    }
  });
  it('walks sideways and backwards without turning the body', () => { const { a, go } = setup('rifle'); go(0.3); a.intent.x = 1; go(0.6); expect(a.position.x).toBeGreaterThan(0.5); expect(Math.abs(angleDelta(a.yaw, 0))).toBeLessThan(0.05); a.intent.x = 0; a.intent.z = -1; go(0.6); expect(Math.abs(angleDelta(a.yaw, 0))).toBeLessThan(0.05); });
  it('only with a firearm in the hands, and comes back with it', () => { const { a, follow, go } = setup('rifle', undefined, 'sword1H'); go(0.3); a.press({ type: 'swap' }); go(1.2); expect(a.gun).toBeNull(); expect(follow.eye).toBeNull(); expect(follow.view).toBe('first'); a.press({ type: 'swap' }); go(1.2); expect(follow.eye?.arms).toBe(true); });
  it('goes down with the body, looks over a low wall, and steps out when it falls', () => {
    const { a, follow, camera, go } = setup('rifle'); a.intent.crouch = true; go(0.8); const low = camera.position.y; expect(low).toBeLessThan(1.3); a.intent.crouch = false; a.intent.prone = true; go(1.5); expect(camera.position.y).toBeLessThan(0.6);
    const wall = setup('rifle', boxArena([{ x: 0, z: 1, w: 3, d: 0.6, h: 1.2 }])); wall.a.press({ type: 'cover' }); wall.go(0.8); expect(wall.a.crouching).toBe(true); expect(wall.camera.position.y).toBeGreaterThan(1.2);
    a.health = 0; a.intent.prone = false; follow.view = 'first'; wall.world.kill(wall.a, null); wall.go(1); expect(wall.follow.eye).toBeNull();
  });
  it('shows the glass instead of the arms through a scope, in both views', () => { for (const view of ['first', 'third'] as const) { const { a, follow, actor, go } = setup('sniper'); follow.view = view; a.intent.guard = true; go(1.2); expect(follow.mode).toBe('scope'); expect(follow.firstPerson).toBe(true); expect(follow.eye?.arms).toBe(false); expect(armsOf(actor)).toBeUndefined(); } });
  it('keeps the sights of every gun in the middle, and its parts where they should be, whatever it does', () => {
    for (const w of FIREARMS) {
      const { a, camera, actor, go } = setup(w.id); a.gun!.sight = Math.max(0, w.gun!.sights.indexOf('iron')); a.intent.guard = true; go(1); const arms = armsOf(actor)!, at = actor.muzzle(new Vector3()).project(camera); expect(arms, w.id).toBeDefined();
      if (w.id !== 'minigun') expect(Math.abs(at.x), w.id).toBeLessThan(0.05); expect(at.y, w.id).toBeLessThan(0.02);
      const fine = (): void => { let bad = 0; arms.traverse((o) => { if (!o.matrixWorld.elements.every(Number.isFinite)) bad++; }); expect(bad, w.id).toBe(0); };
      a.press({ type: 'light' }); a.intent.trigger = true; go(0.3); a.intent.trigger = a.intent.guard = false; a.press({ type: 'reload' }); go(0.5); fine(); a.intent.z = 1; a.intent.sprint = true; go(0.5); fine(); a.intent.sprint = false; a.press({ type: 'heavy' }); go(0.3); fine(); a.press({ type: 'jump' }); go(1); fine(); actor.dispose();
    }
  });
  it('hides the body without losing its shadow, and gives it back', () => {
    const { follow, actor, go } = setup('rifle'); go(0.4); const colors = (): Set<boolean> => { const s = new Set<boolean>(); const arms = armsOf(actor); actor.group.traverse((o) => { let p: Object3D | null = o; while (p && p !== arms) p = p.parent; if (p && arms) return; const m = o as Mesh; if (m.isMesh) for (const x of [m.material].flat()) s.add(x.colorWrite); }); return s; };
    expect([...colors()]).toEqual([false]); let shade = false; actor.group.traverse((o) => { if ((o as Mesh).isMesh && o.castShadow) shade = true; }); expect(shade).toBe(true); follow.view = 'third'; go(1); expect([...colors()]).toEqual([true]);
  });
});
