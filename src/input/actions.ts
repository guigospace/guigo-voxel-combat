import type { Command } from '../core/types.js';
import type { Action, Bindings } from './bindings.js';

/** Turns pressed and released actions into commands and held states, the same way for every device. */
export class ActionState {
  readonly commands: Command[] = [];
  crouching = false;
  /** The weapon draws as soon as the button goes down (bows). */
  draw = false;
  /** A firearm: the attack button is a trigger. */
  gun = false;
  prone = false;
  /** On a mount: a button that both dodges and gallops waits to know which. Keyboards have one key for each. */
  riding = false;
  /** On a mount that flies. */
  flying = false; private late = false;
  /** Buttons that are not about the fight: camera, menus. */
  onView: ((action: Action) => void) | null = null;
  /** Asks the companion of this place, from 0, to use its ability. */
  /** While someone is being chosen, the keys of the spells and abilities choose. */
  onPick: ((slot: number) => void) | null = null;
  onOrder: ((companion: number) => void) | null = null;
  /** The crouch button found it crouched or lying: only its release, or the hold, decides. */
  private low = false;
  /** Action → what is holding it down (two keys can hold the same action). */
  private readonly held = new Map<Action, Set<string>>();
  private readonly time = new Map<Action, number>();
  /** Holds already spent: a release does nothing more. */
  private readonly spent = new Set<Action>();
  constructor(private readonly bindings: Bindings) {}

  has(action: Action): boolean { return (this.held.get(action)?.size ?? 0) > 0; }
  /** Holding an attack that has a bar. */
  get charging(): boolean { return (this.has('light') && !this.gun) || this.has('heavy'); }
  get sprinting(): boolean { return this.has('sprint') || this.has('dodge') && (this.time.get('dodge') ?? 0) >= this.bindings.hold.sprint; }

  /** Upright again: running, jumping, dodging, or attacking with something that needs standing. */
  stand(): void { this.prone = false; if (this.bindings.crouchToggle) this.crouching = false; }
  /** `quick`: the device has its own heavy button, so light does not wait to know if it is a hold. */
  down(action: Action, source: string, quick = false): void {
    let set = this.held.get(action); if (!set) this.held.set(action, set = new Set());
    const first = set.size === 0; set.add(source);
    if (!first) return;
    this.time.set(action, 0); this.spent.delete(action);
    const pick = this.onPick ? pickOf(action) : -1; if (pick >= 0) { this.spent.add(action); this.onPick!(pick); return; }
    switch (action) {
      case 'light': if (this.gun) { this.commands.push({ type: 'light' }); this.spent.add('light'); } else if (this.draw) { this.commands.push({ type: 'charge' }); this.spent.add('light'); } else if (quick) { this.commands.push({ type: 'light' }); this.spent.add('light'); } break;
      case 'heavy': this.commands.push({ type: 'charge', heavy: true }); break;
      case 'sprint': this.stand(); break;
      case 'reload': case 'sight': case 'swap': case 'cover': case 'mount': case 'aid': this.commands.push({ type: action }); break;
      // who holds something else gets up to throw
      case 'grenade': case 'smoke': if (!this.gun) this.prone = false; break;
      case 'shoulder': case 'view': case 'camera': case 'arsenal': case 'command': this.onView?.(action); break;
      case 'ability1': this.commands.push({ type: 'ability' }); break;
      case 'ability2': case 'ability3': case 'ability4': this.onOrder?.(Number(action.slice(7)) - 2); break;
      case 'prone': this.prone = !this.prone; this.crouching = false; break;
      case 'dodge': if (this.late = this.riding && (source === 'touch' || source.startsWith('pad'))) break; this.commands.push({ type: 'dodge' }); this.stand(); break;
      case 'jump': this.commands.push({ type: action }); this.stand(); break;
      case 'lock': this.commands.push({ type: 'lock' }); break;
      case 'next': this.commands.push({ type: 'lock', direction: 1 }); break;
      case 'previous': this.commands.push({ type: 'lock', direction: -1 }); break;
      case 'crouch': this.low = this.crouching || this.prone; if (!this.low) this.crouching = true; break;
    }
  }
  up(action: Action, source: string): void {
    const set = this.held.get(action);
    if (!set?.delete(source) || set.size) return;
    if (action === 'crouch' && !this.bindings.crouchToggle && !this.prone) this.crouching = false;
    if (this.spent.has(action)) return;
    // a tap: from lying to crouched, from crouched to upright
    if (action === 'crouch' && this.low) { this.crouching = this.prone && this.bindings.crouchToggle; this.prone = false; }
    if (action === 'light') this.commands.push({ type: 'light' });
    if (action === 'dodge' && this.late && (this.time.get('dodge') ?? 0) < this.bindings.hold.sprint) this.commands.push({ type: 'dodge' });
    if (action === 'grenade' || action === 'smoke') this.commands.push({ type: 'throw' });
    const slot = slotOf(action); if (slot >= 0) this.commands.push({ type: 'cast', slot, self: false });
  }
  update(dt: number): void {
    for (const [action, set] of this.held) {
      if (!set.size) continue;
      const t = (this.time.get(action) ?? 0) + dt; this.time.set(action, t);
      if (this.spent.has(action)) continue;
      if (action === 'light' && t >= this.bindings.hold.heavy) { this.spent.add(action); this.commands.push({ type: 'charge', heavy: true }); }
      if (action === 'crouch' && t >= this.bindings.hold.prone) { this.spent.add(action); this.prone = !this.prone; this.crouching = false; }
      const slot = slotOf(action); if (slot >= 0 && t >= this.bindings.hold.self) { this.spent.add(action); this.commands.push({ type: 'cast', slot, self: true }); }
    }
  }
  /** Lets go of everything without doing anything. */
  clear(): void { for (const s of this.held.values()) s.clear(); this.commands.length = 0; if (!this.bindings.crouchToggle) this.crouching = false; }
}
/** Spells, then abilities: 0 to 7. */
const pickOf = (a: Action): number => a.startsWith('ability') ? Number(a.slice(7)) + 3 : slotOf(a);
const slotOf = (a: Action): number => a.startsWith('spell') ? Number(a.slice(5)) - 1 : -1;
