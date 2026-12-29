/**
 * The battlefield from above, in very slow time: who is selected, what the cursor is on, and every order that can be given. Knows nothing about
 * devices nor drawing; `CommandControls` (input) moves it and `createCommandMode` (three) puts everything together.
 */
import { flatDistance, type Vec3 } from '../core/types.js';
import type { Combatant } from '../core/combatant.js';
import { hiveOf } from '../ai/hive.js';
import { foreseeOrder, foreseeTactic, type Forecast } from './forecast.js';
import { FIRES, orders, type Fire, type OrderNeed, type OrderRefusal } from './orders.js';
import type { Party } from './party.js';
import { postures } from './roles.js';
import { tacticsFor, type TacticDefinition } from './tactics.js';

/** Speed of time while it is open, how fast it changes, and metres the view can go away from the group. */
export const VIEW_RULES = {
  /** Forecast, seconds: looks again, and the least between two places of the cursor. */
  refresh: 0.4, pace: 0.05, speed: 0.05, ease: 9, reach: 45, /** How near the cursor has to be to someone to mean them. */ snap: 1.5, /** Seconds a foe is remembered after nobody sees it. */ remember: 4, sight: 60, zoom: [9, 34] as const, height: 21, tilt: 1.05 };
export type ViewRefusal = OrderRefusal | 'union' | 'tactic' | 'mount';
export interface ViewCommand {
  id: string; name: string; icon: string; description: string;
  /** `KeyboardEvent.code` that does it at once, where the cursor is. */
  key: string;
  needs: OrderNeed;
  /** Of the two wheels of the gamepad: what to do to something, and how to behave. */
  wheel: 'act' | 'be' | null; /** Has a button in the bar. */ bar: boolean;
  run(view: CommandView, queue: boolean): ViewRefusal | null;
  /** Shown beside the name. */
  state?(view: CommandView): string;
}
export const FIRE_NAMES: Record<Fire, string> = { free: 'À vontade', return: 'Só se for atacado', hold: 'Não atacar' };
export const FIRE_ICONS: Record<Fire, string> = { free: '●', return: '◐', hold: '○' };
const order = (id: string, key: string, wheel: ViewCommand['wheel'] = 'act', bar = true): ViewCommand => { const d = orders.get(id); return { id, name: d.name, icon: d.icon, description: d.description, key, needs: d.needs, wheel, bar, run: (v, queue) => v.give(id, queue) }; };
const fire = (f: Fire): ViewCommand => ({ id: `fire_${f}`, name: FIRE_NAMES[f], icon: FIRE_ICONS[f], description: 'Quando podem atacar', key: '', needs: 'none', wheel: 'be', bar: false, run: (v) => { v.party.setFire(v.chosen, f); return null; } });
/** In the order of the bar and, inside each wheel, from the top and clockwise. */
export const VIEW_COMMANDS: readonly ViewCommand[] = [
  { id: 'stay', name: 'Esperar aqui', icon: '⚑', description: 'Ficam onde estão', key: 'KeyF', needs: 'none', wheel: null, bar: true, run: (v) => { v.party.stay(v.chosen); return null; } },
  { id: 'fire', name: 'Ataque', icon: '◉', description: 'À vontade, só se for atacado, ou não atacar', key: 'KeyC', needs: 'none', wheel: null, bar: true, state: (v) => FIRE_NAMES[v.fire], run: (v) => { v.party.setFire(v.chosen, FIRES[(FIRES.indexOf(v.fire) + 1) % FIRES.length]!); return null; } },
  { ...order('ability', 'KeyQ'), run: (v, queue) => v.give('ability', queue) },
  order('advance', 'KeyV'), order('flank', 'KeyR'), order('pin', 'KeyT'), order('grenade', 'KeyG'), order('smoke', 'KeyU'), order('heal', 'KeyN'),
  { id: 'union', name: 'Ataque combinado', icon: '⚭', description: 'Com quem está selecionado, neste inimigo', key: 'KeyJ', needs: 'foe', wheel: 'act', bar: true, run: (v) => v.strike() },
  fire('free'), fire('return'), fire('hold'),
  order('cover', 'KeyE', 'be'), order('swap', 'KeyX', 'be'),
  { id: 'ride', name: 'Montaria', icon: '♞', description: 'Montam, ou descem da montaria', key: 'KeyL', needs: 'none', wheel: 'be', bar: true, state: (v) => (v.mounted ? 'Descer' : 'Montar'), run: (v) => (v.party.ride(v.chosen, !v.mounted) ? null : 'mount') },
  { id: 'posture', name: 'Postura', icon: '♟', description: 'Muda para a próxima postura', key: 'KeyB', needs: 'none', wheel: 'be', bar: true, state: (v) => v.posture, run: (v) => { v.nextPosture(); return null; } },
  { id: 'play', name: 'Jogar com', icon: '⇆', description: 'Passa a controlar essa pessoa', key: 'KeyH', needs: 'none', wheel: 'be', bar: true, run: (v) => { const c = v.selected[0] ?? v.friend; return c && v.party.control(c) ? null : 'nobody'; } },
];
export interface ViewCursor { at: Vec3; /** Who it is on. */ who: Combatant | null }

