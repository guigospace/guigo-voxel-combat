/** Attack steps the abilities need. They work in any attack, also in the ones of enemies. */
import { registerStep } from '../core/attack.js';
import type { Combatant } from '../core/combatant.js';
import { hitOf } from '../attacks/patterns.js';
import type { HitSpec } from '../core/hit.js';
import { flatDistance, forward, yawTo } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import { bulk, drag } from '../magic/tools.js';
import { bodyOf } from '../core/mount.js';
import { addBandages } from '../core/aid.js';
import { addAmmo } from '../core/firearm.js';
import { addGrenades, addSmokes, hurl } from '../core/grenade.js';
import { pressOn } from '../core/suppression.js';

declare module '../core/attack.js' {
  interface StepTypes {
    /** Helps the own team. `health`, `guard`, `stamina` and `mana` are parts of the maximum; `cleanse` ends debuffs; `revive` lifts the fallen with this part of their health. `weakest`: only who needs it most. */
    mend: { range: number; health?: number; guard?: number; stamina?: number; mana?: number; cleanse?: boolean; revive?: number; weakest?: boolean };
    /** Enemies in range only want to fight this one. */
    taunt: { range: number; seconds: number };
    /** Drags enemies near the target (or near who uses it) to one point. */
    gather: { radius: number; seconds: number; place?: 'self' | 'target' };
    /** Jumps from the target to others near it, losing strength. */
    chain: { jumps: number; range: number; keep: number; look: string; hit: HitSpec };
    /** Hits the target, `bonus` times harder when its guard is broken or its health is below this part. */
    execute: { range: number; below: number; bonus: number; hit: HitSpec };
    /** Throws a grenade of the registry over what is in the way: to the target, ahead, or `ahead` metres towards it. `scatter`: metres around. */
    toss: { grenade: string; ahead?: number; scatter?: number };
    /** Presses down everyone with a firearm around the target, or around who uses it. */
    press: { radius: number; amount: number; place?: 'self' | 'target' };
    /** Something for every enemy around that is not out of sight. */
    reveal: { range: number; effect: string };
    /** Hands out what a group with firearms spends. `ammo` in magazines. */
    supply: { range: number; ammo?: number; grenades?: number; smokes?: number; bandages?: number };
    /** Enemies lose sight of who uses it. */
    forgotten: Record<never, never>;
  }
}
const mates = (world: CombatWorld, c: Combatant, range: number): Combatant[] => world.combatants.filter((o) => o.team === c.team && !o.ride && o.kind !== 'decoy' && (o.alive || o.fallen) && flatDistance(o.position, c.position) <= range);
const need = (c: Combatant): number => c.health / c.stat('maxHealth');

