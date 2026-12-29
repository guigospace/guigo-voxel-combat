/** What happens when a strong blow finds two different debuffs on the same target. */
import type { Combatant } from '../core/combatant.js';
import { effects } from '../core/effect.js';
import type { HitResult } from '../core/hit.js';
import { RIDE_RULES, throwRider } from '../core/mount.js';
import { Registry } from '../core/registry.js';
import { flatDistance, type Stun, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import { MAGIC_RULES } from './rules.js';
import { vanish } from './threads.js';
import { alliesOf, control, drag } from './tools.js';

/** Everyone against `by` around a point. The calls can be chained. */
export interface ResonanceArea {
  readonly targets: readonly Combatant[];
  damage(amount: number): ResonanceArea;
  /** Drags them up to so many metres to the centre. */
  pull(metres?: number): ResonanceArea;
  stagger(stun: Stun, seconds?: number): ResonanceArea;
  effect(id: string, seconds?: number): ResonanceArea;
}
export interface ResonanceContext {
  world: CombatWorld;
  /** Who struck, and who had the debuffs (it may have just died). */
  by: Combatant; target: Combatant;
  hit: HitResult;
  /** Where the target was. */
  point: Vec3;
  /** Damage kept by Memória, including part of this blow. */
  stored: number;
  /** Alive ones tied to the target, without it. */
  bound: readonly Combatant[];
  area(radius: number, centre?: Vec3): ResonanceArea;
}
export interface ResonanceDefinition {
  id: string; name: string;
  /** Ids of two threads, in any order. */
  pair: readonly [string, string];
  run(c: ResonanceContext): void;
}
export const resonances = new Registry<ResonanceDefinition>('resonance');

export function resonanceArea(world: CombatWorld, by: Combatant, centre: Vec3, radius: number): ResonanceArea {
  const r = radius * by.stat('magicArea'), targets = world.enemiesOf(by).filter((o) => flatDistance(o.position, centre) - o.radius <= r && Math.abs(o.position.y - centre.y) < 3);
  const each = (fn: (c: Combatant) => void) => (): ResonanceArea => { for (const t of targets) if (t.alive) fn(t); return area; };
  const area: ResonanceArea = {
    targets,
    // the mount under it is in the same place
    damage: (amount) => each((t) => { const m = t.mount; world.damage(t, amount, by); if (m) world.damage(m, amount * RIDE_RULES.shared, by); })(),
    pull: (metres = 2) => each((t) => control(world, t, by, () => drag(world, t, centre, metres, 0.25)))(),
    stagger: (stun, seconds) => each((t) => control(world, t, by, () => { world.stagger(t, stun, Math.atan2(centre.x - t.position.x, centre.z - t.position.z), 0, seconds, true); }))(),
    effect: (id, seconds) => each((t) => { world.applyEffect(t, id, by, seconds); })(),
  };
  return area;
}

// ---- states that only resonances cause ------------------------------------------------------------------------------
const teams = new WeakMap<object, string>();
effects.register({
  id: 'panic', name: 'Pânico', kind: 'debuff', tags: ['control'], duration: 3, stacking: 'ignore',
  // alone in its own team, it can hurt the others and be hurt by them; death also expires the effect and undoes this
  onApply({ world, owner, effect }) { if (owner.mount) throwRider(world, owner, effect.source); teams.set(effect, owner.team); owner.team = `panic:${owner.id}`; },
  onExpire({ world, owner, effect }) {
    owner.team = teams.get(effect) ?? owner.team; owner.taunt = null;
    if (owner.lock?.team === owner.team) world.setLock(owner, null);
    for (const o of world.combatants) if (o.team === owner.team) { owner.awareness.delete(o.id); o.awareness.delete(owner.id); }
  },
});
effects.register({
  id: 'torpor', name: 'Torpor', kind: 'debuff', tags: ['control'], duration: 4, noMove: true, noJump: true, noDodge: true, noCast: true, interval: 0.05,
  onTick({ owner }) { owner.awareness.clear(); },
  onHurt({ world, owner, effect }) { world.removeEffect(owner, effect); },
  // wakes up at once if the blow itself did not stun
  onExpire({ owner }) { if (owner.state === 'stun') owner.stateDuration = Math.min(owner.stateDuration, owner.stateTime + 0.25); },
});

const decoys = new WeakMap<Combatant, Combatant>();
/** Whose copy a decoy is; undefined for everyone else. */
export const decoyOwner = (c: Combatant): Combatant | undefined => decoys.get(c);
/** A still copy of `owner` that draws its enemies for some seconds. */
export function spawnDecoy(world: CombatWorld, owner: Combatant, seconds = MAGIC_RULES.resonance.decoyTime): Combatant {
  const r = MAGIC_RULES.resonance, decoy = world.spawn({
    team: owner.team, kind: 'decoy', name: owner.name, position: { ...owner.position }, yaw: owner.yaw, height: owner.height, radius: owner.radius, flying: owner.flying,
    weapon: owner.weapon, offhand: owner.offhand, stats: { maxHealth: r.decoyHealth },
  });
  decoys.set(decoy, owner); vanish(world, owner);
  const fooled = world.enemiesOf(owner).filter((o) => o.brain && flatDistance(o.position, owner.position) <= r.decoyRange);
  for (const o of fooled) control(world, o, owner, () => { o.taunt = decoy; o.awareness.set(decoy.id, 1); });
  const gone = (): void => { stop(); for (const o of fooled) if (o.taunt === decoy) o.taunt = null; world.remove(decoy); };
  const stop = world.events.on('death', ({ combatant }) => { if (combatant === decoy) world.after(0, gone); });
  world.after(seconds, gone);
  return decoy;
}

// ---- stamina spent, for Refluxo -------------------------------------------------------------------------------------
const spent = new WeakMap<Combatant, { last: number; log: { at: number; amount: number }[] }>();
/** Called every step by the magic system. */
export function trackStamina(world: CombatWorld, c: Combatant): void {
  const s = spent.get(c); if (!s) { spent.set(c, { last: c.stamina, log: [] }); return; }
  if (c.stamina < s.last) s.log.push({ at: world.time, amount: s.last - c.stamina });
  s.last = c.stamina;
  while (s.log[0] && s.log[0].at < world.time - MAGIC_RULES.resonance.refluxWindow) s.log.shift();
}
export const staminaSpent = (c: Combatant): number => spent.get(c)?.log.reduce((sum, e) => sum + e.amount, 0) ?? 0;

// ---- the ten pairs ----------------------------------------------------------------------------------------------------
const R = MAGIC_RULES.resonance;
resonances.register({ id: 'collapse', name: 'Colapso', pair: ['weight', 'echo'], run: ({ area, stored, by }) => { area(R.collapseRadius).pull(R.collapsePull).damage(stored * R.collapseStored + by.stat('power') * R.collapsePower); } });
resonances.register({ id: 'fall', name: 'Queda', pair: ['weight', 'veil'], run: ({ world, by, target, hit }) => control(world, target, by, () => { world.stagger(target, 'knockdown', hit.yaw, 0, R.fallTime, true); }) });
resonances.register({
  id: 'anchor', name: 'Âncora', pair: ['weight', 'bond'],
  run: ({ world, by, point, bound, target }) => {
    for (const c of [target, ...bound]) control(world, c, by, () => { drag(world, c, point, MAGIC_RULES.boundRange + 4, 0.3); world.stagger(c, 'stagger', 0, 0, undefined, true); });
    world.after(0.3, () => { resonanceArea(world, by, point, 2).damage(by.stat('power') * R.anchorPower); });
  },
});
resonances.register({ id: 'crush', name: 'Esmagar', pair: ['weight', 'breath'], run: ({ world, by, target }) => { world.damageGuard(target, R.crushGuard, by); world.damage(target, by.stat('power') * R.crushPower, by); } });
resonances.register({ id: 'double', name: 'Duplo', pair: ['echo', 'veil'], run: ({ world, by }) => { if (by.alive) spawnDecoy(world, by); } });
resonances.register({
  id: 'ricochet', name: 'Ricochete', pair: ['echo', 'bond'],
  run: ({ world, by, hit, bound, point }) => {
    // the same blow as it landed, bonuses included
    const { effects: _effects, ...rest } = hit.spec, spec = { ...rest, kind: 'magic' as const, damage: hit.damage / Math.max(0.1, by.stat('power')) };
    for (const [i, c] of bound.entries()) world.after(0.08 * (i + 1), () => { if (c.alive) world.hit(by, c, spec, { attack: hit.attack, echo: true, from: point }); });
  },
});
resonances.register({ id: 'reflux', name: 'Refluxo', pair: ['echo', 'breath'], run: ({ by }) => { if (!by.alive) return; by.stamina = Math.min(by.stat('maxStamina'), by.stamina + staminaSpent(by)); if (by.stamina > by.stat('maxStamina') * 0.3) by.exhausted = false; } });
resonances.register({
  id: 'panic', name: 'Pânico', pair: ['veil', 'bond'],
  run: ({ world, by, target, bound }) => {
    const all = [target, ...bound.length ? bound : alliesOf(world, target, R.panicRange).slice(0, 1)].filter((c) => c.alive);
    for (const [i, c] of all.entries()) {
      // who decides alone (a player) cannot be turned against friends: it only loses sight
      if (!c.brain) { world.applyEffect(c, 'blind', by, 2); continue; }
      const victim = all[(i + 1) % all.length]!;
      control(world, c, by, () => { if (victim === c || !world.applyEffect(c, 'panic', by, R.panicTime)) return; c.taunt = victim; c.awareness.set(victim.id, 1); world.setLock(c, victim); });
    }
  },
});
resonances.register({
  id: 'torpor', name: 'Torpor', pair: ['veil', 'breath'],
  run: ({ world, by, target, hit }) => control(world, target, by, () => {
    const time = (target.brain ? R.torporTime : R.torporPlayerTime) * by.stat('magicDuration');
    world.stagger(target, 'stagger', hit.yaw, 0, time, true); world.applyEffect(target, 'torpor', by, time / by.stat('magicDuration')); target.awareness.clear();
  }),
});
resonances.register({ id: 'drain', name: 'Dreno', pair: ['bond', 'breath'], run: ({ world, by, target, bound }) => { const all = [target, ...bound]; world.heal(by, R.drainHeal * all.length); for (const c of all) world.damage(c, by.stat('power') * R.drainPower, by); } });
