import { Euler, Group, Quaternion, Vector3, type Camera, type Object3D } from 'three';
import { clamp, effects, heldGrenade, muzzleOf, timeToContact, throwPath, yawTo, type Combatant, type CombatWorld, type HitResult, type Projectile, type Zone } from '../../core/index.js';
import type { ActorLookup } from '../contracts.js';
import { softenOutlines } from '../actor/outline.js';
import { CubeBatch, CubeParticles } from './batch.js';
import { COMBAT_COLORS as C, lookOf, statusOf, TELEGRAPH_GLYPHS, THREADS, threadOf, type Look } from './palette.js';
import { Trail } from './trail.js';

const SMOKE_CUBES = 120, SMOKE_SHADES = [0x6f777f, 0x7f878f, 0x8f979f, 0xa2a9b0, 0xb6bcc2];
export interface FxOptions {
  /** Warnings turn to it. */
  camera?: Camera;
  /** Whose side is drawn as friendly. */
  player?: Combatant;
  /** Bright flashes on bodies. */
  flashes?: boolean;
  /** Fewer particles, no pulsing. */
  reducedMotion?: boolean;
  trails?: boolean;
  /** Line around bodies and marks on the ground that tell friends from enemies. `group` (default): only when someone fights beside the player. */
  sides?: boolean | 'group';
  /** Of these two, the line around bodies and the marks on the ground. Both are on by default. */
  outline?: boolean; marks?: boolean;
  /** 0 is a solid line around bodies; towards 1 it gets thinner and more see-through. */
  softness?: number;
  /** Multiplies the number of particles (0.5 on weak phones). */
  density?: number;
}
interface Ghost { x: number; y: number; z: number; yaw: number; height: number; radius: number; age: number; life: number; color: number }
interface Ring { x: number; y: number; z: number; from: number; to: number; age: number; life: number; color: number; size: number; lift: number }
interface Beam { a: Combatant; b: Combatant; age: number; life: number; color: number }
interface Lag { x: number; y: number; z: number }
const TAU = Math.PI * 2, TRAILS = 12, Q = new Quaternion(), Q2 = new Quaternion(), E = new Euler(), V = new Vector3(), BASE = new Vector3(), TIP = new Vector3(), AT = new Vector3(), RIGHT = new Vector3(), UPWARD = new Vector3(), ALONG = new Vector3(0, 0, 1);

/** Everything that flies, shines or breaks. Reads the fight and listens to its events; never changes it. */
export class CombatFx {
  readonly group = new Group();
  readonly options: FxOptions;
  private readonly solid: CubeBatch; private readonly glow: CubeBatch; private readonly over: CubeBatch; private readonly dust: CubeParticles;
  private readonly trails: Trail[] = []; private readonly trailColor = new Map<Trail, number>();
  private readonly ghosts: Ghost[] = Array.from({ length: 14 }, () => ({ x: 0, y: 0, z: 0, yaw: 0, height: 0, radius: 0, age: 1, life: 0, color: 0 }));
  private readonly rings: Ring[] = Array.from({ length: 20 }, () => ({ x: 0, y: 0, z: 0, from: 0, to: 0, age: 1, life: 0, color: 0, size: 0, lift: 0 }));
  private readonly beams: Beam[] = []; private readonly lags = new Map<number, Lag>(); private readonly hidden = new Set<number>();
  private time = 0; private pulse = 0; private readonly off: (() => void)[];

