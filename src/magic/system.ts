import type { Combatant } from '../core/combatant.js';
import type { ActiveEffect } from '../core/effect.js';
import type { HitResult } from '../core/hit.js';
import type { CombatSystem, CombatWorld } from '../core/world.js';
import { resonanceArea, resonances, trackStamina, type ResonanceDefinition } from './resonance.js';
import { MAGIC_RULES } from './rules.js';
import { isThreadDebuff, threadsOf } from './thread.js';
import { boundWith } from './threads.js';
import { isBoss } from './tools.js';

const TRIGGERS = new Set(['heavy', 'aerial', 'finisher']);

/** The two debuffs that would resonate on someone now, for the rules and for the interface. */
export function resonanceOf(target: Combatant): { resonance: ResonanceDefinition; effects: [ActiveEffect, ActiveEffect] } | null {
  const list = target.effects.filter((e) => isThreadDebuff(e.definition));
  if (list.length < 2) return null;
  const all = resonances.list();
  for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) {
    const ta = threadsOf(a.definition), tb = threadsOf(b.definition), resonance = all.find(({ pair: [x, y] }) => (ta.includes(x) && tb.includes(y)) || (ta.includes(y) && tb.includes(x)));
    if (resonance) return { resonance, effects: [a, b] };
  }
  return null;
}

/** Resonances, wear of repeated debuffs, bosses and the reward of a perfect dodge: `world.use(createMagicSystem())`. */
export function createMagicSystem(): CombatSystem {
  /** Last known time left of each debuff: when it grows, it was applied again. */
  const seen = new WeakMap<ActiveEffect, number>(), applied = new WeakMap<Combatant, Map<string, number>>();

  function resonate(world: CombatWorld, hit: HitResult): void {
    const { target, attacker: by, spec } = hit;
    if (spec.kind === 'magic' || !(TRIGGERS.has(spec.kind ?? '') || hit.stealth !== 'none')) return;
    const found = resonanceOf(target); if (!found) return;
    const { resonance } = found, point = { ...target.position }, tied = boundWith(world, target).filter((c) => c !== target), stored = (target.effect('memory')?.data['stored'] ?? 0) + hit.damage * MAGIC_RULES.memoryShare;
    for (const e of found.effects) { e.data['consumed'] = 1; world.removeEffect(target, e); }
    // the thread that tied the others was spent too
    if (resonance.pair.includes('bond')) for (const c of tied) world.removeEffect(c, 'bound');
    world.events.emit('resonance', { target, by, id: resonance.id, name: resonance.name });
    // after the blow is over: this event comes from the middle of it
    world.after(0, () => resonance.run({ world, by, target, hit, point, stored, bound: tied.filter((c) => c.alive), area: (radius, centre = point) => resonanceArea(world, by, centre, radius) }));
  }

  function wear(world: CombatWorld, c: Combatant): void {
    for (const e of [...c.effects]) {
      if (!isThreadDebuff(e.definition)) continue;
      const last = seen.get(e);
      if (last === undefined || e.remaining > last + 1e-6) {
        let log = applied.get(c); if (!log) applied.set(c, log = new Map());
        const id = e.definition.id, before = log.get(id), boss = isBoss(c), factor = (before !== undefined && world.time - before <= MAGIC_RULES.repeatWindow ? MAGIC_RULES.repeatFactor : 1) * (boss ? MAGIC_RULES.bossDuration : 1);
        log.set(id, world.time);
        // an old one still running is never cut short by the new one
        if (factor < 1) e.remaining = e.duration = Math.max(last ?? 0, e.duration * factor);
        if (boss) world.damageGuard(c, MAGIC_RULES.bossGuard, e.source);
      }
      seen.set(e, e.remaining);
    }
  }

  return {
    start(world) {
      world.events.on('hit', (hit) => resonate(world, hit));
      world.events.on('dodge', ({ combatant, perfect }) => { if (perfect) for (const e of combatant.effects) if (e.definition.kind === 'debuff') { e.remaining *= MAGIC_RULES.dodgeCleanse; if (seen.has(e)) seen.set(e, e.remaining); } });
      // casting at someone gives you away; hiding does not
      world.events.on('castEnd', ({ caster, self, interrupted }) => { if (!self && !interrupted) world.removeEffect(caster, 'hidden'); });
    },
    update(world) { for (const c of [...world.combatants]) if (c.alive) { trackStamina(world, c); wear(world, c); } },
  };
}
