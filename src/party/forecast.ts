/**
 * What an order would do, before giving it: where each one would stand, whom it would go for and what would fall where.
 * It asks the same questions the companions ask themselves, and `Party.command` and `Party.assign` make them go where it says.
 *
 *   foreseeTactic(party, 'pincer');                       // the formation
 *   foreseeOrder(party, 'move', { who: [healer], at });
 */
import { SMOKE, grenades } from '../core/grenade.js';
import type { Combatant } from '../core/combatant.js';
import { flatDistance, yawTo, type Vec3 } from '../core/types.js';
import { hiveOf } from '../ai/hive.js';
import { assignment, orders, type Post } from './orders.js';
import type { AssignOptions, Party } from './party.js';
import type { ActiveTactic } from './tactics.js';

/** What someone will be doing there. */
export type Doing = 'go' | 'shoot' | 'pin' | 'advance' | 'attack' | 'flank' | 'watch' | 'hide' | 'near' | 'throw' | 'smoke' | 'help' | 'ability' | 'stay';
export interface Foreseen {
  who: Combatant; at: Post; /** Where it looks to, radians. */ look: number; target: Combatant | null; does: Doing;
  /** False when the place depends on what the foes do meanwhile. */
  sure: boolean;
}
export interface ForeseenArea { at: Vec3; radius: number; kind: 'grenade' | 'smoke' | 'stay' | 'trap'; by: Combatant | null }
export interface Forecast { moves: Foreseen[]; areas: ForeseenArea[]; /** Asking for it again only ends it. */ ends: boolean }

const here = (c: Combatant): Post => ({ ...c.position, yaw: c.yaw, cover: null });
/** Where those of the group with firearms who are not in the plan are, or are going to. */
const fellows = (party: Party, plan: readonly Combatant[]): Vec3[] => party.all.filter((c) => c.alive && c.gun && !plan.includes(c)).map((c) => (c === party.leader ? c.position : party.brainOf(c).hideout ?? c.position));

/** @internal One after the other: each one counts on where those before it will be. */
export function imagineAll(party: Party, plan: readonly (readonly [Combatant, ActiveTactic])[]): Foreseen[] {
  const who = plan.map(([c]) => c), places = fellows(party, who), aims = new Map<Combatant, Combatant | null>(who.map((c) => [c, null])), out: Foreseen[] = [];
  for (const [c, t] of plan) { const f = party.brainOf(c).imagine(party.world, c, t, places, aims, out); aims.set(c, f.target); if (c.gun) places.push(f.at); out.push(f); }
  return out;
}
/** Null when there is nobody to do it to. */
export function foreseeTactic(party: Party, id: string, how: { target?: Combatant | null; at?: Vec3 | null } = {}): Forecast | null {
  const t = party.picture(id, how); if (!t) return null; const { definition: d } = t, areas: ForeseenArea[] = [];
  if (party.tactic?.definition === d && party.tactic.target === t.target && !how.at) return { moves: [], areas, ends: true };
  const moves = imagineAll(party, party.companions.filter((c) => c.alive).map((c) => [c, t] as const)), centre = t.place ?? party.leader.position;
  if (d.around) areas.push({ at: { ...centre }, radius: d.ambush ? d.range ?? 4.5 : d.leash ?? 5, kind: d.ambush ? 'trap' : 'stay', by: null });
  if (d.fallback) { const s = party.screen(); if (s) areas.push({ at: s.at, radius: SMOKE.radius, kind: 'smoke', by: s.who }); }
  if (d.flush && t.target) { const by = party.bomber(t.target); if (by) areas.push({ at: { ...t.target.position }, radius: (by.grenade ?? grenades.get('frag')).radius, kind: 'grenade', by }); }
  return { moves, areas, ends: false };
}
/** Null when nobody can. */
export function foreseeOrder(party: Party, id: string, how: AssignOptions = {}): Forecast | null {
  const p = party.plan(id, how), d = orders.get(id), target = how.target ?? null, areas: ForeseenArea[] = [], moves: Foreseen[] = []; if (!p.who.length) return null;
  const add = (who: Combatant, at: Post, does: Doing, aim: Combatant | null = null, /** A mount does not stop on a coin. */ sure = !who.mount): void => { moves.push({ who, at, look: aim && flatDistance(aim.position, at) > 0.3 ? yawTo(at, aim.position) : at.yaw, target: aim, does, sure }); };
  /** As near as this, in a straight line. */
  const within = (c: Combatant, to: Vec3, reach: number): Post => { const away = flatDistance(c.position, to), k = away > reach ? (away - reach) / away : 0, x = c.position.x + (to.x - c.position.x) * k, z = c.position.z + (to.z - c.position.z) * k; return { x, y: c.position.y + (to.y - c.position.y) * k, z, yaw: away > 0.3 ? yawTo(c.position, to) : c.yaw, cover: null }; };
  if (d.needs === 'foe' || id === 'guard') return { moves: imagineAll(party, p.who.map((o) => [o.c, d.tactic!(o.c, assignment(d, { target, side: o.side }))] as const)).map((m) => (id === 'guard' && !m.target ? { ...m, does: 'near' as const } : m)), areas, ends: false };
  for (const { c, post } of p.who) {
    if (id === 'grenade' || id === 'smoke') { const at = how.at!; add(c, within(c, at, 18.5), id === 'smoke' ? 'smoke' : 'throw'); areas.push({ at: { ...at }, radius: id === 'smoke' ? SMOKE.radius : (c.grenade ?? grenades.get('frag')).radius, kind: id, by: c }); }
    else if (id === 'heal' || id === 'lift') add(c, target === c ? here(c) : within(c, target!.position, 1.3), 'help');
    else if (id === 'ability') { const a = c.ability!, foe = a.aim === 'enemy' || a.near !== undefined ? target : null; add(c, foe ? within(c, foe.position, (a.aim === 'enemy' ? a.range * 0.85 : a.near ?? 3) + foe.radius) : here(c), 'ability', foe, !foe); }
    else if (post) add(c, post, id === 'cover' ? 'hide' : id === 'advance' ? 'advance' : 'go');
    else return null;
  }
  return { moves, areas, ends: false };
}
/** Where the group knows this one to be. */
export const knownPlace = (party: Party, o: Combatant): Vec3 => hiveOf(party.world).contact(o)?.position ?? o.position;
