import { beforeEach, describe, expect, it } from 'vitest';
import { CombatWorld, CommandView, VIEW_COMMANDS, flatArena, Party, weapons, type Combatant } from '../src/index.js';
import { CommandControls, createPlayerInput, type CommandScreen, type PlayerInput } from '../src/input/index.js';

const fire = (target: EventTarget, type: string, fields: object = {}): void => { target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields)); };
const at = (x: number, z: number) => ({ x, y: 0, z }), B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
let win: EventTarget, element: EventTarget, pad: { index: number; connected: boolean; axes: number[]; buttons: { pressed: boolean }[] } | null, input: PlayerInput, world: CombatWorld, player: Combatant, party: Party, view: CommandView, controls: CommandControls, near: Combatant, far: Combatant, asked: number;
/** Ten pixels per metre, seen straight from above, the leader in the middle of 800 x 600. */
const pixel = (c: { x: number; z: number }) => ({ x: 400 - c.x * 10, y: 300 - c.z * 10 });
const frame = (seconds = 1 / 60): void => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { input.update(1 / 60); view.update(1 / 60); input.apply(player, 0, 0); } };
const tap = (b: number, seconds = 1 / 60): void => { pad!.buttons[b]!.pressed = true; frame(seconds); pad!.buttons[b]!.pressed = false; frame(); };
const orderOf = (n: number): { id: string; target: Combatant | null; signal: boolean } | null => { const o = party.brainOf(party.companions[n]!).orders.queue.at(-1); return o ? { id: o.definition.id, target: o.target, signal: o.signal } : null; };
beforeEach(() => {
  win = new EventTarget(); const doc = Object.assign(new EventTarget(), { defaultView: win, hidden: false, pointerLockElement: null }); element = Object.assign(new EventTarget(), { ownerDocument: doc, clientWidth: 800, clientHeight: 600, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) });
  pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }; input = createPlayerInput({ element: element as HTMLElement, touch: false, gamepads: () => [pad as unknown as Gamepad | null] });
  world = new CombatWorld({ arena: flatArena(80), seed: 5 }); player = world.spawn({ team: 'player', name: 'Cora', height: 1.72, weapon: weapons.get('sword1H') }); party = new Party(world, player); for (const r of ['guardian', 'duelist', 'marksman']) party.add(r);
  const still = { think() { /* stands there */ } }; near = world.spawn({ team: 'enemies', name: 'Perto', position: at(2, 8), brain: still }); far = world.spawn({ team: 'enemies', name: 'Longe', position: at(-6, 16), brain: still }); for (const e of [near, far]) e.awareness.set(player.id, 1); world.update(1 / 60);
  asked = 0; view = new CommandView(party); const seen = (x: number, y: number) => { for (const c of world.combatants) { const p = pixel(c.position); if (Math.hypot(p.x - x, p.y - y) < 9) return c; } return null; };
  const screen: CommandScreen = { width: 800, height: 600, pick: (x, y) => { const who = seen(x, y); return { at: who ? { ...who.position } : at((400 - x) / 10, (300 - y) / 10), who }; }, inside: (x0, y0, x1, y1) => party.companions.filter((c) => { const p = pixel(c.position); return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; }) };
  controls = new CommandControls(view, screen, input.bindings); view.onChange = (open) => { input.commander = open ? controls : null; }; input.onView = (a) => { if (a === 'command') { asked++; view.toggle(0); } };
});