export class CommandView {
  open = false;
  /** Multiplies the time of the world. */
  scale = 1;
  /** Nobody selected means everyone. */
  readonly selected: Combatant[] = [];
  readonly cursor: ViewCursor = { at: { x: 0, y: 0, z: 0 }, who: null };
  /** Middle of what is seen, where the view looks to, how high it is. */
  readonly focus: Vec3 = { x: 0, y: 0, z: 0 }; yaw = 0; height = VIEW_RULES.height;
  /** A command chosen in the bar: the next click says where or whom. */
  armed: ViewCommand | null = null;
  /** Marked in a wheel, or under the pointer in the bar: shown before it is chosen. A tactic is `tactic_` and its id. */
  eyeing: string | null = null; pointing: string | null = null;
  /** The next orders wait for the sign. */
  signal = false;
  /** The next orders go after the ones they have. */
  chain = false;
  /** Asked to follow the cursor: gamepad. */
  chase = false;
  /** Why the last order was refused, for the interface: `at` counts up at each one. */
  refusal: { reason: ViewRefusal; at: number } = { reason: 'nobody', at: 0 };
  onChange: ((open: boolean) => void) | null = null;
  private readonly seen = new Map<Combatant, number>(); private clock = 0; private look = 0;
  constructor(readonly party: Party) {}

  /** Whom the orders are for. */
  get chosen(): Combatant[] { const all = this.party.companions.filter((c) => c.alive), own = this.selected.filter((c) => all.includes(c)); return own.length ? own : all; }
  /** Everyone selected who has a mount is on it, or going to it. */
  get mounted(): boolean { const own = this.chosen.filter((c) => c.mount || c.steed?.alive); return own.length > 0 && own.every((c) => this.party.brainOf(c).orders.saddle ?? c.mount !== null); }
  get fire(): Fire { const c = this.chosen[0]; return c ? this.party.brainOf(c).orders.fire : 'free'; }
  get posture(): string { const all = new Set(this.chosen.map((c) => this.party.brainOf(c).posture.name)); return all.size === 1 ? [...all][0]! : '—'; }
  get foe(): Combatant | null { const w = this.cursor.who; return w?.alive && w.team !== this.party.leader.team ? w : null; }
  get friend(): Combatant | null { const w = this.cursor.who; return w && w.team === this.party.leader.team ? w : null; }
  get tactics(): readonly TacticDefinition[] { return tacticsFor(this.party.armed); }

  show(yaw = this.party.leader.yaw): boolean {
    if (this.open || !this.party.companions.length) return false; const { leader } = this.party, danger = this.party.danger();
    this.open = true; this.armed = null; this.yaw = yaw; this.look = 0; const p = leader.position, k = danger ? Math.min(0.45, 9 / Math.max(1, flatDistance(p, danger))) : 0; Object.assign(this.focus, { x: p.x + (danger ? (danger.x - p.x) * k : 0), y: p.y, z: p.z + (danger ? (danger.z - p.z) * k : 0) });
    this.cursor.who = null; Object.assign(this.cursor.at, this.focus); this.select(null); this.onChange?.(true); return true;
  }
  hide(): void { if (!this.open) return; this.open = false; this.armed = this.eyeing = this.pointing = null; this.chain = this.signal = false; this.chase = false; this.selected.length = 0; this.onChange?.(false); }
  toggle(yaw?: number): void { if (this.open) this.hide(); else this.show(yaw); }

