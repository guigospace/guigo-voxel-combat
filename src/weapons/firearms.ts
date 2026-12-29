/** The seven firearms of guigo-voxel-character-creator. They all hit with the stock up close; the rest is in `gun`. */
import { hitOf, shot, slam, swing, thrust, type Common } from '../attacks/patterns.js';
import type { AttackDefinition, ProjectileDefinition } from '../core/attack.js';
import type { GunDefinition } from '../core/firearm.js';
import type { HitSpec } from '../core/hit.js';
import type { Stats } from '../core/stats.js';
import type { WeaponDefinition } from '../core/weapon.js';

const finisher = { kind: 'finisher', stun: 'knockdown', push: 5, motion: 'finisher', stamina: 0, blockable: false, parryable: false, stop: 0.12 } as const;
export const FIREARM_ATTACKS: readonly AttackDefinition[] = [
  swing('gun_bash', { name: 'Coronhada', motion: 'bash', kind: 'heavy', windup: 0.16, recovery: 0.45, damage: 1.7, guard: 26, stun: 'stagger', push: 6, range: 1.5, angle: 130, lunge: 0.9, stamina: 16 }),
  swing('gun_airLight', { name: 'Coronhada no ar', motion: 'airSlash', kind: 'aerial', windup: 0.15, recovery: 0.35, damage: 1.3, guard: 14, range: 1.6, angle: 140, stamina: 12, extra: { air: 'hover' } }),
  slam('gun_airHeavy', { name: 'Queda com a coronha', motion: 'plunge', kind: 'aerial', windup: 0.2, recovery: 0.6, damage: 2.2, guard: 26, push: 5, radius: 2, stamina: 18, extra: { air: 'plunge', noise: 9 } }),
  swing('gun_sneak', { name: 'Golpe silencioso', motion: 'bash', windup: 0.16, recovery: 0.45, damage: 1.6, guard: 16, range: 1.4, angle: 110, lunge: 0.7, stamina: 13, extra: { noise: 2 } }),
  thrust('gun_finisher', { name: 'Execução', ...finisher, windup: 0.32, recovery: 0.7, damage: 5.6, length: 2.4, width: 1, lunge: 0.3 }),
];
const MOVES: WeaponDefinition['moves'] = { light: ['gun_bash'], heavy: ['gun_bash'], airLight: 'gun_airLight', airHeavy: 'gun_airHeavy', sneak: 'gun_sneak', dash: 'gun_bash', finisher: 'gun_finisher' };

const bullet = (hit: Omit<Common, 'windup'> & { damage: number }, more: Partial<ProjectileDefinition> = {}): ProjectileDefinition => ({ speed: 110, radius: 0.05, life: 0.75, look: 'bullet', head: 1.7, ...more, hit: hitOf({ kind: 'ranged', stun: 'none', push: 0.4, stop: 0.015, parryable: false, ...hit }) as HitSpec });
const blast = (radius: number, damage: number): ProjectileDefinition['zone'] => ({ radius, duration: 0.08, look: 'explosion', height: 2.6, hit: hitOf({ kind: 'heavy', damage, guard: 60, stun: 'launch', push: 8, stop: 0.08, parryable: false }) });
const gun = (id: string, name: string, stats: Partial<Stats>, definition: GunDefinition): WeaponDefinition => ({ id, name, model: id, hands: 'two', block: 0.25, ranged: true, stats: { tier: 1, power: 10, sneak: 1.6, ...stats }, moves: MOVES, gun: definition });