describe('gamepad', () => {
  beforeEach(() => { frame(); tap(B.start); frame(0.1); });
  it('opens and closes with Start, once each', () => { expect(view.open).toBe(true); expect(controls.device).toBe('gamepad'); tap(B.start); frame(0.1); expect(view.open).toBe(false); expect(asked).toBe(1); tap(B.start); expect(view.open).toBe(true); });
  it('three presses: who, on whom, go', () => {
    tap(B.left); expect(view.selected).toEqual([party.companions[0]]); tap(B.rb); const first = view.cursor.who!; expect([near, far]).toContain(first); tap(B.a); expect(orderOf(0)).toMatchObject({ id: 'attack', target: first });
    tap(B.down); tap(B.rb); const second = view.cursor.who!; expect(second).not.toBe(first); tap(B.a); expect(orderOf(1)).toMatchObject({ id: 'attack', target: second }); expect(orderOf(0)?.target).toBe(first);
  });
  it('moves the cursor with the stick and sends them there', () => { tap(B.right); pad!.axes = [0, -1, 0, 0]; frame(0.3); pad!.axes = [0, 0, 0, 0]; frame(); tap(B.a); expect(orderOf(2)?.id).toBe('move'); expect(party.brainOf(party.companions[2]!).orders.queue[0]!.at!.z).toBeGreaterThan(2); });
  it('every other command is a hold and a tilt away', () => {
    tap(B.left); tap(B.rb); pad!.buttons[B.y]!.pressed = true; frame(0.25); const w = controls.wheel!; expect(w.kind).toBe('act'); const n = w.options.findIndex((o) => o.id === 'flank'), a = (n / Math.max(4, w.options.length)) * Math.PI * 2; pad!.axes = [Math.sin(a), -Math.cos(a), 0, 0]; frame(0.05); expect(w.marked).toBe(n); expect(view.preview()!.moves[0]).toMatchObject({ who: party.companions[0], does: 'flank' }); expect(orderOf(0)).toBeNull(); pad!.axes = [0, 0, 0, 0]; pad!.buttons[B.y]!.pressed = false; frame(); expect(controls.wheel).toBeNull(); expect(orderOf(0)?.id).toBe('flank');
  });
  it('B gives up the wheel without giving an order', () => { tap(B.left); tap(B.rb); pad!.buttons[B.y]!.pressed = true; pad!.axes = [1, 0, 0, 0]; frame(0.3); expect(controls.wheel!.marked).toBeGreaterThanOrEqual(0); tap(B.b); pad!.axes = [0, 0, 0, 0]; pad!.buttons[B.y]!.pressed = false; frame(0.1); expect(orderOf(0)).toBeNull(); expect(view.open).toBe(true); });
  it('two directions together choose two, and up chooses everyone', () => { pad!.buttons[B.left]!.pressed = true; frame(); tap(B.right); pad!.buttons[B.left]!.pressed = false; frame(); expect(view.selected).toHaveLength(2); tap(B.up); expect(view.selected).toEqual([]); expect(view.chosen).toHaveLength(3); });
  it('LT puts in a queue and RT makes them wait for the sign', () => { tap(B.left); tap(B.rb); tap(B.a); tap(B.rb); pad!.buttons[B.lt]!.pressed = true; frame(); tap(B.a); pad!.buttons[B.lt]!.pressed = false; frame(); expect(party.brainOf(party.companions[0]!).orders.queue).toHaveLength(2); tap(B.down); tap(B.rt); tap(B.a); expect(orderOf(1)?.signal).toBe(true); expect(party.poised).toBe(true); });
  it('B held calls them back, a tap closes', () => { tap(B.left); tap(B.rb); tap(B.a); tap(B.b, 0.6); expect(orderOf(0)).toBeNull(); expect(view.open).toBe(true); tap(B.b); expect(view.open).toBe(false); });
  it('does nothing to the character meanwhile, nor with the button that closed it', () => { const said: string[] = []; player.press = (c) => { said.push(c.type); }; pad!.axes = [0, -1, 0, 0]; tap(B.x); tap(B.rt); frame(0.2); expect(player.intent.z).toBeCloseTo(0); pad!.axes = [0, 0, 0, 0]; tap(B.b); frame(0.3); expect(view.open).toBe(false); expect(said).toEqual([]); });
});

