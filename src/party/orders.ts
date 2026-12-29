/**
 * What the player tells one companion, or a few, to do: go there, stay, attack that one. Worth more than the tactic of the group and than the rules.
 *
 *   party.assign('move', { who: [healer], at });                    // and stays there
 *   party.assign('attack', { target: boss, queue: true });          // everyone, after what they are doing
 *   party.assign('grenade', { at, signal: true }); party.go();      // waits for the sign
 *   party.recall();                                                 // each one decides again
 */
import { coverMapOf } from '../ai/cover-map.js';
import { ABILITY } from '../core/ability.js';
import { startBandage, wounded } from '../core/aid.js';
import type { Combatant } from '../core/combatant.js';
import type { CoverSpot } from '../core/cover.js';
import { Registry } from '../core/registry.js';
import { angleDelta, flatDistance, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import type { CompanionBrain } from './companion.js';
import { hideaway, threatsAt } from './gunfight.js';
import type { Party } from './party.js';
import type { ActiveTactic, TacticDefinition } from './tactics.js';

/** free: fights whoever it wants. return: only after being attacked. hold: does not attack unless told whom. */
export type Fire = 'free' | 'return' | 'hold';
export const FIRES: readonly Fire[] = ['free', 'return', 'hold'];
/** A place to stay in. */
export interface Post extends Vec3 { yaw: number; cover: CoverSpot | null }
export type OrderNeed = 'place' | 'foe' | 'friend' | 'fallen' | 'none';
/** busy: it takes care of the body. fight: the companion fights as it knows, in the way the order asks for. */
export type OrderStep = 'busy' | 'fight' | 'done' | 'failed';
export type OrderRefusal = 'nobody' | 'target' | 'place' | 'cooldown' | 'grenade' | 'smoke' | 'bandage' | 'healthy' | 'weapon' | 'cover' | 'ability';
export interface OrderContext { world: CombatWorld; self: Combatant; brain: CompanionBrain; party: Party; order: Assignment }
export interface OrderDefinition {
  id: string; name: string; icon: string; description: string; needs: OrderNeed;
  /** Done from where it stands: does not end the order before it, nor takes it from its place for good. */
  quick?: boolean;
  /** Told to many, only the best placed one goes. */
  one?: boolean;
  /** How it fights meanwhile. */
  tactic?: (c: Combatant, order: Assignment) => ActiveTactic;
  /** Why this companion cannot, or null. */
  refuses?(c: Combatant, world: CombatWorld, target: Combatant | null): OrderRefusal | null;
  /** Called at every step while it is the current one. */
  run(context: OrderContext): OrderStep;
}
export interface Assignment {
  readonly definition: OrderDefinition; readonly at: Post | null; readonly target: Combatant | null;
  /** Waits for `party.go()`. */
  signal: boolean;
  /** Which way it goes round: -1 or 1. */
  side: -1 | 1;
  /** World time when it began; null while it waits for its turn. */
  since: number | null; tactic: ActiveTactic | null;
  /** Notes of the order while it runs. */
  readonly notes: { from: Vec3 | null; check: number; stalls: number; until: number; rest: number; count: number; begun: boolean; walking: boolean };
}
/** Tunable numbers. Metres and seconds. */
export const ORDER_RULES = {
  /** Companions in the open stand this far from each other. */
  apart: 1.7, /** On horseback. */ apartRiding: 3,
  /** A cover this near to the chosen place is used. */
  cover: 1.7,
  /** Looking for something to hide behind. */
  shelter: 12,
  /** Gives up walking after this many checks without advancing. */
  stalls: 4,
  /** Attacked: how long it answers when told to only answer. */
  answer: 5,
  /** Waits this long for an ability that is not ready. */
  patience: 20,
  /** Advancing: stops for foes nearer than this, with blades and with firearms; and seconds it stops and walks with firearms. */
  near: 6, sight: 18, halt: 5, stride: 2.5,
};
export const orders = new Registry<OrderDefinition>('order');

const way = (id: string, more: Partial<TacticDefinition>): TacticDefinition => ({ id, name: '', icon: '', description: '', ...more });
/** How the place is defended: with a firearm, a bow or magic, and a blade. */
const POSTS = { gun: way('post', { around: 'place', leash: 3.2, range: 28 }), bow: way('post', { around: 'place', leash: 3, range: 17 }), blade: way('post', { around: 'place', leash: 5.5, range: 7 }) };
const WARDS = { gun: way('ward', { around: 'place', leash: 6, range: 24 }), bow: way('ward', { around: 'place', leash: 5, range: 15 }), blade: way('ward', { around: 'place', leash: 5.5, range: 9 }) };
const FOCUS = way('order', { focus: true, roam: 40 }), PIN = way('order', { focus: true, roam: 40, suppress: true, pin: true }), FLANK = way('order', { focus: true, roam: 40, flank: true, pincer: true });
export const armsOf = (c: Combatant): keyof typeof POSTS => (c.gun ? 'gun' : c.weapon?.ranged ? 'bow' : 'blade');
const on = (definition: TacticDefinition) => (_c: Combatant, o: Assignment): ActiveTactic => ({ definition, target: o.target, place: null, since: 0, side: o.side });

/** Walks there. `failed` when it cannot get any nearer. */
function walk({ world, self, brain, order }: OrderContext, to: Vec3, stop: number): 'busy' | 'done' | 'failed' {
  const n = order.notes; if (brain.march(world, self, to, stop)) return 'done';
  if (world.time >= n.check) { if (n.from && flatDistance(n.from, self.position) < 0.3 && self.state === 'free' && !self.freeze) n.stalls++; else n.stalls = 0; n.from = { ...self.position }; n.check = world.time + 0.7; }
  if (n.stalls < ORDER_RULES.stalls) return 'busy'; n.stalls = 0; return flatDistance(self.position, to) < stop + 1.2 ? 'done' : 'failed';
}
const settleAt = (c: OrderContext): OrderStep => {
  const at = c.order.at!, r = walk(c, at, at.cover ? 0.35 : 0.5); if (r === 'busy') return r;
  // where it got to, if there is no way
  if (r === 'failed') c.party.shout(c.self, 'no_way', true); c.brain.orders.stay(r === 'done' ? at : { ...c.self.position, yaw: at.yaw, cover: null }); return r;
};
const fighting = ({ order }: OrderContext): OrderStep => (order.target?.alive ? 'fight' : 'done');
const throwing = (smoke: boolean) => (c: OrderContext): OrderStep => {
  const { world, self, brain, order } = c, n = order.notes, left = smoke ? self.smokes : self.grenades, at = order.at!, d = flatDistance(self.position, at);
  if (!n.begun) { n.begun = true; n.count = left; } if (left < n.count) return 'done'; if (left <= 0 || d < 3.5 || world.time - order.since! > 14) return 'failed';
  if (d > 18.5) return walk(c, at, 17.5) === 'failed' ? 'failed' : 'busy'; brain.tossed = 0; brain.toss(world, self, at, smoke); return 'busy';
};
const ORDERS: readonly OrderDefinition[] = [
  { id: 'move', name: 'Mover', icon: '➤', description: 'Vai até lá sem parar para lutar, e espera', needs: 'place', tactic: () => ({ definition: way('order', { quiet: true }), target: null, place: null, since: 0 }), run: settleAt },
  { id: 'advance', name: 'Avançar lutando', icon: '⚔', description: 'Vai até lá, e luta com quem encontrar', needs: 'place',
    tactic: (c) => ({ definition: way('order', { around: 'place', leash: 6, range: c.gun ? 24 : 9 }), target: null, place: { ...c.position, yaw: c.yaw }, since: 0, exact: true }),
    run: (c) => {
      const { world, self, order } = c, n = order.notes, reach = armsOf(self) === 'blade' ? ORDER_RULES.near : ORDER_RULES.sight, foe = world.time >= n.rest && world.enemiesOf(self).some((o) => o.stat('visibility') > 0 && flatDistance(o.position, self.position) < reach && (o.lock !== null || o.notices(self)) && world.arena.clear(self.center, o.center));
      if (foe && n.walking) { n.walking = false; n.until = world.time + (reach > 10 ? ORDER_RULES.halt : 60); order.tactic!.place = { ...self.position, yaw: self.yaw }; }
      if (!n.walking && (!foe || world.time > n.until)) { n.walking = true; if (foe) n.rest = world.time + ORDER_RULES.stride; }
      return n.walking ? settleAt(c) : 'fight';
    } },
  { id: 'cover', name: 'Proteger-se', icon: '▟', description: 'Vai para o abrigo mais próximo, e espera', needs: 'none', tactic: () => ({ definition: way('order', { quiet: true }), target: null, place: null, since: 0 }), run: settleAt },
  { id: 'attack', name: 'Atacar', icon: '◎', description: 'Só esse inimigo, até ele cair', needs: 'foe', tactic: on(FOCUS), run: fighting },
  { id: 'flank', name: 'Flanquear', icon: '⤨', description: 'Dá a volta e ataca pelo lado ou pelas costas', needs: 'foe', tactic: on(FLANK), run: fighting },
  { id: 'pin', name: 'Prender', icon: '⁂', description: 'Atira sem parar, para ele não sair do lugar', needs: 'foe', refuses: (c) => (armsOf(c) === 'blade' ? 'weapon' : null), tactic: on(PIN), run: fighting },
  { id: 'guard', name: 'Proteger', icon: '⛨', description: 'Fica com essa pessoa e ataca quem for atrás dela', needs: 'friend',
    tactic: (c, o) => ({ definition: WARDS[armsOf(c)], target: null, place: { ...o.target!.position, yaw: o.target!.yaw }, since: 0, ward: o.target! }),
    run: ({ world, order }) => { const t = order.target!; Object.assign(order.tactic!.place!, t.position, { yaw: t.yaw }); return world.combatants.includes(t) ? 'fight' : 'done'; } },
  { id: 'ability', name: 'Habilidade', icon: '✦', description: 'Usa a habilidade ativa', needs: 'none', quick: true,
    refuses: (c, _w, target) => { const a = c.ability; return !a ? 'ability' : c.cooldowns.has(ABILITY) ? 'cooldown' : (a.aim === 'enemy' || a.near !== undefined) && !target ? 'target' : null; },
    run: ({ world, self, brain, order }) => {
      const n = order.notes, a = self.ability; if (n.begun) return brain.order ? 'busy' : 'done'; if (!a || (order.target && !order.target.alive)) return 'failed';
      if (self.cooldowns.has(ABILITY)) return world.time - order.since! > ORDER_RULES.patience ? 'failed' : 'fight'; n.begun = true; brain.order = { ability: a, target: a.aim === 'enemy' || a.near !== undefined ? order.target : null, until: world.time + 14 }; return 'busy';
    } },
  { id: 'grenade', name: 'Granada', icon: '✹', description: 'Joga uma granada ali', needs: 'place', quick: true, one: true, refuses: (c) => (c.grenades > 0 && c.grenade ? null : 'grenade'), run: throwing(false) },
  { id: 'smoke', name: 'Fumaça', icon: '☁', description: 'Fecha a visão ali com fumaça', needs: 'place', quick: true, one: true, refuses: (c) => (c.smokes > 0 ? null : 'smoke'), run: throwing(true) },
  { id: 'lift', name: 'Levantar', icon: '✚', description: 'Vai levantar quem caiu', needs: 'fallen', quick: true, one: true, run: ({ world, self, brain, order }) => (!order.target!.fallen ? 'done' : (brain.fetch(world, self, order.target!), 'busy')) },
  { id: 'heal', name: 'Curativo', icon: '✚', description: 'Faz um curativo nessa pessoa', needs: 'friend', quick: true, one: true, refuses: (c, _w, target) => (c.bandages <= 0 ? 'bandage' : target && !wounded(target) ? 'healthy' : null),
    run: (c) => {
      const { world, self, order } = c, t = order.target!, n = order.notes; if (self.tending) { n.begun = true; n.count = self.bandages; return 'busy'; } if (n.begun && self.bandages < n.count) return 'done';
      if (!t.alive || !wounded(t) || self.bandages <= 0 || world.time - order.since! > 25) return 'failed'; if (t !== self) { const r = walk(c, t.position, 1.4); if (r !== 'done') return r; }
      if (self.state === 'free' && Math.hypot(self.velocity.x, self.velocity.z) < 0.5) startBandage(world, self, t); return 'busy';
    } },
  { id: 'swap', name: 'Trocar de arma', icon: '⇄', description: 'Passa a lutar com a outra arma', needs: 'none', quick: true, refuses: (c) => (c.loadout.length > 1 ? null : 'weapon'), run: ({ world, self, brain, order }) => (brain.swap(world, self, true) ? 'done' : world.time - order.since! > 5 ? 'failed' : 'busy') },
];
for (const o of ORDERS) orders.replace(o);

/** The orders of one companion: the one it is doing, the ones after it, the place it stays in, and when it may attack. */
export class OrderBook {
  readonly queue: Assignment[] = []; post: Post | null = null; fire: Fire = 'free';
  /** On horseback, or on foot. Null: like the leader. */
  saddle: boolean | null = null;
  private posted: ActiveTactic | null = null;
  constructor(private readonly brain: CompanionBrain, private readonly party: Party) {}
  /** What it is doing now. Null when it has nothing to do, or waits for the sign. */
  get current(): Assignment | null { const o = this.queue[0]; return o && !o.signal ? o : null; }
  get waiting(): boolean { return this.queue.some((o) => o.signal); }
  /** Has something from the player to obey. */
  get any(): boolean { return this.queue.length > 0 || this.post !== null || this.fire !== 'free' || this.saddle !== null; }
  /** How it fights because of its orders; null leaves it to the tactic of the group. */
  get tactic(): ActiveTactic | null { return this.current?.tactic ?? this.posted; }
  /** Keeps a place until told otherwise. */
  stay(at: Post): void { this.post = at; this.posted = { definition: POSTS[armsOf(this.brain.body ?? this.party.leader)], target: null, place: at, since: 0, exact: true }; }
  give(o: Assignment, after: boolean): void {
    if (after) this.queue.push(o); else if (o.definition.quick) this.queue.unshift(o); else { this.queue.length = 0; this.queue.push(o); } this.brain.regard();
  }
  clear(): void { this.queue.length = 0; this.post = this.posted = null; this.fire = 'free'; this.saddle = null; this.brain.regard(); }
  /** The first one that waited for the sign may begin. */
  release(): boolean { const o = this.queue.find((q) => q.signal); if (!o) return false; o.signal = false; this.brain.regard(); return true; }
  /** @internal True while it takes care of the body. */
  step(world: CombatWorld, self: Combatant): boolean {
    // another weapon defends its place in another way
    if (this.posted) this.posted.definition = POSTS[armsOf(self)];
    for (let n = 0; n < 4; n++) {
      const o = this.current; if (!o) return false; const { definition: d } = o, tell = (phase: 'start' | 'done' | 'failed'): void => { world.events.emit('order', { combatant: self, order: d.id, phase, target: o.target, place: o.at }); };
      if (o.since === null) { o.since = world.time; o.tactic = d.tactic?.(self, o) ?? null; if (!d.quick) this.post = this.posted = null; this.brain.regard(); tell('start'); }
      const r = d.run({ world, self, brain: this.brain, party: this.party, order: o }); if (r === 'busy') return true; if (r === 'fight') return false;
      const at = this.queue.indexOf(o); if (at >= 0) this.queue.splice(at, 1); this.brain.regard(); tell(r);
    }
    return false;
  }
}
export const assignment = (definition: OrderDefinition, more: Partial<Pick<Assignment, 'at' | 'target' | 'signal' | 'side'>>): Assignment => ({ definition, at: null, target: null, signal: false, side: 1, ...more, since: null, tactic: null, notes: { from: null, check: 0, stalls: 0, until: 0, rest: 0, count: 0, begun: false, walking: true } });

/** Where each one would stay if sent to a point: behind something when there is something beside it, or side by side. */
export function placesFor(party: Party, who: readonly Combatant[], at: Vec3): Map<Combatant, Post> {
  const { world } = party, out = new Map<Combatant, Post>(), n = who.length; if (!n) return out;
  const mid = { x: who.reduce((s, c) => s + c.position.x, 0) / n, y: 0, z: who.reduce((s, c) => s + c.position.z, 0) / n }, danger = party.danger(), yaw = danger && flatDistance(danger, at) > 1 ? yawTo(at, danger) : flatDistance(mid, at) > 0.5 ? yawTo(mid, at) : party.leader.yaw, taken: Vec3[] = [];
  const spots = who.some((c) => c.gun) ? coverMapOf(world).near(at, ORDER_RULES.cover + (n - 1) * 1.1, 90) : [];
  const rest: Combatant[] = []; let used = 0;
  for (const c of [...who].sort((a, b) => flatDistance(a.position, at) - flatDistance(b.position, at))) {
    let best: CoverSpot | null = null, score = ORDER_RULES.cover + used * 1.1 + 0.6;
    if (c.gun) for (const s of spots) { const d = flatDistance(s.position, at) + (Math.abs(angleDelta(s.yaw, yaw)) > 1.2 ? 1.2 : 0); if (d < score && taken.every((t) => flatDistance(t, s.position) > 1.1)) { score = d; best = s; } }
    if (!best) { rest.push(c); continue; } used++; taken.push(best.position); out.set(c, { ...best.position, yaw: best.yaw, cover: best });
  }
  // the ones on the left stay on the left
  const ax = Math.cos(yaw), az = -Math.sin(yaw), along = (p: Vec3): number => p.x * ax + p.z * az, wide = rest.length + (used ? 1 : 0); rest.sort((a, b) => along(a.position) - along(b.position)); const apart = rest.some((c) => c.mount) ? ORDER_RULES.apartRiding : ORDER_RULES.apart;
  for (const [i, c] of rest.entries()) {
    const slot = (i + (used && i >= rest.length / 2 ? 1 : 0) - (wide - 1) / 2) * apart, [x, z] = world.arena.pushOut(at.x + ax * slot, at.z + az * slot, c.radius + 0.05, at.y + 0.4, at.y + c.height), y = world.arena.floor(x, z, at.y + 0.6), good = Number.isFinite(y) && Math.abs(y - at.y) < 1.2;
    out.set(c, good ? { x, y, z, yaw, cover: null } : { ...at, yaw, cover: null });
  }
  return out;
}
/** The nearest place where nobody can hit it. */
export function shelterFor(party: Party, c: Combatant, taken: readonly Vec3[]): Post | null {
  const { world } = party, threats = threatsAt(world, c, c.position), danger = party.danger(), free = (p: Vec3): boolean => taken.every((t) => flatDistance(t, p) > 1.1), all = coverMapOf(world).near(c.position, ORDER_RULES.shelter, 200);
  const safe = threats.length ? hideaway(world, c, c.position, threats, ORDER_RULES.shelter) : null, of = (s: CoverSpot): Post => ({ ...s.position, yaw: s.yaw, cover: s }); const known = safe && free(safe) ? all.find((s) => s.position === safe) : null; if (known) return of(known);
  const best = all.filter((s) => free(s.position) && (!danger || Math.abs(angleDelta(s.yaw, yawTo(s.position, danger))) < 1.2)).sort((a, b) => flatDistance(a.position, c.position) - flatDistance(b.position, c.position))[0]; return best ? of(best) : null;
}
