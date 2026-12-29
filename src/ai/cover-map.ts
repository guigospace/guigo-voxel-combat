import { hiddenAt, peekFrom, snapToCover, type Body, type CoverSpot } from '../core/cover.js';
import { angleDelta, flatDistance, type Arena, type Vec3 } from '../core/types.js';

const SIZE = 0.7, FLAT: Body = { radius: 0.4, height: 1.75 };
const keyOf = (x: number, z: number): number => (x + 4096) * 8192 + z + 4096;
interface Cell { x: number; z: number; y: number; walk: boolean; spots: CoverSpot[] | null }
/** Cells sorted by distance, so that a small budget finds the near ones first. */
const RING: readonly (readonly [x: number, z: number, d: number])[] = (() => { const list: [number, number, number][] = [], n = 40; for (let x = -n; x <= n; x++) for (let z = -n; z <= n; z++) { const d = Math.hypot(x, z) * SIZE; if (d <= n * SIZE) list.push([x, z, d]); } return list.sort((a, b) => a[2] - b[2]); })();

/** Where one can walk and hide in a scenery that does not move. Measured little by little, and remembered. */
export class CoverMap {
  private readonly cells = new Map<number, Cell>();
  constructor(readonly arena: Arena) {}

  private cell(ix: number, iz: number, y: number): Cell {
    const key = keyOf(ix, iz) * 64 + (Math.round(y / 2) & 63); let c = this.cells.get(key); if (c) return c;
    const x = ix * SIZE, z = iz * SIZE, floor = this.arena.floor(x, z, y + 0.9), [px, pz] = this.arena.pushOut(x, z, FLAT.radius, floor + 0.4, floor + FLAT.height);
    this.cells.set(key, c = { x, z, y: floor, walk: Number.isFinite(floor) && Math.abs(floor - y) < 1.6 && Math.hypot(px - x, pz - z) < 0.08, spots: null }); return c;
  }
  /** Known covers around a point. Measures at most `budget` new places per call. */
  near(at: Vec3, radius: number, budget = 24): CoverSpot[] {
    const cx = Math.round(at.x / SIZE), cz = Math.round(at.z / SIZE), out: CoverSpot[] = [];
    for (const [dx, dz, d] of RING) {
      if (d > radius) break;
      const c = this.cell(cx + dx, cz + dz, at.y); if (!c.walk) continue;
      if (!c.spots) { if (budget-- <= 0) continue; this.measure(c, cx + dx, cz + dz); }
      out.push(...c.spots!);
    }
    return out;
  }
  private measure(c: Cell, ix: number, iz: number): void {
    const spot = snapToCover(this.arena, FLAT, { x: c.x, y: c.y, z: c.z }, 0.75); c.spots = [];
    // what is on the other side of a thin wall is another place
    if (!spot || flatDistance(spot.position, c) >= 1) return;
    // the same place, already found from a cell beside this one
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (this.cell(ix + dx, iz + dz, c.y).spots?.some((o) => flatDistance(o.position, spot.position) < 0.45 && Math.abs(angleDelta(o.yaw, spot.yaw)) < 0.6)) return;
    c.spots.push(spot);
  }
  private centre: Vec3 | null = null; private cursor = 0;
  /** Gets to know the surroundings a little more: called often with a small `count`, nobody has to stop and look. */
  warm(at: Vec3, count = 4): void {
    if (!this.centre || (this.cursor >= RING.length && flatDistance(this.centre, at) > 12)) { this.centre = { ...at }; this.cursor = 0; }
    const cx = Math.round(this.centre.x / SIZE), cz = Math.round(this.centre.z / SIZE);
    while (this.cursor < RING.length && count > 0) { const r = RING[this.cursor++]!, c = this.cell(cx + r[0], cz + r[1], this.centre.y); count -= 0.1; if (c.walk && !c.spots) { this.measure(c, cx + r[0], cz + r[1]); count--; } }
  }
  /** Points to walk through, going round walls and, if asked, far from a danger. Null when there is no way. */
  path(from: Vec3, to: Vec3, danger: Vec3 | null = null, keep = 5): Vec3[] | null {
    const sx = Math.round(from.x / SIZE), sz = Math.round(from.z / SIZE), gx = Math.round(to.x / SIZE), gz = Math.round(to.z / SIZE), id = keyOf;
    interface Node { x: number; z: number; y: number; g: number; f: number; from: Node | null; done: boolean }
    const best = new Map<number, Node>(), open: Node[] = [], push = (n: Node): void => { let i = open.push(n) - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p]!.f <= n.f) break; open[i] = open[p]!; i = p; } open[i] = n; };
    const pop = (): Node => { const top = open[0]!, last = open.pop()!; if (open.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= open.length) break; if (k + 1 < open.length && open[k + 1]!.f < open[k]!.f) k++; if (open[k]!.f >= last.f) break; open[i] = open[k]!; i = k; } open[i] = last; } return top; };
    const start: Node = { x: sx, z: sz, y: from.y, g: 0, f: 0, from: null, done: false }; best.set(id(sx, sz), start); push(start);
    for (let steps = 0; open.length && steps < 2600; steps++) {
      const n = pop(); if (n.done) continue; n.done = true;
      // the goal may touch a wall: arriving beside it is enough
      if (Math.hypot(n.x * SIZE - to.x, n.z * SIZE - to.z) < 1.05) { const way: Vec3[] = [{ ...to }]; for (let p: Node | null = n.from; p?.from; p = p.from) way.push({ x: p.x * SIZE, y: p.y, z: p.z * SIZE }); return way.reverse(); }
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const x = n.x + dx, z = n.z + dz, c = this.cell(x, z, n.y); if (!c.walk || Math.abs(c.y - n.y) > 0.6) continue;
        if (dx && dz && !(this.cell(n.x + dx, n.z, n.y).walk && this.cell(n.x, n.z + dz, n.y).walk)) continue;
        const near = danger ? Math.max(0, keep - flatDistance(c, danger)) : 0, g = n.g + Math.hypot(dx, dz) * SIZE * (1 + near), k = id(x, z), old = best.get(k); if (old && old.g <= g) continue;
        const node: Node = { x, z, y: c.y, g, f: g + Math.hypot(gx - x, gz - z) * SIZE, from: n, done: false }; best.set(k, node); push(node);
      }
    }
    return null;
  }
  /** Someone could not get through here: nobody else tries. */
  block(at: Vec3): void { this.cell(Math.round(at.x / SIZE), Math.round(at.z / SIZE), at.y).walk = false; }
  /** Can one walk straight from a point to another? */
  straight(from: Vec3, to: Vec3): boolean {
    const n = Math.ceil(flatDistance(from, to) / 0.35);
    for (let i = 1; i < n; i++) { const t = i / n, x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t, [px, pz] = this.arena.pushOut(x, z, FLAT.radius, from.y + 0.4, from.y + FLAT.height); if (Math.hypot(px - x, pz - z) > 0.06 || Math.abs(this.arena.floor(x, z, from.y + 0.55) - from.y) > 0.5) return false; }
    return true;
  }
}
const maps = new WeakMap<Arena, CoverMap>();
/** The map of the scenery of a world, shared by all fights in it. */
export function coverMapOf(world: { readonly arena: Arena }): CoverMap { let m = maps.get(world.arena); if (!m) maps.set(world.arena, m = new CoverMap(world.arena)); return m; }
/** Call it after changing the scenery (a wall fell, a door opened). */
export function forgetCover(arena: Arena): void { maps.delete(arena); }

const EYE = 0.78;
/** Where someone who stands there sees and shoots from. */
export const eyeOf = (at: Vec3, height: number): Vec3 => ({ x: at.x, y: at.y + height * EYE, z: at.z });
/** What a cover is worth against someone at `threat`: hides who is in it, and lets it shoot from there. */
export function judgeCover(arena: Arena, body: Body, spot: CoverSpot, threat: Vec3, height: number): { hidden: boolean; line: 'none' | 'high' | 'full' } {
  const eye = eyeOf(threat, height), hidden = hiddenAt(arena, body, spot, eye), yaw = Math.atan2(threat.x - spot.position.x, threat.z - spot.position.z), p = peekFrom(arena, body, spot, yaw);
  if (!p) return { hidden, line: 'none' };
  const a = spot.yaw + (Math.PI / 2) * (p.peek === 'left' ? 1 : -1), from = { x: spot.position.x + Math.sin(a) * p.shift, y: spot.position.y + body.height * EYE, z: spot.position.z + Math.cos(a) * p.shift };
  return { hidden, line: arena.clear(from, { ...threat, y: threat.y + height * 0.45 }) ? 'full' : arena.clear(from, eye) ? 'high' : 'none' };
}
