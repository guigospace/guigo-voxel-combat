/**
 * Mouse and keyboard, gamepad and touch for the view from above. Each one gives an order in two or three presses:
 *
 *   mouse     click an ally, right click on where or whom; a letter does its command right where the cursor is
 *   gamepad   directional: who · RB and LB: from target to target · A: the obvious order; hold Y or X and tilt: every other one
 *   touch     tap an ally, tap where or whom; the buttons of the bar ask for a second tap
 */
import type { Vec3 } from '../core/types.js';
import type { Combatant } from '../core/combatant.js';
import { VIEW_COMMANDS, type CommandView, type ViewCommand } from '../party/command-view.js';
import type { TacticDefinition } from '../party/tactics.js';
import type { Action, Bindings, Device } from './bindings.js';

/** What it needs from who draws. Pixels from the corner of the canvas. */
export interface CommandScreen {
  readonly width: number; readonly height: number;
  /** What is under a point: the ground, and whoever is drawn there. */
  pick(x: number, y: number): { at: Vec3; who: Combatant | null } | null;
  /** Companions drawn inside a rectangle. */
  inside(x0: number, y0: number, x1: number, y1: number): Combatant[];
  /** Presses the button of the interface that is there. */
  press?(x: number, y: number, queue: boolean): boolean;
}
export interface WheelOption { id: string; name: string; icon: string; state: string; ready: boolean }
export interface CommandWheel { kind: 'act' | 'be' | 'group'; options: readonly WheelOption[]; marked: number }
/** Seconds that open a wheel, that send away with B, between two clicks; pixels that make a drag; speeds, metres per second per metre of height. */
export const COMMAND_INPUT = { hold: 0.16, recall: 0.45, double: 0.32, drag: 8, press: 0.45, slide: 0.9, pan: 1.1, turn: 2.2, edge: 10 };
const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, l3: 10, up: 12, down: 13, left: 14, right: 15 };
/** The same places as the abilities of the companions: left, down and right. */
const PICKS = [PAD.left, PAD.down, PAD.right];

export class CommandControls {
  /** The pointer drawn by the interface, for the mouse. */
  readonly pointer = { x: 0, y: 0 };
  /** Rectangle being drawn with the mouse. */
  box: { x: number; y: number } | null = null;
  wheel: CommandWheel | null = null;
  /** Part of the hold of B that is done, 0 to 1. */
  leaving = 0;
  device: Device = 'keyboard';
  private readonly held = new Set<string>(); private down: { x: number; y: number } | null = null; private turning = false; private last: { who: Combatant; at: number } | null = null; private clock = 0;
  constructor(readonly view: CommandView, private readonly screen: CommandScreen, private readonly bindings: Bindings) {}

  /** Call when the view opens. */
  begin(device: Device): void { this.device = device; this.held.clear(); this.fingers.clear(); this.box = this.down = this.wheel = null; this.turning = false; this.was = null; this.times.clear(); this.leaving = 0; this.pointer.x = this.screen.width / 2; this.pointer.y = this.screen.height / 2; this.view.chase = device === 'gamepad'; }
  /** Adds to what they have to do instead of replacing it. */
  get queue(): boolean { return this.held.has('ShiftLeft') || this.held.has('ShiftRight') || (this.was?.[PAD.lt] ?? false) || this.view.chain; }
  private is(action: Action, code: string): boolean { return this.bindings.keyboard[action]?.includes(code) === true; }
  private has(action: Action): boolean { return this.bindings.keyboard[action]?.some((c) => this.held.has(c)) === true; }
  private use(device: Device): void { this.device = device; if (device !== 'gamepad') { this.view.chase = false; this.wheel = null; } if (device !== 'keyboard') this.view.pointing = null; }