  constructor(private readonly world: CombatWorld, scene: Object3D, private readonly actors: ActorLookup, options: FxOptions = {}) {
    this.options = { sides: 'group', outline: true, marks: true, softness: 0.35, flashes: true, trails: true, density: 1, ...options };
    this.group.name = 'CombatFx'; scene.add(this.group);
    this.solid = new CubeBatch(this.group, 1300); this.glow = new CubeBatch(this.group, 1400, 0.55); this.over = new CubeBatch(this.group, 420, 0.95); this.over.mesh.material.depthTest = false; this.over.mesh.renderOrder = 20;
    this.dust = new CubeParticles(this.group, 900);
    for (let i = 0; i < TRAILS; i++) this.trails.push(new Trail(this.group));
    const { events } = world;
    this.off = [
      events.on('hit', (h) => this.onHit(h)), events.on('block', (h) => this.onBlock(h)), events.on('parry', (h) => this.onParry(h)),
      events.on('guardBreak', ({ combatant: c }) => this.onBreak(c)),
      events.on('duo', (e) => {
        const { leader: a, partner: b, target: t } = e, at = t.position, gold = C.duo;
        if (e.phase === 'start') { for (const c of [a, b]) { this.ring(c.position.x, c.position.y + 0.1, c.position.z, 0.2, 1.6, 0.45, gold, 0.12); this.rise(c, 10, gold, 0xffffff); } if (this.beams.length < 8) this.beams.push({ a, b, age: 0, life: 0.5, color: gold }); this.ring(at.x, at.y + 0.1, at.z, 3.4, t.radius + 0.3, 0.5, gold, 0.14); }
        else if (e.phase === 'finish') { this.rise(a, 12, gold, 0xffffff); this.world.after(0.5, () => { this.ring(at.x, at.y + 0.1, at.z, 0.4, 5, 0.5, gold, 0.18); this.burst(t.center, 34, 5, gold, 0xffffff, 0.11, 0.7, 4); if (this.options.flashes) this.actors(t)?.flash(gold, 0.14); }); }
      }),
      events.on('tactic', (e) => { this.held = e.place ? { ...e.place, range: e.range } : null; if (e.target) this.ring(e.target.position.x, e.target.position.y + 0.1, e.target.position.z, 2.2, e.target.radius + 0.3, 0.5, C.ally, 0.14); }),
      events.on('charged', ({ combatant: c }) => { this.ring(c.position.x, c.position.y + c.height * 0.5, c.position.z, 0.2, 1.3, 0.25, C.chargeFull, 0.08); if (this.options.flashes) this.actors(c)?.flash(C.chargeFull, 0.1); }),
      events.on('dodge', (e) => { const c = e.combatant; this.ghost(c, e.perfect ? C.parryPerfect : C.dodge, e.perfect ? 0.5 : 0.3); if (e.perfect) this.ring(c.position.x, c.position.y + 0.9, c.position.z, 0.3, 1.8, 0.35, C.dodge, 0.07); else this.puff(c, 5, 1.6); }),
      events.on('hoof', ({ mount, strength, leg }) => { if (strength > 0.3 && (leg & 1) === 0) this.puff(mount, Math.round(1 + strength * 3), 0.8 + strength); }), events.on('flap', (e) => { if (e.height < 3) this.puff(e.mount, 6, 3.4 - e.height * 0.8); }), events.on('mount', (e) => { if (e.phase === 'rear' || e.phase === 'thrown') this.puff(e.mount, 12, 2); }),
      events.on('jump', ({ combatant: c }) => this.puff(c, 6, 1.4)), events.on('land', ({ combatant: c, speed }) => { if (speed > 3.5) this.puff(c, Math.min(22, speed * 1.4), Math.min(4, speed * 0.28)); }),
      events.on('attackStart', ({ attacker, attack }) => { if (attacker.brain && !attacker.party && attack.telegraph && this.options.flashes) this.actors(attacker)?.flash(attack.telegraph === 'dodge' ? C.telegraphDodge : C.telegraphParry, 0.12); }),
      events.on('revive', ({ combatant: c }) => { this.burst(c.center, 30, 2.4, C.heal, 0xffffff, 0.09, 0.9, -1); }),
      events.on('death', ({ combatant: c }) => { this.lags.delete(c.id); this.burst(c.center, 26, 2.6, C.hurt, 0x5a4a48, 0.09, 0.9, 6); }),
      events.on('remove', ({ combatant: c }) => { this.lags.delete(c.id); this.hidden.delete(c.id); this.burst(c.position, 14, 1.4, 0x5a4a48, 0x2b2430, 0.08, 0.8, -1); }),
      events.on('heal', ({ combatant: c, amount }) => { if (amount >= 1) this.rise(c, 8, C.heal, 0xffffff); }),
      events.on('effectStart', ({ owner, effect }) => { const t = threadOf(effect.definition.tags), s = t ? THREADS[t]! : statusOf(effect.definition.tags, effect.definition.kind); this.ring(owner.position.x, owner.position.y + 0.1, owner.position.z, effect.definition.kind === 'buff' ? 0.2 : 1.3, effect.definition.kind === 'buff' ? 1.1 : 0.3, 0.4, s.color, 0.09); }),
      events.on('castStart', ({ caster, spell }) => this.rise(caster, 8, hex(spell.color), 0xffffff)),
      events.on('castEnd', (e) => {
        if (e.interrupted) return;
        const color = hex(e.spell.color); this.burst(e.caster.center, 8, 1.6, color, 0xffffff, 0.06, 0.4, 0);
        if (e.target && e.target !== e.caster) { if (this.beams.length < 8) this.beams.push({ a: e.caster, b: e.target, age: 0, life: 0.35, color }); this.burst(e.target.center, 16, 2.4, color, 0xffffff, 0.08, 0.5, 2); }
      }),
      events.on('resonance', ({ target }) => this.onResonance(target)),
      events.on('shot', ({ combatant: c, weapon }) => this.onShot(c, weapon.id)),
      events.on('projectile', ({ projectile: p }) => {
        // the rules shoot from in front of the body; the eye expects the tip of the barrel
        if (p.definition.look === 'grenade' || p.definition.look === 'canister') { const t = p.owner.throwing && throwPath(this.world, p.owner); if (t) this.landings.set(p, { ...t.end, radius: t.radius }); return; }
        if (!p.owner.weapon?.gun || !this.actors(p.owner)?.muzzle(TIP)) return;
        const d = { x: TIP.x - p.position.x, y: TIP.y - p.position.y, z: TIP.z - p.position.z }; if (Math.hypot(d.x, d.y, d.z) < 1.6) this.fromBarrel.set(p, d);
        if (p.attack) this.onShot(p.owner, p.owner.weapon.id);
      }),
      events.on('zone', ({ zone: z }) => { const { look, smoke, radius: r } = z.definition; if (look === 'explosion') this.onExplosion(z); else if (smoke) { const p = { x: z.position.x, y: z.position.y + 0.4, z: z.position.z }; this.burst(p, 26, r * 1.5, 0xd4d8dc, 0xa8b0b8, 0.3, 0.9, -0.8); } else if (look === 'flash') this.onFlash(z); }),
      // a trap goes off at the end of its warning
      events.on('zoneEnd', ({ zone: z }) => { if (z.definition.look === 'mine' && z.armed) this.onExplosion(z); }),
      events.on('aid', (e) => { if (e.phase === 'end') this.rise(e.target, 12, 0xf4efe2, C.heal); }),
      events.on('pinned', (e) => { if (e.on) this.puff(e.combatant, 8, 1.2); }),
      events.on('projectileEnd', ({ projectile: p, struck }) => {
        const l = lookOf(p.definition.look);
        if (p.definition.look === 'bullet') { if (!struck && p.age < p.definition.life - 0.02) this.burst(p.position, 4, 2.2, l.second, 0xfff0c0, 0.05, 0.3, 7); return; }
        this.burst(p.position, 8, 2, l.color, l.second, 0.07, 0.4, 7);
      }),
    ];
  }

