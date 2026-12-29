import type { Combatant } from './combatant.js';
import { angleDelta, clamp, flatDistance, forward, type Arena, type Vec3 } from './types.js';
import { PRESSURE_RULES } from './suppression.js';
import type { CombatWorld } from './world.js';

/** Tunable numbers of hiding behind things, like `RULES`. Metres and seconds. */
export const COVER_RULES = {
  /** How far from a wall one can still take cover. */
  reach: 1.3,
  /** Free space kept between the body and the wall. */
  gap: 0.08,
  /** Speed along the wall, as a part of the walking one. */
  speed: 0.55,
  /** Time to come out, and to hide again. */
  out: 0.16, hide: 0.1,
  /** Stays out this long after the last shot, in case there is another. */
  linger: 0.08,
  /** How much of the way out is needed to shoot, 0 to 1. */
  ready: 0.7,
  /** The furthest step to the side to look past an edge. */
  step: 1.25,
  /** Walking away from the wall for this long leaves it. */
  leave: 0.16,
};
/** `over`: stands up behind something low. Left and right are those of who looks at the wall. */
export type Peek = 'over' | 'left' | 'right';
/** A place against a wall. */
export interface CoverSpot {
  position: Vec3;
  /** Towards the wall. */
  yaw: number;
  /** Someone standing sees and shoots over it. */
  low: boolean;
  /** Metres of protection above the ground, up to the height of the body. */
  height: number;
}
export interface CoverState extends CoverSpot {
  /** Which way along the wall it faces: 1 left, -1 right. */
  side: 1 | -1;
  peek: Peek | null; shift: number;
  /** 0 hidden, 1 out to shoot. */
  out: number;
  /** Seconds pushing away from the wall. */
  away: number;
}
/** Seconds that `gun.hot` lasts after a shot. */
export const HOT = 0.7;
export interface Body { readonly radius: number; readonly height: number }
/** Height of the hands of who aims standing, as a part of the body. The same as `muzzleOf`. */
const EYE = 0.78, WAIST = 0.6;

