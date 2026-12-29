/** Ready mounts. `spawnMount(world, 'horse', position, { owner: player })`. */
import { mounts } from '../core/mount.js';

mounts.replace({
  id: 'horse', name: 'Cavalo', description: 'Rápido e pesado: abre as curvas no galope, salta obstáculos baixos e derruba quem está na frente.',
  body: { kind: 'creature', type: 'horse', scale: 1.2, config: { name: 'Cavalo', build: 'sturdy', fur: '8E5030', maneColor: '2E211B', socks: 'light', blaze: true } },
  height: 2.15, radius: 0.6, back: 1.46, seat: { height: 0.91, forward: -0.03 },
  stats: { maxHealth: 170, maxStamina: 100, staminaRegen: 13, weight: 8, poise: 3, power: 10 },
  walk: 1.7, trot: 4.6, gallop: 9, accelerate: 5.5, brake: 9, turn: [3.2, 1.5], jump: 1.3,
  trample: { damage: 22, guard: 60, push: 6, speed: 5.4 },
});
/** The ones enemies come on. */
mounts.extend('horse', {
  id: 'raid_horse', name: 'Cavalo bandido', description: 'Magro e arisco, coberto com um pano vermelho.',
  body: { kind: 'creature', type: 'horse', scale: 1.2, config: { name: 'Cavalo bandido', build: 'sturdy', fur: '3A2A24', maneColor: '14110F', points: '1E1613', socks: 'none', blaze: false, cloth: '8C1F22', trim: '2B1E1A', eyes: 'C0392B' } },
  stats: { maxHealth: 95, maxStamina: 100, staminaRegen: 13, weight: 8, poise: 3, power: 10 }, gallop: 8.4,
});
mounts.extend('horse', {
  id: 'warhorse', name: 'Cavalo de guerra', description: 'Mais lento e muito mais resistente: atropela com força.',
  body: { kind: 'creature', type: 'horse', scale: 1.3, config: { name: 'Cavalo de guerra', build: 'heavy', fur: '34323B', maneColor: '17161B', points: '1B1A1F', socks: 'none', blaze: false, feathers: true, barding: true, cloth: '2F3E5C', trim: 'C9A84A', eyes: '7A4A22' } },
  height: 2.3, radius: 0.66, back: 1.58, seat: { height: 1.03, forward: -0.03 },
  stats: { maxHealth: 260, maxStamina: 90, staminaRegen: 11, weight: 11, poise: 3, power: 10 },
  trot: 4.2, gallop: 7.8, accelerate: 4.4, turn: [2.8, 1.35], jump: 1.05, trample: { damage: 34, guard: 90, push: 7.5, speed: 5 },
});
mounts.extend('warhorse', {
  id: 'raid_warhorse', name: 'Cavalo de cerco', description: 'Coberto de ferro escuro, para abrir caminho.',
  body: { kind: 'creature', type: 'horse', scale: 1.3, config: { name: 'Cavalo de cerco', build: 'heavy', fur: '2A2624', maneColor: '100E0E', points: '141110', socks: 'none', blaze: false, feathers: true, barding: true, cloth: '7A1A1F', trim: '3E3E48', eyes: 'C0392B' } },
  stats: { maxHealth: 150, maxStamina: 90, staminaRegen: 11, weight: 11, poise: 3, power: 10 },
});
/** Bites by itself, turns on the spot, and stays to fight beside who got down. */
mounts.replace({
  id: 'dire_wolf', name: 'Lobo gigante', description: 'Ágil e leal: faz curvas fechadas, salta mais alto e morde sozinho quem está na frente. Quando você desce, luta ao seu lado.',
  body: { kind: 'creature', type: 'quadruped', scale: 1.75, config: { name: 'Lobo gigante', build: 'heavy', body: 30, legs: 17, limbs: 'stout', neck: 3, muzzle: 'long', earShape: 'pointed', mane: 'ruff', maneColor: 'D5D9DE', tail: 6, tailStyle: 'bushy', fur: '6F757E', belly: 'DCD9D0', eyes: 'E0A52A' } },
  height: 1.78, radius: 0.52, back: 1.19, seat: { height: 0.64, forward: -0.08 },
  stats: { maxHealth: 120, maxStamina: 100, staminaRegen: 16, weight: 4, poise: 2, power: 10 },
  walk: 1.7, trot: 4.8, gallop: 8.4, accelerate: 9, brake: 13, turn: [4.6, 2.6], jump: 1.8, hop: 3,
  trample: { damage: 12, guard: 40, push: 4.5, speed: 6 }, voice: 'wolf', loyal: true,
  strike: { damage: 11, guard: 18, push: 2, stun: 'flinch', reach: 2.1, every: 1.7, cost: 5, effects: [{ effect: 'bleed', chance: 0.35 }] },
});
mounts.extend('dire_wolf', {
  id: 'raid_wolf', name: 'Lobo de guerra', description: 'Escuro e marcado, criado para caçar gente.', loyal: false,
  body: { kind: 'creature', type: 'quadruped', scale: 1.75, config: { name: 'Lobo de guerra', build: 'heavy', body: 30, legs: 17, limbs: 'stout', neck: 3, muzzle: 'long', earShape: 'pointed', mane: 'ruff', maneColor: '1C1A1E', tail: 6, tailStyle: 'bushy', fur: '35323A', belly: '5B5358', eyes: 'D8384C' } },
  stats: { maxHealth: 75, maxStamina: 100, staminaRegen: 16, weight: 4, poise: 2, power: 10 },
  strike: { damage: 8, guard: 16, push: 2, stun: 'flinch', reach: 2.1, every: 2.6, cost: 5, effects: [{ effect: 'bleed', chance: 0.3 }] },
});
/** Jump takes off; hold it to climb. */
mounts.replace({
  id: 'great_eagle', name: 'Águia gigante', description: 'Voa: rápida no ar e frágil no chão. Mergulhe para derrubar quem está embaixo, e pouse para ela recuperar o fôlego.',
  body: { kind: 'creature', type: 'bird', scale: 1.9, config: { name: 'Águia gigante', size: 'giant', build: 'slender', head: 'normal', legs: 16, neck: 2, beak: 'hook', crest: 'tuft', wings: 'long', tail: 'fan', feet: 'claws', face: 'side', plumage: '6A4426', belly: 'E9E2D2', wingColor: '4A2E1A', bill: 'E0A52A', eyes: 'F2C230' } },
  height: 2.3, radius: 0.6, back: 1.48, seat: { height: 0.93, forward: -0.24 },
  stats: { maxHealth: 110, maxStamina: 100, staminaRegen: 17, weight: 5, poise: 2, power: 10 },
  walk: 1.4, trot: 3.6, gallop: 5.6, accelerate: 7, brake: 8, turn: [3, 1.7], jump: 1.2,
  trample: { damage: 24, guard: 55, push: 6, speed: 5 }, voice: 'bird',
  fly: { speed: 13, climb: 4.5, dive: 7.5, ceiling: 16, cost: 2.6 },
});
/** The one enemies come on; the player can take it from them. */
mounts.replace({
  id: 'raid_wyvern', name: 'Serpe', description: 'Lenta para subir e resistente. Mergulha sobre quem está no chão.',
  body: { kind: 'creature', type: 'dragon', scale: 1.4, config: { name: 'Serpe', size: 'large', build: 'medium', wings: 'wyvern', wingSize: 'large', neck: 4, tail: 6, horns: 'curved', crest: 'none', snout: 'long', tailTip: 'spear', scales: '5A3A44', belly: 'C9A58A', membrane: '8C2F2A', detail: '2A1E22', eyes: 'F2C230' } },
  height: 2.5, radius: 0.7, back: 1.3, seat: { height: 0.75, forward: -0.07 },
  stats: { maxHealth: 120, maxStamina: 80, staminaRegen: 13, weight: 6, poise: 3, power: 10 },
  walk: 1.4, trot: 3.2, gallop: 4.6, accelerate: 6, brake: 8, turn: [2.6, 1.5], jump: 1.2,
  trample: { damage: 16, guard: 50, push: 6, speed: 5 }, voice: 'dragon',
  fly: { speed: 10.5, climb: 3.5, dive: 6.5, ceiling: 14, cost: 3.4 },
});
