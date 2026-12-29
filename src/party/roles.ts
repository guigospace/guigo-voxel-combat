import type { BrainStyle } from '../ai/brain.js';
import type { CombatantOptions } from '../core/combatant.js';
import type { BodySpec } from '../core/enemy.js';
import { Registry } from '../core/registry.js';
import type { Stats } from '../core/stats.js';

/** What a companion prefers when it chooses whom to fight, in metres it seems nearer. */
export interface Taste {
  /** Whoever the leader has locked, whoever fights the leader or another companion, and whoever is after this one. */
  leader?: number; loose?: number; mine?: number;
  /** With the guard broken; for each part of health missing; each metre away from the group; each companion already on it. */
  broken?: number; weak?: number; far?: number; crowd?: number;
}
export interface RoleDefinition {
  id: string; name: string; description: string; icon: string;
  /** Name and looks of the companion. */
  companion: string; body: BodySpec; height: number; radius: number;
  stats: Partial<Stats>; weapon: string; offhand?: string; spells?: readonly string[];
  attacks: readonly string[]; brain: string; style?: Partial<BrainStyle>; taste?: Taste;
  /** Goes around to strike from behind. */
  behind?: boolean;
  /** What it carries in a fight with firearms, and a second weapon. */
  kit?: { grenades: number; smokes: number; bandages: number; sidearm?: string };
  /** Speed of its first aid; `nurse`: goes to who is hurt, too. */
  aid?: number; nurse?: boolean;
}
export const roles = new Registry<RoleDefinition>('role');

export const person = (config: Record<string, unknown>): BodySpec => ({ kind: 'character', config: { blush: false, expression: 'determined', ...config } });
export const SIZE = { height: 1.72, radius: 0.35 };
export const ROLES: readonly RoleDefinition[] = [
  { id: 'guardian', name: 'Guardião', icon: '⛨', description: 'Espada e escudo. Chama a atenção dos inimigos e protege os outros.', companion: 'Bruna', ...SIZE,
    body: person({ height: 'medium', width: 'wide', hair: 'bob', hairColor: 'C9963A', skin: 'EDC4A4', eyes: 'almond', top: 'armor', topColor1: 'A8B2BC', topColor2: '2F5FA8', bottom: 'pants', bottomColor1: '3A4052', bottomColor2: '3A4052', shoes: 'greaves', shoeColor: 'A8B2BC', gloves: 'metal', gloveColor: 'A8B2BC', headwear: 'none' }),
    stats: { maxHealth: 150, maxGuard: 160, power: 6.5, threat: 3, weight: 1.6, moveSpeed: 3.6 }, weapon: 'sword1H', offhand: 'shield', attacks: ['blade_cut', 'blade_backhand', 'shield_bash', 'blade_overhead', 'heavy_cleave'], brain: 'melee', style: { block: 0.55, parry: 0.2, sprint: true }, taste: { loose: 5, leader: 1, crowd: 1 } },
  { id: 'duelist', name: 'Duelista', icon: '⚔', description: 'Espada longa. Dano alto de perto; acaba com quem está de guarda quebrada.', companion: 'Caio', ...SIZE,
    body: person({ height: 'medium', breasts: false, hair: 'slickedBack', hairColor: '2B1E1A', skin: 'C98F6B', eyes: 'neutral', top: 'tabard', topColor1: '8C2A2E', topColor2: 'E6B65C', bottom: 'pants', bottomColor1: '2B2B33', bottomColor2: '2B2B33', shoes: 'boots', shoeColor: '3A2A1E', gloves: 'fingerless', gloveColor: '3A2A1E', headwear: 'none' }),
    stats: { maxHealth: 105, maxGuard: 100, power: 7.2, moveSpeed: 3.8 }, weapon: 'sword2H', attacks: ['blade_cut', 'blade_backhand', 'blade_combo', 'blade_overhead', 'heavy_cleave'], brain: 'melee', style: { parry: 0.25, dodge: 0.2, chain: 0.25, sprint: true, pause: 0.9 }, taste: { leader: 3, broken: 7, weak: 3 } },
  { id: 'assassin', name: 'Assassino', icon: '†', description: 'Adaga. Dá a volta e ataca pelas costas, onde causa 60% mais dano.', companion: 'Nix', ...SIZE, radius: 0.33,
    body: person({ height: 'medium', width: 'narrow', hair: 'pixie', hairColor: '4A4A5C', skin: 'E0B394', eyes: 'feline', eyeColor: '7ADFC0', top: 'ninja', topColor1: '26303A', topColor2: '2F8F83', bottom: 'leatherPants', bottomColor1: '1E242C', bottomColor2: '1E242C', shoes: 'legWraps', shoeColor: '26303A', gloves: 'handWraps', gloveColor: '3E4650', headwear: 'hood', headwearColor1: '26303A', headwearColor2: '2F8F83' }),
    stats: { maxHealth: 80, maxGuard: 70, power: 8, threat: 0.5, moveSpeed: 4 }, weapon: 'dagger', attacks: ['stab_flurry', 'blade_backhand', 'blade_cut', 'heavy_frenzy'], brain: 'skirmisher', style: { dodge: 0.45, hitAndRun: 0.6, distance: [2.8, 4.2] }, taste: { mine: -5, weak: 6, broken: 4, far: 0.25 }, behind: true },
  { id: 'marksman', name: 'Atirador', icon: '➶', description: 'Arco. Fica longe e escolhe primeiro quem também ataca de longe.', companion: 'Lira', ...SIZE,
    body: person({ height: 'medium', width: 'narrow', hair: 'braid', hairColor: 'D8A24A', skin: 'EDC4A4', eyes: 'almond', top: 'mantle', topColor1: '3F6B3A', topColor2: '8B5A2B', bottom: 'pants', bottomColor1: '5A4634', bottomColor2: '5A4634', shoes: 'boots', shoeColor: '6B4423', gloves: 'bracers', gloveColor: '6B4423', headwear: 'none', accessories: ['quiver'] }),
    stats: { maxHealth: 80, maxGuard: 70, power: 7, moveSpeed: 3.6, sight: 1.4 }, weapon: 'bow', attacks: ['arrow_shot', 'arrow_fan', 'arrow_volley', 'kick_away', 'heavy_arrow'], brain: 'ranged', style: { distance: [8, 12], dodge: 0.3 }, taste: { leader: 2, far: 0.5, weak: 2 } },
  { id: 'healer', name: 'Curandeiro', icon: '✚', description: 'Cajado. Regenera o grupo e corre para levantar quem cai.', companion: 'Teo', ...SIZE,
    body: person({ height: 'medium', breasts: false, hair: 'short', hairColor: 'E8E0C8', skin: '8D5A3C', eyes: 'serene', expression: 'smile', top: 'robe', topColor1: 'F0EBDD', topColor2: '4FA35A', bottom: 'longSkirt', bottomColor1: 'F0EBDD', bottomColor2: '4FA35A', shoes: 'boots', shoeColor: '8B5A2B', gloves: 'handWraps', gloveColor: 'D9CBA3', headwear: 'none' }),
    stats: { maxHealth: 90, maxGuard: 80, power: 5.5, threat: 0.8, moveSpeed: 3.7 }, weapon: 'staff', attacks: ['mend_allies', 'hex_bolts', 'kick_away'], brain: 'caster', style: { spells: 0, dodge: 0.3, distance: [7, 10] }, taste: { leader: 3 } },
  { id: 'mage', name: 'Mago', icon: '✦', description: 'Varinha. Fogo, gelo e os fios da Trama, que combinam com os seus.', companion: 'Iris', ...SIZE,
    body: person({ height: 'medium', hair: 'longLayered', hairColor: '5A3A8C', skin: 'EDC4A4', eyes: 'neutral', eyeColor: '9A4FD0', top: 'robe', topColor1: '3A4A8C', topColor2: 'E6B65C', bottom: 'longSkirt', bottomColor1: '3A4A8C', bottomColor2: 'E6B65C', shoes: 'pointedShoes', shoeColor: '2B2B45', gloves: 'long', gloveColor: '2B2B45', headwear: 'none' }),
    stats: { maxHealth: 75, maxGuard: 60, power: 7, manaRegen: 4, moveSpeed: 3.6 }, weapon: 'wand', spells: ['weight', 'veil', 'breath'], attacks: ['hex_bolts', 'fireball', 'frost_field', 'kick_away', 'heavy_hex'], brain: 'caster', style: { spells: 0.25, dodge: 0.3, distance: [7, 11] }, taste: { leader: 2, crowd: -1 } },
];
for (const r of ROLES) roles.replace(r);