const move = (p: Vec3, yaw: number, d: number): Vec3 => ({ x: p.x + Math.sin(yaw) * d, y: p.y, z: p.z + Math.cos(yaw) * d });
const raise = (p: Vec3, y: number): Vec3 => ({ x: p.x, y: p.y + y, z: p.z });
const fits = (arena: Arena, b: Body, p: Vec3): boolean => { const [x, z] = arena.pushOut(p.x, p.z, b.radius, p.y + 0.4, p.y + b.height); return Math.hypot(x - p.x, z - p.z) < 0.08; };
/** Metres to something at the height of the waist, or null. */
function wall(arena: Arena, p: Vec3, yaw: number, reach: number): number | null {
  const from = raise(p, WAIST); if (arena.clear(from, raise(move(p, yaw, reach), WAIST))) return null;
  for (let d = 0.1; d < reach; d += 0.1) if (!arena.clear(from, raise(move(p, yaw, d), WAIST))) return d;
  return reach;
}
/** The place against the nearest wall around a point. `yaw` and `spread`: only looks around that direction. */
export function snapToCover(arena: Arena, body: Body, at: Vec3, reach = COVER_RULES.reach, yaw = 0, spread = Math.PI): CoverSpot | null {
  const n = spread >= Math.PI ? 16 : 5, found: { yaw: number; d: number }[] = []; let near = Infinity;
  for (let i = 0; i < n; i++) {
    const a = spread >= Math.PI ? yaw + (i * Math.PI * 2) / n : yaw + (i / (n - 1) * 2 - 1) * spread, d = wall(arena, at, a, body.radius + reach); if (d === null) continue;
    found.push({ yaw: a, d }); near = Math.min(near, d);
  }
  if (!found.length) return null;
  // a flat wall is as near in several directions: the middle of them faces it
  const first = found.find((f) => f.d <= near + 0.01)!; let turn = 0, count = 0;
  for (const f of found) { const a = angleDelta(first.yaw, f.yaw); if (f.d <= near + 0.11 && Math.abs(a) < 0.9) { turn += a; count++; } }
  const facing = angleDelta(0, first.yaw + turn / count), d = wall(arena, at, facing, body.radius + reach) ?? near, p = move(at, facing, d - body.radius - COVER_RULES.gap), [x, z] = arena.pushOut(p.x, p.z, body.radius, p.y + 0.4, p.y + body.height);
  const position = { x, y: at.y, z }, eye = raise(position, body.height * EYE);
  const low = arena.clear(eye, move(eye, facing, body.radius + 1.3)); let height = body.height;
  // uneven tops protect as much as their lowest part in front of the body
  if (low) for (const s of [0, 0.7, -0.7]) { const at = move(position, facing + Math.PI / 2, s * body.radius); let y = WAIST; while (y < height && !arena.clear(raise(at, y + 0.05), raise(move(at, facing, body.radius + 1), y + 0.05))) y += 0.05; height = Math.min(height, y); }
  return { position, yaw: facing, low, height };
}
/** Top of a body that hides there: it ducks as much as the wall asks for. */
export function duckedTop(body: Body, spot: CoverSpot): number { return spot.low ? Math.min(body.height * 0.7, Math.max(body.height * 0.48, spot.height - 0.05)) : body.height; }
/** How to come out of a cover to shoot in a direction: over it, or a step to a side. Null: there is no way. */
export function peekFrom(arena: Arena, body: Body, spot: CoverSpot, aimYaw: number, side: 1 | -1 = 1): { peek: Peek | null; shift: number } | null {
  const free = (p: Vec3): boolean => { const eye = raise(p, body.height * EYE); return arena.clear(eye, move(eye, aimYaw, 2.4)); };
  // aiming away from the wall needs no peeking
  if (Math.abs(angleDelta(spot.yaw, aimYaw)) > 1.75) return { peek: null, shift: 0 };
  if (spot.low && free(spot.position)) return { peek: 'over', shift: 0 };
  for (let d = 0.35; d <= COVER_RULES.step + 1e-6; d += 0.15) for (const s of [side, -side]) {
    const p = move(spot.position, spot.yaw + (Math.PI / 2) * s, d);
    if (fits(arena, body, p) && free(p)) return { peek: s > 0 ? 'left' : 'right', shift: d };
  }
  return null;
}
/** Is a body at a cover out of sight from a point? */
export function hiddenAt(arena: Arena, body: Body, spot: CoverSpot, from: Vec3): boolean {
  const across = Math.atan2(spot.position.x - from.x, spot.position.z - from.z) + Math.PI / 2, top = duckedTop(body, spot) * 0.94;
  for (const s of [0, 1, -1]) for (const y of [top, top * 0.5]) if (arena.clear(from, raise(move(spot.position, across, s * body.radius * 0.8), y))) return false;
  return true;
}

export function enterCover(world: CombatWorld, c: Combatant): boolean {
  if (c.cover || c.state !== 'free' || !c.grounded || c.flying || c.prone || c.postureTime > 0) return false;
  const spot = snapToCover(world.arena, c, c.position); if (!spot) return false;
  const along = Math.atan2(c.velocity.x, c.velocity.z), moving = Math.hypot(c.velocity.x, c.velocity.z) > 0.5, turn = angleDelta(spot.yaw, moving ? along : c.intent.aimYaw);
  c.cover = { ...spot, side: turn >= 0 ? 1 : -1, peek: null, shift: 0, out: 0, away: 0 };
  world.events.emit('cover', { combatant: c, on: true }); return true;
}
export function leaveCover(world: CombatWorld, c: Combatant): void { if (c.cover) { c.cover = null; world.events.emit('cover', { combatant: c, on: false }); } }

