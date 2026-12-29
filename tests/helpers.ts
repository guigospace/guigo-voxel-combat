import { CombatWorld, flatArena, STEP, swing, type AttackDefinition, type Combatant, type CombatantOptions, type WeaponDefinition } from '../src/index.js';

export const run = (world: CombatWorld, seconds: number): void => { for (let i = 0; i < Math.round(seconds / STEP); i++) world.step(); };
export const until = (world: CombatWorld, done: () => boolean, limit = 5): boolean => { for (let i = 0; i < limit / STEP; i++) { if (done()) return true; world.step(); } return done(); };
export const weapon = (id: string, stats: WeaponDefinition['stats'] = {}, more: Partial<WeaponDefinition> = {}): WeaponDefinition => ({
  id, name: id, model: id, hands: 'one', stats, block: 0.5, ...more,
  moves: { light: ['t_light', 't_light2'], heavy: ['t_heavy'], airLight: 't_air', airHeavy: 't_plunge', sneak: 't_light', dash: 't_light', finisher: 't_heavy', ...more.moves },
});
export const testAttacks = (): AttackDefinition[] => [
  swing('t_light', { windup: 0.15, range: 1.5, angle: 100, damage: 1, recovery: 0.3 }), swing('t_light2', { windup: 0.15, range: 1.5, angle: 100, damage: 1, recovery: 0.3 }),
  swing('t_heavy', { windup: 0.3, range: 1.6, angle: 100, damage: 2, guard: 30, stun: 'stagger', kind: 'heavy', recovery: 0.4 }),
  swing('t_air', { windup: 0.1, range: 1.6, angle: 120, damage: 1, kind: 'aerial', extra: { air: 'hover' } }),
  swing('t_plunge', { windup: 0.1, range: 1.8, angle: 360, damage: 2, kind: 'aerial', extra: { air: 'plunge' } }),
];
/** Two combatants face to face, 1.3 m apart: `a` looks at +Z. */
export function duel(a: Partial<CombatantOptions> = {}, b: Partial<CombatantOptions> = {}): { world: CombatWorld; a: Combatant; b: Combatant } {
  const world = new CombatWorld({ arena: flatArena() });
  return { world, a: world.spawn({ team: 'a', ...a }), b: world.spawn({ team: 'b', position: { z: 1.3 }, yaw: Math.PI, ...b }) };
}