  /** Once per frame, in real seconds. Returns how fast time goes. */
  update(dt: number): number {
    const to = this.open ? VIEW_RULES.speed : 1; this.scale += (to - this.scale) * Math.min(1, dt * VIEW_RULES.ease); if (Math.abs(to - this.scale) < 0.01) this.scale = to; if (!this.open) return this.scale;
    this.clock += dt; if ((this.look -= dt) <= 0) { this.look = 0.2; this.watch(); }
    for (let i = this.selected.length - 1; i >= 0; i--) if (!this.party.companions.includes(this.selected[i]!) || !this.selected[i]!.alive) this.selected.splice(i, 1);
    const { cursor: c, focus: f } = this; if (c.who && (!this.party.world.combatants.includes(c.who) || (!c.who.alive && !c.who.fallen))) c.who = null; if (c.who) Object.assign(c.at, c.who.position);
    if (this.chase) {
      // the cursor near the middle, leaning to where the selected ones are
      const who = this.chosen, k = 1 - Math.exp(-7 * dt), n = Math.max(1, who.length); let dx = who.reduce((s, o) => s + o.position.x, 0) / n - c.at.x, dz = who.reduce((s, o) => s + o.position.z, 0) / n - c.at.z; const l = Math.hypot(dx, dz), lean = who.length && l > 0 ? Math.min(l * 0.45, this.height * 0.32) / l : 0; dx *= lean; dz *= lean;
      f.x += (c.at.x + dx - f.x) * k; f.y += (c.at.y - f.y) * k; f.z += (c.at.z + dz - f.z) * k;
    }
    return this.scale;
  }
  /** Only what somebody of the group sees, or saw a moment ago. */
  knows(o: Combatant): boolean { return o.team === this.party.leader.team || (o.stat('visibility') > 0 && (this.seen.has(o) || !o.alive)); }
  private watch(): void {
    const { world, all } = this.party, hive = hiveOf(world); for (const [o, t] of this.seen) if (world.time - t > VIEW_RULES.remember || !o.alive) this.seen.delete(o);
    for (const o of world.enemiesOf(this.party.leader)) {
      if (o.stat('visibility') <= 0) continue; const top = { ...o.position, y: o.position.y + o.height * 0.95 };
      if (all.some((c) => { if (!c.alive || flatDistance(c.position, o.position) > VIEW_RULES.sight) return false; const eye = { ...c.position, y: c.position.y + c.height * 0.88 }; return !world.smoked(eye, o.center) && (world.arena.clear(eye, o.center) || world.arena.clear(eye, top)); }) || (hive.contact(o)?.age ?? 99) < VIEW_RULES.remember) this.seen.set(o, world.time);
    }
  }
  get foes(): Combatant[] { return this.party.world.enemiesOf(this.party.leader).filter((o) => this.knows(o)); }

