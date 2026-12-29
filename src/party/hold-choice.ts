/** What it needs from the input; `PlayerInput` has it. */
export interface ChoiceInput<A extends string> { readonly enabled: boolean; readonly look: { yaw: number; pitch: number }; holds(action: A): boolean; onPick: ((slot: number) => void) | null }
/** Seconds that turn a tap into a hold, and how far the mouse goes to choose, radians. */
export const CHOICE_RULES = { hold: 0.18, reach: 0.06, /** Options at most; the first four also have the keys 1 to 4, and the others the keys of the abilities, 5 to 8. */ most: 8 };
/** Angle of an option from the top, clockwise, radians. At least four places, so that few options stay up, right, down and left. */
export const placeOf = (n: number, count: number): number => (n * Math.PI * 2) / Math.max(4, count);

/** A button that does something with a tap and, held, lets one choose among up to eight: with the mouse, the stick, a finger, or the keys 1 to 8. */
export abstract class HoldChoice<T extends object, A extends string> {
  /** The choice is open, and what is marked: the options go around from the top, clockwise. */
  choosing = false; marked: T | null = null;
  private down = false; private held = 0; private done = false; private x = 0; private y = 0;
  constructor(protected readonly source: ChoiceInput<A>, private readonly action: A) {}
  abstract readonly options: readonly T[];
  protected abstract can(option: T): boolean;
  protected abstract tap(): void;
  protected abstract pick(option: T): void;

  /** True while it wants slow motion. */
  protected step(dt: number, allowed: boolean): boolean {
    const { source } = this, on = source.enabled && allowed && source.holds(this.action);
    if (!source.enabled) { this.close(); this.down = false; }
    if (on && !this.down) { this.held = this.x = this.y = 0; this.done = false; }
    if (on && !this.done) {
      this.held += dt; if (!this.choosing && this.held >= CHOICE_RULES.hold) { this.choosing = true; this.marked = null; source.onPick = (slot) => { const o = this.options[slot]; if (o && this.can(o)) { this.close(); this.done = true; this.pick(o); } }; }
      if (this.choosing) this.point();
    } else if (!on && this.down && !this.done) { const { choosing, marked } = this; this.close(); if (marked) this.pick(marked); else if (!choosing) this.tap(); }
    this.down = on; return on && !this.done;
  }
  private point(): void {
    const { look } = this.source; this.x -= look.yaw; this.y += look.pitch; look.yaw = look.pitch = 0;
    const long = Math.hypot(this.x, this.y), most = CHOICE_RULES.reach * 2.5; if (long > most) { this.x *= most / long; this.y *= most / long; }
    if (long < CHOICE_RULES.reach) return; const places = Math.max(4, this.options.length), o = this.options[(Math.round((Math.atan2(this.x, this.y) / (Math.PI * 2)) * places) + places) % places]; if (o && this.can(o)) this.marked = o;
  }
  private close(): void { if (this.choosing) this.source.onPick = null; this.choosing = false; this.marked = null; }
}
