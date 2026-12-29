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
