import type { Combatant } from '../core/combatant.js';
import type { CoverSpot } from '../core/cover.js';
import { flatDistance, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import { BRAIN_RULES } from './rules.js';

export type TokenKind = 'melee' | 'ranged' | 'gun';
export interface Noise { position: Vec3; radius: number; by: Combatant; time: number }
interface Token { holder: Combatant; target: Combatant; kind: TokenKind; until: number }

/** What the brains of one world share: what was heard and whose turn it is to attack. */
export class Hive {
  noises: Noise[] = [];
  private tokens: Token[] = [];
  constructor(private readonly world: CombatWorld) {
    world.events.on('noise', (e) => { this.noises = this.noises.filter((n) => world.time - n.time < 0.1); this.noises.push({ ...e, position: { ...e.position }, time: world.time }); if (e.radius >= 12) this.contacts.set(e.by.id, { position: { ...e.position }, time: world.time }); });
  }
  /** Asks for a turn, or renews the one it has. */
  acquire(holder: Combatant, target: Combatant, kind: TokenKind): boolean {
    this.tokens = this.tokens.filter((t) => t.until > this.world.time && t.holder.alive && t.target.alive);
    const own = this.tokens.find((t) => t.holder === holder);
    if (own && own.target === target && own.kind === kind) { own.until = this.world.time + 0.25; return true; }
    if (this.count(target, kind) >= (holder.party ? BRAIN_RULES.partyTokens : kind === 'melee' ? BRAIN_RULES.meleeTokens : kind === 'gun' ? BRAIN_RULES.gunTokens : BRAIN_RULES.rangedTokens)) return false;
    this.release(holder); this.tokens.push({ holder, target, kind, until: this.world.time + 0.25 });
    return true;
  }
  private readonly next = new Map<number, number>();
  /** True when nobody else has just started an attack on it. Taking the turn starts the next gap. */
  turn(target: Combatant, by?: Combatant): boolean {
    if ((this.next.get(target.id) ?? 0) > this.world.time) return false;
    this.next.set(target.id, this.world.time + (by?.party ? BRAIN_RULES.partyGap : BRAIN_RULES.attackGap)); return true;
  }
  /** How many are fighting the same target as this one, itself included. */
  crowd(self: Combatant, target: Combatant): number { return this.world.combatants.filter((c) => c.alive && c.brain && c.team === self.team && (c === self || c.lock === target)).length; }
  // ---- gunners: who knows where the target is, which covers are taken and who is changing place ----
  private readonly contacts = new Map<number, { position: Vec3; time: number }>();
  /** Someone sees the target: all who shoot at it know where it is. */
  spot(target: Combatant): void { this.contacts.set(target.id, { position: { ...target.position }, time: this.world.time }); }
  /** Where it was last seen or heard shooting, and how long ago. */
  contact(target: Combatant): { position: Vec3; age: number } | null { const c = this.contacts.get(target.id); return c ? { position: c.position, age: this.world.time - c.time } : null; }
  private readonly claims = new Map<Combatant, CoverSpot>();
  claim(self: Combatant, spot: CoverSpot | null): void { if (spot) this.claims.set(self, spot); else this.claims.delete(self); }
  /** Where the others of its team are, or are going to. */
  places(self: Combatant): Vec3[] { for (const c of this.claims.keys()) if (!c.alive) this.claims.delete(c); return this.world.combatants.filter((c) => c !== self && c.alive && c.team === self.team && c.gun).map((c) => this.claims.get(c)?.position ?? c.position); }
  taken(self: Combatant, spot: CoverSpot, room = 2.4): boolean { return this.places(self).some((p) => flatDistance(p, spot.position) < room); }
  private readonly movers = new Map<string, { who: Combatant; until: number }>();
  /** In each team, one changes place while the others keep shooting. */
  moving(self: Combatant, seconds = 0.5): boolean { const m = this.movers.get(self.team); if (m && m.who !== self && m.who.alive && m.until > this.world.time) return false; this.movers.set(self.team, { who: self, until: this.world.time + seconds }); return true; }
  release(holder: Combatant): void { this.tokens = this.tokens.filter((t) => t.holder !== holder); }
  count(target: Combatant, kind: TokenKind): number { return this.tokens.filter((t) => t.target === target && t.kind === kind && t.until > this.world.time).length; }
}
const hives = new WeakMap<CombatWorld, Hive>();
export function hiveOf(world: CombatWorld): Hive { let h = hives.get(world); if (!h) hives.set(world, h = new Hive(world)); return h; }