registerStep('mend', {
  start({ world, attacker, step }) {
    let who = mates(world, attacker, step.range); const down = who.filter((c) => c.fallen);
    if (step.revive !== undefined && down.length) { for (const c of down) world.revive(c, step.revive, attacker); if (step.weakest) return; }
    who = who.filter((c) => c.alive).sort((a, b) => need(a) - need(b)); if (step.weakest) who = who.slice(0, 1);
    for (const c of who) {
      if (step.cleanse) for (const e of [...c.effects]) if (e.definition.kind === 'debuff') world.removeEffect(c, e);
      if (step.health) { world.heal(c, c.stat('maxHealth') * step.health, attacker); if (c.mount) world.heal(c.mount, c.mount.stat('maxHealth') * step.health); }
      if (step.guard && c.state !== 'broken') c.guard = Math.min(c.stat('maxGuard'), c.guard + c.stat('maxGuard') * step.guard);
      if (step.stamina) c.stamina = Math.min(c.stat('maxStamina'), c.stamina + c.stat('maxStamina') * step.stamina);
      if (step.mana) world.addMana(c, c.stat('maxMana') * step.mana);
    }
  },
});
registerStep('taunt', { start({ world, attacker, step }) { for (const o of world.enemiesOf(attacker)) if (o.brain && flatDistance(o.position, attacker.position) <= step.range) { o.awareness.set(attacker.id, 1); world.addThreat(o, attacker, 40); world.applyEffect(o, 'provoked', attacker, step.seconds); } } });
registerStep('gather', {
  start({ world, attacker, step }) {
    const [x, z] = forward(attacker.yaw), p = attacker.position, at = step.place === 'self' ? { ...p } : attacker.lock ? { ...attacker.lock.position } : { x: p.x + x * 6, y: p.y, z: p.z + z * 6 };
    for (const o of world.enemiesOf(attacker)) { const d = flatDistance(o.position, at); if (d <= step.radius) drag(world, o, at, d / Math.max(1, bulk(o) * 0.7), step.seconds, o.radius + 0.3); }
  },
});
registerStep('chain', {
  start({ world, attacker, attack, step }) {
    let at = attacker.lock, power = 1; const hit = new Set<number>();
    for (let i = 0; at && i < step.jumps; i++) {
      const from: Combatant = at; hit.add(from.id); world.spawnZone(attacker, { radius: 0.7, duration: 0.35, height: 3, look: step.look, hit: hitOf({ damage: 0, guard: 0, stun: 'none', push: 0, stop: 0, kind: 'magic', parryable: false }) }, from.position, attack);
      world.hit(attacker, from, step.hit, { attack, power, from: { ...from.position, y: from.position.y + 2 }, area: true }); power *= step.keep;
      at = world.enemiesOf(attacker).filter((o) => !hit.has(o.id) && flatDistance(o.position, from.position) <= step.range && world.arena.clear(from.center, o.center)).sort((a, b) => flatDistance(a.position, from.position) - flatDistance(b.position, from.position))[0] ?? null;
    }
  },
});
registerStep('execute', {
  start({ world, attacker, attack, step }) {
    const t = attacker.lock; if (!t?.alive || flatDistance(t.position, attacker.position) - t.radius > step.range) return; attacker.yaw = yawTo(attacker.position, t.position);
    world.hit(attacker, t, step.hit, { attack, power: t.state === 'broken' || need(t) < step.below ? step.bonus : 1 });
  },
});
registerStep('toss', {
  start({ world, attacker, step }) {
    const t = attacker.lock, p = attacker.position, a = t ? yawTo(p, t.position) : attacker.yaw, d = step.ahead ?? (t ? flatDistance(p, t.position) : 9), r = (step.scatter ?? 0) * Math.sqrt(world.random()), b = world.random() * Math.PI * 2;
    hurl(world, attacker, step.grenade, { x: p.x + Math.sin(a) * d + Math.sin(b) * r, y: bodyOf(attacker).position.y, z: p.z + Math.cos(a) * d + Math.cos(b) * r });
  },
});
registerStep('press', { start({ world, attacker, step }) { const at = step.place === 'self' ? attacker.position : attacker.lock?.position; if (at) for (const o of world.enemiesOf(attacker)) if (flatDistance(o.position, at) <= step.radius) { pressOn(world, o, step.amount, attacker); world.applyEffect(o, 'pinned', attacker); } } });
registerStep('reveal', { start({ world, attacker, step }) { for (const o of world.enemiesOf(attacker)) if (o.stat('visibility') > 0 && flatDistance(o.position, attacker.position) <= step.range) world.applyEffect(o, step.effect, attacker); } });
registerStep('supply', {
  start({ world, attacker, step }) {
    for (const c of mates(world, attacker, step.range)) {
      if (!c.alive) continue; if (step.ammo) for (const w of new Set([c.weapon, ...c.loadout.map((l) => l.weapon)])) if (w?.gun) addAmmo(world, c, Math.ceil(w.gun.magazine * step.ammo), w);
      if (step.grenades) addGrenades(world, c, step.grenades); if (step.smokes) addSmokes(world, c, step.smokes); if (step.bandages) addBandages(world, c, step.bandages);
    }
  },
});
registerStep('forgotten', { start({ world, attacker }) { for (const o of world.enemiesOf(attacker)) { o.awareness.set(attacker.id, 0); o.threat.delete(attacker.id); if (o.lock === attacker) world.setLock(o, null); if (o.taunt === attacker) o.taunt = null; } } });