  update(seconds: number): void {
    const dt = Math.min(0.1, Math.max(0, seconds || 0)), { world } = this; this.time += dt; this.pulse += dt * 60;
    this.solid.begin(); this.glow.begin(); this.over.begin();
    const me = this.options.player, sides = this.options.sides === 'group' ? world.combatants.some((c) => c.party && c !== me) : this.options.sides === true;
    softenOutlines(this.options.softness ?? 0);
    for (const c of world.combatants) { this.drawSide(c, sides); if (!c.alive) continue; this.drawStatus(c); this.drawTelegraph(c); this.drawCharge(c); if (this.options.trails) this.feedTrail(c); if (c.attack?.definition.motion === 'breath') this.drawBreath(c, dt); this.drawVisibility(c); if (c.state === 'broken') this.drawBroken(c); }
    for (const t of this.trails) { const o = t.owner as Combatant | null; if (o && (!o.alive || !o.attack || !striking(o))) t.owner = null; t.update(o?.freeze ? dt * 0.15 : dt, this.trailColor.get(t) ?? C.playerTrail); }
    if (this.held) this.circle(this.glow, this.held.x, this.held.y + 0.05, this.held.z, this.held.range, 0.24, 0.03, C.ally, 48, this.options.reducedMotion ? 0 : this.time * 0.05);
    for (const z of world.zones) this.drawZone(z);
    for (const p of world.projectiles) { this.drawProjectile(p, dt); const l = this.landings.get(p); if (l) this.blastArea(l, l.radius, p.definition.look === 'canister' ? 0xd4d8dc : C.telegraphDodge); }
    if (this.options.player?.throwing) this.drawThrow(this.options.player);
    for (const g of this.ghosts) if (g.age < g.life) { g.age += dt; this.silhouette(g.x, g.y, g.z, g.yaw, g.height, g.radius, g.color, Math.max(0, 1 - g.age / g.life)); }
    for (const r of this.rings) if (r.age < r.life) { r.age += dt; const u = Math.min(1, r.age / r.life), e = 1 - (1 - u) ** 2; this.circle(this.glow, r.x, r.y + r.lift * u, r.z, r.from + (r.to - r.from) * e, r.size * (1 - u * 0.8), r.size * (1 - u * 0.8), r.color, 26, 0); }
    for (let i = this.beams.length - 1; i >= 0; i--) { const b = this.beams[i]!; b.age += dt; if (b.age >= b.life) { this.beams.splice(i, 1); continue; } this.line(b.a, b.b, b.color, 0.07 * (1 - b.age / b.life), Math.min(1, b.age / b.life * 2.5)); }
    this.solid.end(); this.glow.end(); this.over.end(); this.dust.update(dt);
  }
  dispose(): void { for (const f of this.off) f(); for (const c of this.world.combatants) this.actors(c)?.outline?.(null); for (const t of this.trails) t.dispose(); this.solid.dispose(); this.glow.dispose(); this.over.dispose(); this.dust.dispose(); this.group.removeFromParent(); this.beams.length = 0; this.lags.clear(); }

  /** Cubes that burst from a point; free for the game to use. */
  burst(at: { x: number; y: number; z: number }, count: number, speed: number, color: number, second: number, size: number, life: number, gravity = 9): void {
    for (let i = 0, n = this.amount(count); i < n; i++) { const a = Math.random() * TAU, up = Math.random() * 1.6 - 0.5, s = speed * (0.4 + Math.random() * 0.8); this.dust.emit(at.x, at.y, at.z, Math.cos(a) * s, up * s, Math.sin(a) * s, size * (0.6 + Math.random() * 0.8), life * (0.5 + Math.random() * 0.6), i % 3 ? color : second, gravity); }
  }
  /** The place the group defends. */
  private held: { x: number; y: number; z: number; range: number } | null = null;
  private amount(n: number): number { return Math.ceil(n * (this.options.density ?? 1) * (this.options.reducedMotion ? 0.5 : 1)); }
  private ring(x: number, y: number, z: number, from: number, to: number, life: number, color: number, size: number, lift = 0): void { let r = this.rings[0]!; for (const o of this.rings) if (o.age >= o.life) { r = o; break; } Object.assign(r, { x, y, z, from, to, life, color, size, lift }); r.age = 0; }
  private ghost(c: Combatant, color: number, life: number): void { let g = this.ghosts[0]!; for (const o of this.ghosts) if (o.age >= o.life) { g = o; break; } g.x = c.position.x; g.y = c.position.y; g.z = c.position.z; g.yaw = c.yaw; g.height = c.height; g.radius = c.radius; g.color = color; g.life = life; g.age = 0; }
  private puff(c: Combatant, count: number, speed: number): void { for (let i = 0, n = this.amount(count); i < n; i++) { const a = (i / n) * TAU + Math.random() * 0.4; this.dust.emit(c.position.x + Math.cos(a) * 0.2, c.position.y + 0.05, c.position.z + Math.sin(a) * 0.2, Math.cos(a) * speed, 0.5 + Math.random() * 0.6, Math.sin(a) * speed, 0.07 + Math.random() * 0.06, 0.45, C.dust, 1.5, 4); } }
  private rise(c: Combatant, count: number, color: number, second: number): void { for (let i = 0, n = this.amount(count); i < n; i++) { const a = Math.random() * TAU, r = c.radius + 0.15; this.dust.emit(c.position.x + Math.cos(a) * r, c.position.y + Math.random() * c.height * 0.6, c.position.z + Math.sin(a) * r, 0, 0.8, 0, 0.06, 0.7, i % 3 ? color : second, -1.5); } }

