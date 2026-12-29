import { enemies, type EnemyDefinition } from '../core/enemy.js';
import { BODIES } from './bodies.js';

/** The attacks come from the shared library: mix ids freely to make a new enemy. */
export const ENEMIES: readonly EnemyDefinition[] = [
  // ---- people
  { id: 'bandit', name: 'Bandido', description: 'Espadachim comum: cortes simples e um golpe de cima bem avisado.', body: BODIES.bandit, height: 1.74, radius: 0.35, stats: { maxHealth: 65, maxGuard: 70, power: 9, moveSpeed: 3.1 }, weapon: 'sword1H',
    attacks: ['blade_cut', 'blade_backhand', 'blade_overhead', 'charge_shoulder', 'heavy_cleave'], brain: 'melee', brainOptions: { patrol: [{ x: 3, z: 0 }, { x: 0, z: 0 }] } },
  { id: 'bandit_archer', name: 'Arqueira bandida', description: 'Mantém distância e atira; chuta quem chega perto.', body: BODIES.archer, height: 1.74, radius: 0.35, stats: { maxHealth: 48, maxGuard: 50, power: 10, moveSpeed: 3.2 }, weapon: 'bow',
    attacks: ['arrow_shot', 'arrow_fan', 'arrow_volley', 'kick_away', 'heavy_arrow'], brain: 'ranged' },
  { id: 'shield_guard', name: 'Guarda de escudo', description: 'Defende quase tudo de frente: quebre a guarda ou ataque pelas costas.', body: BODIES.guard, height: 1.74, radius: 0.4, stats: { maxHealth: 85, maxGuard: 120, power: 9, moveSpeed: 2.7, weight: 1.4 }, weapon: 'sword1H', offhand: 'shield',
    attacks: ['blade_cut', 'shield_bash', 'blade_overhead', 'charge_shoulder', 'heavy_cleave'], brain: 'melee', brainOptions: { block: 0.6, parry: 0.15, pause: 1.15 } },
  { id: 'spearman', name: 'Lanceiro', description: 'Estocadas longas; fica no limite do alcance. Firma a lança contra quem vem a galope.', body: BODIES.spearman, height: 1.74, radius: 0.35, stats: { maxHealth: 60, maxGuard: 70, power: 10, moveSpeed: 3.1 }, weapon: 'spear',
    attacks: ['pike_thrust', 'pike_dash', 'blade_whirl', 'kick_away', 'heavy_pierce', 'pike_brace'], brain: 'melee', brainOptions: { distance: [3.2, 4.6], retreat: true, dodge: 0.12 } },
  { id: 'brute', name: 'Brutamontes', description: 'Lento e pesado: não se abala com golpes leves.', body: BODIES.orc, height: 2.08, radius: 0.5, stats: { maxHealth: 140, maxGuard: 130, power: 8, reach: 1.15, moveSpeed: 2.6, poise: 1, weight: 2.2 }, weapon: 'axe2H',
    attacks: ['blade_overhead', 'blade_whirl', 'leap_crush', 'slam_quake', 'enrage', 'heavy_crush'], brain: 'brute' },
  { id: 'rogue', name: 'Ladina', description: 'Some e reaparece nas suas costas; foge depois de bater.', body: BODIES.rogue, height: 1.74, radius: 0.33, stats: { maxHealth: 50, maxGuard: 50, power: 11.5, moveSpeed: 3.7 }, weapon: 'dagger',
    attacks: ['stab_flurry', 'blade_backhand', 'knife_throw', 'shadow_step', 'heavy_frenzy'], brain: 'skirmisher', brainOptions: { dodge: 0.3 } },
  { id: 'shaman', name: 'Xamã', description: 'Cura e inspira os aliados, chama lobos e prende você com raízes.', body: BODIES.shaman, height: 1.74, radius: 0.35, stats: { maxHealth: 55, maxGuard: 50, power: 8, moveSpeed: 2.8 }, weapon: 'staff',
    attacks: ['hex_bolts', 'thorn_snare', 'mend_allies', 'war_cry', 'summon_wolves', 'kick_away', 'heavy_hex'], brain: 'caster', brainOptions: { spells: 0 } },
  { id: 'warlock', name: 'Bruxo', description: 'Magia à distância, gelo no chão e os fios da Trama.', body: BODIES.mage, height: 1.74, radius: 0.35, stats: { maxHealth: 58, maxGuard: 50, power: 12, manaRegen: 5, moveSpeed: 2.8 }, weapon: 'wand',
    attacks: ['hex_bolts', 'fireball', 'rain_rocks', 'frost_field', 'dark_nova', 'heavy_hex'], spells: ['weight', 'veil', 'breath'], brain: 'caster' },
  // ---- beasts
  { id: 'wolf', name: 'Lobo', description: 'Ataca em bando, morde e recua.', body: BODIES.wolf, height: 0.98, radius: 0.42, stats: { maxHealth: 45, maxGuard: 45, power: 9, moveSpeed: 4.1, weight: 0.8 },
    attacks: ['bite', 'bite_lunge', 'pounce', 'heavy_maul'], brain: 'skirmisher' },
  { id: 'boar', name: 'Javali', description: 'Investe em linha reta: saia da frente e puna.', body: BODIES.boar, height: 1, radius: 0.5, stats: { maxHealth: 80, maxGuard: 90, power: 9, reach: 1.05, moveSpeed: 3.3, poise: 1, weight: 1.8 },
    attacks: ['charge_gore', 'bite', 'stomp', 'enrage', 'heavy_maul'], brain: 'brute' },
  { id: 'viper', name: 'Víbora', description: 'Espera escondida e envenena.', body: BODIES.viper, height: 0.76, radius: 0.35, stats: { maxHealth: 45, maxGuard: 40, power: 10, moveSpeed: 2.7, weight: 0.8 },
    attacks: ['bite_venom', 'bite_lunge', 'spit_venom', 'heavy_maul'], brain: 'ambusher' },
  { id: 'giant_snake', name: 'Serpente gigante', description: 'Puxa a presa, esmaga e varre com a cauda.', body: BODIES.giantSnake, height: 1.73, radius: 0.8, stats: { maxHealth: 160, maxGuard: 140, power: 11, reach: 1.55, moveSpeed: 2.7, poise: 1, weight: 3 },
    attacks: ['bite_crush', 'bite_venom', 'grab_crush', 'tail_sweep', 'spit_venom', 'heavy_maul'], brain: 'brute', brainOptions: { distance: [2.6, 4], pause: 1 } },
  { id: 'crow', name: 'Corvo', description: 'Pequeno e insistente; bica de cima.', body: BODIES.crow, height: 0.64, radius: 0.3, flying: 1.3, stats: { maxHealth: 28, maxGuard: 25, power: 7, moveSpeed: 4.2, weight: 0.5 },
    attacks: ['peck', 'talon_dive', 'heavy_maul'], brain: 'flyer' },
  { id: 'eagle', name: 'Águia', description: 'Mergulha com as garras e lança penas.', body: BODIES.eagle, height: 0.89, radius: 0.42, flying: 1.5, stats: { maxHealth: 50, maxGuard: 45, power: 9, moveSpeed: 4.2, weight: 0.8 },
    attacks: ['talon_dive', 'claw', 'feather_fan', 'peck', 'heavy_maul'], brain: 'flyer' },
  { id: 'kraken', name: 'Kraken', description: 'Chicotes longos, tinta nos olhos e um abraço que puxa.', body: BODIES.kraken, height: 1.68, radius: 0.95, stats: { maxHealth: 170, maxGuard: 150, power: 11, reach: 1.5, moveSpeed: 2.3, poise: 1, weight: 3.5 },
    attacks: ['lash', 'lash_flurry', 'grab_crush', 'spit_ink', 'slam_quake', 'heavy_lash'], brain: 'brute' },
  { id: 'fire_drake', name: 'Dragão jovem', description: 'Sopra fogo, morde e varre quem fica atrás.', body: BODIES.fireDragon, height: 1.65, radius: 0.8, stats: { maxHealth: 190, maxGuard: 160, power: 11, reach: 1.45, moveSpeed: 3, poise: 1, weight: 3 },
    attacks: ['bite', 'claw_combo', 'tail_sweep', 'breath_fire', 'fireball', 'pounce', 'heavy_maul'], brain: 'brute', brainOptions: { distance: [3, 4.6], pause: 0.95 } },
  { id: 'frost_wyvern', name: 'Serpe de gelo', description: 'Congela o chão e a presa.', body: BODIES.iceDragon, height: 1.74, radius: 0.8, stats: { maxHealth: 170, maxGuard: 150, power: 10.5, reach: 1.45, moveSpeed: 3.2, poise: 1, weight: 2.6 },
    attacks: ['bite', 'tail_sweep', 'breath_frost', 'frost_field', 'talon_dive', 'heavy_maul'], brain: 'brute', brainOptions: { distance: [3, 4.8], pause: 0.95 } },
  // ---- firearms
  { id: 'raider', name: 'Saqueadora', description: 'Submetralhadora em rajadas curtas, de cobertura em cobertura, tentando chegar ao seu lado. Quando recarrega, avance.', body: BODIES.raider, height: 1.74, radius: 0.35, stats: { maxHealth: 60, maxGuard: 60, power: 9, moveSpeed: 3.1 }, weapon: 'smg',
    attacks: ['gun_burst', 'gun_spray', 'kick_away', 'heavy_blast'], brain: 'gunner', brainOptions: { distance: [7.5, 12], flank: 1, suppress: 0.5, stay: 6 } },
  { id: 'breacher', name: 'Arrombador', description: 'Escopeta: aproxima-se protegido e atira a média distância. Mais longe que isso, não alcança.', body: BODIES.breacher, height: 1.74, radius: 0.4, stats: { maxHealth: 95, maxGuard: 100, power: 9, moveSpeed: 3.3, weight: 1.4 }, weapon: 'shotgun',
    attacks: ['gun_buckshot', 'kick_away', 'heavy_blast'], brain: 'gunner', brainOptions: { distance: [6, 9], stay: 5, suppress: 0.1 } },
  { id: 'marksman', name: 'Atirador de elite', description: 'Mira por muito tempo e acerta de longe: esquive no brilho, ou suma atrás de uma parede.', body: BODIES.marksman, height: 1.74, radius: 0.35, stats: { maxHealth: 50, maxGuard: 50, power: 10, moveSpeed: 2.9, sight: 1.8 }, weapon: 'sniper',
    attacks: ['heavy_snipe', 'kick_away'], brain: 'gunner', brainOptions: { distance: [13, 19], pause: 1.3, stay: 12, flank: 0.4, suppress: 0 } },
  // ---- on horseback
  { id: 'rider', name: 'Cavaleiro bandido', description: 'Passa a galope golpeando, se afasta e volta. Apare ou derrube-o da sela.', body: BODIES.rider, height: 1.74, radius: 0.35, stats: { maxHealth: 60, maxGuard: 70, power: 8, moveSpeed: 3.1 }, weapon: 'sword1H', mount: 'raid_horse',
    attacks: ['blade_cut', 'blade_backhand', 'charge_shoulder', 'heavy_cleave'], brain: 'melee', brainOptions: { block: 0.2, dodge: 0.25 } },
  { id: 'lancer', name: 'Lanceiro montado', description: 'Investe com a lança em riste e derruba quem fica na frente. A pé, firma a lança contra cavalos.', body: BODIES.lancer, height: 1.74, radius: 0.38, stats: { maxHealth: 85, maxGuard: 90, power: 9, moveSpeed: 2.9, weight: 1.3 }, weapon: 'spear', mount: 'raid_warhorse',
    attacks: ['lance_charge', 'pike_thrust', 'pike_dash', 'kick_away', 'heavy_pierce', 'pike_brace'], brain: 'melee', brainOptions: { pause: 1.2, distance: [3, 4.4] } },
  { id: 'horse_archer', name: 'Arqueira montada', description: 'Circula de longe, atirando sem parar de cavalgar. Acerte o cavalo.', body: BODIES.archer, height: 1.74, radius: 0.35, stats: { maxHealth: 45, maxGuard: 50, power: 8, moveSpeed: 3.2 }, weapon: 'bow', mount: 'raid_horse',
    attacks: ['arrow_shot', 'arrow_fan', 'kick_away', 'heavy_arrow'], brain: 'ranged', brainOptions: { distance: [9, 13], pause: 1.2 } },
  { id: 'outrider', name: 'Batedora montada', description: 'Submetralhadora a cavalo: rajadas curtas de todos os lados. Sem o cavalo, corre para se proteger.', body: BODIES.raider, height: 1.74, radius: 0.35, stats: { maxHealth: 55, maxGuard: 60, power: 8, moveSpeed: 3.1 }, weapon: 'smg', mount: 'raid_horse',
    attacks: ['gun_burst', 'kick_away', 'heavy_blast'], brain: 'gunner', brainOptions: { distance: [9, 13], flank: 1, stay: 6 } },
  { id: 'wolf_rider', name: 'Cavaleiro de lobo', description: 'Rápido e difícil de cercar: golpeia enquanto o lobo morde. O lobo é frágil.', body: BODIES.wolfRider, height: 1.74, radius: 0.35, stats: { maxHealth: 55, maxGuard: 60, power: 8, moveSpeed: 3.2 }, weapon: 'dagger', mount: 'raid_wolf',
    attacks: ['blade_cut', 'blade_backhand', 'kick_away', 'heavy_cleave'], brain: 'melee', brainOptions: { dodge: 0.35, pause: 1.1 } },
  { id: 'sky_archer', name: 'Arqueira alada', description: 'Atira do alto de uma serpe, que precisa pousar para descansar. Um golpe forte na serpe a faz cair.', body: BODIES.archer, height: 1.74, radius: 0.35, stats: { maxHealth: 45, maxGuard: 50, power: 8, moveSpeed: 3.2 }, weapon: 'bow', mount: 'raid_wyvern',
    attacks: ['arrow_shot', 'arrow_fan', 'kick_away', 'heavy_arrow'], brain: 'ranged', brainOptions: { distance: [8, 12], pause: 1.4 } },
  { id: 'sky_lancer', name: 'Lanceiro alado', description: 'Mergulha com a serpe, golpeia de passagem e volta a subir. Esquive para o lado e acerte quando ele passar.', body: BODIES.lancer, height: 1.74, radius: 0.38, stats: { maxHealth: 70, maxGuard: 80, power: 8, moveSpeed: 2.9, weight: 1.3 }, weapon: 'spear', mount: 'raid_wyvern',
    attacks: ['pike_thrust', 'pike_dash', 'lance_charge', 'kick_away', 'heavy_pierce'], brain: 'melee', brainOptions: { pause: 1.4, distance: [3, 4.4] } },
  // ---- bosses
  { id: 'fallen_knight', name: 'Cavaleiro caído', description: 'Duelista de três fases: espada longa, tremor e sombras.', body: BODIES.knight, height: 2.15, radius: 0.5, boss: true, stats: { maxHealth: 520, maxGuard: 220, maxStamina: 200, power: 9.5, reach: 1.25, moveSpeed: 3.3, poise: 1, weight: 3 }, weapon: 'sword2H',
    attacks: ['blade_cut', 'blade_backhand', 'blade_combo', 'blade_overhead', 'pike_dash', 'leap_crush', 'blade_whirl', 'shadow_step', 'dark_nova', 'heavy_cleave'], brain: 'boss', brainOptions: { parry: 0.15, dodge: 0.08, block: 0.1, phaseAttack: 'dread_roar', reinforce: 'call_guards' } },
  { id: 'shadow_dragon', name: 'Dragão das sombras', description: 'Dono do campo inteiro: fique ao lado dele, nunca atrás.', body: BODIES.shadowDragon, height: 3.7, radius: 1.75, boss: true, /* what it does covers a lot of ground and hits many at once, so each blow hurts a little less */ group: { health: 0.25, guard: 0.4, power: -0.08 }, stats: { maxHealth: 760, maxGuard: 300, power: 11, reach: 2.1, moveSpeed: 3.1, poise: 2, weight: 8 },
    attacks: ['bite', 'bite_crush', 'claw_combo', 'tail_sweep', 'tail_slam', 'breath_fire', 'rain_rocks', 'leap_crush', 'slam_quake', 'dark_nova', 'heavy_maul'], brain: 'boss', brainOptions: { distance: [3, 5], phaseAttack: 'dread_roar', reinforce: 'call_wyrmlings' } },
];
/** Stands still to be shot at. Not an opponent, so it is not in `ENEMIES`. */
const DUMMY: EnemyDefinition = { id: 'dummy', name: 'Alvo', description: 'Alvo de treino: fica parado e recupera a vida.', body: BODIES.guard, height: 1.74, radius: 0.35, stats: { maxHealth: 150, maxGuard: 1000, poise: 9, weight: 50 }, attacks: ['kick_away'], brain: 'dummy' };
for (const e of [...ENEMIES, DUMMY]) enemies.replace(e);
