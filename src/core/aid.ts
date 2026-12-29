/** First aid without magic: health in blocks, bandages, and dragging the fallen out of the fire. */
import type { Combatant } from './combatant.js';
import { flatDistance, yawTo, angleDelta } from './types.js';
import type { CombatWorld } from './world.js';

/** Tunable numbers, like `RULES`. */
export const AID_RULES = {
  /** Seconds without being hurt until the block in use starts to fill, and the part of the whole health it gains per second. */
  calm: 4, fill: 0.07,
  /** Seconds of a bandage, the part of the health it gives, how near the other one has to be, and how many one can carry. */
  bandage: 3, heals: 0.5, reach: 1.9, carry: 3,
  /** Part of the walking speed while dragging someone, and the distance it stays behind. */
  drag: 0.55, behind: 0.95,
};
/** The most the health recovers by itself: the top of the block in use. Without blocks, what it already has. */
export function blockTop(c: Combatant): number { if (c.blocks < 1) return c.health; const size = c.stat('maxHealth') / c.blocks; return Math.min(c.stat('maxHealth'), Math.ceil(c.health / size - 1e-6) * size); }
/** Would a bandage do something for it? */
export const wounded = (c: Combatant): boolean => c.alive && c.health < c.stat('maxHealth') - 0.5;

/** Starts to bandage itself, or someone beside. False when it cannot. */
export function startBandage(world: CombatWorld, c: Combatant, target: Combatant = c): boolean {
  if (c.state !== 'free' || !c.grounded || c.mount || c.dragging || c.helping || c.throwing || c.swapTime > 0) return false;
  if (c.bandages <= 0) { world.events.emit('denied', { combatant: c, reason: 'bandage' }); return false; }
  if (!wounded(target)) { world.events.emit('denied', { combatant: c, reason: 'healthy' }); return false; }
  if (target !== c && flatDistance(c.position, target.position) > AID_RULES.reach) return false;
  if (c.gun && c.gun.reload >= 0) { c.gun.reload = -1; world.events.emit('reload', { combatant: c, phase: 'cancel', seconds: 0 }); }
  c.tending = { target, time: 0, calm: c.sinceHurt }; world.events.emit('aid', { combatant: c, target, phase: 'start' }); return true;
}
export function stopBandage(world: CombatWorld, c: Combatant): void { const t = c.tending; if (!t) return; c.tending = null; world.events.emit('aid', { combatant: c, target: t.target, phase: 'cancel' }); }
/** Gives bandages, up to what fits. */
export function addBandages(world: CombatWorld, c: Combatant, amount: number): void { const before = c.bandages; c.bandages = Math.max(before, Math.min(AID_RULES.carry, before + amount)); if (c.bandages > before) world.events.emit('aid', { combatant: c, target: c, phase: 'add' }); }
/** Grabs the fallen one beside, or lets it go. */
export function toggleDrag(world: CombatWorld, c: Combatant): boolean {
  if (c.dragging) { c.dragging = null; return true; } if (c.state !== 'free' || !c.grounded || c.prone || c.mount) return false;
  const who = world.fallenNear(c); if (!who || world.combatants.some((o) => o.dragging === who)) return false; c.helping = null; stopBandage(world, c); if (c.cover) c.press({ type: 'cover' }); c.dragging = who; return true;
}
/** The button of first aid: drags the fallen one beside; otherwise bandages who needs it most, itself or someone beside. */
export function firstAid(world: CombatWorld, c: Combatant): void {
  if (c.dragging || world.fallenNear(c)) { toggleDrag(world, c); return; } if (c.tending) { stopBandage(world, c); return; }
  const share = (o: Combatant): number => o.health / o.stat('maxHealth'); let who = c;
  if (c.party) for (const o of world.combatants) if (o !== c && o.party && o.team === c.team && wounded(o) && flatDistance(o.position, c.position) <= AID_RULES.reach && share(o) < share(who)) who = o;
  startBandage(world, c, who);
}

/** Once per step. */
export function stepAid(world: CombatWorld, c: Combatant, dt: number): void {
  c.sinceHurt += dt; const i = c.intent, busy = i.guard || i.trigger || i.throw || c.state !== 'free';
  if (c.blocks > 0 && c.alive && c.sinceHurt >= AID_RULES.calm) { const top = blockTop(c); if (c.health < top) c.health = Math.min(top, c.health + c.stat('maxHealth') * AID_RULES.fill * dt); }
  const t = c.tending;
  if (t) {
    if (busy || !t.target.alive || c.sinceHurt < t.calm || Math.hypot(i.x, i.z) > 0.2 || flatDistance(c.position, t.target.position) > AID_RULES.reach + 0.6) stopBandage(world, c);
    else {
      t.calm = c.sinceHurt; if (t.target !== c) c.yaw += angleDelta(c.yaw, yawTo(c.position, t.target.position)) * Math.min(1, dt * 10);
      if ((t.time += dt * c.aid) >= AID_RULES.bandage) { c.tending = null; c.bandages--; world.heal(t.target, t.target.stat('maxHealth') * AID_RULES.heals, c); world.events.emit('aid', { combatant: c, target: t.target, phase: 'end' }); }
    }
  }
  const d = c.dragging; if (!d) return;
  if (busy || !d.fallen || c.prone || c.cover || flatDistance(c.position, d.position) > 3) { c.dragging = null; return; }
  const gap = flatDistance(c.position, d.position); if (gap <= AID_RULES.behind) return; const k = AID_RULES.behind / gap, p = d.position;
  [p.x, p.z] = world.arena.pushOut(c.position.x + (p.x - c.position.x) * k, c.position.z + (p.z - c.position.z) * k, d.radius, c.position.y + 0.4, c.position.y + 1); p.y = world.arena.floor(p.x, p.z, c.position.y + 0.6);
}
