/** Bullets that pass close weigh on who carries a firearm: under enough of them one keeps its head down, aims worse and takes longer to come out. */
import type { Combatant } from './combatant.js';
import type { CombatWorld } from './world.js';

/** Tunable numbers, like `RULES`. Metres, seconds and degrees. */
export const PRESSURE_RULES = {
  /** A bullet counts when it passes, or strikes a wall, this near. Being hit counts more. */
  near: 1.5, hit: 1.4,
  /** The bar waits this long after the last bullet and then empties, parts per second. Full, it holds down until it goes below `free`. */
  wait: 0.7, fade: 0.35, free: 0.45, most: 1.2,
  /** Held down: multiplies the spread and the time to come out of a cover; and what the shots of brains miss by. */
  spread: 1.7, slow: 1.9, miss: 5,
};

/** Adds to the pressure on someone: 1 fills the bar. Only who has a firearm in the hands feels it. */
export function pressOn(world: CombatWorld, c: Combatant, amount: number, by: Combatant | null = null): void {
  if (!c.alive || !c.gun || c.ride || amount <= 0) return; const add = amount * Math.max(0, c.stat('pressure')); if (add <= 0) return;
  c.pressure = Math.min(PRESSURE_RULES.most, c.pressure + add); c.pressureWait = PRESSURE_RULES.wait;
  if (c.pressure >= 1 && !c.pinned) { c.pinned = true; world.events.emit('pinned', { combatant: c, by, on: true }); }
}
/** Nothing weighs on it any more. */
export function relieve(world: CombatWorld, c: Combatant): void { c.pressure = 0; if (c.pinned) { c.pinned = false; world.events.emit('pinned', { combatant: c, by: null, on: false }); } }
/** Once per step. */
export function stepPressure(world: CombatWorld, c: Combatant, dt: number): void {
  if (c.pressure <= 0) return; if ((c.pressureWait -= dt) > 0) return;
  c.pressure = Math.max(0, c.pressure - PRESSURE_RULES.fade * dt); if (c.pinned && c.pressure < PRESSURE_RULES.free) { c.pinned = false; world.events.emit('pinned', { combatant: c, by: null, on: false }); }
}
