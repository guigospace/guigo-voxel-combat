/** The ten medieval weapons and the seven firearms. Importing this registers them and their attacks. */
import { attacks } from '../core/attack.js';
import type { Stats } from '../core/stats.js';
import { weapons, type Moveset, type WeaponDefinition } from '../core/weapon.js';
import { ENEMY_SHOTS, FIREARM_ATTACKS, FIREARMS } from './firearms.js';
import { MELEE_ATTACKS } from './melee.js';
import { RANGED_ATTACKS } from './ranged.js';

/** Moves named `<weapon>_<move>`, with a light combo of `lights` hits. */
const moves = (id: string, lights: number): Moveset => ({
  light: Array.from({ length: lights }, (_, i) => `${id}_light${i + 1}`), heavy: [`${id}_heavy1`],
  airLight: `${id}_airLight`, airHeavy: `${id}_airHeavy`, sneak: `${id}_sneak`, dash: `${id}_dash`, finisher: `${id}_finisher`,
});
const weapon = (id: string, name: string, hands: WeaponDefinition['hands'], block: number, stats: Partial<Stats>, more: { lights?: number; shield?: boolean; ranged?: boolean; draw?: boolean; empty?: boolean } = {}): WeaponDefinition => ({
  id, name, model: id, hands, block, stats, moves: { ...moves(id, more.lights ?? 3), ...(more.empty ? { empty: `${id}_empty` } : {}) }, ...(more.shield ? { shield: true } : {}), ...(more.ranged ? { ranged: true } : {}), ...(more.draw ? { draw: true } : {}),
});

export const WEAPONS: readonly WeaponDefinition[] = [
  weapon('dagger', 'Adaga', 'one', 0.3, { tier: 1, power: 8.2, sneak: 3.5, moveSpeed: 3.9, dodgeDistance: 3.7 }, { lights: 4 }),
  weapon('sword1H', 'Espada curta', 'one', 0.45, { tier: 2, power: 10 }),
  weapon('spear', 'Lança', 'one', 0.4, { tier: 2, power: 9.5 }),
  weapon('sword2H', 'Espada longa', 'two', 0.5, { tier: 3, power: 12, moveSpeed: 3.45 }),
  weapon('axe2H', 'Machado de guerra', 'two', 0.45, { tier: 4, power: 15, moveSpeed: 3.3, dodgeDistance: 3.1 }),
  weapon('bow', 'Arco', 'two', 0.3, { tier: 1, power: 9 }, { ranged: true, draw: true, lights: 1 }),
  weapon('crossbow', 'Besta', 'two', 0.3, { tier: 1, power: 13, moveSpeed: 3.4 }, { ranged: true }),
  weapon('staff', 'Cajado', 'one', 0.4, { tier: 2, power: 11.5, magicArea: 1.8, magicDuration: 1.35, manaRegen: 3.5 }, { empty: true }),
  weapon('wand', 'Varinha', 'one', 0.25, { tier: 1, power: 7.5, castSpeed: 1.6, manaCost: 0.75, manaRegen: 3.5 }, { lights: 4, empty: true }),
  weapon('shield', 'Escudo', 'left', 0.65, { tier: 2, power: 9, moveSpeed: 3.5 }, { shield: true }),
];
for (const a of [...MELEE_ATTACKS, ...RANGED_ATTACKS, ...FIREARM_ATTACKS, ...ENEMY_SHOTS]) attacks.register(a);
for (const w of [...WEAPONS, ...FIREARMS]) weapons.register(w);
export { FIREARMS };
