/** Five abilities for each role with a firearm; only one is active at a time. None of them is magic, nor spends the magazine. */
import { abilities, type AbilityDefinition } from '../core/ability.js';
import type { AttackDefinition, AttackStep, ProjectileDefinition } from '../core/attack.js';
import { grenades } from '../core/grenade.js';
import type { HitSpec } from '../core/hit.js';
import { ability, help, hit, magic } from './abilities.js';

const still = { stun: 'none', push: 0, stop: 0, guard: 0 } as const;
const blast = (damage: number, more: Partial<HitSpec> = {}): HitSpec => ({ ...hit({ damage, guard: 45, stun: 'launch', push: 7, stop: 0.06, parryable: false }), ...more });
// other grenades: anyone can carry them
grenades.replace({ id: 'flash', name: 'Granada de luz', carry: 3, range: 20, radius: 4.5, damage: 0, guard: 0, gravity: 18, look: 'canister', zone: { radius: 4.5, duration: 0.1, height: 3, look: 'flash', hit: magic({ damage: 0, ...still, effects: [{ effect: 'dazzled' }] }) } });
grenades.replace({ id: 'concussion', name: 'Granada de impacto', carry: 3, range: 22, radius: 3.6, damage: 18, guard: 80, gravity: 18, look: 'grenade', zone: { radius: 3.6, duration: 0.08, height: 2.8, look: 'explosion', hit: { ...blast(1.8, { guard: 80, stun: 'knockdown', push: 9 }), effects: [{ effect: 'concussed' }] } } });
grenades.replace({ id: 'incendiary', name: 'Granada incendiária', carry: 3, range: 20, radius: 3, damage: 40, guard: 0, gravity: 18, look: 'canister', zone: { radius: 3, duration: 6, interval: 0.6, height: 2, look: 'fire', hit: magic({ damage: 0.45, guard: 4, stun: 'none', push: 0, stop: 0, effects: [{ effect: 'burn' }] }) } });
grenades.replace({ id: 'mortar', name: 'Morteiro', carry: 3, range: 26, radius: 2.6, damage: 24, guard: 30, gravity: 18, look: 'grenade', zone: { radius: 2.6, duration: 0.08, height: 2.6, look: 'explosion', hit: blast(1.7, { stun: 'stagger', push: 4 }) } });
/** Waits on the ground until an enemy comes near. */
const mine = (damage: number): Extract<AttackStep, { do: 'zone' }>['zone'] => ({ radius: 3, duration: 0.08, delay: 0.3, trigger: 1.7, height: 2.6, look: 'mine', hit: blast(damage) });
const bullet = (damage: number, pressure: number, more: Partial<ProjectileDefinition> = {}, h: Partial<HitSpec> = {}): ProjectileDefinition => ({ speed: 85, radius: 0.08, life: 1, look: 'bullet', pressure, ...more, hit: { ...hit({ kind: 'ranged', damage, guard: 5, stun: 'flinch', push: 0.4, stop: 0.01, parryable: false }), ...h } });
const volley = (times: number, every: number, p: ProjectileDefinition, more: { count?: number; spread?: number } = {}): AttackStep[] => Array.from({ length: times }, (_, i): AttackStep => ({ do: 'projectile', time: i * every, projectile: p, ...more }));
const free: Partial<AttackDefinition> = { free: true, noise: 18 }, arc: Partial<AttackDefinition> = { arc: true, noise: 12 };

