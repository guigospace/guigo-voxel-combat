/** The five threads. Importing this module registers their spells and effects. */
import type { Combatant } from '../core/combatant.js';
import type { ActiveEffect } from '../core/effect.js';
import { spells } from '../core/spell.js';
import { flatDistance } from '../core/types.js';
import { STEP, type CombatWorld } from '../core/world.js';
import { RULES } from '../core/hit.js';
import { MAGIC_RULES as R } from './rules.js';
import { defineThread } from './thread.js';
import { RIDE_RULES, throwRider } from '../core/mount.js';
import { alliesOf, bulk, moveTowards } from './tools.js';

/** Makes everyone who fights `c` lose track of it. */
export function vanish(world: CombatWorld, c: Combatant): void {
  for (const o of world.enemiesOf(c)) { o.awareness.delete(c.id); if (o.lock === c) world.setLock(o, null); }
}

defineThread({
  id: 'weight', name: 'Peso', color: '#b07a3c', mana: 30, cooldown: 5,
  onTarget: { id: 'heavy', name: 'Pesado', duration: 6, add: { tier: -1 }, multiply: { dodgeDistance: 0.5, moveSpeed: 0.85 }, noJump: true },
  // poise 1: flinches, the reaction of light blows, do not interrupt
  onSelf: { id: 'ballast', name: 'Lastro', duration: 8, add: { tier: 1, poise: 1 }, multiply: { weight: 1.5 } },
});

defineThread({
  id: 'echo', name: 'Eco', color: '#58c4dd', mana: 25, cooldown: 6,
  onTarget: {
    id: 'memory', name: 'Memória', duration: 4,
    onHurt({ effect }, hit) { effect.data['stored'] = (effect.data['stored'] ?? 0) + hit.damage * R.memoryShare; },
    // whoever is dying or resonating has nothing left to remember
    onExpire({ world, owner, effect }) { if (owner.health > 0 && !effect.data['consumed']) world.damage(owner, effect.data['stored'] ?? 0, effect.source); },
  },
  onSelf: {
    id: 'recast', name: 'Repique', duration: 8,
    onApply({ effect }) { effect.data['left'] = R.recastHits; },
    onHit({ world, owner, effect }, { target, spec, outcome, attack }) {
      if (outcome !== 'hit' || spec.kind === 'magic') return;
      // everyone caught by the same blow counts as one
      if (effect.data['at'] !== world.time) {
        if (effect.data['left']! <= 0) return;
        effect.data['at'] = world.time;
        if (--effect.data['left']! <= 0) world.after(0, () => world.removeEffect(owner, effect));
      }
      world.after(R.recastDelay, () => {
        if (!owner.alive || !target.alive || target.team === owner.team) return;
        const { effects: _effects, ...rest } = spec;
        world.hit(owner, target, { ...rest, kind: 'magic', damage: spec.damage * R.recastShare, guard: (spec.guard ?? 8) * R.recastShare, push: (spec.push ?? 1.5) * 0.4, stun: 'flinch' }, { attack, echo: true });
      });
    },
  },
});

defineThread({
  id: 'veil', name: 'Véu', color: '#8d6bd1', mana: 30, cooldown: 9,
  onTarget: {
    id: 'blind', name: 'Cego', duration: 4, multiply: { sight: 0 }, interval: 0.1,
    onApply({ world, owner, effect }) {
      // where the target last saw the caster: brains strike there
      if (effect.source) { effect.data['x'] = effect.source.position.x; effect.data['z'] = effect.source.position.z; }
      owner.awareness.clear(); world.setLock(owner, null);
    },
    // a blind player cannot keep the lock
    onTick({ world, owner }) { if (!owner.brain) world.setLock(owner, null); },
  },
  onSelf: {
    id: 'hidden', name: 'Oculto', duration: 7, multiply: { visibility: 0 },
    onApply({ world, owner }) { vanish(world, owner); },
    // lasts until the blow lands, so it is a real surprise, and no longer
    onAttack({ owner, effect }) { const a = owner.attack?.definition; if (a) effect.remaining = (a.windup + a.active) / Math.max(0.2, owner.stat('attackSpeed')) + 0.1; },
    onHit({ world, owner, effect }) { world.removeEffect(owner, effect); },
    onHurt({ world, owner, effect }) { world.removeEffect(owner, effect); },
  },
});

