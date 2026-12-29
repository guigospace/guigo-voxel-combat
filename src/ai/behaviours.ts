import { registerBrain, type EnemyDefinition } from '../core/enemy.js';
import { DEFAULT_STYLE, FighterBrain, type BrainStyle } from './brain.js';
import { GunnerBrain } from './gunner.js';

/** Ready personalities. An enemy names one in `brain` and adjusts it with `brainOptions`. */
export const BEHAVIOURS: Readonly<Record<string, Partial<BrainStyle>>> = {
  /** Straightforward: closes in, attacks, waits for its turn walking around. */
  melee: { block: 0.15 },
  /** Hits and leaves, always moving. */
  skirmisher: { distance: [3.2, 5], circle: 1, hitAndRun: 0.9, dodge: 0.2, pause: 0.85, sprint: true },
  /** Keeps away and looks for a clear line. */
  ranged: { distance: [6.5, 10], circle: 0.5, retreat: true, dodge: 0.12, pause: 1.1 },
  /** Firearms: hides behind what there is, comes out to shoot, reloads out of sight and moves around the target with the others. */
  gunner: { distance: [8, 13], circle: 0.6, retreat: true, sprint: true, dodge: 0.1 },
  /** Slow and insistent. */
  brute: { distance: [2.2, 3.4], circle: 0.2, pause: 1.25, chain: 0.15 },
  /** Circles above and dives. */
  flyer: { distance: [4, 6.5], circle: 1, hitAndRun: 0.8, sprint: true },
  /** Lies in wait and jumps on who gets near. */
  ambusher: { distance: [3, 4.5], ambush: 4.5, hitAndRun: 0.7, pause: 0.9, wander: 0 },
  /** Spells and support from afar. */
  caster: { distance: [6, 9.5], circle: 0.4, retreat: true, spells: 0.35, dodge: 0.1 },
  /** Gets faster at each phase. */
  boss: { distance: [2.8, 4.2], circle: 0.4, pause: 0.9, chain: 0.3, phases: [0.66, 0.33], spells: 0.2, wander: 0, outnumbered: 0.2, restless: 0.35 },
};
/** For targets: does nothing and heals when nobody hits it for a moment. */
registerBrain('dummy', () => { let last = 0, calm = 0; return { think(_world, self, dt) { calm = self.health < last ? 0 : calm + dt; if (calm > 2.5) self.health = Math.min(self.stat('maxHealth'), self.health + 120 * dt); last = self.health; } }; });
/** A brain without registering anything: `world.spawn({ brain: createBrain('melee', ['bite']) })`. */
export function createBrain(behaviour: string, attackIds: readonly string[], options: Partial<BrainStyle> = {}): FighterBrain {
  const preset = BEHAVIOURS[behaviour]; if (!preset) throw new Error(`behaviour "${behaviour}" not found. Available: ${Object.keys(BEHAVIOURS).join(', ')}`);
  return new (behaviour === 'gunner' ? GunnerBrain : FighterBrain)(attackIds, { ...DEFAULT_STYLE, ...preset, ...options });
}
for (const id of Object.keys(BEHAVIOURS)) registerBrain(id, (d: EnemyDefinition) => createBrain(id, d.attacks, d.brainOptions as Partial<BrainStyle> | undefined));
