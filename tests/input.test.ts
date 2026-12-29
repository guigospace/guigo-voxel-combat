import { beforeEach, describe, expect, it } from 'vitest';
import { CombatWorld, flatArena, weapons, type Combatant, type Command } from '../src/index.js';
import { assignKey, cleanBindings, createPlayerInput, DEFAULT_BINDINGS, keyName, withKeys, type PlayerInput } from '../src/input/index.js';

const fire = (target: EventTarget, type: string, fields: object = {}): void => { target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields)); };
let win: EventTarget, element: EventTarget, pad: { index: number; connected: boolean; axes: number[]; buttons: { pressed: boolean }[] } | null, input: PlayerInput, player: Combatant, commands: Command[];
const frame = (seconds = 1 / 60, yaw = 0): void => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { input.update(1 / 60); input.apply(player, yaw, 0); } };
beforeEach(() => {
  win = new EventTarget(); pad = null; const doc = Object.assign(new EventTarget(), { defaultView: win, hidden: false, pointerLockElement: null });
  element = Object.assign(new EventTarget(), { ownerDocument: doc });
  input = createPlayerInput({ element: element as HTMLElement, touch: false, gamepads: () => [pad as unknown as Gamepad | null] });
  player = new CombatWorld({ arena: flatArena() }).spawn({ team: 'player' }); commands = []; player.press = (c) => { commands.push(c); };
});
const press = (code: string): void => fire(win, 'keydown', { code }), release = (code: string): void => fire(win, 'keyup', { code });
const newPad = (): NonNullable<typeof pad> => pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };

describe('keyboard and mouse', () => {
  it('tells a tap from a hold', () => {
    fire(element, 'mousedown', { button: 0 }); frame(0.1); fire(win, 'mouseup', { button: 0 }); frame();
    expect(commands).toEqual([{ type: 'light' }]);
    fire(element, 'mousedown', { button: 0 }); frame(0.4); expect(player.intent.charge).toBe(true); fire(win, 'mouseup', { button: 0 }); frame();
    expect(commands.slice(1)).toEqual([{ type: 'charge', heavy: true }]);
  });
  it('casts on the target with a tap and on yourself with a hold', () => {
    press('Digit2'); frame(0.1); release('Digit2'); frame(); press('Digit3'); frame(0.4); release('Digit3'); frame();
    expect(commands).toEqual([{ type: 'cast', slot: 1, self: false }, { type: 'cast', slot: 2, self: true }]);
  });
  it('moves in the axes of the camera', () => {
    press('KeyW'); frame(1 / 60, Math.PI / 2); expect(player.intent.x).toBeCloseTo(1); expect(player.intent.z).toBeCloseTo(0); release('KeyW');
    press('KeyD'); frame(1 / 60, 0); expect(player.intent.x).toBeCloseTo(-1); expect(player.intent.z).toBeCloseTo(0);
    press('KeyW'); frame(); expect(Math.hypot(player.intent.x, player.intent.z)).toBeCloseTo(1);
  });
  it('turns the camera: right lowers the yaw, up raises the pitch', () => { fire(win, 'mousemove', { movementX: 10, movementY: -10 }); input.update(1 / 60); expect(input.look.yaw).toBeLessThan(0); expect(input.look.pitch).toBeGreaterThan(0); input.update(1 / 60); expect(input.look.yaw).toBeCloseTo(0); });
  it('dodges with Alt and runs with Shift, at once', () => {
    press('AltLeft'); frame(); expect(commands).toEqual([{ type: 'dodge' }]); expect(player.intent.sprint).toBe(false); release('AltLeft');
    press('ShiftLeft'); frame(); expect(commands).toHaveLength(1); expect(player.intent.sprint).toBe(true); release('ShiftLeft'); frame(); expect(player.intent.sprint).toBe(false);
  });
  it('does not let Alt open the menu of the browser', () => {
    for (const type of ['keydown', 'keyup']) { const e = Object.assign(new Event(type, { cancelable: true }), { code: 'AltLeft' }); win.dispatchEvent(e); expect(e.defaultPrevented, type).toBe(true); }
    const e = Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyD', repeat: true }); win.dispatchEvent(e); expect(e.defaultPrevented).toBe(true); frame(); expect(player.intent.x).toBeCloseTo(0);
  });
  it('draws the bow as soon as the button goes down', () => {
    player.weapon = weapons.get('bow'); frame(); fire(element, 'mousedown', { button: 0 }); frame(); expect(commands).toEqual([{ type: 'charge' }]); expect(player.intent.charge).toBe(true);
    fire(win, 'mouseup', { button: 0 }); frame(); expect(commands).toHaveLength(1); expect(player.intent.charge).toBe(false);
  });
  it('changes target with the wheel', () => { fire(element, 'wheel', { deltaY: 5 }); frame(); expect(commands).toEqual([{ type: 'lock', direction: 1 }]); });
  it('lets go of everything when the window loses focus', () => { press('KeyW'); fire(element, 'mousedown', { button: 2 }); press('Digit1'); frame(); expect(player.intent.guard).toBe(true); fire(win, 'blur'); frame(0.5); expect(player.intent.guard).toBe(false); expect(player.intent.z).toBeCloseTo(0); expect(commands).toEqual([]); });
});

