import { Quaternion, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { CombatWorld, flatArena, weapons, type Combatant } from '../src/index.js';
import { createActor } from '../src/three/actor/index.js';

const HERO = { kind: 'character', config: { height: 'medium', bottom: 'pants' } } as never;
const armed = weapons.list().filter((w) => w.id !== 'shield').map((w) => w.id);
function hold(id: string, act?: (c: Combatant) => void) {
  const world = new CombatWorld({ arena: flatArena() }), c = world.spawn({ team: 'player', height: 1.72, weapon: weapons.get(id) }), actor = createActor(c, HERO); act?.(c);
  const run = (s: number, each?: () => void): void => { for (let i = 0; i < s * 60; i++) { world.update(1 / 60); actor.update(1 / 60); each?.(); } }; run(1); const bone = (n: string): Object3D => actor.group.getObjectByName(n)!;
  const fist = (L: string): Vector3 => { const f = bone('Antebraco' + L); return f.localToWorld(new Vector3().fromArray(f.userData['hand'] as number[])); };
  /** Where the tip (+Y) of the weapon points, seen by the character. */
  const tip = (L = 'D'): Vector3 => new Vector3(0, 1, 0).applyQuaternion(bone('Arma' + L).children.find((o) => (o as { isMesh?: boolean }).isMesh)!.getWorldQuaternion(new Quaternion())).applyAxisAngle(new Vector3(0, 1, 0), -actor.group.rotation.y);
  return { world, c, actor, run, bone, fist, tip };
}
const sprint = (c: Combatant): void => { c.intent.z = 1; c.intent.sprint = true; };

describe('how weapons are carried', () => {
  it.each(armed)('running with %s: it never trails behind nor waves', (id) => {
    const h = hold(id, sprint), L = h.bone('ArmaD') ? 'D' : 'E', first = h.tip(L); expect(h.c.sprinting).toBe(true); expect(first.z).toBeGreaterThan(-0.25); let wave = 0; h.run(1, () => { wave = Math.max(wave, h.tip(L).angleTo(first)); }); expect(wave).toBeLessThan(0.35);
  });
  it.each(['sword2H', 'axe2H'])('running with %s keeps both hands on it', (id) => {
    const h = hold(id, sprint); let apart = 0; h.run(1, () => { apart = Math.max(apart, h.fist('D').distanceTo(h.fist('E'))); }); expect(apart).toBeLessThan(0.24);
  });
  it('the bow is upright beside the body', () => { expect(hold('bow').tip('E').y).toBeGreaterThan(0.95); });
  it.each(armed)('guarding, aiming and standing with %s does not twist the left forearm', (id) => {
    for (const act of [undefined, (c: Combatant) => { c.intent.guard = true; }, sprint]) {
      const h = hold(id, act), fore = h.bone('AntebracoE'), elbow = fore.getWorldPosition(new Vector3()), hand = h.fist('E'), along = hand.clone().sub(elbow).normalize(), q = fore.getWorldQuaternion(new Quaternion()), thumb = new Vector3(0, 0, 1).applyQuaternion(q);
      // the side of the thumb may lean, but does not go under the arm
      const up = new Vector3(0, 1, 0).addScaledVector(along, -along.y); if (up.length() > 0.5) expect(thumb.dot(up.normalize())).toBeGreaterThan(-0.35);
      const chest = h.bone('Tronco').getWorldPosition(new Vector3()); expect(h.actor.group.worldToLocal(elbow).z - h.actor.group.worldToLocal(chest).z).toBeGreaterThan(-0.3);
    }
  });
});
describe('changing weapons in the middle of the fight', () => {
  const swords = (id: string) => ({ weapon: weapons.get(id), offhand: null });
  it('puts another one in the hands at once, and keeps health and place', () => {
    const { world, c, actor, run } = hold('sword1H'), seen: (string | undefined)[] = []; world.events.on('swap', (e) => seen.push(e.to?.id)); c.health = 40; expect(world.equip(c, swords('spear'))).toBe(true); run(0.5); expect(c.weapon!.id).toBe('spear'); expect(seen).toEqual(['spear']); expect(c.health).toBeLessThan(60);
    expect(actor.group.children.filter((o) => o.visible)).toHaveLength(1);
  });
  it('fills the other place without touching the hands, and waits for the end of a blow', () => {
    const { world, c, run } = hold('sword1H'); expect(world.equip(c, swords('bow'), 1)).toBe(true); expect(c.weapon!.id).toBe('sword1H'); c.press({ type: 'swap' }); run(0.6); expect(c.weapon!.id).toBe('bow'); expect(world.equip(c, swords('spear'), 5)).toBe(false);
    c.press({ type: 'swap' }); run(0.7); c.press({ type: 'light' }); run(0.05); expect(c.attack).not.toBeNull(); expect(world.equip(c, swords('axe2H'))).toBe(false); run(1.5); expect(world.equip(c, swords('axe2H'))).toBe(true); expect(c.weapon!.id).toBe('axe2H');
  });
});
