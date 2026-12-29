/** What the plan (docs/PLAN.md) relies on in the other packages. If one of these fails after an update, read the plan again. */
import { createCharacter, DEFAULT_CONFIG } from 'guigo-voxel-character-creator';
import { CollisionWorld } from 'guigo-voxel-world-creator';
import { describe, expect, it } from 'vitest';

const LEFT = new Set(['bow', 'shield']);
const WEAPONS = ['dagger', 'sword1H', 'spear', 'sword2H', 'axe2H', 'bow', 'crossbow', 'staff', 'wand', 'shield'];

describe('character creator', () => {
  it.each(WEAPONS)('%s has a three-hit chain with the moment of contact', (id) => {
    const { clips } = createCharacter({ ...DEFAULT_CONFIG, [LEFT.has(id) ? 'leftWeapon' : 'rightWeapon']: id });
    for (const name of ['Attack', 'Attack2', 'Attack3']) {
      const clip = clips[name]!, impact = clip.userData['impact'] as number;
      expect(impact).toBeGreaterThan(0);
      expect(impact).toBeLessThan(clip.duration);
    }
    expect(clips).toHaveProperty('Guard');
  });
  it('has side hops that tell when the feet are in the air', () => {
    const { clips } = createCharacter(DEFAULT_CONFIG);
    for (const name of ['DodgeLeft', 'DodgeRight']) expect(clips[name]!.userData['airborne']).toHaveLength(2);
  });
});

describe('world creator', () => {
  it('has the collision queries the arena needs', () => {
    const world = new CollisionWorld();
    expect(world.pushOut(1, 2, 0.3, 0, 1.7)).toEqual([1, 2]);
    expect(world.contains(0, 1, 0)).toBe(false);
    expect(world.support(0, 0, 0.3, 1)).toBe(-Infinity);
  });
});