describe('mouse and keyboard', () => {
  let mouse = { clientX: 400, clientY: 300 }; const key = (code: string): void => { fire(win, 'keydown', { code }); frame(); }, up = (code: string): void => { fire(win, 'keyup', { code }); frame(); };
  const go = (c: { x: number; z: number }): void => { const p = pixel(c); mouse = { clientX: p.x, clientY: p.y }; controls.mouse(9, 9, p); frame(); }, click = (button: number): void => { fire(element, 'mousedown', { button, ...mouse }); fire(win, 'mouseup', { button }); frame(); };
  beforeEach(() => { pad = null; frame(); key('KeyM'); up('KeyM'); });
  it('click who, right click on whom', () => { expect(view.open).toBe(true); go(party.companions[1]!.position); click(0); expect(view.selected).toEqual([party.companions[1]]); go(near.position); click(2); expect(orderOf(1)).toMatchObject({ id: 'attack', target: near }); expect(orderOf(0)).toBeNull(); go(at(10, 5)); click(2); expect(orderOf(1)?.id).toBe('move'); });
  it('numbers and letters, with the cursor where it matters', () => { key('Digit1'); up('Digit1'); go(far.position); key('KeyR'); up('KeyR'); expect(orderOf(0)).toMatchObject({ id: 'flank', target: far }); key('KeyZ'); up('KeyZ'); expect(orderOf(0)).toBeNull(); });
  it('Shift puts in a queue', () => { key('Digit1'); up('Digit1'); go(at(5, 5)); click(2); key('ShiftLeft'); go(at(9, 2)); click(2); up('ShiftLeft'); expect(party.brainOf(party.companions[0]!).orders.queue).toHaveLength(2); });
  it('a box chooses who is inside', () => { const [a, b] = [0, 1].map((n) => pixel(party.companions[n]!.position)) as [{ x: number; y: number }, { x: number; y: number }], x = Math.min(a.x, b.x) - 12, y = Math.min(a.y, b.y) - 12; controls.mouse(9, 9, { x, y }); fire(element, 'mousedown', { button: 0, clientX: x, clientY: y }); controls.mouse(9, 9, { x: Math.max(a.x, b.x) + 12, y: Math.max(a.y, b.y) + 12 }); expect(controls.box).not.toBeNull(); fire(win, 'mouseup', { button: 0 }); frame(); expect(view.selected).toEqual(expect.arrayContaining([party.companions[0], party.companions[1]])); });
  it('M closes it, and the keys go back to the character', () => { key('KeyM'); up('KeyM'); expect(view.open).toBe(false); expect(asked).toBe(1); key('KeyW'); expect(player.intent.z).toBeCloseTo(1); });
});

describe('touch', () => {
  const touch = (x: number, y: number): void => { controls.finger('down', 1, x, y); frame(); controls.finger('up', 1, x, y); frame(); };
  beforeEach(() => { pad = null; view.show(0); controls.begin('touch'); });
  it('tap who, tap on whom', () => { const p = pixel(party.companions[2]!.position), e = pixel(near.position); touch(p.x, p.y); expect(view.selected).toEqual([party.companions[2]]); touch(e.x, e.y); expect(orderOf(2)).toMatchObject({ id: 'attack', target: near }); });
  it('dragging moves the view and gives no order', () => { const x = view.focus.x; controls.finger('down', 1, 300, 300); controls.finger('move', 1, 380, 300); controls.finger('up', 1, 380, 300); frame(); expect(view.focus.x).not.toBeCloseTo(x); expect([0, 1, 2].map(orderOf)).toEqual([null, null, null]); });
  it('with a command waiting, the finger carries the forecast and lifting it gives the order', () => { const p = pixel(party.companions[0]!.position); touch(p.x, p.y); view.armed = VIEW_COMMANDS.find((c) => c.id === 'advance')!; const x = view.focus.x; controls.finger('down', 1, 300, 250); frame(0.6); controls.finger('move', 1, 340, 200); frame(); expect(orderOf(0)).toBeNull(); expect(view.focus.x).toBe(x); expect(view.preview()!.moves[0]).toMatchObject({ who: party.companions[0], does: 'advance' }); expect(view.cursor.at).toMatchObject({ x: 6, z: 10 }); controls.finger('up', 1, 340, 200); expect(orderOf(0)?.id).toBe('advance'); });
  it('two fingers zoom', () => { const h = view.height; controls.finger('down', 1, 300, 300); controls.finger('down', 2, 400, 300); controls.finger('move', 2, 500, 300); expect(view.height).toBeLessThan(h); });
});
