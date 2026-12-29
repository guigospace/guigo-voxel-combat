import type { Object3D } from 'three';
import type { Vec3 } from '../../core/index.js';
import type { CommandView } from '../../party/command-view.js';
import type { Forecast, Foreseen } from '../../party/forecast.js';
import { CubeBatch } from '../fx/batch.js';
import { COMBAT_COLORS as C } from '../fx/palette.js';

const GOLD = 0xffd24a, WHITE = 0xf4efe2, TAU = Math.PI * 2;
/** What is drawn on the ground of the view from above: who is selected, where each one goes and whom it goes after. Seen through walls. */
export class CommandMarks {
  private readonly batch: CubeBatch; /** People who are not there yet. */ private readonly dolls: CubeBatch; private time = 0;
  constructor(scene: Object3D, private readonly view: CommandView, private readonly reducedMotion = false) { this.batch = new CubeBatch(scene, 1700, 0.92); this.batch.mesh.material.depthTest = false; this.batch.mesh.renderOrder = 30; this.batch.mesh.name = 'CommandMarks'; this.dolls = new CubeBatch(scene, 24, 0.65); this.dolls.mesh.material.depthTest = false; this.dolls.mesh.renderOrder = 31; this.dolls.mesh.name = 'CommandDolls'; }
  update(dt: number): void {
    const b = this.batch, { view: v } = this; b.begin(); this.dolls.begin(); if (v.open) { if (!this.reducedMotion) this.time += dt; this.draw(); } b.end(); this.dolls.end();
  }
  private draw(): void {
    const { view: v } = this, { party, cursor } = v, chosen = v.chosen;
    for (const c of party.companions) {
      if (!c.alive) continue; const own = chosen.includes(c), book = party.brainOf(c).orders, p = c.position; if (own) this.ring(p, c.radius + 0.42, 0.13, C.ally, 18, v.selected.length ? 1 : 0.6);
      let from: Vec3 = p; if (book.post && !book.current) this.square(book.post, 0.34, own ? C.ally : 0x4a7390, false); if (book.post && !book.current && Math.hypot(book.post.x - p.x, book.post.z - p.z) > 1.2) this.dashes(p, book.post, C.ally, 0.09);
      for (const o of book.queue) { const to = o.target && (o.target.alive || o.target.fallen) ? o.target.position : o.at; if (!to || o.target === c) continue; const color = o.signal ? GOLD : o.target && o.target.team !== c.team ? C.foe : C.ally; this.dashes(from, to, color, own ? 0.12 : 0.07); if (o.at) this.square(o.at, 0.34, color, o.at.cover !== null); else this.ring(to, (o.target?.radius ?? 0.4) + 0.55, 0.1, color, 16, 1); from = to; }
      // with a tactic, where it is going to hide
      const lair = book.any ? null : party.brainOf(c).hideout; if (lair && Math.hypot(lair.x - p.x, lair.z - p.z) > 1.2) { this.dashes(p, lair, C.ally, 0.07); this.square(lair, 0.28, 0x4a7390, false); }
    }
    for (const f of v.foes) this.ring(f.position, f.radius + 0.3, 0.09, C.foe, 14, 0.7);
    // where the cursor is, and what would happen there
    const w = cursor.who, f = v.preview(); if (f) this.future(f); if (v.pointing) return;
    if (w) this.ring(w.position, w.radius + 0.75 + (this.reducedMotion ? 0 : Math.sin(this.time * 6) * 0.06), 0.15, w.team === party.leader.team ? C.ally : C.foe, 20, 1); else this.ring(cursor.at, 0.34, 0.1, WHITE, 10, 1);
  }
  private ring(at: Vec3, r: number, size: number, color: number, count: number, part: number): void { for (let i = 0; i < count; i++) { const a = (i / count) * TAU + this.time * 0.5; this.batch.box(at.x + Math.sin(a) * r, at.y + 0.07, at.z + Math.cos(a) * r, size * part, 0.04, size * part, color, a); } }
  /** Where someone will stand; with a bar in front when there is something to hide behind. */
  private square(at: Vec3 & { yaw?: number }, r: number, color: number, cover: boolean): void {
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) this.batch.box(at.x + x * r, at.y + 0.07, at.z + z * r, 0.17, 0.05, 0.17, color); const yaw = at.yaw ?? 0; if (cover) this.batch.box(at.x + Math.sin(yaw) * 0.62, at.y + 0.09, at.z + Math.cos(yaw) * 0.62, 0.95, 0.1, 0.16, color, yaw);
  }
  /** Small cubes that walk to where it goes. */
  private dashes(a: Vec3, b: Vec3, color: number, size: number): void {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l < 1) return; const yaw = Math.atan2(dx, dz), gap = Math.max(0.62, l / 60);
    for (let d = 0.5 + ((this.time * 1.4) % gap); d < l - 0.4; d += gap) { const u = d / l; this.batch.box(a.x + dx * u, a.y + (b.y - a.y) * u + 0.08, a.z + dz * u, size, 0.04, size * 2.4, color, yaw); }
  }
  /** The order that has not been given yet: a doll of each one where it would be, its way there, whom it goes for and what falls where. */
  private future(f: Forecast): void {
    for (const a of f.areas) { const color = a.kind === 'grenade' || a.kind === 'trap' ? GOLD : a.kind === 'smoke' ? WHITE : C.ally; this.ring(a.at, a.radius, a.kind === 'stay' ? 0.1 : 0.16, color, Math.min(64, Math.round(a.radius * 9)), 1); if (a.by) this.dashes(a.by.position, a.at, color, 0.08); }
    for (const m of f.moves) {
      const away = Math.hypot(m.at.x - m.who.position.x, m.at.z - m.who.position.z); if (away > 0.8) { this.dashes(m.who.position, m.at, WHITE, 0.09); this.doll(m); }
      if (m.sure) this.square(m.at, 0.34, WHITE, m.at.cover !== null); else this.ring(m.at, 0.5, 0.09, WHITE, 12, 1);
      if (m.target) this.dashes(m.at, m.target.position, C.foe, 0.07); else if (m.does === 'watch' || m.does === 'stay' || m.does === 'go') this.arrow(m.at, m.look);
    }
  }
  private doll({ who, at, look }: Foreseen): void {
    const h = who.height * (at.cover?.low ? 0.66 : 1), s = Math.sin(look), c = Math.cos(look), w = who.radius * 1.5; this.dolls.box(at.x, at.y + h * 0.24, at.z, w * 0.72, h * 0.46, w * 0.5, C.ally, look); this.dolls.box(at.x, at.y + h * 0.62, at.z, w, h * 0.32, w * 0.58, C.ally, look); this.dolls.box(at.x, at.y + h * 0.89, at.z, w * 0.66, h * 0.2, w * 0.66, WHITE, look);
    this.dolls.box(at.x + s * 0.5, at.y + h * 0.64, at.z + c * 0.5, 0.12, 0.12, 0.6, WHITE, look);
  }
  /** Where it will be looking. */
  private arrow(at: Vec3, yaw: number): void { const s = Math.sin(yaw), c = Math.cos(yaw); for (let i = 0; i < 4; i++) { const d = 0.85 + i * 0.32; this.batch.box(at.x + s * d, at.y + 0.08, at.z + c * d, 0.5 - i * 0.13, 0.04, 0.14, WHITE, yaw); } }
  dispose(): void { this.batch.dispose(); this.dolls.dispose(); }
}
