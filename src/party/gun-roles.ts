/** The six roles of a group with firearms, and how each one shoots when nobody plays it. */
import { shot } from '../attacks/patterns.js';
import { attacks, type AttackDefinition, type ProjectileDefinition } from '../core/attack.js';
import { hitOf } from '../attacks/patterns.js';
import { person, roles, SIZE, type RoleDefinition } from './roles.js';

const round = (speed: number, pressure: number): Omit<ProjectileDefinition, 'hit'> => ({ speed, radius: 0.06, life: 1, pressure, look: 'bullet' });
const base = { stun: 'none', push: 0.3, stop: 0, parryable: false } as const;
export const SQUAD_SHOTS: readonly AttackDefinition[] = [
  shot('squad_burst', { ...base, name: 'Rajada', motion: 'shoot', windup: 0.4, recovery: 0.35, damage: 0.38, guard: 5, projectile: round(75, 0.07), volley: { times: 5, every: 0.11 }, extra: { noise: 16, tracking: 260, trackingActive: 60, ai: { min: 3, max: 28, cooldown: 0.6, weight: 3 } } }),
  shot('squad_auto', { ...base, name: 'Rajada curta', motion: 'shoot', windup: 0.35, recovery: 0.3, damage: 0.26, guard: 3, projectile: round(62, 0.05), volley: { times: 8, every: 0.075 }, extra: { noise: 15, tracking: 280, trackingActive: 70, ai: { min: 2, max: 18, cooldown: 0.6, weight: 3 } } }),
  shot('squad_pistol', { ...base, name: 'Três tiros', motion: 'shoot', windup: 0.4, recovery: 0.35, damage: 0.5, guard: 7, projectile: round(65, 0.08), volley: { times: 3, every: 0.2 }, extra: { noise: 14, tracking: 260, trackingActive: 80, ai: { min: 2, max: 22, cooldown: 0.6, weight: 3 } } }),
  shot('squad_hose', { ...base, name: 'Rajada longa', motion: 'shoot', windup: 0.75, recovery: 0.6, damage: 0.13, guard: 3, projectile: round(65, 0.055), volley: { times: 26, every: 0.06 }, extra: { noise: 20, tracking: 160, trackingActive: 40, ai: { min: 3, max: 28, cooldown: 1, weight: 3 } } }),
  shot('squad_snipe', { ...base, name: 'Tiro de precisão', motion: 'shoot', windup: 1.1, recovery: 0.8, damage: 2.8, guard: 40, stun: 'stagger', push: 4, stop: 0.04, projectile: { ...round(130, 0.5), pierce: 1 }, extra: { noise: 22, tracking: 220, ai: { min: 5, max: 46, cooldown: 3.5, weight: 3 } } }),
  shot('squad_shells', { ...base, name: 'Tiro de escopeta', motion: 'shoot', windup: 0.45, recovery: 0.6, damage: 0.36, guard: 8, stun: 'stagger', push: 1.5, projectile: { ...round(60, 0.06), life: 0.22 }, count: 7, spread: 3, extra: { noise: 18, tracking: 240, ai: { min: 1, max: 11, cooldown: 1, weight: 3 } } }),
  shot('squad_rocket', { ...base, name: 'Foguete', motion: 'shoot', windup: 0.8, recovery: 0.8, damage: 1, guard: 30, stun: 'stagger', push: 5, projectile: { speed: 26, radius: 0.16, life: 2, pressure: 0.6, look: 'rocket', zone: { radius: 3.1, duration: 0.08, look: 'explosion', height: 2.6, hit: hitOf({ kind: 'heavy', damage: 1.9, guard: 45, stun: 'knockdown', push: 6, stop: 0.05, parryable: false }) } }, extra: { noise: 26, tracking: 200, ai: { min: 6, max: 30, cooldown: 4, weight: 3 } } }),
];
for (const a of SQUAD_SHOTS) attacks.replace(a);