describe('gamepad', () => {
  it('maps buttons, and the modifier turns them into spells', () => {
    const p = newPad(); p.buttons[2]!.pressed = true; frame(); p.buttons[2]!.pressed = false; frame(); expect(commands).toEqual([{ type: 'light' }]); expect(input.device).toBe('gamepad');
    p.buttons[5]!.pressed = p.buttons[1]!.pressed = true; frame(0.1); p.buttons[5]!.pressed = p.buttons[1]!.pressed = false; frame();
    expect(commands.slice(1)).toEqual([{ type: 'cast', slot: 1, self: false }]);
  });
  it('ignores the dead zone', () => { const p = newPad(); p.axes = [0.1, -0.1, 0, 0]; frame(); expect(player.intent.z).toBeCloseTo(0); p.axes = [0, -1, 0, 0]; frame(); expect(player.intent.z).toBeCloseTo(1); });
  it('changes target once per flick', () => { const p = newPad(); player.lock = player; p.axes = [0, 0, 1, 0]; frame(0.3); expect(commands).toEqual([{ type: 'lock', direction: 1 }]); });
  it('lets go when unplugged', () => { const p = newPad(); p.buttons[4]!.pressed = true; frame(); expect(player.intent.guard).toBe(true); pad = null; frame(); expect(player.intent.guard).toBe(false); });
});

