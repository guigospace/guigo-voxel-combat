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
  /** Who the wheel offers it to: groups that fight mostly with firearms, or the others. Both by default. */
  for?: 'guns' | 'blades';
  /** With firearms. Half of the group pins the foes while the other half advances, and then they change. */
  bound?: boolean;
  /** Two halves, one at each side of the foe. */
  pincer?: boolean;
  /** Each one watches a direction of its own. */
  sectors?: boolean;
  /** Goes back to a safer place, behind smoke. */
  fallback?: boolean;
  /** A grenade on the target, and everyone ready for when it comes out. */
  flush?: boolean;
  /** Each one aims at a foe and waits: the first shot of the leader is the sign. */
  sync?: boolean;
  /** Shoots without stopping, so that the foe stays where it is. */
  pin?: boolean;
  /** Does not fight. */
  quiet?: boolean;
  /** Metres from the leader where they take cover, instead of the ones of the posture. */
  roam?: number;
  /** Seconds it lasts. */
  lasts?: number;
  /** Seconds until it can be used again, after it ends. */
  cooldown?: number;
  /** With `around`, metres: goes back when further than `leash`, and only fights who comes within `range`. */
  leash?: number; range?: number;
}
export const tactics = new Registry<TacticDefinition>('tactic');
/** The one in use: whom it is about, or where. */
export interface ActiveTactic { definition: TacticDefinition; target: Combatant | null; place: (Vec3 & { yaw: number }) | null; /** World time when it began. */ since: number;
  /** Which side to go round by, instead of taking turns. */ side?: -1 | 1; /** Someone to look after. */ ward?: Combatant; /** Exactly in that place, not around it. */ exact?: boolean }

/** They go in the wheel in this order, from the top and clockwise. */
export const TACTICS: readonly TacticDefinition[] = [
  { id: 'focus', name: 'Focar', icon: '◎', description: 'Todos no seu alvo, até ele cair', focus: true },
  { id: 'spread', name: 'Dividir', icon: '⑃', description: 'Cada um pega um inimigo', spread: true, for: 'blades' },
  { id: 'regroup', name: 'Reagrupar', icon: '⇲', description: 'Todos voltam para perto de você', around: 'leader', leash: 4.5, range: 5 },
  { id: 'hold', name: 'Segurar posição', icon: '⚑', description: 'O grupo defende este lugar', around: 'place', leash: 5.5, range: 7, for: 'blades' },
  { id: 'flank', name: 'Flanquear', icon: '⤨', description: 'Atacam pelas costas, com 30% mais dano', flank: true, for: 'blades' },
  { id: 'cover_fire', name: 'Fogo de cobertura', icon: '⁂', description: 'Tiros atrasam inimigos', suppress: true, for: 'blades' },
  { id: 'ambush', name: 'Emboscada', icon: '◌', description: 'O grupo se esconde aqui: atraia os inimigos', around: 'place', leash: 5.5, range: 4, ambush: true, cooldown: 25, for: 'blades' },
];
/** Of a group with firearms. The wheel shows them after the ones that serve both. */
export const GUN_TACTICS: readonly TacticDefinition[] = [
  { id: 'fire_move', name: 'Fogo e movimento', icon: '⇄', description: 'Metade atira, metade avança', bound: true, roam: 24, for: 'guns' },
  { id: 'pincer', name: 'Pinça', icon: '⟩⟨', description: 'Dois grupos, um de cada lado', pincer: true, roam: 24, for: 'guns' },
  { id: 'hold_line', name: 'Segurar linha', icon: '⚑', description: 'Cada um cobre uma direção daqui', around: 'place', leash: 8, range: 26, sectors: true, for: 'guns' },
  { id: 'fall_back', name: 'Recuar com fumaça', icon: '☁', description: 'Fumaça, e todos recuam', around: 'place', leash: 7, range: 26, fallback: true, cooldown: 20, lasts: 15, for: 'guns' },
  { id: 'flush', name: 'Desentocar', icon: '✹', description: 'Granada no alvo, todos prontos', focus: true, flush: true, cooldown: 15, lasts: 12, for: 'guns' },
  { id: 'sync', name: 'Disparo sincronizado', icon: '◈', description: 'Cada um mira em um: atirem com você', spread: true, sync: true, cooldown: 12, lasts: 20, for: 'guns' },
];
for (const t of [...TACTICS, ...GUN_TACTICS]) tactics.replace(t);
/** The ones that serve a group. */
export const tacticsFor = (guns: boolean): TacticDefinition[] => tactics.list().filter((t) => !t.for || (t.for === 'guns') === guns);