  // ---- choosing ----
  /** Null is everyone. `add` puts in, or takes out who already was. */
  select(who: Combatant | null, add = false): void {
    if (!who) { this.selected.length = 0; return; } if (!this.party.companions.includes(who) || !who.alive) return; const at = this.selected.indexOf(who);
    if (!add) { this.selected.length = 0; this.selected.push(who); } else if (at >= 0) this.selected.splice(at, 1); else this.selected.push(who);
  }
  selectAll(who: readonly Combatant[]): void { this.selected.length = 0; for (const c of who) if (this.party.companions.includes(c) && c.alive) this.selected.push(c); }
  /** The companion of this place, from 0. */
  pick(index: number, add = false): void { const c = this.party.companions[index]; if (c) this.select(c, add); }
  /** Puts the cursor on a point, or on someone. */
  aim(at: Vec3, who: Combatant | null = null): void { this.cursor.who = who && (this.knows(who) || who === this.party.leader) ? who : null; Object.assign(this.cursor.at, this.cursor.who?.position ?? at); }
  /** Moves the cursor over the ground; near someone, it holds on to them. */
  slide(dx: number, dz: number): void {
    const { cursor: c, party } = this, { arena } = party.world, l = party.leader.position; let x = c.at.x + dx, z = c.at.z + dz; const d = Math.hypot(x - l.x, z - l.z); if (d > VIEW_RULES.reach) { x = l.x + ((x - l.x) * VIEW_RULES.reach) / d; z = l.z + ((z - l.z) * VIEW_RULES.reach) / d; }
    [x, z] = this.within(x, z, l.y); const y = arena.floor(x, z, Math.max(c.at.y, l.y) + 1.2); c.who = null; Object.assign(c.at, { x, z, y: Number.isFinite(y) ? y : c.at.y });
  }
  /** After sliding: whoever is beside the cursor. */
  catch(): void { const { at } = this.cursor; let near: number = VIEW_RULES.snap, who: Combatant | null = null; for (const o of this.party.world.combatants) { if (o.ride || (!o.alive && !o.fallen) || !this.knows(o)) continue; const d = flatDistance(o.position, at) - o.radius; if (d < near) { near = d; who = o; } } if (who) this.aim(at, who); }
  /** Jumps to the next foe, or to a companion who fell, from left to right as seen from above; the first time, to the nearest one of who is selected. */
  nextFoe(step: 1 | -1): void {
    const all = [...this.foes, ...this.party.all.filter((c) => c.fallen)]; if (!all.length) return; const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), side = (o: Combatant): number => o.position.x * rx + o.position.z * rz; all.sort((a, b) => side(a) - side(b));
    const at = this.cursor.who ? all.indexOf(this.cursor.who) : -1, from = this.chosen[0] ?? this.party.leader; const to = at >= 0 ? all[(at + step + all.length) % all.length]! : [...all].sort((a, b) => flatDistance(a.position, from.position) - flatDistance(b.position, from.position))[0]!; this.aim(to.position, to);
  }
  pan(right: number, ahead: number): void {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = this.focus, l = this.party.leader.position; let x = f.x + s * ahead - c * right, z = f.z + c * ahead + s * right; const d = Math.hypot(x - l.x, z - l.z); if (d > VIEW_RULES.reach) { x = l.x + ((x - l.x) * VIEW_RULES.reach) / d; z = l.z + ((z - l.z) * VIEW_RULES.reach) / d; }
    [x, z] = this.within(x, z, l.y); const y = this.party.world.arena.floor(x, z, Math.max(f.y, l.y) + 1.5); Object.assign(f, { x, z, y: Number.isFinite(y) ? f.y + (y - f.y) * 0.2 : f.y });
  }
  /** Inside the limits of the arena, whatever stands there. */
  private within(x: number, z: number, y: number): [number, number] { return this.party.world.arena.pushOut(x, z, 0.4, y + 80, y + 81); }
  zoom(by: number): void { this.height = Math.min(VIEW_RULES.zoom[1], Math.max(VIEW_RULES.zoom[0], this.height * by)); }
  /** Looks at the group again. */
  centre(): void { Object.assign(this.focus, this.party.leader.position); this.aim(this.party.leader.position); }

  // ---- ordering ----
  /** What a plain click would do here: `move`, `attack`, `lift` or `guard`. */
  get obvious(): 'move' | 'attack' | 'lift' | 'guard' { const w = this.cursor.who; return this.foe ? 'attack' : w?.fallen && w.team === this.party.leader.team ? 'lift' : this.friend && !(this.chosen.length === 1 && this.chosen[0] === w) ? 'guard' : 'move'; }
  smart(queue = false): boolean { return this.told(this.give(this.obvious, queue)); }
  /** Does a command where the cursor is. Says why in `refusal` when it cannot. */
  run(c: ViewCommand, queue = false): boolean { this.armed = null; return this.told(c.run(this, queue)); }
  /** From the bar: at once, or at the next click when it needs to know where. */
  press(c: ViewCommand, queue = false): void { const why = this.armed === c ? null : this.barred(c); if (why) { this.armed = null; this.told(why); } else if (this.armed === c) this.armed = null; else if (c.needs === 'none' && !(c.id === 'ability' && this.needsFoe)) this.run(c, queue); else this.armed = c; }
  /** Why nobody selected can do it now, wherever it is. */
  barred(c: ViewCommand): ViewRefusal | null {
    const { party } = this, who = this.chosen; if (c.id === 'union') return party.union.full ? null : 'union'; if (!orders.has(c.id)) return null; let why: ViewRefusal | null = 'nobody';
    for (const o of who) { why = orders.get(c.id).refuses?.(o, party.world, null) ?? null; if (!why || why === 'target') return null; } return why;
  }
  /** Someone selected has an ability that is used on a foe. */
  get needsFoe(): boolean { return this.chosen.some((c) => c.ability && (c.ability.aim === 'enemy' || c.ability.near !== undefined)); }
  private told(reason: ViewRefusal | null): boolean { if (reason) this.refusal = { reason, at: this.refusal.at + 1 }; return !reason; }
  /** @internal */ give(id: string, queue: boolean): ViewRefusal | null {
    const { party, cursor, signal } = this, { needs } = orders.get(id), target = id === 'ability' ? this.foe : needs === 'none' || needs === 'place' ? null : cursor.who;
    return party.assign(id, { who: this.chosen, at: cursor.at, target, queue, signal }).reason;
  }
  /** @internal */ strike(): ViewRefusal | null { const { party } = this; if (!party.union.full) return 'union'; const t = this.foe; if (!t) return 'target'; if (!party.union.strike(this.selected[0], t)) return 'tactic'; this.hide(); return null; }
  /** @internal */ nextPosture(): void { const all = postures.list(), c = this.chosen[0]; if (!c) return; const at = all.findIndex((p) => p.id === this.party.brainOf(c).posture.id), to = all[(at + 1) % all.length]!; for (const o of this.chosen) this.party.setPosture(o, to.id); }
  private aimOf(t: TacticDefinition): { target: Combatant | null; at: Vec3 | null } { return { target: this.foe, at: t.around === 'place' && !t.fallback && !this.foe && flatDistance(this.cursor.at, this.party.leader.position) > 1 ? { ...this.cursor.at } : null }; }
  /** A tactic of the whole group, on whom or where the cursor is. */
  tactic(t: TacticDefinition): boolean {
    const { party } = this; if (party.waitOf(t.id) > 0) return this.told('cooldown'); return this.told(party.command(t.id, this.aimOf(t)) ? null : 'target');
  }
  recall(): void { this.party.recall(this.chosen); }
  /** With somebody waiting, tells them to go. Otherwise, the next orders will wait. True when they went. */
  sign(): boolean { if (this.party.poised) { this.signal = false; return this.party.go(); } this.signal = !this.signal; return false; }
  /** What is about to be ordered: under the pointer in the bar, marked in the wheel, waiting for a click, or the obvious one. */
  get intended(): string { return this.pointing ?? this.eyeing ?? this.armed?.id ?? this.obvious; }
  /** What it would do, with the cursor where it is. Null when nothing would happen, or there is nothing to show. */
  preview(): Forecast | null {
    const id = this.intended, { at, who } = this.cursor, chosen = this.chosen, key = [id, who?.id ?? `${at.x.toFixed(1)},${at.z.toFixed(1)}`, chosen.map((c) => c.id).join(), this.party.tactic?.definition.id, this.party.tactic?.since].join('|');
    // people move and more of the scenery gets known: looks again now and then, and not at every step of the cursor
    const age = this.clock - this.previewed.at; if (key === this.previewed.key ? age < VIEW_RULES.refresh : age >= 0 && age < VIEW_RULES.pace && this.previewed.id === id) return this.previewed.what;
    this.previewed = { key, id, at: this.clock, what: this.foresee(id) }; return this.previewed.what;
  }
  private foresee(id: string): Forecast | null {
    const { party, chosen } = this; if (!chosen.length) return null;
    if (id.startsWith('tactic_')) { const t = this.tactics.find((o) => `tactic_${o.id}` === id); return t && party.waitOf(t.id) <= 0 ? foreseeTactic(party, t.id, this.aimOf(t)) : null; }
    if (id === 'stay') return { moves: chosen.map((who) => ({ who, at: { ...who.position, yaw: who.yaw, cover: null }, look: who.yaw, target: null, does: 'stay' as const, sure: true })), areas: [], ends: false };
    if (!orders.has(id) || id === 'swap') return null; const { needs } = orders.get(id); return foreseeOrder(party, id, { who: chosen, at: this.cursor.at, target: id === 'ability' ? this.foe : needs === 'none' || needs === 'place' ? null : this.cursor.who });
  }
  private previewed: { key: string; id: string; at: number; what: Forecast | null } = { key: '', id: '', at: -9, what: null };
}