  // ---- keyboard and mouse ----
  /** True when the key means something here. */
  key(code: string, down: boolean): boolean {
    if (!down) return this.held.delete(code); if (code === 'Escape' || /^F\d+$/.test(code)) return false; const { view } = this; this.use('keyboard'); this.held.add(code);
    if (this.is('command', code)) { view.hide(); return true; } if ((['forward', 'back', 'left', 'right'] as const).some((a) => this.is(a, code)) || code.startsWith('Shift')) return true;
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code); if (digit) { const n = Number(digit[1]); if (n >= 1 && n <= 3) view.pick(n - 1, this.held.has('ShiftLeft')); else if (n === 4) view.select(null); return true; }
    if (code === 'Tab') { view.select(null); return true; } if (code === 'Space') { view.sign(); return true; } if (code === 'KeyZ' || code === 'Backspace') { view.recall(); return true; }
    const c = VIEW_COMMANDS.find((o) => o.key === code); if (c) view.run(c, this.queue); return true;
  }
  /** Moves the pointer. With the mouse free, says where it is. */
  mouse(dx: number, dy: number, at: { x: number; y: number } | null = null): void {
    if (Math.abs(dx) + Math.abs(dy) > 1) this.use('keyboard'); if (this.turning) { this.view.yaw -= dx * 0.005; return; }
    const p = this.pointer, s = this.screen; if (at) { p.x = at.x; p.y = at.y; } else { p.x += dx; p.y += dy; } p.x = Math.min(s.width - 1, Math.max(0, p.x)); p.y = Math.min(s.height - 1, Math.max(0, p.y));
    if (this.down && !this.box && Math.hypot(p.x - this.down.x, p.y - this.down.y) > COMMAND_INPUT.drag) this.box = { ...this.down };
  }
  button(button: number, down: boolean): void {
    const { view, pointer: p, screen } = this; this.use('keyboard');
    if (button === 1) { this.turning = down; return; }
    if (button === 2) { if (!down) return; if (view.armed) { view.armed = null; return; } this.point(); view.smart(this.queue); return; }
    if (button !== 0) return;
    if (down) { if (screen.press?.(p.x, p.y, this.queue)) return; if (view.armed) { this.point(); view.run(view.armed, this.queue); return; } this.down = { ...p }; return; }
    const from = this.box; this.box = null; if (!this.down) return; this.down = null; if (from) { view.selectAll(screen.inside(Math.min(from.x, p.x), Math.min(from.y, p.y), Math.max(from.x, p.x), Math.max(from.y, p.y))); return; }
    this.point(); const w = view.friend; if (!w || w === view.party.leader || !w.alive) { if (!this.queue) view.select(null); return; }
    if (this.last?.who === w && this.clock - this.last.at < COMMAND_INPUT.double) { this.last = null; view.party.control(w); return; } this.last = { who: w, at: this.clock }; view.select(w, this.queue);
  }
  scroll(step: number): void { this.use('keyboard'); this.view.zoom(step > 0 ? 1.12 : 1 / 1.12); }
  private point(): void { const hit = this.screen.pick(this.pointer.x, this.pointer.y); if (hit) this.view.aim(hit.at, hit.who); }

  // ---- fingers ----
  private readonly fingers = new Map<number, { x: number; y: number; x0: number; y0: number; time: number; spent: boolean }>();
  finger(phase: 'down' | 'move' | 'up' | 'cancel', id: number, x: number, y: number): void {
    const { view, fingers, screen } = this; this.use('touch');
    if (phase === 'down') { fingers.set(id, { x, y, x0: x, y0: y, time: this.clock, spent: fingers.size > 0 }); if (fingers.size > 1) for (const f of fingers.values()) f.spent = true; this.pointer.x = x; this.pointer.y = y; if (view.armed && fingers.size === 1) this.point(); return; }
    const f = fingers.get(id); if (!f) return;
    // choosing where: the finger carries the forecast, and lifting it gives the order
    if (view.armed && view.armed.needs !== 'none' && !f.spent && phase === 'move') { f.x = this.pointer.x = x; f.y = this.pointer.y = y; this.point(); return; }
    if (phase === 'move') {
      const other = [...fingers.values()].find((o) => o !== f), dx = x - f.x, dy = y - f.y;
      if (other) { const before = Math.hypot(f.x - other.x, f.y - other.y), now = Math.hypot(x - other.x, y - other.y); if (before > 20 && now > 20) view.zoom(before / now); let turn = Math.atan2(y - other.y, x - other.x) - Math.atan2(f.y - other.y, f.x - other.x); if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2; view.yaw += turn; }
      else { if (Math.hypot(x - f.x0, y - f.y0) > COMMAND_INPUT.drag * 1.5) f.spent = true; if (f.spent) { const k = (view.height * 1.15) / Math.max(1, screen.height); view.pan(-dx * k, dy * k); } }
      f.x = x; f.y = y; return;
    }
    fingers.delete(id); if (phase === 'cancel' || f.spent) return; this.pointer.x = x; this.pointer.y = y; this.tap(false);
  }
  private tap(long: boolean): void {
    const { view } = this; if (view.armed?.needs === 'none') { view.armed = null; return; } this.point(); if (view.armed) { view.run(view.armed, this.queue); return; } const w = view.friend;
    if (w && w.alive && w !== view.party.leader && !long) view.select(view.selected.length === 1 && view.selected[0] === w ? null : w); else view.smart(this.queue);
  }

  // ---- gamepad ----
  private was: boolean[] | null = null; private readonly times = new Map<number, number>(); private slid = false;
  private stick(pad: Gamepad, n: 0 | 2): [number, number] { const x = pad.axes[n] ?? 0, y = pad.axes[n + 1] ?? 0, l = Math.hypot(x, y), d = this.bindings.deadZone; if (!(l > d)) return [0, 0]; const k = Math.min(1, (l - d) / (0.96 - d)) / l; return [x * k, y * k]; }
  private readPad(pad: Gamepad, dt: number): void {
    const { view } = this, now = Array.from({ length: 16 }, (_, i) => pad.buttons[i]?.pressed === true), was = this.was; const [lx, ly] = this.stick(pad, 0), [rx, ry] = this.stick(pad, 2);
    // what opened the view is still down
    if (!was) { this.was = now; return; } const hit = (b: number): boolean => now[b]! && !was[b], let_ = (b: number): boolean => !now[b] && was[b]!;
    if (now.some((v, i) => v && !was[i]) || lx || ly || rx || ry) { if (this.device !== 'gamepad') { this.device = 'gamepad'; view.pointing = null; Object.assign(view.cursor.at, view.focus); view.cursor.who = null; } view.chase = true; }
    if (this.device !== 'gamepad') { this.was = now; return; } this.was = now;
    if (hit(PAD.start)) { view.hide(); return; }
    // ---- wheels: hold, tilt either stick, let go ----
    for (const [b, kind] of [[PAD.y, 'act'], [PAD.x, 'be'], [PAD.select, 'group']] as const) {
      if (hit(b) && !this.wheel) this.times.set(b, 0); const t = this.times.get(b); if (t === undefined) continue;
      if (now[b]) { this.times.set(b, t + dt); if (!this.wheel && t + dt >= COMMAND_INPUT.hold) this.wheel = { kind, options: this.optionsOf(kind), marked: -1 }; }
      else { this.times.delete(b); const w = this.wheel; this.wheel = null; if (w) { if (w.marked >= 0) this.choose(w); } else if (b === PAD.y) this.command('ability'); else if (b === PAD.x) this.command('stay'); else view.centre(); }
    }
    const w = this.wheel; if (w) { if (hit(PAD.b)) { this.wheel = null; this.times.clear(); this.leaving = 0; return; } const [x, y] = Math.hypot(lx, ly) > Math.hypot(rx, ry) ? [lx, ly] : [rx, ry]; if (Math.hypot(x, y) > 0.45) { const places = Math.max(4, w.options.length), n = (Math.round((Math.atan2(x, -y) / (Math.PI * 2)) * places) + places) % places; if (w.options[n]) w.marked = n; } const id = w.options[w.marked]?.id; view.eyeing = id ? (w.kind === 'group' ? `tactic_${id}` : id) : 'none'; return; }
    // ---- who ----
    if (hit(PAD.up)) view.select(null);
    for (const [i, b] of PICKS.entries()) if (hit(b)) { const c = view.party.companions[i], alone = view.selected.length === 1 && view.selected[0] === c; if (c && alone) view.aim(c.position, c); else view.pick(i, PICKS.some((o) => o !== b && now[o])); }
    // ---- where ----
    if (hit(PAD.rb)) view.nextFoe(1); if (hit(PAD.lb)) view.nextFoe(-1); if (hit(PAD.l3)) view.centre();
    if (lx || ly) { const k = COMMAND_INPUT.slide * view.height * dt * Math.hypot(lx, ly), s = Math.sin(view.yaw), c = Math.cos(view.yaw); view.slide((s * -ly - c * lx) * k, (c * -ly + s * lx) * k); this.slid = true; } else if (this.slid) { this.slid = false; view.catch(); }
    if (rx) view.yaw -= rx * COMMAND_INPUT.turn * dt; if (ry) view.zoom(1 + ry * dt * 1.4);
    // ---- what ----
    if (hit(PAD.a)) { if (view.armed) view.run(view.armed, this.queue); else { if (this.slid) view.catch(); view.smart(this.queue); } }
    if (hit(PAD.rt)) view.sign();
    if (hit(PAD.b)) this.times.set(PAD.b, 0); const b = this.times.get(PAD.b);
    if (b !== undefined) { if (now[PAD.b]) { this.times.set(PAD.b, b + dt); this.leaving = Math.min(1, (b + dt) / COMMAND_INPUT.recall); if (this.leaving >= 1) { view.recall(); this.times.delete(PAD.b); this.leaving = 0; } } else if (let_(PAD.b)) { this.times.delete(PAD.b); this.leaving = 0; if (view.armed) view.armed = null; else view.hide(); } }
  }
  private optionsOf(kind: CommandWheel['kind']): WheelOption[] {
    const { view } = this; if (kind === 'group') return view.tactics.slice(0, 8).map((t: TacticDefinition) => ({ id: t.id, name: t.name, icon: t.icon, state: t.description, ready: view.party.waitOf(t.id) <= 0 }));
    return VIEW_COMMANDS.filter((c) => c.wheel === kind).map((c) => ({ id: c.id, name: c.id === 'ability' && view.chosen.length === 1 ? view.chosen[0]!.ability?.name ?? c.name : c.name, icon: c.icon, state: c.state?.(view) ?? c.description, ready: c.id !== 'union' || view.party.union.full }));
  }
  private choose(w: CommandWheel): void { const o = w.options[w.marked]!; if (w.kind === 'group') { const t = this.view.tactics.find((d) => d.id === o.id); if (t) this.view.tactic(t); } else this.command(o.id); }
  private command(id: string): void { const c: ViewCommand | undefined = VIEW_COMMANDS.find((o) => o.id === id); if (c) this.view.run(c, this.queue); }

  /** Once per frame, in real seconds. */
  update(dt: number, pad: Gamepad | null): void {
    this.clock += dt; const { view, pointer: p, screen: s } = this; view.eyeing = null; if (pad) this.readPad(pad, dt); else this.was = null; if (!view.open) return;
    if (this.device === 'touch') { const [f] = this.fingers.values(); if (f && this.fingers.size === 1 && !f.spent && !view.armed && this.clock - f.time > COMMAND_INPUT.press) { f.spent = true; this.tap(true); } return; }
    if (this.device !== 'keyboard') return; const e = COMMAND_INPUT.edge, drag = this.box !== null || this.turning, k = COMMAND_INPUT.pan * view.height * dt;
    const right = Number(this.has('right') || (!drag && p.x >= s.width - e)) - Number(this.has('left') || (!drag && p.x <= e)), ahead = Number(this.has('forward') || (!drag && p.y <= e)) - Number(this.has('back') || (!drag && p.y >= s.height - e)); if (right || ahead) view.pan(right * k, ahead * k);
    this.point();
  }
}
