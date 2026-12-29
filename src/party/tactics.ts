import type { Combatant } from '../core/combatant.js';
import { Registry } from '../core/registry.js';
import type { Vec3 } from '../core/types.js';

/** What the whole group does together, above the posture of each one. */
export interface TacticDefinition {
  id: string; name: string; description: string; icon: string;
  /** Everyone attacks the same one until it falls. */
  focus?: boolean;
  /** Each one takes an enemy that nobody else has, while there are enough. */
  spread?: boolean;
  /** Where the group stays: around the leader, or around where the leader was when asking. */
  around?: 'leader' | 'place';
  /** Whoever a foe is not looking at goes around it; blows from behind hurt more. */
  flank?: boolean;
  /** Those who shoot do it more often and slow down whom they hit; the others only fight who is after the group. */
  suppress?: boolean;
  /** With `around: 'place'`: the group hides there, and attacks by surprise when a foe comes within `range`. */
  ambush?: boolean;
  /** Seconds until it can be used again, after it ends. */
  cooldown?: number;
  /** With `around`, metres: goes back when further than `leash`, and only fights who comes within `range`. */
  leash?: number; range?: number;
}
export const tactics = new Registry<TacticDefinition>('tactic');
/** The one in use: whom it is about, or where. */
export interface ActiveTactic { definition: TacticDefinition; target: Combatant | null; place: (Vec3 & { yaw: number }) | null; /** World time when it began. */ since: number }

/** They go in the wheel in this order, from the top and clockwise. */
export const TACTICS: readonly TacticDefinition[] = [
  { id: 'focus', name: 'Focar', icon: '◎', description: 'Todos no seu alvo, até ele cair', focus: true },
  { id: 'spread', name: 'Dividir', icon: '⑃', description: 'Cada um pega um inimigo', spread: true },
  { id: 'regroup', name: 'Reagrupar', icon: '⇲', description: 'Todos voltam para perto de você', around: 'leader', leash: 4.5, range: 5 },
  { id: 'hold', name: 'Segurar posição', icon: '⚑', description: 'O grupo defende este lugar', around: 'place', leash: 5.5, range: 7 },
  { id: 'flank', name: 'Flanquear', icon: '⤨', description: 'Atacam pelas costas, com 30% mais dano', flank: true },
  { id: 'cover_fire', name: 'Fogo de cobertura', icon: '⁂', description: 'Tiros atrasam inimigos', suppress: true },
  { id: 'ambush', name: 'Emboscada', icon: '◌', description: 'O grupo se esconde aqui: atraia os inimigos', around: 'place', leash: 5.5, range: 4, ambush: true, cooldown: 25 },
];
for (const t of TACTICS) tactics.replace(t);
