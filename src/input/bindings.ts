export type Action = 'light' | 'heavy' | 'guard' | 'dodge' | 'sprint' | 'jump' | 'crouch' | 'lock' | 'next' | 'previous' | 'spell1' | 'spell2' | 'spell3' | 'spell4' | 'forward' | 'back' | 'left' | 'right';
export type Device = 'keyboard' | 'gamepad' | 'touch';

export interface Bindings {
  /** `KeyboardEvent.code`, or Mouse0 (left), Mouse1 (middle), Mouse2 (right), WheelUp, WheelDown. */
  keyboard: Partial<Record<Action, readonly string[]>>;
  /** Buttons of the standard gamepad mapping. */
  gamepad: Partial<Record<Action, number>>;
  /** While `button` is held, these buttons do something else. */
  gamepadModifier: { button: number; actions: Partial<Record<Action, number>> };
  /** Seconds that turn a tap into a hold: heavy attack, casting on yourself, and running with the dodge button (gamepad and touch). */
  hold: { heavy: number; self: number; sprint: number };
  /** Radians per pixel, and per second for the stick. */
  mouse: number; stick: number; touch: number;
  invertY: boolean; deadZone: number;
  /** One press crouches until the next one. Off: crouched only while held. */
  crouchToggle: boolean;
}
export const DEFAULT_BINDINGS: Readonly<Bindings> = {
  keyboard: {
    forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    light: ['Mouse0'], heavy: ['KeyF'], guard: ['Mouse2'], dodge: ['AltLeft', 'AltRight'], sprint: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], crouch: ['ControlLeft', 'KeyC'],
    lock: ['Mouse1', 'KeyQ'], next: ['WheelDown'], previous: ['WheelUp'], spell1: ['Digit1'], spell2: ['Digit2'], spell3: ['Digit3'], spell4: ['Digit4'],
  },
  gamepad: { jump: 0, dodge: 1, light: 2, heavy: 3, guard: 4, crouch: 10, lock: 11, previous: 14, next: 15 },
  gamepadModifier: { button: 5, actions: { spell1: 0, spell2: 1, spell3: 2, spell4: 3 } },
  hold: { heavy: 0.22, self: 0.25, sprint: 0.25 },
  mouse: 0.0024, stick: 3.2, touch: 0.0062, invertY: false, deadZone: 0.16, crouchToggle: true,
};