/** How freely a companion fights. */
export interface PostureDefinition { id: string; name: string; description: string; /** Metres from the leader where it looks for a fight. */ range: number; /** With a firearm: metres from the leader where it takes cover. */ roam?: number; pause: number; /** Added to its chances of defending itself. */ defend: number; /** Only fights who attacks the group. */ onlyThreats?: boolean; style?: Partial<BrainStyle> }
export const postures = new Registry<PostureDefinition>('posture');
export const POSTURES: readonly PostureDefinition[] = [
  { id: 'aggressive', name: 'Agressivo', description: 'Vai atrás de qualquer inimigo e ataca mais; defende-se menos.', range: 24, roam: 17, pause: 0.7, defend: -0.15, style: { chain: 0.4 } },
  { id: 'balanced', name: 'Equilibrado', description: 'Luta por perto e se defende.', range: 15, roam: 12, pause: 1, defend: 0 },
  { id: 'defensive', name: 'Defensivo', description: 'Não se afasta e se defende bastante.', range: 9, roam: 8, pause: 1.4, defend: 0.25 },
  { id: 'support', name: 'Apoio', description: 'Só enfrenta quem está atacando o grupo.', range: 12, roam: 10, pause: 1.1, defend: 0.1, onlyThreats: true },
  { id: 'follow', name: 'Só me siga', description: 'Fica ao seu lado e só reage a quem chega muito perto.', range: 3.5, roam: 5, pause: 1.3, defend: 0.3, onlyThreats: true },
];
for (const p of POSTURES) postures.replace(p);

/** What the role of a player changes: how much enemies notice it. Weapon and health stay its own. */
export const leaderOptions = (role: string): Partial<CombatantOptions> => (roles.has(role) ? { role, aid: roles.get(role).aid ?? 1, stats: roles.get(role).stats.threat === undefined ? {} : { threat: roles.get(role).stats.threat! } } : {});