/** Everyone tied to `c`, itself included. */
export function boundWith(world: CombatWorld, c: Combatant): Combatant[] {
  const group = c.effect('bound')?.data['group'];
  return group === undefined ? [c] : world.combatants.filter((o) => o.alive && o.effect('bound')?.data['group'] === group);
}
function tie(world: CombatWorld, owner: Combatant, effect: ActiveEffect): void {
  const near = alliesOf(world, owner, R.boundRange), partner = near.find((o) => !o.effect('bound')) ?? near.find((o) => o.effect('bound')!.data['group'] !== effect.data['group']);
  if (!partner) return;
  const other = partner.effect('bound');
  if (other) { const from = other.data['group']; for (const c of world.combatants) { const b = c.effect('bound'); if (b?.data['group'] === from) b!.data['group'] = effect.data['group']!; } return; }
  // the invitation tells the effect of the partner which group it joins
  effect.data['invited'] = partner.id;
  world.applyEffect(partner, 'bound', effect.source, effect.remaining / (effect.source?.stat('magicDuration') ?? 1));
  delete effect.data['invited'];
}
defineThread({
  id: 'bond', name: 'Laço', color: '#e0567a', mana: 30, cooldown: 7,
  onTarget: {
    id: 'bound', name: 'Atado', duration: 8, interval: 0.05,
    onApply({ world, owner, effect }) {
      const host = world.combatants.find((o) => o.effect('bound')?.data['invited'] === owner.id)?.effect('bound');
      effect.data['group'] = host ? host.data['group']! : owner.id;
      if (!host) { effect.data['leader'] = 1; tie(world, owner, effect); }
    },
    onTick({ world, owner, effect }) {
      const group = boundWith(world, owner);
      if (!effect.data['leader'] && !group.some((c) => c.effect('bound')!.data['leader'])) { world.removeEffect(owner, effect); return; }
      if (group.length < 2 && effect.data['leader']) tie(world, owner, effect);
      // alone, the thread goes back to who cast it
      const other = group.find((c) => c !== owner) ?? effect.source;
      if (other?.alive && flatDistance(owner.position, other.position) > R.boundSlack) moveTowards(world, owner, other.position, (R.boundPull * 0.05) / Math.max(0.5, bulk(owner)), R.boundSlack);
    },
    // `world.damage` does not call `onHurt`, so what is shared is not shared again
    onHurt({ world, owner }, hit) {
      if (hit.damage <= 0) return;
      for (const o of boundWith(world, owner)) if (o !== owner && o !== hit.attacker) { world.damage(o, hit.damage * R.boundShare, hit.attacker); world.stagger(o, hit.stun, hit.yaw, 0); }
    },
  },
  onSelf: {
    id: 'hook', name: 'Fisgada', duration: 1, interval: STEP,
    onApply({ world, owner, effect }) {
      const target = world.targetOf(owner, R.hookRange);
      if (!target) {
        // nothing to hold on to: gives everything back
        effect.remaining = 0; owner.cooldowns.delete('bond'); world.addMana(owner, spells.get('bond').mana * owner.stat('manaCost'));
        world.events.emit('denied', { combatant: owner, reason: 'target' }); return;
      }
      effect.data['target'] = target.id; // out of the saddle, whatever it rides, unless it is a giant
      const perched = target.mount !== null && target.stat('weight') < RIDE_RULES.heavy; effect.data['self'] = !perched && target.stat('weight') >= bulk(owner) ? 1 : 0;
      if (target.mount && !effect.data['self']) throwRider(world, target, owner);
      if (!effect.data['self']) world.stagger(target, 'flinch', 0, 0);
    },
    onTick({ world, owner, effect }) {
      const target = world.find(effect.data['target'] ?? -1);
      if (!target?.alive) { effect.remaining = 0; return; }
      const [moved, to] = effect.data['self'] ? [owner, target] : [target, owner];
      if (moveTowards(world, moved, to.position, R.hookSpeed * STEP, (owner.mount ?? owner).radius + target.radius + R.hookGap)) effect.remaining = 0;
    },
  },
});

defineThread({
  id: 'breath', name: 'Fôlego', color: '#6fbf5b', mana: 25, cooldown: 7,
  onTarget: {
    id: 'drained', name: 'Exausto', duration: 7, multiply: { staminaRegen: 0.5, guardRegen: 0.5 },
    // pays for the block a second time
    onHurt({ world, owner }, hit) { if (hit.outcome === 'block') world.spendStamina(owner, (hit.spec.guard ?? 8) * RULES.blockStamina * owner.stat('staminaCost')); },
  },
  onSelf: {
    id: 'fervor', name: 'Fervor', duration: 6,
    onHit({ world, owner }, hit) {
      if (hit.outcome === 'parry' || hit.spec.kind === 'magic') return;
      owner.stamina = Math.min(owner.stat('maxStamina'), owner.stamina + R.fervorStamina); world.heal(owner, R.fervorHealth);
    },
  },
});
