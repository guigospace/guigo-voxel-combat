import type { Combatant } from '../core/combatant.js';
import { CHOICE_RULES, HoldChoice, type ChoiceInput } from './hold-choice.js';
import type { Party } from './party.js';
import { SlowMotion } from './slow-motion.js';
import { tacticsFor, type TacticDefinition } from './tactics.js';

export type GroupAction = 'switch' | 'tactics' | 'duo';
export type SwitchInput = ChoiceInput<GroupAction>;
/** Seconds of slow motion while the camera travels. */
export const SWITCH_RULES = { travel: 0.5 };

/** A tap makes everyone attack the target of the leader; holding chooses a tactic. The one in use, chosen again, ends. */
export class TacticWheel extends HoldChoice<TacticDefinition, GroupAction> {
  constructor(private readonly party: Party, input: SwitchInput) { super(input, 'tactics'); }
  get options(): readonly TacticDefinition[] { return tacticsFor(this.party.armed).slice(0, CHOICE_RULES.most); }
  protected can(t: TacticDefinition): boolean { return this.party.waitOf(t.id) <= 0; }
  /** With somebody waiting for the sign, the tap is the sign. */
  protected tap(): void { if (!this.party.go()) this.party.command(this.options[0]!.id); }
  protected pick(t: TacticDefinition): void { this.party.command(t.id); }
  /** @internal */ run(dt: number, allowed: boolean): boolean { return this.step(dt, allowed && this.party.companions.length > 0); }
}

/** With the bar full, a tap strikes together with the companion nearest to the target; holding chooses who. */
export class DuoWheel extends HoldChoice<Combatant, GroupAction> {
  private pressed = false;
  constructor(private readonly party: Party, private readonly input: SwitchInput) { super(input, 'duo'); }
  get options(): readonly Combatant[] { return this.party.members; }
  protected can(c: Combatant): boolean { return this.party.union.able(c); }
  protected tap(): void { this.party.union.strike(); }
  protected pick(c: Combatant): void { this.party.union.strike(c); }
  /** @internal */ run(dt: number, allowed: boolean): boolean {
    const { party, input } = this, on = input.enabled && input.holds('duo') && party.companions.length > 0, first = on && !this.pressed; this.pressed = on;
    // says why it cannot
    if (first && !party.union.full) party.union.strike(); return this.step(dt, allowed && party.companions.length > 0 && party.union.full);
  }
}

/**
 * A tap passes to the next companion; holding slows time and lets one choose. Also has the wheels of `tactics` and of the combined attack, that spend
 * the same bar. Each frame, after `input.update(dt)`: `world.update(dt * switcher.update(dt))`.
 */
export class PartySwitcher extends HoldChoice<Combatant, GroupAction> {
  readonly slow = new SlowMotion(); readonly tactics: TacticWheel; readonly duo: DuoWheel;
  private travel = 0;
  constructor(readonly party: Party, input: SwitchInput) { super(input, 'switch'); this.tactics = new TacticWheel(party, input); this.duo = new DuoWheel(party, input); }
  get options(): readonly Combatant[] { return this.party.members; }

  update(dt: number): number {
    const own = this.step(dt, this.party.companions.length > 0 && !this.tactics.choosing && !this.duo.choosing), other = this.tactics.run(dt, !own && !this.duo.choosing) || this.duo.run(dt, !own && !this.tactics.choosing);
    this.travel = Math.max(0, this.travel - dt); return this.slow.update(dt, own || other || this.travel > 0);
  }
  protected can(c: Combatant): boolean { return c.alive; }
  protected tap(): void { const to = this.party.next(); if (to) this.pick(to); }
  protected pick(to: Combatant): void { if (this.party.control(to)) this.travel = SWITCH_RULES.travel; }
}
