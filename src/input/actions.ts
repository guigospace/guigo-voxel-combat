import type { Command } from '../core/types.js';
import type { Action, Bindings } from './bindings.js';

/** Turns pressed and released actions into commands and held states, the same way for every device. */
export class ActionState {
  readonly commands: Command[] = [];
  crouching = false;
  /** The weapon draws as soon as the button goes down (bows). */
  draw = false;
  /** Action → what is holding it down (two keys can hold the same action). */
  private readonly held = new Map<Action, Set<string>>();
  private readonly time = new Map<Action, number>();
  /** Holds already spent: a release does nothing more. */
  private readonly spent = new Set<Action>();
  constructor(private readonly bindings: Bindings) {}

  has(action: Action): boolean { return (this.held.get(action)?.size ?? 0) > 0; }
  /** Holding an attack that has a bar. */
  get charging(): boolean { return this.has('light') || this.has('heavy'); }
  get sprinting(): boolean { return this.has('sprint') || this.has('dodge') && (this.time.get('dodge') ?? 0) >= this.bindings.hold.sprint; }

  /** `quick`: the device has its own heavy button, so light does not wait to know if it is a hold. */
  down(action: Action, source: string, quick = false): void {
    let set = this.held.get(action); if (!set) this.held.set(action, set = new Set());
    const first = set.size === 0; set.add(source);
    if (!first) return;
    this.time.set(action, 0); this.spent.delete(action);
    switch (action) {
      case 'light': if (this.draw) { this.commands.push({ type: 'charge' }); this.spent.add('light'); } else if (quick) { this.commands.push({ type: 'light' }); this.spent.add('light'); } break;
      case 'heavy': this.commands.push({ type: 'charge', heavy: true }); break;
      case 'sprint': if (this.bindings.crouchToggle) this.crouching = false; break;
      case 'dodge': case 'jump': this.commands.push({ type: action }); if (this.bindings.crouchToggle) this.crouching = false; break;
      case 'lock': this.commands.push({ type: 'lock' }); break;
      case 'next': this.commands.push({ type: 'lock', direction: 1 }); break;
      case 'previous': this.commands.push({ type: 'lock', direction: -1 }); break;
      case 'crouch': this.crouching = this.bindings.crouchToggle ? !this.crouching : true; break;
    }
  }
  up(action: Action, source: string): void {
    const set = this.held.get(action);
    if (!set?.delete(source) || set.size) return;
    if (action === 'crouch' && !this.bindings.crouchToggle) this.crouching = false;
    if (this.spent.has(action)) return;
    if (action === 'light') this.commands.push({ type: 'light' });
    const slot = slotOf(action); if (slot >= 0) this.commands.push({ type: 'cast', slot, self: false });
  }
  update(dt: number): void {
    for (const [action, set] of this.held) {
      if (!set.size) continue;
      const t = (this.time.get(action) ?? 0) + dt; this.time.set(action, t);
      if (this.spent.has(action)) continue;
      if (action === 'light' && t >= this.bindings.hold.heavy) { this.spent.add(action); this.commands.push({ type: 'charge', heavy: true }); }
      const slot = slotOf(action); if (slot >= 0 && t >= this.bindings.hold.self) { this.spent.add(action); this.commands.push({ type: 'cast', slot, self: true }); }
    }
  }
  /** Lets go of everything without doing anything. */
  clear(): void { for (const s of this.held.values()) s.clear(); this.commands.length = 0; if (!this.bindings.crouchToggle) this.crouching = false; }
}
const slotOf = (a: Action): number => a.startsWith('spell') ? Number(a.slice(5)) - 1 : -1;
