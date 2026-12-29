import { attacks, type AttackDefinition } from '../core/attack.js';
import type { Combatant } from '../core/combatant.js';
import { hiddenAt, type CoverSpot } from '../core/cover.js';
import { muzzleOf } from '../core/firearm.js';
import { angleDelta, flatDistance, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import { FighterBrain } from './brain.js';
import { coverMapOf, eyeOf, judgeCover } from './cover-map.js';
import { hiveOf } from './hive.js';
import { isSupport, rangeOf, tokenOf } from './picker.js';
import { BRAIN_RULES as R } from './rules.js';
import { steer } from './steering.js';

/** Seconds waiting outside for a clear shot before giving up. */
const LOOK = 0.9;

/**
 * Who fights with a firearm. Each one looks for its own cover, far from the others and at another angle of the target,
 * hides, comes out to shoot, reloads out of sight, and moves when it is flanked or has been there for too long.
 * Without anything to hide behind it keeps its distance and never closes in.
 */
export class GunnerBrain extends FighterBrain {
  /** Where it hides, or is going to. */
  spot: CoverSpot | null = null;
  /** move: on its way. hold: hidden or shooting from its cover. open: there is nowhere to hide. */
  stage: 'move' | 'hold' | 'open' = 'open';
  private way: Vec3[] = []; private decide = 0; private travel = 0; private since = 0; private flushed = 0; private blind = 0; private out = 0; private healthThere = 0; private tries = 0;
  private wanted: { spot: CoverSpot; until: number } | null = null;
  /** Goes to this cover now, if it still can. */
  protected head(world: CombatWorld, self: Combatant, spot: CoverSpot): void {
    this.dropPlan(world, self); for (let n = this.bad.length - 1; n >= 0; n--) if (flatDistance(this.bad[n]!.at, spot.position) < 1.2) this.bad.splice(n, 1);
    if (this.spot && flatDistance(this.spot.position, spot.position) < 0.3) { this.wanted = null; return; }
    this.wanted = { spot, until: world.time + 9 }; this.decide = 0; if (this.stage === 'move') { this.spot = null; this.way = []; this.stage = 'open'; } else if (this.spot) this.restless = true;
  }
  /** Asked to go somewhere else as soon as there is a place. */
  protected restless = false;
  private readonly bad: { at: Vec3; until: number }[] = []; private glance = 0; private visible = false; private stuck = 0; private jams = 0; private last: Vec3 | null = null;

  // ---- for who fights in a group: each of these can be answered in another way ----
  /** Fights like this now? Otherwise like any other. */
  protected get covers(): boolean { return true; }
  /** What it thinks of a cover, in points against it. Null: does not go there. */
  protected judge(_world: CombatWorld, _self: Combatant, _at: Vec3, _known: Vec3): number | null { return 0; }
  /** Other places to look for covers around, and the furthest from the target that it accepts. */
  protected around(): Vec3 | null { return null; }
  protected get furthest(): number { return this.style.distance[1] + 5; }
  /** Has to get out of where it is. */
  protected astray(_self: Combatant): boolean { return false; }
  /** Aims, but waits for a sign. */
  protected get waits(): boolean { return false; }
  protected moved(_world: CombatWorld, _self: Combatant, _to: Vec3, _known: Vec3): void { /* nothing to tell */ }
  /** Seconds without a clear shot until it looks for an angle past the cover of the target; after more than twice that, it goes after it. */
  protected get patience(): number { return Infinity; }
  /** Seconds since the last clear shot. */
  protected cold = 0; private charging = 0;
  /** Out of sight at its cover. */
  protected sheltered(self: Combatant): boolean { return this.stage === 'hold' && self.cover !== null && self.cover.out <= 0.05 && this.flushed <= 0; }

  override think(world: CombatWorld, self: Combatant, dt: number): void {
    if (!this.covers || self.mount) { if (self.mount && this.spot) this.abandon(world, self); super.think(world, self, dt); return; }
    const hive = hiveOf(world); coverMapOf(world).warm(self.position);
    this.decide -= dt; this.since += dt; this.travel += dt;
    // a fight goes on while someone of the group knows where the target is
    if ((this.glance -= dt) <= 0) {
      this.glance = 0.1; this.visible = false;
      for (const o of world.enemiesOf(self)) {
        if (!self.notices(o)) continue;
        if (this.watches(world, self, o)) { hive.spot(o); if (o === this.target) this.visible = true; } else if (!hive.contact(o)) hive.spot(o);
      }
    }
    // a shot says where it came from, and starts the fight
    if (self.stat('sight') > 0) for (const n of hive.noises) if (n.radius >= 12 && world.time - n.time < 0.05 && n.by.alive && n.by.team !== self.team && flatDistance(n.position, self.position) < n.radius) self.awareness.set(n.by.id, 1);
    this.senses.held.clear();
    if (this.mode === 'fight' && this.target?.alive && self.stat('sight') > 0 && this.target.stat('visibility') > 0 && (hive.contact(this.target)?.age ?? Infinity) < R.gunMemory) this.senses.held.add(this.target.id);
    super.think(world, self, dt);
    if (self.lock && self.state === 'attack') self.intent.aimYaw = yawTo(self.position, self.lock.position);
    if (!this.target && this.spot) this.abandon(world, self);
  }
  /** Sees it from where its head is, or would be on coming out. Crouching does not hide from who already knows. */
  private watches(world: CombatWorld, self: Combatant, o: Combatant): boolean {
    if (flatDistance(self.position, o.position) > R.viewRange * 1.6 * self.stat('sight') * o.stat('visibility')) return false;
    if (world.smoked(self.center, o.center)) return false;
    const eye = { ...self.position, y: self.position.y + self.height * (self.crouching && !self.cover?.low ? 0.6 : 0.85) };
    return world.arena.clear(eye, o.center) || world.arena.clear(eye, { ...o.position, y: o.position.y + o.top * 0.95 });
  }
  protected abandon(world: CombatWorld, self: Combatant): void { this.spot = null; this.way = []; this.stage = 'open'; hiveOf(world).claim(self, null); if (self.cover) self.press({ type: 'cover' }); }

  protected override fight(world: CombatWorld, self: Combatant, target: Combatant, dt: number): void {
    if (!this.covers || self.mount) { super.fight(world, self, target, dt); return; }
    const hive = hiveOf(world), i = self.intent, s = this.style, known = hive.contact(target)?.position ?? target.position, d = flatDistance(self.position, known), yaw = yawTo(self.position, known), gun = self.gun, near = s.distance[0];
    i.aimYaw = yaw;
    if (!self.cover && this.react(world, self, target, d)) return;
    if (self.offBalance > 0) { this.dropPlan(world, self); this.wait = Math.max(this.wait, self.offBalance + 0.15); }
    // someone jumped on it: a blow to get rid of them, then away
    if (d < 2.4 && this.visible && self.offBalance <= 0 && this.wait < 0.6) {
      const blow = this.picker.available(world, self).filter((a) => tokenOf(a) === 'melee' && !isSupport(a) && d <= rangeOf(self, target, a).max)[0];
      if (blow && hive.acquire(self, target, 'melee') && hive.turn(target, self)) { this.plan = { attack: blow, giveUp: world.time + 1 }; this.picker.used(world, blow); self.press({ type: 'attack', attack: blow.id }); return; }
    }
    this.cold = this.visible && !target.cover ? 0 : this.cold + dt; const eager = this.cold > this.patience;
    if (eager && this.cold > this.patience * 2.5 && this.stage === 'hold' && !this.plan && !self.pinned && self.health > self.stat('maxHealth') * 0.4 && hive.moving(self, 7)) { this.charging = world.time + 7; this.cold = this.patience; this.abandon(world, self); }
    const hidden = this.stage === 'hold' && !this.exposed(world, self, known, target);
    this.flushed = this.stage === 'hold' && !hidden ? this.flushed + dt : 0;
    if (gun && gun.reload < 0 && !this.plan) {
      const part = gun.ammo / self.weapon!.gun!.magazine, calm = this.stage === 'hold' ? hidden : this.stage === 'open' && (d > near || !this.visible);
      if (part < 1 && calm && self.buffered?.command.type !== 'swap' && (gun.ammo <= 0 || part <= R.gunReload)) self.press({ type: 'reload' });
    }
    const reloading = (gun?.reload ?? -1) >= 0;
    // ---- does it need another place? ----
    if (self.pinned && self.cover && this.plan && self.cover.out < 0.5) { this.dropPlan(world, self); this.wait = Math.max(this.wait, 0.4 + world.random() * 0.4); }
    // who is held down cannot answer: the moment to go around it
    const stay = s.stay * (target.pinned ? 0.5 : 1);
    const forced = !this.spot || this.restless || (this.stage !== 'move' && this.astray(self)) || this.flushed > 0.35 || d < near * 0.55 || (this.stage === 'hold' && self.health < this.healthThere - self.stat('maxHealth') * 0.3), bored = this.stage === 'hold' && !reloading && (this.since > stay || this.blind >= 2 || eager) && !self.pinned;
    if (this.charging < world.time && this.stage !== 'move' && this.decide <= 0 && !this.plan && (forced || (bored && hive.moving(self)))) {
      this.decide = 0.45 + world.random() * 0.2; if (this.restless && this.spot) this.bad.push({ at: this.spot.position, until: world.time + 8 });
      const next = this.choose(world, self, target, known); this.restless = false;
      if (next && (next !== this.spot)) { this.go(world, self, next, known); if (!forced) hive.moving(self, 3); } else if (!forced) { this.since = 0; this.blind = 0; }
    }
    if (this.stage === 'move' && this.spot) { this.dropPlan(world, self); if (this.walk(world, self, dt)) return; }
    if (this.stage === 'hold' && this.spot) { this.hide(world, self, target, d, yaw, dt, reloading); return; }
    this.open(world, self, target, known, d, yaw, reloading);
  }

  // ---- covers ------------------------------------------------------------------------------------------------------
  private exposed(world: CombatWorld, self: Combatant, known: Vec3, target: Combatant): boolean {
    if (this.checked > world.time || !this.spot) return this.shown;
    this.checked = world.time + 0.15; return this.shown = !hiddenAt(world.arena, self, { position: self.cover?.position ?? this.spot.position, yaw: this.spot.yaw, low: this.spot.low, height: this.spot.height }, eyeOf(known, target.height));
  }
  private checked = 0; private shown = false;
  /** The best place now: hidden from the target, with a line to it, at the right distance and at an angle nobody else has. */
  protected choose(world: CombatWorld, self: Combatant, target: Combatant, known: Vec3, /** Only thinking about it: where the others would be. */ plan: readonly Vec3[] | null = null): CoverSpot | null {
    const w = this.wanted; if (w && !plan) { if (w.until < world.time) this.wanted = null; else if (!this.bad.some((b) => flatDistance(b.at, w.spot.position) < 0.3)) return w.spot; }
    const { arena } = world, hive = hiveOf(world), places = plan ?? hive.places(self), budget = plan ? 2000 : 24, [near, far] = this.style.distance, flank = this.style.flank, map = coverMapOf(world), also = this.around(), furthest = this.furthest, others = places.map((p) => yawTo(known, p));
    for (let n = this.bad.length - 1; n >= 0; n--) if (this.bad[n]!.until < world.time) this.bad.splice(n, 1);
    const all = [...map.near(known, Math.min(24, far + 3), budget), ...map.near(self.position, 8, budget), ...(also ? map.near(also, 10, budget) : [])], list: { spot: CoverSpot; score: number }[] = [];
    for (const spot of new Set(all)) {
      const p = spot.position, dt = flatDistance(p, known), walk = flatDistance(p, self.position);
      if (dt < near * 0.7 || dt > furthest || Math.abs(angleDelta(spot.yaw, yawTo(p, known))) > 1.15 || places.some((o) => flatDistance(o, p) < 2.4) || this.bad.some((b) => flatDistance(b.at, p) < 1.2)) continue;
      const extra = this.judge(world, self, p, known); if (extra === null) continue;
      // passing beside the target to get there
      const u = Math.max(0, Math.min(1, ((known.x - self.position.x) * (p.x - self.position.x) + (known.z - self.position.z) * (p.z - self.position.z)) / (walk * walk || 1))), pass = Math.hypot(self.position.x + (p.x - self.position.x) * u - known.x, self.position.z + (p.z - self.position.z) * u - known.z);
      const past = this.cold > this.patience && target.cover && !hiddenAt(arena, target, target.cover, eyeOf(p, self.height)) ? 7 : 0;
      const angle = yawTo(known, p), crowd = others.reduce((sum, a) => sum + Math.max(0, 1.25 - Math.abs(angleDelta(a, angle))) * 4, 0), behind = Math.abs(angleDelta(target.yaw, angle)) / Math.PI;
      list.push({ spot, score: -past + Math.max(0, near - dt) * 1.5 + Math.min(7, Math.max(0, dt - far) * 1.6) + extra + walk * 0.24 + (pass < near * 0.5 && walk > 2 ? 4 : 0) + crowd * flank * 1.4 - behind * flank * 2 + (plan ? 0 : (this.since > this.style.stay && spot === this.spot ? 3 : 0) + world.random()) });
    }
    list.sort((a, b) => a.score - b.score); let best: CoverSpot | null = null, score = 14;
    for (const c of list.slice(0, 16)) {
      if (c.score >= score) break;
      const j = judgeCover(arena, self, c.spot, known, target.height); if (!j.hidden) continue;
      if (plan && !map.path(self.position, c.spot.position, known, near * 0.8)) continue; const total = c.score + (j.line === 'full' ? 0 : j.line === 'high' ? 1.5 : 7); if (total < score) { score = total; best = c.spot; }
    }
    return best;
  }
  private go(world: CombatWorld, self: Combatant, spot: CoverSpot, danger: Vec3): void {
    const way = coverMapOf(world).path(self.position, spot.position, danger, this.style.distance[0] * 0.8);
    if (!way) { this.wanted = null; this.bad.push({ at: spot.position, until: world.time + 20 }); return; }
    if (self.cover) self.press({ type: 'cover' });
    this.spot = spot; this.way = way; this.stage = 'move'; this.travel = 0; this.stuck = this.jams = 0; this.last = null; this.tries = 0; hiveOf(world).claim(self, spot); this.moved(world, self, spot.position, danger);
  }
  /** Follows the way to its cover. False once it is there, or when it gives up. */
  private walk(world: CombatWorld, self: Combatant, dt: number): boolean {
    const spot = this.spot!, left = flatDistance(self.position, spot.position);
    if (left < 0.6) {
      this.checked = 0; this.shown = false; this.stage = 'hold'; this.since = this.blind = this.flushed = this.out = 0; this.healthThere = self.health; this.wait = Math.max(this.wait, 0.25 + world.random() * 0.5); return false;
    }
    // finishing a burst, or on the ground, is not being stuck
    if (self.state !== 'free') { this.stuck = 0; this.last = null; this.travel -= dt; return true; }
    if ((this.stuck += dt) > 0.6) { if (this.last && flatDistance(this.last, self.position) < 0.35) { this.jams++; this.jammed(world, self); this.way = coverMapOf(world).path(self.position, spot.position) ?? this.way; } this.last = { ...self.position }; this.stuck = 0; }
    if (this.jams > 2 || this.travel > 12) { this.bad.push({ at: spot.position, until: world.time + 12 }); this.abandon(world, self); return false; }
    this.follow(world, self, left > 1.6);
    return true;
  }
  /** Nothing alive is in the way: it is the scenery, narrower than it looked. */
  private jammed(world: CombatWorld, self: Combatant): void {
    const to = this.way[0]; if (!to || world.combatants.some((c) => c !== self && c.alive && flatDistance(c.position, self.position) < c.radius + self.radius + 0.4)) return;
    const a = yawTo(self.position, to), d = Math.min(0.7, flatDistance(self.position, to)); if (this.way.length > 1) coverMapOf(world).block({ x: self.position.x + Math.sin(a) * d, y: self.position.y, z: self.position.z + Math.cos(a) * d });
  }
  private follow(world: CombatWorld, self: Combatant, sprint: boolean): void {
    const map = coverMapOf(world), w = this.way; while (w.length > 1 && flatDistance(w[0]!, self.position) < (self.mount ? 2 : 0.5)) w.shift();
    // cuts the corners of the grid
    if (w.length > 1 && map.straight(self.position, w[Math.min(3, w.length - 1)]!)) w.splice(0, Math.min(3, w.length - 1));
    const to = w[0]; if (!to) return; self.intent.sprint = sprint; if (self.mount && w.length < 2) self.mount.ride!.gap = flatDistance(self.position, to);
    // the way already goes round walls: only allies are left to avoid
    let a = yawTo(self.position, to); const ahead = { x: self.position.x + Math.sin(a) * 0.9, y: 0, z: self.position.z + Math.cos(a) * 0.9 };
    if (w.length > 1 && world.combatants.some((c) => c !== self && c.alive && c.team === self.team && flatDistance(c.position, ahead) < c.radius + 0.35)) a += 0.8;
    self.intent.x = Math.sin(a); self.intent.z = Math.cos(a);
  }

  // ---- shooting ----------------------------------------------------------------------------------------------------
  private shotPlan(world: CombatWorld, self: Combatant, target: Combatant, d: number): boolean {
    const ready = this.picker.available(world, self).filter((a) => tokenOf(a) === 'ranged' && !isSupport(a) && d >= rangeOf(self, target, a).min && d <= rangeOf(self, target, a).max + 0.5); if (!ready.length) return false;
    let n = world.random() * ready.reduce((sum, a) => sum + (a.ai?.weight ?? 1), 0); const attack: AttackDefinition = ready.find((a) => (n -= a.ai?.weight ?? 1) <= 0) ?? ready[0]!;
    if (!hiveOf(world).acquire(self, target, 'gun')) return false;
    this.plan = { attack, giveUp: world.time + LOOK + 1.2 }; this.out = 0; return true;
  }
  private hide(world: CombatWorld, self: Combatant, target: Combatant, d: number, yaw: number, dt: number, reloading: boolean): void {
    const i = self.intent, hive = hiveOf(world), spot = this.spot!;
    if (!self.cover) {
      const off = flatDistance(self.position, spot.position);
      if (off > 0.3) { const a = yawTo(self.position, spot.position); i.x = Math.sin(a) * 0.5; i.z = Math.cos(a) * 0.5; }
      if (off > 1.5) { this.stage = 'open'; this.spot = null; hive.claim(self, null); return; }
      if (off < 0.5 && self.buffered?.command.type !== 'cover') { if (this.tries++ > 40) { this.bad.push({ at: spot.position, until: world.time + 15 }); this.abandon(world, self); } else self.press({ type: 'cover' }); }
      i.crouch = spot.low; return;
    }
    this.tries = 0;
    if (self.pinned && !this.plan) { this.wait = Math.max(this.wait, 0.3); return; }
    if (!this.plan) { if (this.wait <= 0 && !reloading && self.offBalance <= 0 && !this.shotPlan(world, self, target, d)) { this.wait = 0.25; if (d > this.reach(self, target) + 0.5) this.blind = 2; } if (!this.plan) return; }
    if (!hive.acquire(self, target, 'gun') || world.time > this.plan!.giveUp) { this.dropPlan(world, self); this.wait = 0.5; return; }
    if (this.waits) { this.plan!.giveUp = world.time + 1.5; return; }
    i.guard = true; this.out += dt;
    if (self.cover.out < 0.98 || Math.abs(angleDelta(self.yaw, yaw)) > 0.35) return;
    const masked = this.masked(world, self, target), line = !masked && world.exposed(muzzleOf(self, yaw), target) !== null && !world.smoked(self.center, target.center), contact = hive.contact(target), guess = !line && !masked && this.out > 0.45 && (contact?.age ?? 9) < 5 && world.random() < this.style.suppress * dt * 3;
    if (line || guess) { if (!hive.turn(target, self)) { this.plan!.giveUp = Math.max(this.plan!.giveUp, world.time + 0.3); return; } this.blind = line ? 0 : this.blind + 1; if (line) this.cold = 0; this.fire(world, self); } else if (this.out > LOOK) { this.blind++; this.dropPlan(world, self); this.wait = 0.6 + world.random() * 0.8; }
  }
  /** The furthest it can shoot. */
  private reach(self: Combatant, target: Combatant): number { return Math.max(1, ...this.picker.ids.map((id) => attacks.get(id)).filter((a) => tokenOf(a) === 'ranged' && !isSupport(a)).map((a) => rangeOf(self, target, a).max)); }
  private fire(world: CombatWorld, self: Combatant): void { const { attack } = this.plan!; this.picker.used(world, attack); self.press({ type: 'attack', attack: attack.id }); }
  /** Nowhere to hide: keeps far, moves sideways, and backs off from who comes. */
  private open(world: CombatWorld, self: Combatant, target: Combatant, known: Vec3, d: number, yaw: number, reloading: boolean): void {
    const [near, far] = this.style.distance, hive = hiveOf(world), line = this.visible && !this.masked(world, self, target) && world.exposed(muzzleOf(self, yaw), target) !== null;
    if (this.plan || (this.wait <= 0 && !reloading && line && this.shotPlan(world, self, target, d))) {
      if (!line || !this.plan || !hive.acquire(self, target, 'gun') || world.time > this.plan.giveUp) { this.dropPlan(world, self); this.wait = 0.3; }
      else if (Math.abs(angleDelta(self.yaw, yaw)) < 0.4 && !this.waits && hive.turn(target, self)) { this.fire(world, self); return; }
    }
    const wanted = Math.min(far, this.reach(self, target) - 0.3), side = this.side;
    if (d < Math.min(near, wanted)) { self.intent.sprint = d < near * 0.6 && !reloading; steer(world, self, yaw + Math.PI + side * 0.5, 1, side); return; }
    if (!line && d > near) { this.approach(world, self, known); return; }
    if (d > wanted) { this.approach(world, self, known); return; }
    steer(world, self, yaw + (side * Math.PI) / 2, this.style.circle, side);
  }
  protected approach(world: CombatWorld, self: Combatant, to: Vec3): void {
    if (this.replan < world.time || !this.way.length) { this.replan = world.time + 0.8; this.way = coverMapOf(world).path(self.position, to) ?? [{ ...to }]; }
    this.follow(world, self, flatDistance(self.position, to) > this.style.distance[1] + 3);
  }
  private replan = 0;

  // ---- out of the fight --------------------------------------------------------------------------------------------
  /** Goes to look with care: stops as soon as it sees the place. */
  protected override search(world: CombatWorld, self: Combatant, dt: number): void {
    if (!this.covers || self.mount) { super.search(world, self, dt); return; }
    const at = this.senses.lastKnown;
    if (at && self.stat('sight') > 0 && this.searching > dt) {
      const d = flatDistance(self.position, at), sees = world.arena.clear({ ...self.position, y: self.position.y + self.height * 0.85 }, { ...at, y: at.y + 0.8 });
      if (d > 5 || (!sees && d > 2)) { this.searching -= dt * 0.5; this.approach(world, self, at); self.intent.sprint = false; return; }
      if (sees) { this.searching -= dt; self.yaw += angleDelta(self.yaw, yawTo(self.position, at)) * Math.min(1, dt * 4); return; }
    }
    super.search(world, self, dt);
  }
}
