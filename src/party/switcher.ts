import type { Combatant } from '../core/combatant.js';
import type { Party } from './party.js';
import { SlowMotion } from './slow-motion.js';

/** What it needs from the input; `PlayerInput` has it. */
export interface SwitchInput { readonly enabled: boolean; readonly look: { yaw: number; pitch: number }; holds(action: 'switch'): boolean; onPick: ((slot: number) => void) | null }
/** Seconds of a hold, seconds of slow motion while the camera travels, and how far the mouse goes to choose, radians. */
export const SWITCH_RULES = { hold: 0.18, travel: 0.5, reach: 0.06 };

/**
 * A tap passes to the next companion; holding slows time and lets one choose, by moving the mouse (or the stick, or the
 * finger) to a side, or with the keys 1 to 4. Each frame, after `input.update(dt)`: `world.update(dt * switcher.update(dt))`.
 */
export class PartySwitcher {
  readonly slow = new SlowMotion();
  /** The choice is open, and who is marked: up, right, down and left are `party.members` 0 to 3. */
  choosing = false; marked: Combatant | null = null;
  private down = false; private held = 0; private done = false; private x = 0; private y = 0; private travel = 0;
  constructor(readonly party: Party, private readonly input: SwitchInput) {}

  update(dt: number): number {
    const { input, party } = this, on = input.enabled && party.companions.length > 0 && input.holds('switch');
    if (!input.enabled) { this.close(); this.down = false; }
    if (on && !this.down) { this.held = this.x = this.y = 0; this.done = false; }
    if (on && !this.done) {
      this.held += dt; if (!this.choosing && this.held >= SWITCH_RULES.hold) { this.choosing = true; this.marked = null; input.onPick = (slot) => { const c = party.members[slot]; if (c?.alive) { this.pass(c); this.close(); this.done = true; } }; }
      if (this.choosing) this.point();
    } else if (!on && this.down && !this.done) { const to = this.choosing ? this.marked : party.next(); this.close(); if (to) this.pass(to); }
    this.down = on; this.travel = Math.max(0, this.travel - dt);
    return this.slow.update(dt, (on && !this.done) || this.travel > 0);
  }
  private point(): void {
    const { look } = this.input; this.x -= look.yaw; this.y += look.pitch; look.yaw = look.pitch = 0;
    const long = Math.hypot(this.x, this.y), most = SWITCH_RULES.reach * 2.5; if (long > most) { this.x *= most / long; this.y *= most / long; }
    if (long < SWITCH_RULES.reach) return; const c = this.party.members[Math.abs(this.x) > Math.abs(this.y) ? (this.x > 0 ? 1 : 3) : this.y > 0 ? 0 : 2]; if (c?.alive) this.marked = c;
  }
  private pass(to: Combatant): void { if (this.party.control(to)) this.travel = SWITCH_RULES.travel; }
  private close(): void { this.choosing = false; this.marked = null; this.input.onPick = null; }
}
