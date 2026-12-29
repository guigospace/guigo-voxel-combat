/** Five abilities for each role; only one is active at a time. */
import { abilities, type AbilityDefinition } from '../core/ability.js';
import type { AttackDefinition, AttackStep, Motion } from '../core/attack.js';
import type { HitSpec } from '../core/hit.js';
import { hitOf, lungeStep, shockwaveStep } from '../attacks/patterns.js';
import './effects.js';
import './steps.js';

type Hit = Omit<Parameters<typeof hitOf>[0], 'damage'> & { damage: number };
/** The strength does not come from the weapon: `damage` 1 is 10 points. */
export const hit = (o: Hit): HitSpec => ({ ...hitOf({ kind: 'heavy', stun: 'stagger', ...o }), power: 10 });
export const magic = (o: Hit): HitSpec => hit({ kind: 'magic', parryable: false, ...o });
export const help = (effect: string, on: 'self' | 'allies' | 'target', range = 12): AttackStep => ({ do: 'effect', time: 0, effect, on, range });

interface Moves { motion: Motion; windup: number; active?: number; recovery?: number; extra?: Partial<AttackDefinition> }
export const ability = (role: string, id: string, name: string, description: string, cooldown: number, aim: AbilityDefinition['aim'] | `near ${number}`, range: number, m: Moves, ...steps: AttackStep[]): AbilityDefinition => ({
  id: `${role}_${id}`, role, name, description, cooldown, range, ...(aim === 'enemy' || aim === 'self' ? { aim } : { aim: 'self', near: Number(aim.slice(5)) }),
  attack: { id: `${role}_${id}`, name, motion: m.motion, windup: m.windup, active: m.active ?? 0.12, recovery: m.recovery ?? 0.4, stamina: 0, armor: 2, tracking: 720, noise: 8, steps, ...m.extra },
});
const strike = (shape: Extract<AttackStep, { do: 'strike' }>['shape'], h: HitSpec, time = 0, duration = 0.12): AttackStep => ({ do: 'strike', time, duration, shape, hit: h });