  private readonly fromBarrel = new WeakMap<Projectile, { x: number; y: number; z: number }>();
  /** Smoke at the tip and the empty case that jumps to the right. */
  private onShot(c: Combatant, weapon: string): void {
    const from = this.actors(c)?.muzzle(TIP); if (!from) return;
    const s = Math.sin(c.yaw), n = Math.cos(c.yaw), big = weapon === 'shotgun' || weapon === 'sniper' || weapon === 'rocketLauncher';
    for (let i = 0, k = this.amount(big ? 7 : 1); i < k; i++) this.dust.emit(from.x, from.y, from.z, s * (1 + Math.random() * 2) + (Math.random() - 0.5), 0.3 + Math.random() * 0.5, n * (1 + Math.random() * 2) + (Math.random() - 0.5), big ? 0.09 : 0.05, 0.4, C.dust, -0.6, 4);
    if (weapon === 'rocketLauncher') { for (let i = 0, k = this.amount(10); i < k; i++) this.dust.emit(from.x - s * 1.2, from.y, from.z - n * 1.2, -s * (2 + Math.random() * 3), Math.random(), -n * (2 + Math.random() * 3), 0.13, 0.6, C.dust, -0.4, 3); return; }
    const size = big ? 0.045 : 0.03, out = 1.3 + Math.random() * 0.6; this.dust.emit(from.x - s * 0.45, from.y + 0.03, from.z - n * 0.45, -n * out, 1.6 + Math.random() * 0.6, s * out, size, 0.6, weapon === 'shotgun' ? 0xc4302b : 0xe0b050, 9, 0.6);
  }
  private onFlash(z: Zone): void {
    const p = { x: z.position.x, y: z.position.y + 0.8, z: z.position.z }, r = z.definition.radius; this.ring(p.x, p.y, p.z, 0.2, r, 0.3, 0xffffff, 0.24);
    this.burst(p, 34, r * 3, 0xffffff, 0xfff6d0, this.options.reducedMotion ? 0.09 : 0.2, 0.35, 1);
  }
  /** Big slow cubes that turn on the spot; the ones too near the camera leave, so that who is inside still sees something. */
  private drawSmoke(z: Zone, left: number): void {
    const p = z.position, r = z.radius * Math.min(1, 0.25 + z.age * 1.6), eye = this.options.camera?.position, t = this.options.reducedMotion ? 0 : this.time, high = z.definition.height ?? 2.5, k = Math.min(1, left / 1.2);
    for (let i = 0; i < SMOKE_CUBES; i++) {
      const u = (i * 0.618034) % 1, a = i * 2.39996 + t * (0.05 + u * 0.07), d = Math.sqrt((i + 0.5) / SMOKE_CUBES) * r * 0.96, y = p.y + 0.25 + u * (high - 0.45) * Math.sqrt(Math.max(0.12, 1 - 0.8 * (d / r) ** 2)) + Math.sin(t * 0.7 + i) * 0.08, x = p.x + Math.sin(a) * d, w = p.z + Math.cos(a) * d; let size = (0.5 + ((i * 0.37) % 1) * 0.45) * k * Math.min(1, 0.4 + z.age * 2);
      if (eye) { const near = Math.hypot(eye.x - x, eye.y - y, eye.z - w); if (near < 3.4) size *= Math.max(0, (near - 1.6) / 1.8); }
      if (size > 0.02) this.solid.box(x, y, w, size, size * 0.85, size, SMOKE_SHADES[(i * 7 + (u < 0.4 ? 0 : 2)) % (u < 0.4 ? 3 : 5)]!, a * 1.7);
    }
  }
  private onExplosion(z: Zone): void {
    const p = { x: z.position.x, y: z.position.y + 0.5, z: z.position.z }, r = z.definition.radius;
    this.burst(p, 40, r * 2.6, 0xff8a2b, 0xffd24a, 0.24, 0.5, 2); this.burst(p, 26, r * 1.3, 0x5a5048, 0x3a342e, 0.3, 1.1, -1.2); this.burst(p, 14, r * 2, 0x6a6458, 0x8d8678, 0.12, 0.9, 11);
    this.ring(p.x, p.y, p.z, 0.3, r, 0.28, 0xffd24a, 0.3); this.ring(p.x, z.position.y + 0.08, p.z, 0.5, r * 1.15, 0.4, C.dust, 0.22);
  }

  // ---- events ------------------------------------------------------------------------------------------------------
  private onHit(h: HitResult): void {
    const { point: p, target: t } = h;
    if (h.spec.damage === 0) {   // poison, burn, shared or repeated damage
      let color = STATUS_FALLBACK; for (const e of t.effects) if (e.definition.kind === 'debuff') { const thread = threadOf(e.definition.tags); color = thread ? THREADS[thread]!.color : statusOf(e.definition.tags, 'debuff').color; break; }
      this.burst(p, 4, 1, color, 0xffffff, 0.06, 0.45, -1); return;
    }
    const mine = t === this.options.player, w = Math.min(3, h.spec.damage), color = mine ? C.hurt : h.stealth === 'unseen' ? C.stealth : h.counter ? C.counterTrail : C.hit;
    // sparks fly along the blow
    for (let i = 0, n = this.amount(7 + w * 6); i < n; i++) { const a = h.yaw + (Math.random() - 0.5) * 1.7, s = (2 + w) * (0.5 + Math.random()); this.dust.emit(p.x, p.y, p.z, Math.sin(a) * s, (Math.random() - 0.25) * 3, Math.cos(a) * s, 0.045 + Math.random() * 0.03 * w, 0.22 + Math.random() * 0.25, i % 4 ? color : 0xffffff, 8, 2.5); }
    this.ring(p.x, p.y, p.z, 0.05, 0.3 + w * 0.22, 0.16, color, 0.06 + w * 0.015);
    if (this.options.flashes) this.actors(t)?.flash(mine ? C.hurt : 0xffffff, 0.09);
    if (h.spec.kind === 'finisher' || h.stealth === 'unseen') this.burst(p, 18, 4, color, 0xffffff, 0.1, 0.5, 7);
  }
  private onBlock(h: HitResult): void {
    const p = h.point, sx = Math.cos(h.yaw), sz = -Math.sin(h.yaw);
    for (let i = 0, n = this.amount(9); i < n; i++) { const s = (Math.random() - 0.5) * 5; this.dust.emit(p.x, p.y, p.z, sx * s - Math.sin(h.yaw), Math.random() * 2, sz * s - Math.cos(h.yaw), 0.05, 0.28, i % 3 ? C.block : 0xffffff, 9, 2); }
    if (this.options.flashes) this.actors(h.target)?.flash(C.block, 0.07);
  }
  private onParry(h: HitResult): void {
    const k = h.parryStrength, p = h.point; // the stronger the parry, the bigger and whiter it gets
    this.burst(p, 10 + 26 * k, 3 + 3 * k, k > 0.7 ? C.parryPerfect : C.parry, C.parry, 0.05 + 0.04 * k, 0.45, 5);
    this.ring(p.x, p.y, p.z, 0.1, 0.5 + 1.3 * k, 0.22 + 0.12 * k, C.parry, 0.06 + 0.07 * k); if (k > 0.45) this.ring(p.x, p.y, p.z, 0.05, 0.3 + 0.8 * k, 0.3, C.parryPerfect, 0.05 + 0.04 * k, 0.4);
    if (this.options.flashes) this.actors(h.target)?.flash(C.parry, 0.12);
  }
  private onBreak(c: Combatant): void {
    const p = c.position; for (let i = 0, n = this.amount(34); i < n; i++) { const a = Math.random() * TAU, y = Math.random() * c.height, r = c.radius + 0.2; this.dust.emit(p.x + Math.cos(a) * r, p.y + y, p.z + Math.sin(a) * r, Math.cos(a) * (2 + Math.random() * 3), 1 + Math.random() * 3, Math.sin(a) * (2 + Math.random() * 3), 0.09 + Math.random() * 0.1, 0.8, i % 3 ? C.guardBreak : 0xfff0d0, 10, 1); }
    this.ring(p.x, p.y + c.height * 0.5, p.z, 0.3, 2.2, 0.35, C.guardBreak, 0.14); if (this.options.flashes) this.actors(c)?.flash(C.guardBreak, 0.2);
  }
  private onResonance(t: Combatant): void {
    const p = t.center; let n = 0;
    for (const e of t.effects) { const k = e.definition.kind === 'debuff' ? threadOf(e.definition.tags) : null; if (!k || n > 1) continue; const s = THREADS[k]!; this.ring(p.x, p.y, p.z, 0.2, 2.4 + n, 0.5, s.color, 0.16, n ? 0.5 : -0.3); this.burst(p, 22, 5, s.color, s.second, 0.12, 0.7, 4); n++; }
    if (!n) { this.ring(p.x, p.y, p.z, 0.2, 2.8, 0.5, THREADS['echo']!.color, 0.16); this.ring(p.x, p.y, p.z, 0.2, 2, 0.45, THREADS['bond']!.color, 0.14, 0.5); this.burst(p, 36, 5, THREADS['weight']!.color, 0xffffff, 0.12, 0.7, 4); }
  }

