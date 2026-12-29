import type { Combatant } from '../core/combatant.js';
import { CHOICE_RULES, HoldChoice, type ChoiceInput } from './hold-choice.js';
import type { Party } from './party.js';
import { SlowMotion } from './slow-motion.js';
import { tactics, type TacticDefinition } from './tactics.js';

export type SwitchInput = ChoiceInput<'switch' | 'tactics'>;
/** Seconds of slow motion while the camera travels. */
export const SWITCH_RULES = { travel: 0.5 };

/** A tap makes everyone attack the target of the leader; holding chooses a tactic. The one in use, chosen again, ends. */
export class TacticWheel extends HoldChoice<TacticDefinition, 'switch' | 'tactics'> {
  constructor(private readonly party: Party, input: SwitchInput) { super(input, 'tactics'); }
  get options(): readonly TacticDefinition[] { return tactics.list().slice(0, CHOICE_RULES.most); }
  protected can(t: TacticDefinition): boolean { return this.party.waitOf(t.id) <= 0; }
  protected tap(): void { this.party.command(this.options[0]!.id); }
  protected pick(t: TacticDefinition): void { this.party.command(t.id); }
  /** @internal */ run(dt: number, allowed: boolean): boolean { return this.step(dt, allowed && this.party.companions.length > 0); }
}

/**
 * A tap passes to the next companion; holding slows time and lets one choose. Also has the wheel of `tactics`, that spends
 * the same bar. Each frame, after `input.update(dt)`: `world.update(dt * switcher.update(dt))`.
 */
export class PartySwitcher extends HoldChoice<Combatant, 'switch' | 'tactics'> {
  readonly slow = new SlowMotion(); readonly tactics: TacticWheel;
  private travel = 0;
  constructor(readonly party: Party, input: SwitchInput) { super(input, 'switch'); this.tactics = new TacticWheel(party, input); }
  get options(): readonly Combatant[] { return this.party.members; }

  update(dt: number): number {
    const own = this.step(dt, this.party.companions.length > 0 && !this.tactics.choosing), other = this.tactics.run(dt, !own);
    this.travel = Math.max(0, this.travel - dt); return this.slow.update(dt, own || other || this.travel > 0);
  }
  protected can(c: Combatant): boolean { return c.alive; }
  protected tap(): void { const to = this.party.next(); if (to) this.pick(to); }
  protected pick(to: Combatant): void { if (this.party.control(to)) this.travel = SWITCH_RULES.travel; }
}