/** What cannot be done from behind something. */
const LEAVING = new Set(['strike', 'lunge', 'leap', 'blink', 'execute', 'wave']);
/** Once per step, after the posture: moves along the wall, comes out to shoot and hides again. */
export function stepCover(world: CombatWorld, c: Combatant, dt: number): void {
  const v = c.cover; if (!v) return;
  const i = c.intent, moving = Math.hypot(i.x, i.z) > 0.2, sends = c.attack !== null && c.attack.definition.steps.some((s) => s.do === 'projectile'), melee = c.attack !== null && !sends && (c.attack.definition.steps.length === 0 || c.attack.definition.steps.some((s) => LEAVING.has(s.do)));
  const thrown = c.state === 'dodge' || c.state === 'broken' || c.state === 'dead' || (c.state === 'stun' && (c.stun === 'knockdown' || c.stun === 'launch'));
  if (thrown || melee || !c.grounded || c.prone || i.prone || (i.sprint && moving) || flatDistance(c.position, v.position) > COVER_RULES.step + 0.6) {
    // it had asked to leave as well: asking twice would put it back
    if (c.buffered?.command.type === 'cover') c.buffered = null; leaveCover(world, c); return;
  }
  if (c.state === 'stun') { v.out = Math.max(0, v.out - dt / COVER_RULES.hide); c.crouching = v.low; return; }
  const g = c.gun, wants = c.throwing ? !v.low : c.attack !== null ? sends : (g ? g.reload < 0 && c.swapTime <= 0 && (i.guard || i.trigger || g.wanted > 0 || g.hot > HOT - COVER_RULES.linger) : i.guard && Boolean(c.weapon?.ranged));
  if (wants) {
    const aim = c.throwing ? c.throwing.yaw : c.attack && c.lock ? Math.atan2(c.lock.position.x - v.position.x, c.lock.position.z - v.position.z) : i.aimYaw;
    // chosen on the way out; while out it only changes when that way is no longer good
    if (v.out <= 0 || v.peek === null) { const p = peekFrom(world.arena, c, v, aim, v.side); v.peek = p?.peek ?? null; v.shift = p?.shift ?? 0; if (v.peek === 'left') v.side = 1; else if (v.peek === 'right') v.side = -1; }
  } else if (moving && v.out <= 0.3) {
    const [fx, fz] = forward(v.yaw), into = i.x * fx + i.z * fz, slide = i.x * fz - i.z * fx;
    v.away = into < -0.6 && Math.abs(slide) < 0.75 ? v.away + dt : 0;
    if (v.away > COVER_RULES.leave) { leaveCover(world, c); return; }
    if (Math.abs(slide) > 0.35) slideAlong(world, c, v, slide > 0 ? 1 : -1, c.stat('moveSpeed') * COVER_RULES.speed * Math.min(1, Math.abs(slide)) * dt);
  } else v.away = 0;
  v.out = clamp(v.out + (wants ? dt / (COVER_RULES.out * (c.pinned ? PRESSURE_RULES.slow : 1)) : -dt / COVER_RULES.hide), 0, 1);
  c.crouching = v.low ? !(wants && v.peek !== null && v.out > 0.3) && !(v.peek === null && wants && Math.abs(angleDelta(v.yaw, i.aimYaw)) > 1.75) : i.crouch && v.out <= 0.3;
}
/** One step along the wall, going round what is not flat. Stops where the body would show. */
function slideAlong(world: CombatWorld, c: Combatant, v: CoverState, side: 1 | -1, distance: number): void {
  v.side = side;
  const { arena } = world, to = move(v.position, v.yaw + (Math.PI / 2) * side, distance); to.y = c.position.y;
  if (!fits(arena, c, to) || wall(arena, move(to, v.yaw + (Math.PI / 2) * side, c.radius * 0.7), v.yaw, c.radius + 0.45) === null) return;
  const next = snapToCover(arena, c, to, 0.5, v.yaw, 0.35); if (!next || Math.abs(arena.floor(to.x, to.z, to.y + 0.55) - to.y) > 0.5) return;
  // the measure of the wall is coarse: small differences would shake the body
  const [fx, fz] = forward(v.yaw), gap = (next.position.x - to.x) * fx + (next.position.z - to.z) * fz;
  v.yaw = angleDelta(0, v.yaw + angleDelta(v.yaw, next.yaw) * 0.15); v.low = next.low; v.height = next.height; v.position = Math.abs(gap) > 0.12 ? move(to, v.yaw, gap * 0.2) : to;
}
/** Where the body has to be now. */
export function coverPoint(v: CoverState): Vec3 { return v.shift > 0 && v.out > 0 ? move(v.position, v.yaw + (Math.PI / 2) * (v.peek === 'left' ? 1 : -1), v.shift * v.out * (2 - v.out)) : v.position; }