describe('firearms and lying down', () => {
  const tap = (code: string): void => { press(code); frame(0.1); release(code); frame(); };
  it('the attack button becomes a trigger, without charging', () => {
    player.weapon = weapons.get('smg'); frame(); fire(element, 'mousedown', { button: 0 }); frame(0.6); expect(player.intent.trigger).toBe(true); expect(player.intent.charge).toBe(false); expect(commands).toEqual([{ type: 'light' }]);
    fire(win, 'mouseup', { button: 0 }); frame(); expect(player.intent.trigger).toBe(false); expect(commands).toHaveLength(1);
  });
  it('reloads, changes sight and weapon', () => { tap('KeyR'); tap('KeyV'); tap('KeyX'); expect(commands).toEqual([{ type: 'reload' }, { type: 'sight' }, { type: 'swap' }]); });
  it('a tap crouches and a hold lies down; then a tap crouches and a hold stands', () => {
    const now = (): string => (player.intent.prone ? 'prone' : player.intent.crouch ? 'crouch' : 'stand');
    tap('KeyC'); expect(now()).toBe('crouch'); tap('KeyC'); expect(now()).toBe('stand');
    press('KeyC'); frame(0.5); expect(now()).toBe('prone'); release('KeyC'); frame(); expect(now()).toBe('prone');
    tap('KeyC'); expect(now()).toBe('crouch'); press('KeyC'); frame(0.5); release('KeyC'); frame(); expect(now()).toBe('prone');
    press('KeyC'); frame(0.5); release('KeyC'); frame(); expect(now()).toBe('stand');
    tap('KeyZ'); expect(now()).toBe('prone'); press('Space'); frame(); release('Space'); expect(now()).toBe('stand');
  });
  it('attacking with a sword gets up; shooting does not', () => {
    tap('KeyZ'); fire(element, 'mousedown', { button: 0 }); frame(0.1); fire(win, 'mouseup', { button: 0 }); frame(); expect(player.intent.prone).toBe(false);
    player.weapon = weapons.get('rifle'); frame(); tap('KeyZ'); fire(element, 'mousedown', { button: 0 }); frame(0.1); expect(player.intent.prone).toBe(true);
  });
  it('tells the game about the camera buttons and stands up for a new game', () => { const seen: string[] = []; input.onView = (a) => seen.push(a); tap('KeyK'); tap('KeyB'); expect(seen).toEqual(['camera', 'shoulder']); tap('KeyZ'); input.reset(); frame(); expect(player.intent.prone).toBe(false); });
  it('the gamepad reloads with X only with a gun, and shoots with the right trigger', () => {
    const p = newPad(); player.weapon = weapons.get('rifle'); frame(); p.buttons[2]!.pressed = true; frame(); p.buttons[2]!.pressed = false; frame(); expect(commands).toEqual([{ type: 'reload' }]);
    p.buttons[7]!.pressed = true; frame(); expect(player.intent.trigger).toBe(true);
  });
  it('a grenade is held to aim and leaves when the button goes up, but not when the window loses focus', () => {
    press('KeyG'); frame(0.5); expect(player.intent.throw).toBe(true); expect(commands).toEqual([]); release('KeyG'); frame(); expect(player.intent.throw).toBe(false); expect(commands).toEqual([{ type: 'throw' }]);
    press('KeyG'); frame(0.5); fire(win, 'blur'); frame(); expect(player.intent.throw).toBe(false); expect(commands).toHaveLength(1);
    const p = newPad(); player.weapon = weapons.get('rifle'); frame(); p.buttons[5]!.pressed = true; frame(); p.buttons[7]!.pressed = true; frame(); expect(player.intent.throw).toBe(true); expect(player.intent.trigger).toBe(false); p.buttons[5]!.pressed = p.buttons[7]!.pressed = false; frame(); expect(commands[1]).toEqual({ type: 'throw' });
  });
  it('rides: T climbs on, and aiming to a side does not turn the horse', () => {
    press('KeyT'); frame(); expect(commands).toEqual([{ type: 'mount' }]); release('KeyT');
    player.mount = { yaw: 0 } as Combatant; press('KeyW'); frame(1 / 60, Math.PI / 2); expect(player.intent.x).toBeCloseTo(1);
    fire(element, 'mousedown', { button: 2 }); frame(1 / 60, Math.PI / 2); expect(player.intent.x).toBeCloseTo(0); expect(player.intent.z).toBeCloseTo(1);
  });
  it('locks with the middle button and throws with G', () => {
    fire(element, 'mousedown', { button: 1 }); frame(); expect(commands).toEqual([{ type: 'lock' }]); fire(win, 'mouseup', { button: 1 });
    press('KeyG'); frame(0.2); expect(player.intent.throw).toBe(true); release('KeyG'); frame(); expect(commands.slice(1)).toEqual([{ type: 'throw' }]);
  });
});
describe('chosen keys', () => {
  it('moves a button from one action to another, side buttons too', () => {
    const { keyboard } = input.bindings; expect(assignKey(keyboard, 'grenade', 'Mouse3')).toBeNull(); expect(assignKey(keyboard, 'reload', 'Mouse1', 'KeyR')).toBe('lock'); expect(keyboard.lock).toEqual(['KeyQ']); expect(keyboard.reload).toEqual(['Mouse1']); input.rebind();
    fire(element, 'mousedown', { button: 3 }); frame(); expect(player.intent.throw).toBe(true); fire(win, 'mouseup', { button: 3 }); fire(element, 'mousedown', { button: 1 }); frame(); expect(commands).toEqual([{ type: 'throw' }, { type: 'reload' }]);
    // the defaults of everybody else stay as they were
    expect(DEFAULT_BINDINGS.keyboard.lock).toEqual(['Mouse1', 'KeyQ']);
  });
  it('reads saved keys without trusting them', () => {
    expect(cleanBindings('x')).toEqual({}); const b = cleanBindings({ keyboard: { light: ['Mouse4', 'Escape', 7, '<b>'], jump: ['Mouse4', 'KeyJ'], forward: [] }, mouse: 99, invertY: 'yes' });
    expect(b.keyboard!.jump).toEqual(['Mouse4', 'KeyJ']); expect(b.keyboard!.light).toEqual([]); expect(b.keyboard!.forward).toEqual([]); expect(b.keyboard!.lock).toEqual(['Mouse1', 'KeyQ']); expect(b.mouse).toBe(0.01); expect(b.invertY).toBeUndefined();
  });
  it('writes the hints with the keys in use', () => {
    expect(keyName('Mouse3')).toBe('Botão lateral 1'); expect(keyName('KeyG')).toBe('G'); expect(withKeys('Segurar {1:grenade}: {lock}', { keyboard: { grenade: ['Mouse4'], lock: ['Mouse1', 'KeyQ'] } })).toBe('Segurar Botão lateral 2: Botão do meio ou Q'); expect(withKeys('{lock}', { keyboard: {} })).toBe('—');
  });
});

describe('on a mount', () => {
  it('a tap on the button that gallops dodges, and a hold only gallops', () => {
    const p = newPad(); player.mount = player; frame(); p.buttons[1]!.pressed = true; frame(0.1); expect(commands).toEqual([]); p.buttons[1]!.pressed = false; frame(0.05); expect(commands).toEqual([{ type: 'dodge' }]);
    p.buttons[1]!.pressed = true; frame(0.5); expect(player.intent.sprint).toBe(true); p.buttons[1]!.pressed = false; frame(0.05); expect(commands).toHaveLength(1);
    press('AltLeft'); frame(); expect(commands).toHaveLength(2); release('AltLeft'); frame(); expect(commands).toHaveLength(2); player.mount = null;
  });
});