const kit = (grenades: number, smokes: number, bandages = 2): RoleDefinition['kit'] => ({ grenades, smokes, bandages, sidearm: 'pistol' });
export const GUN_ROLES: readonly RoleDefinition[] = [
  { id: 'assault', name: 'Assalto', icon: '➤', description: 'Fuzil. Avança de cobertura em cobertura e cerca o inimigo.', companion: 'Raul', ...SIZE,
    body: person({ height: 'medium', breasts: false, hair: 'short', hairColor: '2B1E1A', skin: 'B07A5A', eyes: 'simple', top: 'leatherArmor', topColor1: '4F5B3A', topColor2: '2E3626', bottom: 'pants', bottomColor1: '3E4632', bottomColor2: '3E4632', shoes: 'boots', shoeColor: '2A2422', gloves: 'fingerless', gloveColor: '2A2422', headwear: 'none' }),
    stats: { maxHealth: 115, maxGuard: 90, power: 7, moveSpeed: 3.7 }, weapon: 'rifle', kit: kit(2, 1), attacks: ['squad_burst', 'kick_away'], brain: 'gunner', style: { distance: [7, 13], flank: 1, stay: 5, suppress: 0.4, pause: 0.8 }, taste: { leader: 2, crowd: 2.5, weak: 2 } },
  { id: 'support', name: 'Suporte', icon: '☷', description: 'Minigun. Rajadas longas que prendem os inimigos atrás da cobertura.', companion: 'Dora', ...SIZE, radius: 0.38,
    body: person({ height: 'medium', width: 'wide', hair: 'bun', hairColor: '7A3A22', skin: 'EDC4A4', eyes: 'simple', top: 'armor', topColor1: '5A6248', topColor2: '33382C', bottom: 'pants', bottomColor1: '33382C', bottomColor2: '33382C', shoes: 'boots', shoeColor: '2A2422', gloves: 'leather', gloveColor: '33382C', headwear: 'bandana', headwearColor1: '8C2A2E', headwearColor2: '8C2A2E' }),
    stats: { maxHealth: 135, maxGuard: 120, power: 7, weight: 1.4, moveSpeed: 3.9, threat: 1.6 }, weapon: 'minigun', kit: kit(1, 0), attacks: ['squad_hose', 'kick_away'], brain: 'gunner', style: { distance: [9, 17], flank: 0.2, stay: 10, suppress: 1, pause: 0.75 }, taste: { leader: 1, crowd: 0, loose: 4 } },
  { id: 'scout', name: 'Batedor', icon: '⌖', description: 'Submetralhadora. Dá a volta, ataca de lado e marca os inimigos.', companion: 'Kim', ...SIZE, radius: 0.33,
    body: person({ height: 'medium', width: 'narrow', hair: 'pixie', hairColor: '1E1A24', skin: 'E0B394', eyes: 'feline', top: 'ninja', topColor1: '39424A', topColor2: '6FA8B8', bottom: 'leatherPants', bottomColor1: '2A3036', bottomColor2: '2A3036', shoes: 'boots', shoeColor: '1E1E24', gloves: 'fingerless', gloveColor: '1E1E24', headwear: 'bandana', headwearColor1: '6FA8B8', headwearColor2: '39424A' }),
    stats: { maxHealth: 90, maxGuard: 80, power: 7, moveSpeed: 4.1, threat: 0.7, pressure: 0.8 }, weapon: 'smg', kit: kit(1, 2), attacks: ['squad_auto', 'kick_away'], brain: 'gunner', style: { distance: [5, 11], flank: 1.7, stay: 4, suppress: 0.2, dodge: 0.3, pause: 0.8 }, taste: { mine: -3, crowd: 3, weak: 3 } },
  { id: 'sniper', name: 'Franco-atirador', icon: '⊕', description: 'Rifle de precisão. Cobre o grupo de longe e procura outros atiradores.', companion: 'Vera', ...SIZE,
    body: person({ height: 'medium', width: 'narrow', hair: 'braid', hairColor: 'B8B0A0', skin: 'EDC4A4', eyes: 'almond', top: 'mantle', topColor1: '5E6A4A', topColor2: '3E4632', bottom: 'pants', bottomColor1: '4A4634', bottomColor2: '4A4634', shoes: 'boots', shoeColor: '3A2A1E', gloves: 'fingerless', gloveColor: '3A2A1E', headwear: 'hood', headwearColor1: '5E6A4A', headwearColor2: '3E4632' }),
    stats: { maxHealth: 85, maxGuard: 70, power: 7, moveSpeed: 3.7, sight: 1.7, threat: 0.7 }, weapon: 'sniper', kit: kit(0, 1), attacks: ['squad_snipe', 'kick_away'], brain: 'gunner', style: { distance: [14, 24], flank: 0.3, stay: 12, suppress: 0, pause: 1 }, taste: { leader: 1, far: 0.6, weak: 2 } },
  { id: 'medic', name: 'Médico', icon: '✛', description: 'Pistola. Levanta quem cai mais depressa e leva curativos aos feridos.', companion: 'Elis', ...SIZE,
    body: person({ height: 'medium', hair: 'ponytail', hairColor: '5A3420', skin: '8D5A3C', eyes: 'serene', top: 'tabard', topColor1: 'E8E4D8', topColor2: 'C4302B', bottom: 'pants', bottomColor1: '5A6248', bottomColor2: '5A6248', shoes: 'boots', shoeColor: '3A2A1E', gloves: 'handWraps', gloveColor: 'E8E4D8', headwear: 'none' }),
    stats: { maxHealth: 100, maxGuard: 80, power: 7, moveSpeed: 3.8, threat: 0.7 }, weapon: 'pistol', kit: { grenades: 0, smokes: 2, bandages: 3 }, aid: 1.8, nurse: true, attacks: ['squad_pistol', 'kick_away'], brain: 'gunner', style: { distance: [8, 14], flank: 0.3, stay: 7, suppress: 0.3, pause: 0.9 }, taste: { leader: 3 } },
  { id: 'demolisher', name: 'Demolidor', icon: '✹', description: 'Lança-foguetes e granadas. Tira os inimigos de trás da cobertura.', companion: 'Brutus', ...SIZE, radius: 0.38,
    body: person({ height: 'medium', width: 'wide', breasts: false, hair: 'bald', hairColor: '2B1E1A', skin: '9A6A48', eyes: 'simple', top: 'leatherArmor', topColor1: '7A5A2A', topColor2: '3A2E1E', bottom: 'pants', bottomColor1: '4A4034', bottomColor2: '4A4034', shoes: 'boots', shoeColor: '2A2422', gloves: 'leather', gloveColor: '3A2A1E', headwear: 'none' }),
    stats: { maxHealth: 120, maxGuard: 110, power: 7, weight: 1.4, moveSpeed: 3.9 }, weapon: 'rocketLauncher', kit: kit(3, 0), attacks: ['squad_rocket', 'kick_away'], brain: 'gunner', style: { distance: [9, 17], flank: 0.4, stay: 8, suppress: 1, pause: 0.8 }, taste: { leader: 2, crowd: -1 } },
];
for (const r of GUN_ROLES) roles.replace(r);
/** The role that uses each firearm: how whoever holds it takes part in a combined attack. */
export const GUN_ROLE_OF: Record<string, string> = { rifle: 'assault', shotgun: 'assault', minigun: 'support', smg: 'scout', sniper: 'sniper', pistol: 'medic', rocketLauncher: 'demolisher' };