export const ABILITIES: readonly AbilityDefinition[] = [
  // ---- guardian
  ability('guardian', 'rush', 'Investida de escudo', 'Avança com o escudo e derruba quem estiver no caminho.', 14, 'enemy', 9, { motion: 'bash', windup: 0.25, active: 0.38, recovery: 0.4 },
    { do: 'lunge', time: 0, duration: 0.38, distance: 7.5 }, strike({ kind: 'line', length: 1.3, width: 1.9 }, hit({ damage: 1.6, guard: 45, stun: 'knockdown', push: 7, blockable: false, parryable: false }), 0, 0.38)),
  ability('guardian', 'taunt', 'Provocar', 'Todos os inimigos próximos passam a atacar só você, que sofre menos dano.', 18, 'near 8', 11, { motion: 'roar', windup: 0.35 }, { do: 'taunt', time: 0, range: 11, seconds: 6 }, help('bulwark', 'self')),
  ability('guardian', 'rampart', 'Muralha', 'O grupo por perto sofre metade do dano e recupera a guarda.', 24, 'self', 10, { motion: 'castHeavy', windup: 0.4 }, help('rampart', 'allies', 10), { do: 'mend', time: 0, range: 10, guard: 0.6 }),
  ability('guardian', 'slam', 'Impacto', 'Bate no chão, lança quem está perto e faz a terra tremer.', 18, 'near 1.8', 4, { motion: 'overhead', windup: 0.4, recovery: 0.5 },
    strike({ kind: 'circle', radius: 2.8 }, hit({ damage: 2, guard: 35, stun: 'launch', push: 4, blockable: false, parryable: false })), shockwaveStep({ radius: 6, speed: 9, damage: 0.6, guard: 15 })),
  ability('guardian', 'escort', 'Guarda-costas', 'Por alguns segundos, recebe no lugar dos aliados quase todo o dano deles.', 26, 'self', 12, { motion: 'roar', windup: 0.35 }, help('escorted', 'allies', 12), { do: 'effect', time: 0.01, effect: 'bulwark', on: 'self', seconds: 10 }),
  // ---- duelist
  ability('duelist', 'whirl', 'Redemoinho de aço', 'Gira a lâmina e acerta todos em volta, quatro vezes.', 14, 'near 1.6', 3, { motion: 'spin', windup: 0.25, active: 0.8, recovery: 0.4 }, ...[0, 1, 2, 3].map((i) => strike({ kind: 'circle', radius: 2.5 }, hit({ damage: 0.9, guard: 12, stun: 'flinch', push: 0.5, stop: 0.03 }), i * 0.2, 0.1))),
  ability('duelist', 'breaker', 'Quebra-guarda', 'Um golpe que nenhuma defesa segura e que destrói a guarda.', 16, 'enemy', 4.5, { motion: 'overhead', windup: 0.4 }, lungeStep(3, -0.15, 0.17, true), strike({ kind: 'line', length: 2.4, width: 1.2 }, hit({ damage: 1.8, guard: 110, blockable: false, parryable: false, stop: 0.12 }))),
  ability('duelist', 'flash', 'Corte relâmpago', 'Atravessa a linha inimiga cortando todos no caminho.', 13, 'enemy', 9, { motion: 'dashSlash', windup: 0.22, active: 0.2 }, { do: 'lunge', time: 0, duration: 0.2, distance: 8, toTarget: true }, strike({ kind: 'line', length: 2.4, width: 1.8 }, hit({ damage: 2.6, guard: 25, push: 1 }), 0, 0.2)),
  ability('duelist', 'fury', 'Fúria', 'Bate mais forte e mais rápido, gastando menos fôlego.', 24, 'self', 0, { motion: 'roar', windup: 0.3 }, help('fury', 'self')),
  ability('duelist', 'execute', 'Execução', 'Salta sobre o alvo. Causa o dobro do dano em quem está com a guarda quebrada ou pouca vida.', 18, 'enemy', 7, { motion: 'finisher', windup: 0.5, recovery: 0.5 }, { do: 'leap', time: -0.4, duration: 0.4, height: 1.1, distance: 6.5, toTarget: true }, { do: 'execute', time: 0, range: 2.8, below: 0.35, bonus: 2, hit: hit({ damage: 3, guard: 30, stop: 0.14 }) }),
  // ---- assassin
  ability('assassin', 'ambush', 'Emboscada', 'Some e reaparece nas costas do alvo com uma estocada.', 14, 'enemy', 12, { motion: 'stab', windup: 0.3, recovery: 0.35 }, { do: 'blink', time: -0.12, behind: 0.4, range: 14 }, strike({ kind: 'line', length: 1.8, width: 1.2 }, hit({ damage: 3, guard: 20, stun: 'stagger', blockable: false, parryable: false, stop: 0.1 }))),
  ability('assassin', 'vanish', 'Sumir', 'Fica invisível e os inimigos se esquecem de você. O próximo golpe pega de surpresa.', 22, 'self', 0, { motion: 'cast', windup: 0.2, recovery: 0.2, extra: { noise: 0 } }, { do: 'forgotten', time: 0 }, help('hidden', 'self')),
  ability('assassin', 'venom', 'Lâmina envenenada', 'Cada golpe envenena, por dez segundos.', 20, 'self', 0, { motion: 'cast', windup: 0.25, recovery: 0.2 }, help('venomous', 'self')),
  ability('assassin', 'fan', 'Leque de facas', 'Sete facas em leque, que fazem sangrar.', 12, 'enemy', 9, { motion: 'throw', windup: 0.22 }, { do: 'projectile', time: 0, count: 7, spread: 8, projectile: { speed: 24, radius: 0.14, life: 0.8, look: 'knife', hit: hit({ kind: 'ranged', damage: 0.8, guard: 8, stun: 'flinch', effects: [{ effect: 'bleed' }] }) } }),
  ability('assassin', 'smoke', 'Bomba de fumaça', 'Os inimigos em volta deixam de enxergar por alguns segundos.', 22, 'near 3.2', 5, { motion: 'throw', windup: 0.25 }, { do: 'zone', time: 0, zone: { radius: 5, duration: 0.6, look: 'shadow', hit: magic({ damage: 0, guard: 0, stun: 'none', push: 0, stop: 0, effects: [{ effect: 'smoked' }] }) } }),
  // ---- marksman
  ability('marksman', 'pierce', 'Tiro perfurante', 'Atravessa todos os inimigos em linha.', 12, 'enemy', 18, { motion: 'shoot', windup: 0.45 }, { do: 'projectile', time: 0, projectile: { speed: 48, radius: 0.25, life: 1, look: 'arrow', pierce: 8, hit: hit({ kind: 'ranged', damage: 3, guard: 30, push: 3, blockable: false }) } }),
  ability('marksman', 'rain', 'Chuva de flechas', 'Cobre de flechas o lugar onde o alvo está.', 18, 'enemy', 18, { motion: 'shoot', windup: 0.4 }, { do: 'zone', time: 0, place: 'target', zone: { radius: 3.4, delay: 0.5, duration: 2.4, interval: 0.4, height: 3, look: 'arrow', hit: hit({ kind: 'ranged', damage: 0.7, guard: 8, stun: 'flinch', push: 0, stop: 0, parryable: false }) } },
    ...[0.1, 0.4, 0.7].map((time): AttackStep => ({ do: 'projectile', time, count: 5, sky: true, scatter: 3, projectile: { speed: 26, radius: 0.1, life: 1, look: 'arrow', hit: hit({ kind: 'ranged', damage: 0.3, guard: 2, stun: 'none', push: 0, stop: 0 }) } }))),
  ability('marksman', 'mark', 'Marcar alvo', 'O alvo sofre 35% mais dano de todos.', 18, 'enemy', 18, { motion: 'shoot', windup: 0.2, recovery: 0.2 }, help('marked', 'target', 20)),
  ability('marksman', 'net', 'Tiro de rede', 'Prende no lugar o alvo e quem estiver colado nele.', 16, 'enemy', 16, { motion: 'shoot', windup: 0.3 }, { do: 'projectile', time: 0, projectile: { speed: 30, radius: 0.25, life: 1, look: 'web', hit: hit({ kind: 'ranged', damage: 0.5, guard: 10, blockable: false, parryable: false, effects: [{ effect: 'netted' }] }), zone: { radius: 2, duration: 0.2, look: 'web', hit: magic({ damage: 0, guard: 0, stun: 'none', push: 0, stop: 0, effects: [{ effect: 'netted' }] }) } } }),
  ability('marksman', 'blast', 'Tiro explosivo', 'Explode onde acerta e derruba quem está perto.', 17, 'enemy', 18, { motion: 'shoot', windup: 0.45 }, { do: 'projectile', time: 0, projectile: { speed: 30, radius: 0.2, life: 1.2, look: 'ember', hit: hit({ kind: 'ranged', damage: 0.8, guard: 15, parryable: false }), zone: { radius: 3, duration: 0.12, look: 'explosion', hit: magic({ damage: 2.2, guard: 30, stun: 'knockdown', push: 5 }) } } }),
  // ---- healer
  ability('healer', 'mend', 'Cura', 'Cura 35% da vida de todo o grupo.', 22, 'self', 15, { motion: 'castHeavy', windup: 0.5 }, { do: 'mend', time: 0, range: 15, health: 0.35 }),
  ability('healer', 'recall', 'Chamado à vida', 'Levanta de longe todos os aliados caídos. Sem ninguém no chão, cura metade da vida de quem mais precisa.', 45, 'self', 22, { motion: 'castHeavy', windup: 0.7 }, { do: 'mend', time: 0, range: 22, health: 0.5, revive: 0.5, weakest: true }),
  ability('healer', 'ward', 'Escudo de luz', 'Cada um do grupo ganha um escudo que absorve 45 pontos de dano.', 24, 'self', 14, { motion: 'castHeavy', windup: 0.35 }, help('warded', 'allies', 14)),
  ability('healer', 'purify', 'Purificar', 'Tira venenos e outros males do grupo, devolve fôlego e mana e regenera aos poucos.', 20, 'self', 14, { motion: 'cast', windup: 0.3 }, { do: 'mend', time: 0, range: 14, cleanse: true, stamina: 0.6, mana: 0.35 }, help('regrowth', 'allies', 14)),
  ability('healer', 'aura', 'Aura de cura', 'Quem fica perto recupera vida a cada segundo, por oito segundos.', 26, 'self', 5, { motion: 'castHeavy', windup: 0.4 }, help('healing_aura', 'self')),
  // ---- mage
  ability('mage', 'meteor', 'Meteoro', 'Um meteoro cai sobre o alvo depois de um instante.', 18, 'enemy', 16, { motion: 'castHeavy', windup: 0.5 }, { do: 'zone', time: 0, place: 'target', zone: { radius: 3.4, delay: 0.8, duration: 0.15, height: 4, look: 'lava', hit: magic({ damage: 3.6, guard: 45, stun: 'knockdown', push: 5, effects: [{ effect: 'burn' }] }) } },
    { do: 'projectile', time: 0.1, sky: true, scatter: 0, projectile: { speed: 13, radius: 0.5, life: 1.5, look: 'lava', hit: magic({ damage: 0.2, guard: 2, stun: 'none', push: 0 }) } }),
  ability('mage', 'frost', 'Nova de gelo', 'Congela o chão em volta: os inimigos ficam presos e depois lentos.', 16, 'near 3.2', 5, { motion: 'castHeavy', windup: 0.3 }, { do: 'zone', time: 0, zone: { radius: 5, duration: 0.3, look: 'frost', hit: magic({ damage: 1.2, guard: 15, stun: 'flinch', push: 0.5, effects: [{ effect: 'netted', seconds: 1.6 }, { effect: 'chill', seconds: 5 }] }) } }),
  ability('mage', 'chain', 'Corrente elétrica', 'Um raio salta do alvo para até quatro inimigos próximos.', 14, 'enemy', 15, { motion: 'cast', windup: 0.35 }, { do: 'chain', time: 0, jumps: 5, range: 7, keep: 0.85, look: 'lightning', hit: magic({ damage: 2, guard: 18, stun: 'stagger', push: 0 }) }),
  ability('mage', 'vortex', 'Vórtice', 'Puxa os inimigos para junto do alvo e estoura.', 20, 'enemy', 15, { motion: 'castHeavy', windup: 0.4, active: 0.8 }, { do: 'gather', time: 0, radius: 6.5, seconds: 0.6 }, { do: 'zone', time: 0, place: 'target', zone: { radius: 2.6, delay: 0.7, duration: 0.15, height: 3, look: 'arcaneBurst', hit: magic({ damage: 1.8, guard: 30, push: 1 }) } }),
  ability('mage', 'haste', 'Acelerar', 'O grupo se move, ataca e conjura mais rápido.', 26, 'self', 14, { motion: 'cast', windup: 0.35 }, help('hastened', 'allies', 14)),
];
for (const a of ABILITIES) abilities.replace(a);
/** The five of a role. */
export const abilitiesOf = (role: string): AbilityDefinition[] => abilities.list().filter((a) => a.role === role);