export const FIREARMS: readonly WeaponDefinition[] = [
  gun('pistol', 'Pistola', { moveSpeed: 3.7 }, {
    magazine: 12, reserve: 60, mode: 'semi', rate: 5.5, reload: 1.3, projectile: bullet({ damage: 0.8, guard: 7, stun: 'flinch', push: 0.8 }, { pressure: 0.07, falloff: [16, 32, 0.6] }),
    spread: { hip: 1.8, aim: 0.35, bloom: 0.7, max: 3, recover: 6 }, recoil: { up: 1.1, side: 0.4 }, aimSpeed: 0.7, sights: ['iron', 'dot'],
  }),
  gun('smg', 'Submetralhadora', { moveSpeed: 3.6 }, {
    magazine: 32, reserve: 160, mode: 'auto', rate: 13, reload: 1.8, projectile: bullet({ damage: 0.36, guard: 3 }, { pressure: 0.05, falloff: [9, 22, 0.45] }),
    spread: { hip: 2.6, aim: 1.1, bloom: 0.32, max: 3.2, recover: 9 }, recoil: { up: 0.42, side: 0.35 }, aimSpeed: 0.7, sights: ['iron', 'dot'],
  }),
  gun('rifle', 'Fuzil', { moveSpeed: 3.4 }, {
    magazine: 30, reserve: 120, mode: 'auto', rate: 9, reload: 2.1, projectile: bullet({ damage: 0.52, guard: 5, push: 0.6 }, { speed: 130, pressure: 0.07, falloff: [22, 45, 0.6] }),
    spread: { hip: 3.2, aim: 0.45, bloom: 0.34, max: 2.8, recover: 7 }, recoil: { up: 0.62, side: 0.3 }, sights: ['iron', 'dot', 'scope'],
  }),
  gun('shotgun', 'Escopeta', { moveSpeed: 3.4 }, {
    magazine: 6, reserve: 30, mode: 'semi', rate: 1.15, pellets: 8, reload: 0.5, reloadEach: true, projectile: bullet({ damage: 0.42, guard: 6, stun: 'stagger', push: 0.9 }, { speed: 90, head: 1.3, pressure: 0.05, falloff: [5, 15, 0.2] }),
    spread: { hip: 5, aim: 3.6, bloom: 0, max: 0, recover: 1 }, recoil: { up: 4, side: 1 }, sights: ['iron', 'dot'], noise: 28,
  }),
  gun('sniper', 'Rifle de precisão', { moveSpeed: 3.2 }, {
    magazine: 5, reserve: 20, mode: 'semi', rate: 0.8, reload: 2.8, projectile: bullet({ damage: 5, guard: 45, stun: 'stagger', push: 5, stop: 0.06 }, { speed: 200, head: 2.2, pierce: 1, pressure: 0.5 }),
    spread: { hip: 6, aim: 0.2, bloom: 1, max: 2, recover: 3 }, recoil: { up: 4.5, side: 0.8 }, aimSpeed: 0.4, sights: ['longScope', 'scope', 'iron'], noise: 32,
  }),
  gun('rocketLauncher', 'Lança-míssil', { moveSpeed: 2.9 }, {
    magazine: 1, reserve: 6, mode: 'semi', rate: 1, reload: 2.4, projectile: { speed: 24, radius: 0.18, life: 3, look: 'rocket', pressure: 0.6, hit: hitOf({ kind: 'heavy', damage: 2.5, guard: 40, stun: 'stagger', push: 6, parryable: false }), zone: blast(3.4, 5) },
    spread: { hip: 3, aim: 0.5, bloom: 0, max: 0, recover: 1 }, recoil: { up: 5, side: 1.5 }, aimSpeed: 0.4, sights: ['iron'], noise: 40,
  }),
  gun('minigun', 'Minigun', { moveSpeed: 2.5, weight: 1.5, dodgeDistance: 2.6 }, {
    magazine: 150, reserve: 300, mode: 'auto', rate: 22, reload: 4.4, spinUp: 0.7, projectile: bullet({ damage: 0.26, guard: 3 }, { pressure: 0.045, falloff: [16, 34, 0.5] }),
    spread: { hip: 3, aim: 2, bloom: 0.08, max: 1.6, recover: 5 }, recoil: { up: 0.16, side: 0.24 }, aimSpeed: 0.35, sights: ['iron'], noise: 32,
  }),
];

/** What enemies do with firearms: slow, warned shots that can be dodged. */
const slow = (speed: number, pressure = 0.05, look = 'bullet'): Omit<ProjectileDefinition, 'hit'> => ({ speed, radius: 0.08, life: 1.6, pressure, look });
export const ENEMY_SHOTS: readonly AttackDefinition[] = [
  shot('gun_burst', { name: 'Rajada curta', motion: 'shoot', windup: 0.85, recovery: 0.7, damage: 0.3, guard: 4, stun: 'flinch', push: 0.4, stop: 0.02, projectile: slow(34), volley: { times: 6, every: 0.09 }, spread: 0, extra: { telegraph: 'parry', noise: 14, tracking: 200, trackingActive: 25, ai: { min: 3, max: 17, cooldown: 2.4, weight: 3 } } }),
  shot('gun_spray', { name: 'Varredura', motion: 'shoot', windup: 1.1, recovery: 1.1, damage: 0.32, guard: 5, stun: 'flinch', push: 0.5, stop: 0.02, parryable: false, projectile: slow(28), volley: { times: 12, every: 0.08 }, extra: { telegraph: 'dodge', noise: 14, tracking: 160, trackingActive: 60, ai: { min: 3, max: 12, cooldown: 9, weight: 1.2 } } }),
  shot('gun_buckshot', { name: 'Tiro de escopeta', motion: 'shoot', windup: 0.8, recovery: 1, damage: 0.55, guard: 14, stun: 'stagger', push: 2, stop: 0.03, projectile: { ...slow(34), life: 0.33 }, count: 5, spread: 5, extra: { telegraph: 'parry', noise: 16, tracking: 200, ai: { min: 1, max: 9.5, cooldown: 2.6, weight: 3 } } }),
  shot('heavy_snipe', { name: 'Tiro de precisão', motion: 'shoot', windup: 0.9, recovery: 1.3, damage: 2.1, guard: 60, stun: 'stagger', push: 5, parryable: false, projectile: { ...slow(75, 0.5), pierce: 1 }, extra: { telegraph: 'dodge', noise: 20, tracking: 130, charge: { seconds: 1.7 }, ai: { min: 5, max: 30, cooldown: 5.5, weight: 3 } } }),
  shot('heavy_blast', { name: 'Tiro carregado', motion: 'shoot', windup: 0.9, recovery: 1.1, damage: 0.8, guard: 26, stun: 'stagger', push: 5, projectile: { ...slow(32), life: 0.35 }, count: 7, spread: 5, extra: { telegraph: 'parry', noise: 18, tracking: 150, charge: { seconds: 1.2 }, ai: { min: 1, max: 9, cooldown: 9, weight: 1.3 } } }),
];
