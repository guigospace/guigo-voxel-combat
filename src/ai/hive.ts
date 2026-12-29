import type { Combatant } from '../core/combatant.js';
import type { Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import { BRAIN_RULES } from './rules.js';

export type TokenKind = 'melee' | 'ranged';
export interface Noise { position: Vec3; radius: number; by: Combatant; time: number }
interface Token { holder: Combatant; target: Combatant; kind: TokenKind; until: number }

/** What the brains of one world share: what was heard and whose turn it is to attack. */
export class Hive {
  noises: Noise[] = [];
  private tokens: Token[] = [];
  constructor(private readonly world: CombatWorld) {
    world.events.on('noise', (e) => { this.noises = this.noises.filter((n) => world.time - n.time < 0.1); this.noises.push({ ...e, position: { ...e.position }, time: world.time }); });
  }
  /** Asks for a turn, or renews the one it has. */
  acquire(holder: Combatant, target: Combatant, kind: TokenKind): boolean {
    this.tokens = this.tokens.filter((t) => t.until > this.world.time && t.holder.alive && t.target.alive);
    const own = this.tokens.find((t) => t.holder === holder);
    if (own && own.target === target && own.kind === kind) { own.until = this.world.time + 0.25; return true; }
    if (this.count(target, kind) >= (kind === 'melee' ? BRAIN_RULES.meleeTokens : BRAIN_RULES.rangedTokens)) return false;
    this.release(holder); this.tokens.push({ holder, target, kind, until: this.world.time + 0.25 });
    return true;
  }
  private readonly next = new Map<number, number>();
  /** True when nobody else has just started an attack on it. Taking the turn starts the next gap. */
  turn(target: Combatant): boolean {
    if ((this.next.get(target.id) ?? 0) > this.world.time) return false;
    this.next.set(target.id, this.world.time + BRAIN_RULES.attackGap); return true;
  }
  /** How many are fighting the same target as this one, itself included. */
  crowd(self: Combatant, target: Combatant): number { return this.world.combatants.filter((c) => c.alive && c.brain && c.team === self.team && (c === self || c.lock === target)).length; }
  release(holder: Combatant): void { this.tokens = this.tokens.filter((t) => t.holder !== holder); }
  count(target: Combatant, kind: TokenKind): number { return this.tokens.filter((t) => t.target === target && t.kind === kind && t.until > this.world.time).length; }
}
const hives = new WeakMap<CombatWorld, Hive>();
export function hiveOf(world: CombatWorld): Hive { let h = hives.get(world); if (!h) hives.set(world, h = new Hive(world)); return h; }