  // ---- drawn from the state ----------------------------------------------------------------------------------------
  private feedTrail(c: Combatant): void {
    if (!c.attack || !striking(c)) return;
    const actor = this.actors(c); if (!actor?.strikeSegment(BASE, TIP)) return;
    let trail: Trail | undefined; for (const t of this.trails) if (t.owner === c) { trail = t; break; }
    if (!trail) { for (const t of this.trails) if (!t.busy) { trail = t; break; } if (!trail) return; trail.start(c); this.trailColor.set(trail, c.counter > 0 ? C.counterTrail : c === this.options.player || c.team === this.options.player?.team ? C.playerTrail : C.enemyTrail); }
    trail.add(BASE, TIP);
  }
  /** The bar of a held attack, in the world: a ring that closes around who holds it and shines when it is full. */
  private drawCharge(c: Combatant): void {
    const level = c.chargeLevel, h = c.attack?.charge; if (level === null || !h || h.time < 0.12) return;
    const full = level >= 1, color = full ? C.chargeFull : C.charge, p = c.position, radius = c.radius + 0.12 + (1 - level) * 0.8;
    this.circle(this.glow, p.x, p.y + 0.05, p.z, radius, full ? 0.11 : 0.05 + 0.04 * level, 0.04, color, 20, this.time * (1 + level * 3));
    if (Math.random() < level * 0.5 * (this.options.density ?? 1) && this.actors(c)?.strikeSegment(BASE, TIP)) { const k = Math.random(); this.dust.emit(BASE.x + (TIP.x - BASE.x) * k, BASE.y + (TIP.y - BASE.y) * k, BASE.z + (TIP.z - BASE.z) * k, 0, 0.5, 0, 0.05, 0.3, color, -1); }
  }
  /** Continuous cones: the edge of the area while it is coming, the flames while it hurts. */
  private drawBreath(c: Combatant, dt: number): void {
    const a = c.attack!, d = a.definition, step = d.steps.find((s) => s.do === 'strike'); if (step?.do !== 'strike' || step.shape.kind !== 'arc') return;
    const range = step.shape.range * c.stat('reach'), half = (step.shape.angle * Math.PI) / 360, id = step.hit.effects?.[0]?.effect, look = id && effects.has(id) ? statusOf(effects.get(id).tags, 'debuff') : statusOf(['fire'], 'debuff');
    if (a.time < d.active) {
      const u = Math.min(1, 1 + a.time / d.windup), y = c.position.y + 0.05;
      for (const s of [-1, 1]) for (let r = c.radius + 0.4; r < range * u; r += 0.45) this.glow.box(c.position.x + Math.sin(c.yaw + half * s) * r, y, c.position.z + Math.cos(c.yaw + half * s) * r, 0.07, 0.04, 0.26, C.telegraphDodge, c.yaw + half * s);
      for (let i = -4; i <= 4; i++) { const yaw = c.yaw + (half * i) / 4; this.glow.box(c.position.x + Math.sin(yaw) * range * u, y, c.position.z + Math.cos(yaw) * range * u, 0.26, 0.04, 0.07, C.telegraphDodge, yaw); }
    }
    if (a.time < 0 || a.time > d.active || c.freeze > 0) return;
    const from = this.actors(c)?.muzzle(BASE); if (!from) return;
    this.breathing += dt * 190 * (this.options.density ?? 1);
    for (; this.breathing >= 1; this.breathing--) {
      const yaw = c.yaw + (Math.random() * 2 - 1) * half, life = 0.45 + Math.random() * 0.2, speed = (range / life) * 1.25, fall = (from.y - c.position.y - 0.4) / life;
      this.dust.emit(from.x, from.y, from.z, Math.sin(yaw) * speed, -fall * (0.5 + Math.random() * 0.7), Math.cos(yaw) * speed, 0.14 + Math.random() * 0.24, life, Math.random() < 0.55 ? look.color : look.second, 0, 0.9);
    }
  }
  private breathing = 0;
  /** Who aims a shot that cannot be stopped shows where with a line, which ends at walls. */
  private drawSight(c: Combatant, left: number, color: number): void {
    if (!c.weapon?.gun || !c.attack!.definition.motion.startsWith('shoot') || c.attack!.definition.steps.every((s) => s.do !== 'projectile')) return;
    const m = muzzleOf(c), t = c.lock, pitch = t ? Math.atan2(t.center.y - m.y, Math.max(0.5, Math.hypot(t.position.x - m.x, t.position.z - m.z))) : 0, l = Math.max(0.1, this.world.raycast(c, m, c.yaw, pitch, 40)), cp = Math.cos(pitch), x = Math.sin(c.yaw) * cp, y = Math.sin(pitch), z = Math.cos(c.yaw) * cp;
    const size = left < 0.22 ? 0.05 : 0.018; this.glow.oriented(m.x + x * l / 2, m.y + y * l / 2, m.z + z * l / 2, size, size, l, color, Q.setFromUnitVectors(ALONG, V.set(x, y, z)));
  }
  private drawTelegraph(c: Combatant): void {
    const a = c.attack, kind = a?.definition.telegraph; if (!a || !kind || !c.brain || c.party || a.contacted) return;
    const left = timeToContact(a), u = clamp(1 - left / Math.max(a.definition.windup, (a.definition.charge?.seconds ?? 0) + 0.4), 0, 1), now = left < 0.22, color = kind === 'dodge' ? C.telegraphDodge : C.telegraphParry, rows = TELEGRAPH_GLYPHS[kind];
    const size = (0.028 + 0.02 * u) * (now && !this.options.reducedMotion ? 1.45 : 1) * Math.max(1, Math.sqrt(c.height / 1.6)), x = c.position.x, y = c.position.y + c.height + 0.45, z = c.position.z;
    this.glyph(rows, x, y, z, size, now ? 0xffffff : color, color);
    // the ground also tells the direction of what cannot be parried
    if (kind === 'dodge') this.drawSight(c, left, color);
    if (kind === 'dodge') this.circle(this.glow, x, c.position.y + 0.05, z, c.radius + 0.25 + (1 - u) * 0.9, 0.08, 0.04, color, 22, this.time);
  }
  /** Pixel drawing that faces the camera. */
  private glyph(rows: readonly string[], x: number, y: number, z: number, size: number, color: number, second: number): void {
    const q = this.options.camera ? this.options.camera.getWorldQuaternion(Q) : Q.identity(), h = rows.length; RIGHT.set(1, 0, 0).applyQuaternion(q); UPWARD.set(0, 1, 0).applyQuaternion(q);
    for (let r = 0; r < h; r++) { const row = rows[r]!, w = row.length; for (let i = 0; i < w; i++) { if (row[i] !== '#') continue; const u = (i - (w - 1) / 2) * size, v = ((h - 1) / 2 - r) * size; this.over.oriented(x + RIGHT.x * u + UPWARD.x * v, y + RIGHT.y * u + UPWARD.y * v, z + RIGHT.z * u + UPWARD.z * v, size, size, size, (r + i) % 3 ? color : second, q); } }
  }
  private circle(batch: CubeBatch, x: number, y: number, z: number, radius: number, size: number, height: number, color: number, count: number, turn: number): void {
    for (let i = 0; i < count; i++) { const a = (i / count) * TAU + turn; batch.box(x + Math.sin(a) * radius, y, z + Math.cos(a) * radius, size, height, size, color, a); }
  }
  private drawZone(z: Zone): void {
    const d = z.definition, look = lookOf(d.look), p = z.position, delay = d.delay ?? 0, friendly = z.owner.team === this.options.player?.team;
    if (d.smoke) { this.drawSmoke(z, d.duration - z.age); return; }
    if (d.trigger && !z.armed) { // a trap: small, with a light that blinks
      const on = (z.waited ?? 0) < 0.8 || Math.sin(this.time * 6) > 0.4; this.solid.box(p.x, p.y + 0.05, p.z, 0.34, 0.1, 0.34, 0x4a5238); this.solid.box(p.x, p.y + 0.12, p.z, 0.16, 0.06, 0.16, 0x2f3528); if (on) this.solid.box(p.x, p.y + 0.17, p.z, 0.08, 0.06, 0.08, friendly ? C.ally : C.telegraphDodge);
      if (friendly) this.circle(this.glow, p.x, p.y + 0.04, p.z, d.trigger, 0.08, 0.03, C.ally, 18, 0); return;
    }
    if (z.age < delay) {
      const u = z.age / delay, color = friendly ? look.color : C.telegraphDodge, n = Math.min(56, Math.ceil(16 + d.radius * 9));
      this.circle(this.glow, p.x, p.y + 0.04, p.z, d.radius, 0.1, 0.05, color, n, 0);
      this.tiles(p.x, p.y + 0.03, p.z, d.radius * u, color, 0.05, 1);
      return;
    }
    if (d.band) {
      const n = Math.min(84, Math.ceil(z.radius * 11)), h = d.height ?? 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = z.radius - d.band * 0.5, tall = Math.min(0.9, h) * (0.6 + 0.4 * Math.abs(Math.sin(i * 2.4 + this.time * 18))); this.solid.box(p.x + Math.sin(a) * r, p.y + tall / 2, p.z + Math.cos(a) * r, 0.16, tall, d.band * 0.6, i % 3 ? look.color : look.second, a); }
      if (Math.random() < 0.7) { const a = Math.random() * TAU; this.dust.emit(p.x + Math.sin(a) * z.radius, p.y + 0.2, p.z + Math.cos(a) * z.radius, 0, 1.5, 0, 0.09, 0.4, look.second, 6); }
      return;
    }
    const left = Math.min(1, (delay + d.duration - z.age) / 0.35);
    this.circle(this.glow, p.x, p.y + 0.05, p.z, z.radius, 0.12 * left, 0.08, look.color, Math.min(56, Math.ceil(14 + z.radius * 9)), this.time * 0.4); this.tiles(p.x, p.y + 0.03, p.z, z.radius, look.color, 0.05, left);
    if (Math.random() < 0.25 * z.radius) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * z.radius; this.dust.emit(p.x + Math.sin(a) * r, p.y + 0.1, p.z + Math.cos(a) * r, 0, 1.2, 0, 0.1, 0.6, Math.random() < 0.5 ? look.color : look.second, -0.5); }
  }
  /** Chequered floor inside a circle. */
  private tiles(x: number, y: number, z: number, radius: number, color: number, height: number, k: number): void {
    const step = Math.max(0.34, radius / 7), n = Math.floor(radius / step);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (((i + j) & 1) === 0 && (i * i + j * j) * step * step <= radius * radius) this.glow.box(x + i * step, y, z + j * step, step * 0.92 * k, height, step * 0.92 * k, color);
  }
  /** Where each grenade in the air will explode. */
  private readonly landings = new WeakMap<Projectile, { x: number; y: number; z: number; radius: number }>();
  /** The arc of the grenade in the hand, where it lands and all that it reaches. Seen through walls, because it goes over them. */
  private drawThrow(c: Combatant): void {
    if (c.throwing!.gone) return; const path = throwPath(this.world, c), { smoke } = c.throwing!; if (!path) return;
    const color = smoke ? 0xd4d8dc : path.caught.length ? C.telegraphDodge : C.chargeFull, look = lookOf(heldGrenade(c)?.look ?? 'grenade'), h = this.actors(c)?.offHand?.(TIP) ?? path.points[0]!;
    for (const q of look.parts) this.solid.box(h.x + q[0], h.y + q[1], h.z + q[2], q[3], q[4], q[5], q[6], 0);
    // dots that run along it, evenly spaced
    let left = 0.7 + ((this.options.reducedMotion ? 0 : this.time * 2) % 0.5), dots = 0;
    for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1]!, b = path.points[i]!, l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      for (; left <= l && dots < 70; left += 0.5, dots++) { const u = left / l; this.over.box(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u, 0.07, 0.07, 0.07, color, c.yaw); } left -= l;
    }
    this.blastArea(path.end, path.radius, color);
    if (!smoke) for (const t of path.caught) this.circle(this.over, t.position.x, t.position.y + 0.06, t.position.z, t.radius + 0.2, 0.1, 0.05, color, 10, this.time * 2);
  }
  /** Edge and centre of an explosion that is coming, lying on the ground whatever its shape. */
  private blastArea(at: { x: number; y: number; z: number }, radius: number, color: number): void {
    const { arena } = this.world, n = Math.ceil(radius * 11);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = at.x + Math.sin(a) * radius, z = at.z + Math.cos(a) * radius, y = arena.floor(x, z, at.y + 0.9); this.over.box(x, (Math.abs(y - at.y) < 2 ? y : at.y) + 0.05, z, 0.3, 0.05, 0.1, color, a); }
    this.tiles(at.x, at.y + 0.04, at.z, radius, color, 0.03, 0.55);
    for (const a of [0, Math.PI / 2]) this.over.box(at.x, at.y + 0.06, at.z, 0.6, 0.05, 0.1, color, a);
  }
  private drawProjectile(p: Projectile, dt: number): void {
    const look: Look = lookOf(p.definition.look), v = p.velocity, l = Math.hypot(v.x, v.y, v.z) || 1, d = this.fromBarrel.get(p), near = d ? Math.max(0, 1 - (p.age * l) / 9) : 0, at = d ? AT.set(p.position.x + d.x * near, p.position.y + d.y * near, p.position.z + d.z * near) : p.position; Q.setFromUnitVectors(ALONG, V.set(v.x / l, v.y / l, v.z / l)); if (look.roll) Q.multiply(Q2.setFromEuler(E.set(p.age * look.roll, 0, p.age * look.roll * 0.7)));
    const k = Math.max(1, p.definition.radius / 0.16);
    for (const part of look.parts) { V.set(part[0] * k, part[1] * k, part[2] * k).applyQuaternion(Q); this.solid.oriented(at.x + V.x, at.y + V.y, at.z + V.z, part[3] * k, part[4] * k, part[5] * k, part[6], Q); }
    if (Math.random() < look.trail * dt * (this.options.density ?? 1)) this.dust.emit(at.x, at.y, at.z, 0, 0, 0, 0.05 * k, 0.3, Math.random() < 0.5 ? look.color : look.second, 0);
    // what falls from the sky shows where it will land
    if (v.y < -4 && Math.hypot(v.x, v.z) < 1) { const y = this.world.arena.floor(at.x, at.z, at.y), high = Math.max(0, at.y - y); if (Number.isFinite(y)) this.circle(this.glow, at.x, y + 0.05, at.z, 0.35 + high * 0.06, 0.1, 0.05, C.telegraphDodge, 14, 0); }
  }
  private drawBroken(c: Combatant): void { const p = c.position, y = p.y + c.height + 0.12; for (let i = 0; i < 5; i++) { const a = this.time * 4 + (i / 5) * TAU; this.solid.box(p.x + Math.sin(a) * 0.32, y + Math.sin(a * 2) * 0.05, p.z + Math.cos(a) * 0.32, 0.08, 0.08, 0.08, i % 2 ? C.guardBreak : 0xfff0d0, a); } }
  /** Friends stand on a round line; enemies on four spikes, that close in on whoever is after the player. Shape and colour say the same thing. */
  private drawSide(c: Combatant, on: boolean): void {
    const me = this.options.player, actor = this.actors(c); if (!me || !actor) return; const friend = c.team === me.team, d = Math.hypot(c.position.x - me.position.x, c.position.z - me.position.z);
    // who is not seen is not told, and mounts and doubles have no side
    const show = on && c.alive && d < 32 && !c.ride && c.stat('visibility') > 0.5 && (friend ? c.party : c.brain !== null);
    actor.outline?.(show && this.options.outline && c !== me ? (friend ? C.ally : C.foe) : null); if (!show || !this.options.marks || c.mount) return;
    const { x, z } = c.position, y = this.world.arena.floor(x, z, c.position.y + 0.3) + 0.03, r = c.radius + 0.24;
    if (friend) { this.circle(this.glow, x, y, z, r, c === me ? 0.05 : 0.12, 0.02, c === me ? 0xffffff : C.ally, Math.round(r * 30), 0); return; }
    const after = c.lock === me, turn = after ? yawTo(c.position, me.position) : c.yaw, k = after && !this.options.reducedMotion ? 0.05 * Math.sin(this.time * 7) : 0;
    for (let i = 0; i < 4; i++) { const a = turn + (i / 4) * TAU, front = after && i === 0 ? 1.7 : 1; for (let n = 0; n < 3; n++) { const at = r + k + n * 0.13 * front, w = (0.42 - n * 0.14) * front; this.glow.box(x + Math.sin(a) * at, y, z + Math.cos(a) * at, w, 0.02, 0.13 * front, C.foe, a); } }
  }
  private drawVisibility(c: Combatant): void {
    const gone = c.stat('visibility') <= 0.05; if (gone === this.hidden.has(c.id)) return;
    if (gone) this.hidden.add(c.id); else this.hidden.delete(c.id); this.actors(c)?.setOpacity(gone ? 0.28 : 1);
  }
  private drawStatus(c: Combatant): void {
    const t = this.time, { x, y, z } = c.position, r = c.radius + 0.18; let other = 0;
    for (const e of c.effects) {
      const thread = threadOf(e.definition.tags), buff = e.definition.kind === 'buff', k = Math.min(1, e.remaining / 0.4);
      if (thread === 'weight') {
        // blocks that sink: around the feet on yourself, from the shoulders on the enemy
        const s = THREADS['weight']!; for (let i = 0; i < 7; i++) { const f = (t * 0.7 + i / 7) % 1, a = i * 2.4 + (buff ? t : 0), h = buff ? 0.1 + 0.12 * Math.sin(t * 3 + i) : c.height * (1 - f) + 0.05, size = (buff ? 0.13 : 0.15 * Math.sin(Math.PI * f)) * k; this.solid.box(x + Math.sin(a) * r, y + h, z + Math.cos(a) * r, size, size, size, i % 2 ? s.color : s.second, a); }
      } else if (thread === 'echo') {
        // outline that arrives late
        let l = this.lags.get(c.id); if (!l) this.lags.set(c.id, l = { x, y, z }); l.x += (x - l.x) * 0.06; l.y += (y - l.y) * 0.06; l.z += (z - l.z) * 0.06;
        const s = THREADS['echo']!, w = buff ? 0.12 : 0.05 + 0.05 * Math.sin(t * 7); this.silhouette(l.x, l.y, l.z, c.yaw, c.height * (1 + w), c.radius * (1.05 + w), s.color, 0.55 * k); if (!buff) this.circle(this.glow, x, y + c.height * 0.5, z, r + 0.35 * ((t * 1.5) % 1), 0.05, 0.05, s.second, 14, 0);
      } else if (thread === 'veil') {
        // chequered smoke: over the eyes of the blind, around the whole body of the hidden
        const s = THREADS['veil']!, n = buff ? 16 : 12; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + t * 0.5, layer = i & 1, h = buff ? c.height * (0.15 + 0.7 * ((i * 0.37 + t * 0.1) % 1)) : c.height * 0.88 + (layer ? 0.08 : -0.06), size = (0.13 + 0.04 * Math.sin(t * 3 + i)) * k; this.glow.box(x + Math.sin(a) * (buff ? r : r * 0.85), y + h, z + Math.cos(a) * (buff ? r : r * 0.85), size, size, size, layer ? s.color : s.second, a); }
      } else if (thread === 'bond') {
        const s = THREADS['bond']!, partner = this.partner(c, e.data, e.source); if (partner && (partner.id > c.id || !partner.effectsTagged('bond').length)) this.line(c, partner, s.color, 0.06 * k, 1); this.circle(this.solid, x, y + c.height * 0.5, z, r, 0.06 * k, 0.06, s.color, 10, t * 1.5);
      } else if (thread === 'breath') {
        const s = THREADS['breath']!; for (let i = 0; i < 8; i++) { const f = (t * (buff ? 0.9 : 0.55) + i * 0.29) % 1, h = c.height * (buff ? f : 1 - f), a = i * 2.1 + f * 1.5, size = 0.09 * Math.sin(Math.PI * f) * k; this.solid.box(x + Math.sin(a) * r, y + h, z + Math.cos(a) * r, size, size * (buff ? 1.8 : 1), size, i % 3 ? s.color : s.second, a); }
      } else if (other++ < 3) {
        const s = statusOf(e.definition.tags, e.definition.kind); for (let i = 0; i < 6; i++) { const f = (t * 0.8 + i * 0.31 + other * 0.2) % 1, h = c.height * (s.rise ? 0.2 + 0.8 * f : 0.9 - 0.8 * f), a = i * 2.6 + other, size = 0.085 * Math.sin(Math.PI * f) * k; this.solid.box(x + Math.sin(a) * r * 0.85, y + h, z + Math.cos(a) * r * 0.85, size, size, size, i % 2 ? s.color : s.second, a); }
      }
    }
  }
  /** Who is at the other end of a bond: any id kept in the effect, else the closest one with a bond too, else who cast it. */
  private partner(c: Combatant, data: Record<string, number>, source: Combatant | null): Combatant | null {
    const id = data['partner'] ?? data['target'] ?? data['other'] ?? data['link']; if (id !== undefined) { const o = this.world.find(id); return o?.alive ? o : null; }
    let best: Combatant | null = null, near = 14; for (const o of this.world.combatants) { if (o === c || !o.alive || o.team !== c.team || !o.effects.some((e) => threadOf(e.definition.tags) === 'bond')) continue; const d = Math.hypot(o.position.x - c.position.x, o.position.z - c.position.z); if (d < near) { near = d; best = o; } }
    return best ?? (source !== c ? source : null);
  }
  /** Dashed thread that hangs between two bodies. `part` 0 to 1 draws only the beginning. */
  private line(a: Combatant, b: Combatant, color: number, size: number, part: number): void {
    const ax = a.position.x, ay = a.position.y + a.height * 0.55, az = a.position.z, bx = b.position.x, by = b.position.y + b.height * 0.55, bz = b.position.z, d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.min(40, Math.ceil(d * 5)), yaw = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i <= n * part; i++) { const u = i / Math.max(1, n), sag = Math.sin(Math.PI * u) * Math.min(0.5, d * 0.06), beat = 1 + 0.6 * Math.max(0, Math.sin(u * 9 - this.time * 8)); this.solid.box(ax + (bx - ax) * u, ay + (by - ay) * u - sag, az + (bz - az) * u, size * beat, size * beat, size * 1.6, color, yaw); }
  }
  /** Rough body made of three blocks. */
  private silhouette(x: number, y: number, z: number, yaw: number, height: number, radius: number, color: number, k: number): void {
    if (k <= 0) return; const w = radius * 1.3 * (0.4 + 0.6 * k), d = radius * 0.8 * (0.4 + 0.6 * k);
    this.glow.box(x, y + height * 0.2, z, w * 0.8, height * 0.4, d, color, yaw); this.glow.box(x, y + height * 0.57, z, w, height * 0.32, d, color, yaw); this.glow.box(x, y + height * 0.86, z, w * 0.75, height * 0.24, w * 0.75, color, yaw);
  }
}
const STATUS_FALLBACK = 0xe8a0ff;
const striking = (c: Combatant): boolean => { const a = c.attack!; return a.time > -0.07 && a.time < a.definition.active + 0.05 && a.definition.steps.some(isStrike); };
const isStrike = (s: { do: string }): boolean => s.do === 'strike';
/** '#rrggbb' or 'rrggbb'. */
export const hex = (color: string): number => { const n = Number.parseInt(color.replace('#', ''), 16); return Number.isFinite(n) ? n : 0xffffff; };
