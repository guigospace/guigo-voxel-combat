import { createSkirtMeter } from 'guigo-voxel-character-creator';
import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CombatWorld, flatArena, weapons, type Combatant } from '../src/index.js';
import { createActor } from '../src/three/actor/index.js';

const walk = (z: number, x = 0) => (c: Combatant): void => { c.intent.z = z; c.intent.x = x; };
const ACTS: Record<string, (c: Combatant) => void> = {
  still: () => {}, walking: walk(0.45), running: walk(1), backwards: walk(-0.8), sideways: walk(0, 1), diagonal: walk(0.7, 0.7), sprinting: (c) => { c.intent.z = 1; c.intent.sprint = true; },
  guarding: (c) => { c.intent.guard = true; }, crouching: (c) => { c.intent.crouch = true; }, sneaking: (c) => { c.intent.crouch = true; c.intent.z = 0.8; }, attacking: (c) => { if (!c.attack) c.press({ type: 'light' }); }, dodging: (c) => { if (c.state === 'free') c.press({ type: 'dodge' }); }, jumping: (c) => { if (c.grounded) c.press({ type: 'jump' }); },
};
/** Most voxels of leg out of the skirt, how deep the feet go and how high both are, metres. */
function measure(bottom: string, act: (c: Combatant) => void) {
  const world = new CombatWorld({ arena: flatArena() }), c = world.spawn({ team: 'player', height: 1.72, weapon: weapons.get('sword1H'), stats: { maxStamina: 9999 } }), actor = createActor(c, { kind: 'character', config: { height: 'medium', bottom } } as never);
  const step = (): void => { act(c); world.update(1 / 60); actor.update(1 / 60); }; for (let i = 0; i < 30; i++) step();
  const skirt = actor.group.getObjectByName('Saia')!, soles = ['CanelaD', 'CanelaE'].map((n) => actor.group.getObjectByName(n)!), box = new Box3(); let deep = 9, high = -9; const meter = createSkirtMeter({ group: actor.group.getObjectByName('Quadril')!.parent! } as never)!; let out = -9, angle = 0;
  for (let i = 0; i < 150; i++) { step(); out = Math.max(out, meter.pose().protrusion / 0.025); angle = Math.max(angle, Math.abs(skirt.rotation.x)); const [a, b] = soles.map((o) => box.setFromObject(o, true).min.y) as [number, number]; deep = Math.min(deep, a, b); high = Math.max(high, Math.min(a, b)); }
  return { out, angle, deep, high };
}
describe('legs inside the skirt', () => {
  for (const bottom of ['longSkirt', 'ruffledSkirt', 'shortSkirt', 'loincloth']) it.each(Object.keys(ACTS))(`${bottom}, %s`, (id) => { const m = measure(bottom, ACTS[id]!); if (process.env['SHOW']) console.log('#', bottom, id, m.out.toFixed(2), m.angle.toFixed(2), m.deep.toFixed(3), m.high.toFixed(3)); expect(m.out).toBeLessThan(1); if (['walking', 'running', 'sprinting', 'sideways'].includes(id)) expect(m.angle).toBeLessThan(0.25); });
});
