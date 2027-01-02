export type Action = 'light' | 'heavy' | 'guard' | 'dodge' | 'sprint' | 'jump' | 'crouch' | 'prone' | 'reload' | 'cover' | 'mount' | 'grenade' | 'smoke' | 'aid' | 'swap' | 'sight' | 'shoulder' | 'view' | 'camera' | 'arsenal' | 'lock' | 'next' | 'previous' | 'spell1' | 'spell2' | 'spell3' | 'spell4' | 'ability1' | 'ability2' | 'ability3' | 'ability4' | 'switch' | 'tactics' | 'duo' | 'command' | 'forward' | 'back' | 'left' | 'right';
export type Device = 'keyboard' | 'gamepad' | 'touch';

export interface Bindings {
  /** `KeyboardEvent.code`, or Mouse0 (left), Mouse1 (middle), Mouse2 (right), Mouse3 and Mouse4 (sides), WheelUp, WheelDown. */
  keyboard: Partial<Record<Action, readonly string[]>>;
  /** Buttons of the standard gamepad mapping. */
  gamepad: Partial<Record<Action, number | readonly number[]>>;
  /** The same, with a firearm in the hands: these win. */
  gamepadGun: Partial<Record<Action, number | readonly number[]>>;
  /** While `button` is held, these buttons do something else. */
  gamepadModifier: { button: number; actions: Partial<Record<Action, number | readonly number[]>> };
  /** Seconds that turn a tap into a hold: heavy attack, casting on yourself, running with the dodge button (gamepad and touch), and lying down with the crouch button. */
  hold: { heavy: number; self: number; sprint: number; prone: number };
  /** Radians per pixel, and per second for the stick. */
  mouse: number; stick: number; touch: number;
  invertY: boolean; deadZone: number;
  /** One press crouches until the next one. Off: crouched only while held. */
  crouchToggle: boolean;
}
export const DEFAULT_BINDINGS: Readonly<Bindings> = {
  keyboard: {
    forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    light: ['Mouse0'], heavy: ['KeyF'], guard: ['Mouse2'], dodge: ['AltLeft', 'AltRight'], sprint: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], crouch: ['ControlLeft', 'KeyC'], prone: ['KeyZ'],
    reload: ['KeyR'], cover: ['KeyE'], mount: ['KeyT'], grenade: ['KeyG'], smoke: ['KeyU'], aid: ['KeyN'], swap: ['KeyX'], sight: ['KeyV'], shoulder: ['KeyB'], view: ['KeyP'], camera: ['KeyK'], arsenal: ['Tab'],
    lock: ['Mouse1', 'KeyQ'], next: ['WheelDown'], previous: ['WheelUp'], spell1: ['Digit1'], spell2: ['Digit2'], spell3: ['Digit3'], spell4: ['Digit4'],
    // your own, then the ones of the companions
    ability1: ['Digit5'], ability2: ['Digit6'], ability3: ['Digit7'], ability4: ['Digit8'],
    switch: ['KeyH'], tactics: ['KeyY'], duo: ['KeyJ'], command: ['KeyM'],
  },
  gamepad: { jump: 0, dodge: 1, mount: 8, light: [2, 7], heavy: 3, guard: [4, 6], crouch: 10, lock: 11, swap: 12, sight: 13, previous: 14, next: 15, command: 9 },
  gamepadGun: { reload: 2, light: 7, cover: 4 },
  gamepadModifier: { button: 5, actions: { spell1: 0, spell2: 1, spell3: 2, spell4: 3, grenade: 7, smoke: 8, aid: 10, ability1: 12, ability2: 14, ability3: 13, ability4: 15, switch: 4, tactics: 6, duo: 11, view: 9 } },
  hold: { heavy: 0.22, self: 0.25, sprint: 0.25, prone: 0.35 },
  mouse: 0.0024, stick: 3.2, touch: 0.0062, invertY: false, deadZone: 0.16, crouchToggle: true,
};