export const GUN_ABILITIES: readonly AbilityDefinition[] = [
  // ---- assault
  ability('assault', 'storm', 'Assalto', 'Corre mais, sofre 35% menos dano e ignora a supressão por 7 segundos.', 22, 'self', 0, { motion: 'roar', windup: 0.25 }, help('storming', 'self')),
  ability('assault', 'grenade', 'Granada certeira', 'Uma granada no alvo, por cima da cobertura dele.', 16, 'enemy', 20, { motion: 'throw', windup: 0.35, extra: arc }, { do: 'toss', time: 0, grenade: 'frag' }),
  ability('assault', 'breach', 'Invasão', 'Avança até 6 metros atirando sem parar.', 16, 'enemy', 14, { motion: 'shoot', windup: 0.2, active: 0.7, extra: free }, { do: 'lunge', time: 0, duration: 0.65, distance: 6, toTarget: true }, ...volley(9, 0.075, bullet(0.42, 0.1))),
  ability('assault', 'pierce', 'Munição perfurante', 'Por dez segundos, seus tiros causam 40% mais dano.', 24, 'self', 0, { motion: 'cast', windup: 0.3, recovery: 0.2 }, help('piercing', 'self')),
  ability('assault', 'charge', 'Avançar!', 'O grupo corre mais, sofre menos dano e quase não sente a supressão.', 26, 'self', 18, { motion: 'roar', windup: 0.3 }, help('spurred', 'allies', 18)),
  // ---- support
  ability('support', 'barrage', 'Barragem', 'Três segundos de tiros sem parar, que prendem quem estiver na linha.', 20, 'enemy', 26, { motion: 'shoot', windup: 0.4, active: 2.6, recovery: 0.4, extra: { ...free, trackingActive: 90 } }, ...volley(36, 0.07, bullet(0.2, 0.1), { spread: 0 })),
  ability('support', 'nest', 'Posto de tiro', 'Finca a posição: sofre metade do dano e atira mais rápido, mas anda devagar.', 24, 'self', 0, { motion: 'cast', windup: 0.35 }, help('entrenched', 'self')),
  ability('support', 'resupply', 'Munição para todos', 'Dá dois pentes, uma granada e uma fumaça a cada um do grupo.', 35, 'self', 14, { motion: 'cast', windup: 0.5 }, { do: 'supply', time: 0, range: 14, ammo: 2, grenades: 1, smokes: 1 }),
  ability('support', 'pin', 'Abaixem-se!', 'Prende na hora o alvo e todos a até 6 metros dele.', 18, 'enemy', 26, { motion: 'shoot', windup: 0.3, active: 0.6, extra: { ...free, arc: true } }, { do: 'press', time: 0.1, radius: 6, amount: 1.2 }, ...volley(8, 0.07, bullet(0.2, 0.12), { count: 2, spread: 5 })),
  ability('support', 'plates', 'Placas balísticas', 'Cada um do grupo absorve 40 pontos de dano.', 28, 'self', 14, { motion: 'cast', windup: 0.4 }, help('plated', 'allies', 14)),
  // ---- scout
  ability('scout', 'spot', 'Marcar inimigos', 'Todos os inimigos a até 22 metros sofrem 35% mais dano.', 24, 'near 20', 22, { motion: 'cast', windup: 0.25, recovery: 0.2 }, { do: 'reveal', time: 0, range: 22, effect: 'marked' }),
  ability('scout', 'dash', 'Corrida', 'Corre muito mais e sofre menos dano por 6 segundos.', 16, 'self', 0, { motion: 'cast', windup: 0.15, recovery: 0.15 }, help('dashing', 'self')),
  ability('scout', 'flash', 'Granada de luz', 'Cega o alvo e quem estiver perto por 3 segundos.', 18, 'enemy', 20, { motion: 'throw', windup: 0.3, extra: arc }, { do: 'toss', time: 0, grenade: 'flash' }),
  ability('scout', 'prowl', 'Pelos flancos', 'Por 12 segundos, 60% mais dano em quem não está olhando para você.', 22, 'self', 0, { motion: 'cast', windup: 0.2, recovery: 0.2 }, help('prowling', 'self')),
  ability('scout', 'mine', 'Mina', 'Deixa no chão uma mina que explode quando um inimigo passa.', 16, 'self', 0, { motion: 'cast', windup: 0.4, extra: { noise: 2 } }, { do: 'zone', time: 0, zone: mine(4) }),
  // ---- sniper
  ability('sniper', 'dead_eye', 'Tiro certeiro', 'Um tiro muito forte que atravessa quem estiver na linha.', 16, 'enemy', 46, { motion: 'shoot', windup: 0.7, extra: free }, { do: 'projectile', time: 0, projectile: bullet(6.5, 0.6, { speed: 150, pierce: 3 }, { guard: 60, stun: 'knockdown', push: 5, stop: 0.08, blockable: false }) }),
  ability('sniper', 'wall', 'Através da parede', 'Um tiro que atravessa qualquer cobertura.', 18, 'enemy', 46, { motion: 'shoot', windup: 0.7, extra: { ...free, arc: true } }, { do: 'projectile', time: 0, projectile: bullet(4.2, 0.6, { speed: 150, pierce: 1, ghost: true }, { guard: 40, stun: 'stagger', push: 3, stop: 0.08, blockable: false }) }),
  ability('sniper', 'priority', 'Alvo prioritário', 'O alvo sofre 50% mais dano de todos por 8 segundos.', 20, 'enemy', 46, { motion: 'cast', windup: 0.2, recovery: 0.2, extra: arc }, help('priority', 'target', 50)),
  ability('sniper', 'disarm', 'Tiro na arma', 'O alvo fica 3,5 segundos sem conseguir atacar.', 18, 'enemy', 46, { motion: 'shoot', windup: 0.5, extra: free }, { do: 'projectile', time: 0, projectile: bullet(1, 0.4, { speed: 150 }, { guard: 20, stun: 'stagger', effects: [{ effect: 'jammed' }] }) }),
  ability('sniper', 'camouflage', 'Camuflagem', 'Some da vista dos inimigos. O próximo tiro pega de surpresa.', 24, 'self', 0, { motion: 'cast', windup: 0.25, recovery: 0.2, extra: { noise: 0 } }, { do: 'forgotten', time: 0 }, help('hidden', 'self')),
  // ---- medic
  ability('medic', 'kit', 'Kit médico', 'Recupera metade da vida de quem mais precisa, a até 12 metros.', 24, 'self', 12, { motion: 'cast', windup: 0.6 }, { do: 'mend', time: 0, range: 12, health: 0.5, weakest: true }),
  ability('medic', 'bandages', 'Distribuir curativos', 'Dá um curativo a cada um do grupo e recupera 12% da vida.', 35, 'self', 14, { motion: 'cast', windup: 0.5 }, { do: 'supply', time: 0, range: 14, bandages: 1 }, { do: 'mend', time: 0, range: 14, health: 0.12 }),
  ability('medic', 'adrenaline', 'Adrenalina', 'Levanta na hora quem caiu a até 10 metros. Sem ninguém no chão, recupera 30% da vida de quem mais precisa.', 40, 'self', 10, { motion: 'cast', windup: 0.5 }, { do: 'mend', time: 0, range: 10, health: 0.3, revive: 0.5, weakest: true }),
  ability('medic', 'screen', 'Cortina de fumaça', 'Três fumaças entre o grupo e o alvo: ninguém enxerga através delas.', 26, 'enemy', 30, { motion: 'throw', windup: 0.35, active: 0.3, extra: arc }, ...[0, 0.12, 0.24].map((time, i): AttackStep => ({ do: 'toss', time, grenade: 'smoke', ahead: 5 + (i % 2) * 1.5, scatter: 2.4 }))),
  ability('medic', 'stim', 'Tratamento contínuo', 'O grupo recupera 35% da vida ao longo de 10 segundos.', 28, 'self', 14, { motion: 'cast', windup: 0.4 }, help('treated', 'allies', 14)),
  // ---- demolisher
  ability('demolisher', 'salvo', 'Salva de foguetes', 'Três foguetes em leque.', 22, 'enemy', 28, { motion: 'shoot', windup: 0.6, extra: free }, { do: 'projectile', time: 0, count: 3, spread: 6, projectile: { speed: 28, radius: 0.16, life: 1.6, look: 'rocket', pressure: 0.6, hit: hit({ damage: 0.8, guard: 20, push: 4, parryable: false }), zone: { radius: 2.8, duration: 0.08, height: 2.6, look: 'explosion', hit: blast(2) } } }),
  ability('demolisher', 'mortar', 'Morteiro', 'Cinco explosões em volta do alvo, por cima de qualquer cobertura.', 22, 'enemy', 26, { motion: 'throw', windup: 0.4, active: 1.1, extra: arc }, ...[0, 0.25, 0.5, 0.75, 1].map((time): AttackStep => ({ do: 'toss', time, grenade: 'mortar', scatter: time ? 2.8 : 0 }))),
  ability('demolisher', 'flush', 'Expulsar', 'Uma granada que joga para longe quem está escondido e o deixa mais frágil.', 16, 'enemy', 22, { motion: 'throw', windup: 0.35, extra: arc }, { do: 'toss', time: 0, grenade: 'concussion' }),
  ability('demolisher', 'mines', 'Campo minado', 'Espalha três minas à sua frente.', 24, 'self', 0, { motion: 'cast', windup: 0.5, active: 0.3 }, ...[1.2, 3.2, 5.2].map((forward, i): AttackStep => ({ do: 'zone', time: i * 0.12, forward, zone: mine(3.4) }))),
  ability('demolisher', 'fire', 'Fogo no esconderijo', 'Incendeia o lugar do alvo por 6 segundos: quem ficar, queima.', 20, 'enemy', 20, { motion: 'throw', windup: 0.35, extra: arc }, { do: 'toss', time: 0, grenade: 'incendiary' }),
];
for (const a of GUN_ABILITIES) abilities.replace(a);
