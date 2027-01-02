import { forward } from '../core/types.js';
import type { Combatant } from '../core/combatant.js';
import { ActionState } from './actions.js';
import { DEFAULT_BINDINGS, type Action, type Bindings, type Device } from './bindings.js';
import { TouchControls } from './touch.js';
import type { CommandControls } from './command-controls.js';

export interface PlayerInputOptions {
  /** Usually the canvas. Receives the mouse and the fingers. */
  element: HTMLElement;
  bindings?: Partial<Bindings>;
  /** On-screen controls: 'auto' (default) shows them on the first touch or on phones. */
  touch?: boolean | 'auto';
  /** Asks to capture the mouse on click. Default true. */
  pointerLock?: boolean;
  gamepads?: () => readonly (Gamepad | null)[];
}

/** Keyboard and mouse, gamepad and touch, all producing the same intent. Once per frame: `update(dt)`, turn the camera by `look`, then `apply`. */
export class PlayerInput {
  readonly bindings: Bindings;
  /** Camera turn since the last `update`, radians, ready to add to its yaw and pitch. */
  readonly look = { yaw: 0, pitch: 0 };
  /** Wanted movement seen from the camera: right and forward, length 0 to 1. */
  readonly move = { x: 0, y: 0 };
  /** Off: ignores everything (menus). */
  enabled = true;
  onDevice: ((device: Device) => void) | null = null;
  /** Buttons that do not go to the combatant: `shoulder` (which side the camera is on), `view` (first or third person) and `camera` (its panel). */
  set onView(run: ((action: Action) => void) | null) { this.actions.onView = run; }
  /** The buttons of the abilities of the companions: `input.onOrder = (n) => party.order(n)`. */
  set onOrder(run: ((companion: number) => void) | null) { this.actions.onOrder = run; }
  /** Set while a companion is being chosen (see `PartySwitcher`). */
  get onPick(): ((slot: number) => void) | null { return this.actions.onPick; }
  set onPick(run: ((slot: number) => void) | null) { this.actions.onPick = run; }
  /** This button is down now. */
  holds(action: Action): boolean { return this.actions.has(action); }
  /** Upright: the player passed to another character. */
  stand(): void { this.actions.prone = this.actions.crouching = false; }
  /** While set, every device goes to it and the combatant stands still: the view from above. */
  get commander(): CommandControls | null { return this.commanding; }
  set commander(c: CommandControls | null) {
    if (c === this.commanding) return; const pad = this.findPad(); this.release(); this.commanding = c;
    // what is down now only counts after being let go
    this.swallowed.clear(); if (pad) for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i]!.pressed) this.swallowed.add(i);
    if (this.touch) this.touch.visible = !c && this.current === 'touch'; c?.begin(this.current);
  }
  private commanding: CommandControls | null = null; private readonly swallowed = new Set<number>();
  private current: Device = 'keyboard';
  private readonly actions: ActionState; private readonly touch: TouchControls | null = null;
  private readonly undo: (() => void)[] = [];
  private mouseX = 0; private mouseY = 0; private lockFailed = false;
  /** Gamepad button → the action it started, so that letting go of the modifier first does not leave it stuck. */
  private readonly pad = new Map<number, Action>();
  private flicked = false; private padIndex = -1;
  private readonly keys = new Map<string, Action>();
  private readonly element: HTMLElement; private readonly gamepads: () => readonly (Gamepad | null)[];

  constructor(options: PlayerInputOptions) {
    const element = this.element = options.element, doc = element.ownerDocument, win = doc.defaultView ?? globalThis.window;
    this.bindings = { ...DEFAULT_BINDINGS, ...options.bindings }; this.bindings.keyboard = Object.fromEntries(Object.entries(this.bindings.keyboard).map(([a, codes]) => [a, [...codes ?? []]])); this.actions = new ActionState(this.bindings);
    this.gamepads = options.gamepads ?? (() => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []));
    this.rebind();
    const on = (target: EventTarget, type: string, run: (e: never) => void, passive = true): void => { target.addEventListener(type, run as (e: Event) => void, { passive }); this.undo.push(() => target.removeEventListener(type, run as (e: Event) => void)); };
    const key = (code: string, down: boolean): boolean => {
      const above = this.commanding; if (above && !/^(Mouse|Wheel)/.test(code)) { if (down && !this.enabled) return false; if (down) this.setDevice('keyboard'); return above.key(code, down); }
      const action = this.keys.get(code); if (!action) return false;
      if (down) { if (!this.enabled) return false; this.setDevice('keyboard'); this.actions.down(action, code, this.bindings.hold.heavy <= 0); } else this.actions.up(action, code);
      return true;
    };
    // repeats too: Alt held together with D or the arrows is a shortcut of the browser
    on(win, 'keydown', (e: KeyboardEvent) => { if (typing(e.target)) return; if (e.repeat ? this.enabled && (this.commanding !== null || this.keys.has(e.code)) : key(e.code, true)) e.preventDefault(); }, false);
    // letting go of Alt would open the menu of the browser
    on(win, 'keyup', (e: KeyboardEvent) => { if (key(e.code, false) && !typing(e.target)) e.preventDefault(); }, false);
    const capture = options.pointerLock !== false && typeof element.requestPointerLock === 'function', captured = (): boolean => !capture || this.lockFailed || doc.pointerLockElement === element;
    on(element, 'mousedown', (e: MouseEvent) => {
      if (this.current === 'touch' && (e as { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities?.firesTouchEvents) return;
      e.preventDefault(); if (!this.enabled) return;
      if (!captured()) { this.setDevice('keyboard'); this.capture(); return; }
      // browsers refuse the lock for a moment after Esc: try again at the next click
      if (capture && this.lockFailed && doc.pointerLockElement !== element) this.capture();
      if (this.commanding) { this.setDevice('keyboard'); this.spot(e); this.commanding.button(e.button, true); return; }
      key(`Mouse${e.button}`, true);
    }, false);
    // the side buttons would leave the page
    on(win, 'mouseup', (e: MouseEvent) => { if (this.commanding) this.commanding.button(e.button, false); else key(`Mouse${e.button}`, false); if (e.button > 2 && this.enabled) e.preventDefault(); }, false);
    on(element, 'auxclick', (e: Event) => { e.preventDefault(); }, false);
    on(win, 'mousemove', (e: MouseEvent) => { if (captured() && this.enabled && this.commanding) { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) this.setDevice('keyboard'); if (doc.pointerLockElement === element) this.commanding.mouse(e.movementX || 0, e.movementY || 0); else this.spot(e); } else if (captured() && this.enabled) { this.mouseX += e.movementX || 0; this.mouseY += e.movementY || 0; } });
    let wheel = 0;
    on(element, 'wheel', (e: WheelEvent) => { e.preventDefault(); if (this.commanding) { if (this.enabled) this.commanding.scroll(e.deltaY); return; } if (!captured() || e.timeStamp - wheel < 160) return; wheel = e.timeStamp; const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'; key(code, true); key(code, false); }, false);
    on(element, 'contextmenu', (e: Event) => { e.preventDefault(); }, false);
    on(win, 'blur', () => this.release());
    on(doc, 'visibilitychange', () => { if (doc.hidden) this.release(); });
    on(doc, 'pointerlockchange', () => { if (doc.pointerLockElement !== element) this.release(); else this.lockFailed = false; });
    for (const [type, phase] of [['pointerdown', 'down'], ['pointermove', 'move'], ['pointerup', 'up'], ['pointercancel', 'cancel']] as const) on(element, type, (e: PointerEvent) => { if (!this.commanding || !this.enabled || e.pointerType !== 'touch') return; this.setDevice('touch'); const b = element.getBoundingClientRect(); this.commanding.finger(phase, e.pointerId, e.clientX - b.left, e.clientY - b.top); });
    if (options.touch !== false) {
      this.touch = new TouchControls(element, this.actions, () => this.setDevice('touch'));
      if (options.touch === true || win.matchMedia?.('(hover: none) and (pointer: coarse)').matches) this.setDevice('touch');
    }
  }
  /** Takes the mouse. Call it on the click that starts or resumes the game, so that the next click is already a blow. */
  capture(): void {
    if (this.current === 'touch' || typeof this.element.requestPointerLock !== 'function') return;
    try { (this.element.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => { this.lockFailed = true; }); } catch { this.lockFailed = true; }
  }
  /** What the player used last. The interface shows its buttons. */
  get device(): Device { return this.current; }
  /** On-screen button of an action, to draw cooldowns on it. Null without touch controls. */
  touchButton(action: Action): HTMLElement | null { return this.touch?.buttons.get(action) ?? null; }
  /** Goes up when the keys change: who shows them reads them again. */
  version = 0;
  /** Call after changing `bindings.keyboard`. */
  rebind(): void { this.version++; this.release(); this.keys.clear(); for (const [action, codes] of Object.entries(this.bindings.keyboard)) for (const c of codes ?? []) this.keys.set(c, action as Action); }

  /** Where the free mouse is. */
  private spot(e: MouseEvent): void { if (this.element.ownerDocument.pointerLockElement === this.element) return; const b = this.element.getBoundingClientRect(); this.commanding?.mouse(e.movementX || 0, e.movementY || 0, { x: e.clientX - b.left, y: e.clientY - b.top }); }
  update(dt: number): void {
    if (this.commanding) {
      const pad = this.enabled ? this.findPad() : null, above = this.commanding; this.actions.clear(); this.look.yaw = this.look.pitch = this.move.x = this.move.y = this.mouseX = this.mouseY = 0; if (this.touch) { this.touch.lookX = this.touch.lookY = this.touch.x = this.touch.y = 0; }
      if (!this.enabled) return; if (pad && (pad.buttons.some((b, i) => b.pressed && !this.swallowed.has(i)) || pad.axes.slice(0, 4).some((v) => Math.abs(v) > 0.4))) this.setDevice('gamepad'); above.update(dt, pad); return;
    }
    const b = this.bindings, flip = b.invertY ? -1 : 1, a = this.actions;
    let x = Number(a.has('right')) - Number(a.has('left')), y = Number(a.has('forward')) - Number(a.has('back'));
    // turning right lowers the yaw; looking up raises the pitch
    let yaw = -this.mouseX * b.mouse, pitch = -this.mouseY * b.mouse * flip; this.mouseX = this.mouseY = 0;
    if (this.touch) { yaw -= this.touch.lookX * b.touch; pitch -= this.touch.lookY * b.touch * flip; this.touch.lookX = this.touch.lookY = 0; if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; } }
    const pad = this.enabled ? this.readPad() : null;
    if (pad) {
      const [lx, ly] = this.stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0), [rx, ry] = this.stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
      if (lx || ly) { x = lx; y = -ly; this.setDevice('gamepad'); }
      if (rx || ry) { this.setDevice('gamepad'); yaw -= rx * Math.abs(rx) * b.stick * dt; pitch -= ry * Math.abs(ry) * b.stick * 0.7 * dt * flip; }
      this.flickX = rx;
    } else this.flickX = 0;
    if (!this.enabled) { this.look.yaw = this.look.pitch = this.move.x = this.move.y = 0; a.clear(); return; }
    const n = Math.max(1, Math.hypot(x, y));
    this.move.x = x / n; this.move.y = y / n; this.look.yaw = yaw; this.look.pitch = pitch; a.update(dt);
  }
  private flickX = 0;
  /** Writes what the player wants in the combatant. `yaw` and `pitch` are where the camera looks. */
  apply(c: Combatant, yaw: number, pitch: number, aim?: { yaw: number; pitch: number; face?: boolean }): void {
    const a = this.actions, i = c.intent, m = c.mount, free = m !== null && (a.has('guard') || c.attack !== null || (c.gun?.hot ?? 0) > 0),
      // riding, who aims or strikes to a side keeps steering from the point of view of the mount
      [fx, fz] = forward(free ? m.yaw : yaw), { x, y } = this.move;
    // the right of the camera is a quarter turn less: (-cos, sin)
    i.x = fx * y - fz * x; i.z = fz * y + fx * x;
    i.aimYaw = aim?.yaw ?? yaw; i.aimPitch = aim?.pitch ?? pitch; i.face = aim?.face === true;
    i.guard = a.has('guard'); a.draw = c.weapon?.draw ?? false; a.gun = c.gun !== null; a.riding = c.mount !== null; i.trigger = a.gun && a.has('light'); i.charge = a.charging; i.smoke = a.has('smoke'); i.throw = i.smoke || a.has('grenade');
    // only firearms fight lying down
    const wings = m?.ride?.definition.fly !== undefined; a.flying = wings; i.rise = wings ? Number(a.has('jump')) - Number(a.has('crouch') || a.has('prone')) : 0;
    if (c.mount) a.stand();
    if (a.prone && !a.gun && (i.guard || a.commands.some((o) => o.type !== 'lock' && o.type !== 'swap'))) a.stand();
    i.sprint = a.sprinting; i.crouch = a.crouching && !i.sprint; i.prone = a.prone; this.touch?.show((a.gun || c.party) && !c.mount, a.gun, c.loadout.length > 1, c.grenade !== null, c.mount !== null || c.steed?.alive === true, c.party, c.smokes > 0, c.blocks > 0);
    // flicking the right stick changes target
    if (c.lock && Math.abs(this.flickX) > 0.8) { if (!this.flicked) c.press({ type: 'lock', direction: this.flickX > 0 ? 1 : -1 }); this.flicked = true; } else if (Math.abs(this.flickX) < 0.4) this.flicked = false;
    for (const command of a.commands) c.press(command);
    a.commands.length = 0;
  }
  /** `strength` 0 to 1. */
  rumble(strength: number, seconds: number): void {
    if (this.current === 'touch') { if (typeof navigator !== 'undefined') navigator.vibrate?.(Math.round(seconds * 1000 * Math.min(1, strength + 0.2))); return; }
    if (this.current !== 'gamepad') return;
    const actuator = (this.gamepads()[this.padIndex] as { vibrationActuator?: GamepadHapticActuator } | null | undefined)?.vibrationActuator;
    void actuator?.playEffect?.('dual-rumble', { duration: seconds * 1000, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.7) })?.catch?.(() => undefined);
  }
  /** For a new game: lets go of everything and stands up. */
  reset(): void { this.release(); this.actions.prone = this.actions.crouching = false; }
  /** Lets go of every button. */
  release(): void { this.actions.clear(); this.pad.clear(); this.mouseX = this.mouseY = 0; this.move.x = this.move.y = 0; this.touch?.release(); }
  dispose(): void { this.release(); for (const f of this.undo) f(); this.touch?.dispose(); this.onDevice = null; const doc = this.element.ownerDocument; if (doc.pointerLockElement === this.element) doc.exitPointerLock(); }

  private setDevice(d: Device): void {
    if (d === this.current) return;
    this.current = d; if (this.touch) this.touch.visible = d === 'touch' && !this.commanding; this.onDevice?.(d);
  }
  private stick(x: number, y: number): [number, number] { const l = Math.hypot(x, y), d = this.bindings.deadZone; if (!(l > d)) return [0, 0]; const k = Math.min(1, (l - d) / (0.96 - d)) / l; return [x * k, y * k]; }
  private findPad(): Gamepad | null { const all = this.gamepads(); return all[this.padIndex] ?? all.find((p) => p?.connected) ?? null; }
  private readPad(): Gamepad | null {
    const pad = this.findPad();
    if (!pad) { for (const [i, action] of this.pad) this.actions.up(action, `pad${i}`); this.pad.clear(); return null; }
    this.padIndex = pad.index;
    const { gamepad, gamepadGun, gamepadModifier: m } = this.bindings, shifted = Boolean(pad.buttons[m.button]?.pressed);
    for (let i = 0; i < pad.buttons.length; i++) {
      const down = pad.buttons[i]!.pressed, active = this.pad.get(i); if (this.swallowed.has(i)) { if (down) continue; this.swallowed.delete(i); }
      if (down && active === undefined) {
        // LB goes down in the air: the stick that crouches is busy steering
        const action = this.actions.flying && !shifted && i === 4 ? 'crouch' : (shifted ? find(m.actions, i) : undefined) ?? (this.actions.gun ? find(gamepadGun, i) : undefined) ?? find(gamepad, i);
        if (i !== m.button) { if (!action) continue; this.setDevice('gamepad'); this.pad.set(i, action); this.actions.down(action, `pad${i}`, true); }
      } else if (!down && active !== undefined) { this.pad.delete(i); this.actions.up(active, `pad${i}`); }
    }
    return pad;
  }
}
const find = (map: Partial<Record<Action, number | readonly number[]>>, button: number): Action | undefined => { for (const k in map) { const b = map[k as Action]; if (typeof b === 'number' ? b === button : b?.includes(button)) return k as Action; } return undefined; };
const typing = (t: EventTarget | null): boolean => { const e = t as HTMLElement | null; return Boolean(e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName ?? '') || e.isContentEditable)); };
export const createPlayerInput = (options: PlayerInputOptions): PlayerInput => new PlayerInput(options);
