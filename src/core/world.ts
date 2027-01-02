import { ABILITY } from './ability.js';
import { attacks, stepHandler, type AttackDefinition, type ProjectileDefinition, type StepContext, type ZoneDefinition } from './attack.js';
import { Combatant, type CombatantOptions, type CombatState, type Loadout } from './combatant.js';
import { coverPoint, enterCover, leaveCover, stepCover } from './cover.js';
import { AID_RULES, firstAid, stepAid, stopBandage } from './aid.js';
import { effects, type ActiveEffect } from './effect.js';
import { PRESSURE_RULES, pressOn, relieve, stepPressure } from './suppression.js';
import { EventBus } from './events.js';
import { addAmmo, GUN_RULES, muzzleOf, startReload, stepGun } from './firearm.js';
import { RIDE_RULES, finishStride, fly, fromSaddle, jumpMount, leaveMount, mountNear, enterMount, placeRider, seated, steerMount, vault, throwRider, toggleMount, turnRider } from './mount.js';
import { releaseGrenade, stepGrenade, THROW_RULES } from './grenade.js';
import { dealHit, RULES, type HitOptions, type HitResult, type HitSpec } from './hit.js';
import { spells, type SpellDefinition } from './spell.js';
import './steps.js';
import type { WeaponDefinition } from './weapon.js';
import { angleDelta, clamp, flatDistance, forward, STUN_LEVEL, yawTo, type Arena, type Command, type Stun, type Vec3 } from './types.js';

export interface Projectile { id: number; owner: Combatant; definition: ProjectileDefinition; attack: AttackDefinition | null; /** Multiplies damage: how much it was drawn. */ power: number; position: Vec3; velocity: Vec3; age: number; hit: Set<number>; target: Combatant | null; /** Who already felt it pass. */ felt?: Set<number> }
export interface Zone { id: number; owner: Combatant; definition: ZoneDefinition; attack: AttackDefinition | null; position: Vec3; /** Counts from the warning: active after `definition.delay`. */ age: number; radius: number; hit: Map<number, number>; /** Traps: seconds waiting, until someone sets it off. */ waited?: number; armed?: boolean }

export interface CombatEvents {
  spawn: { combatant: Combatant }; remove: { combatant: Combatant };
  state: { combatant: Combatant; from: CombatState; to: CombatState };
  attackStart: { attacker: Combatant; attack: AttackDefinition }; attackContact: { attacker: Combatant; attack: AttackDefinition };
  attackEnd: { attacker: Combatant; attack: AttackDefinition; interrupted: boolean };
  hit: HitResult; block: HitResult; parry: HitResult;
  /** Without attacker: the dodge started. With it: something was avoided at the last moment. */
  dodge: { combatant: Combatant; attacker: Combatant | null; perfect: boolean };
  jump: { combatant: Combatant }; land: { combatant: Combatant; speed: number };
  guardBreak: { combatant: Combatant; by: Combatant | null }; guardRaise: { combatant: Combatant };
  death: { combatant: Combatant; by: Combatant | null }; heal: { combatant: Combatant; amount: number };
  /** Got up with the help of a companion, or of an ability. */
  revive: { combatant: Combatant; by: Combatant | null };
  /** The player passed from one character to another. */
  control: { combatant: Combatant; from: Combatant };
  /** The group was told to fight in some way; `tactic` is null when it goes back to each one by itself. */
  tactic: { leader: Combatant; tactic: string | null; target: Combatant | null; place: Vec3 | null; range: number };
  /** The bar of the combined attack is full, and the attack itself: `finish` when the leader starts its part. */
  union: { leader: Combatant }; duo: { leader: Combatant; partner: Combatant; target: Combatant; name: string; phase: 'start' | 'finish' | 'end' };
  effectStart: { owner: Combatant; effect: ActiveEffect }; effectEnd: { owner: Combatant; effect: ActiveEffect };
  castStart: { caster: Combatant; spell: SpellDefinition; self: boolean }; castEnd: { caster: Combatant; spell: SpellDefinition; self: boolean; target: Combatant | null; interrupted: boolean };
  resonance: { target: Combatant; by: Combatant; id: string; name: string };
  projectile: { projectile: Projectile }; projectileEnd: { projectile: Projectile; struck: boolean };
  zone: { zone: Zone }; zoneEnd: { zone: Zone };
  /** Something audible; brains listen. */
  noise: { position: Vec3; radius: number; by: Combatant };
  /** A brain noticed someone, or lost them. */
  alert: { combatant: Combatant; target: Combatant; noticed: boolean };
  lock: { combatant: Combatant; target: Combatant | null };
  /** The action was refused: the interface should say why. */
  denied: { combatant: Combatant; reason: 'stamina' | 'mana' | 'cooldown' | 'target' | 'offBalance' | 'ammo' | 'cover' | 'grenade' | 'hold' | 'mount' | 'ability' | 'union' | 'partner' | 'bandage' | 'healthy' | 'smoke' };
  /** The bar of a held attack is full. */
  charged: { combatant: Combatant; attack: AttackDefinition };
  /** A firearm shot: degrees the view climbs and turns. */
  shot: { combatant: Combatant; weapon: WeaponDefinition; up: number; side: number };
  /** Trigger pulled with nothing left. */
  dryFire: { combatant: Combatant };
  /** round: one more went in, in guns that take one at a time, and the next is on its way. */
  reload: { combatant: Combatant; phase: 'start' | 'round' | 'end' | 'cancel'; seconds: number };
  ammo: { combatant: Combatant; weapon: WeaponDefinition; amount: number };
  sight: { combatant: Combatant; sight: string };
  swap: { combatant: Combatant; from: WeaponDefinition | null; to: WeaponDefinition | null };
  /** Started to lie down or to get up. */
  prone: { combatant: Combatant; down: boolean };
  /** Held down by the bullets around, or free again. */
  pinned: { combatant: Combatant; by: Combatant | null; on: boolean };
  /** A bandage on itself or on someone beside. */
  aid: { combatant: Combatant; target: Combatant; phase: 'start' | 'end' | 'cancel' | 'add' };
  /** Something a companion shouts; the interface has the words. */
  callout: { combatant: Combatant; id: string };
  /** What a companion was told by the player. `order` is null when it was let go. */
  order: { combatant: Combatant; order: string | null; phase: 'given' | 'start' | 'done' | 'failed'; target: Combatant | null; place: Vec3 | null };
  /** Pressed itself against a wall, or left it. */
  cover: { combatant: Combatant; on: boolean };
  /** aim: holds one. add: found more. */
  grenade: { combatant: Combatant; phase: 'aim' | 'throw' | 'cancel' | 'add' };
  /** up, down: climbed on or got off. thrown: fell. call: whistled for it. rear: it stood on its hind legs. */
  mount: { combatant: Combatant; mount: Combatant; phase: 'up' | 'down' | 'leap' | 'thrown' | 'call' | 'rear' | 'strike' };
  /** A beat of the wings of a mount, this high above the ground. */
  flap: { mount: Combatant; height: number };
  /** One hoof touches the ground; `strength` 0 (walking) to 1 (full gallop); `leg` in the order of `GAITS`. */
  hoof: { mount: Combatant; strength: number; leg: number };
  /** Was parried and cannot attack for a while. */
  offBalance: { combatant: Combatant; by: Combatant; seconds: number };
}
/** Attacks that work sitting down: nothing that leaps, spins or uses the legs. */
/** Extra rules that run every step: brains, resonances, whatever the game needs. */
export interface CombatSystem { start?(world: CombatWorld): void; update?(world: CombatWorld, dt: number): void }

export const STEP = 1 / 60;
const GRAVITY = 18, DODGE_TIME = 0.42, CLIMB = 0.55, LOCK_RANGE = 18;

/** The fight. No Three.js, no clock, no globals: the same seed and commands give the same result. */
export class CombatWorld {
  readonly events = new EventBus<CombatEvents>();
  readonly combatants: Combatant[] = [];
  readonly projectiles: Projectile[] = [];
  readonly zones: Zone[] = [];
  arena: Arena;
  /** Seconds of simulation. */
  time = 0;
  /** Creates what `summon` steps ask for. */
  summoner: ((enemy: string, position: Vec3, by: Combatant) => void) | null = null;
  private readonly systems: CombatSystem[] = [];
  private scheduled: { at: number; run: () => void }[] = [];
  private nextId = 1; private rest = 0; private seed: number;

  constructor(options: { arena: Arena; seed?: number }) { this.arena = options.arena; this.seed = (options.seed ?? 1) >>> 0; }

  use(system: CombatSystem): this { this.systems.push(system); system.start?.(this); return this; }
  spawn(options: CombatantOptions): Combatant {
    const c = new Combatant(this.nextId++, options);
    c.position.y = Math.max(c.position.y, this.arena.floor(c.position.x, c.position.z, c.position.y + 1)) + c.flying;
    this.combatants.push(c); this.events.emit('spawn', { combatant: c });
    return c;
  }
  remove(c: Combatant): void {
    const i = this.combatants.indexOf(c); if (i < 0) return;
    this.combatants.splice(i, 1); if (c.mount) leaveMount(this, c); if (c.rider) leaveMount(this, c.rider);
    for (const o of this.combatants) { if (o.lock === c) this.setLock(o, null); if (o.taunt === c) o.taunt = null; }
    this.events.emit('remove', { combatant: c });
  }
  find(id: number): Combatant | undefined { return this.combatants.find((c) => c.id === id); }
  /** Mounts do not count: nobody chooses them as a target. See `bodiesAgainst`. */
  enemiesOf(c: Combatant): Combatant[] { return this.combatants.filter((o) => o.alive && o.team !== c.team && !o.ride); }
  /** Everybody a projectile of `c` can hit: enemies, and the mounts under them. */
  bodiesAgainst(c: Combatant): Combatant[] { return this.combatants.filter((o) => o.alive && o.team !== c.team && (!o.ride || o.rider)); }
  /** 0 to 1, from the seed. */
  random(): number { this.seed = (this.seed + 0x6d2b79f5) >>> 0; let t = this.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  /** Runs something later, in simulation time. */
  after(seconds: number, run: () => void): void { this.scheduled.push({ at: this.time + seconds, run }); }

  /** Advances by real time, in fixed steps. */
  update(seconds: number): void {
    this.rest = Math.min(this.rest + seconds, 0.25);
    while (this.rest >= STEP) { this.rest -= STEP; this.step(); }
    // what is drawn goes between the last two steps, or it would jump on screens that do not follow them exactly
    const k = this.rest / STEP; for (const c of this.combatants) c.blend(k);
  }
  /** One fixed step of 1/60 s. */
  step(): void {
    const dt = STEP; this.time += dt; for (const c of this.combatants) c.keep();
    const due = this.scheduled.filter((s) => s.at <= this.time);
    if (due.length) { this.scheduled = this.scheduled.filter((s) => s.at > this.time); for (const s of due) s.run(); }
    for (const c of [...this.combatants]) if (c.alive && c.brain) c.brain.think(this, c, dt);
    for (const c of [...this.combatants]) this.stepCombatant(c, dt);
    this.separate();
    for (const c of this.combatants) if (c.mount) placeRider(c);
    for (const p of [...this.projectiles]) this.stepProjectile(p, dt);
    for (const z of [...this.zones]) this.stepZone(z, dt);
    for (const s of this.systems) s.update?.(this, dt);
    for (const c of this.combatants) { c.settle(); c.blend(1); }
  }

  // ---- resources -------------------------------------------------------------------------------------------------
  spendStamina(c: Combatant, amount: number): void {
    c.stamina = Math.max(0, c.stamina - amount); c.staminaDelay = RULES.staminaDelay;
    if (c.stamina <= 0) c.exhausted = true;
  }
  addMana(c: Combatant, amount: number): void { c.mana = Math.min(c.stat('maxMana'), c.mana + amount); }
  heal(c: Combatant, amount: number, by: Combatant | null = null): void {
    if (!c.alive) return;
    const before = c.health; c.health = Math.min(c.stat('maxHealth'), c.health + amount);
    if (c.health > before && by) for (const o of this.enemiesOf(c)) if (o.brain && (o.notices(c) || o.notices(by))) this.addThreat(o, by, (c.health - before) * RULES.threatHeal);
    if (c.health > before) this.events.emit('heal', { combatant: c, amount: c.health - before });
  }
  /** `brain` will care more about `by`. */
  addThreat(brain: Combatant, by: Combatant, amount: number): void { if (brain.brain && by.team !== brain.team && amount > 0) brain.threat.set(by.id, (brain.threat.get(by.id) ?? 0) + amount * by.stat('threat')); }
  /** Puts a fallen one of a group back on its feet, with this part of its health. */
  revive(c: Combatant, share = RULES.reviveHealth, by: Combatant | null = null): boolean {
    if (!c.fallen) return false;
    c.health = Math.max(1, c.stat('maxHealth') * share); c.guard = c.stat('maxGuard'); c.stamina = c.stat('maxStamina'); c.exhausted = false; c.stun = 'none'; c.stunChain = 0; c.resilience = 2; c.buffered = null; c.offBalance = 0;
    this.setState(c, 'free'); this.events.emit('revive', { combatant: c, by }); return true;
  }
  /** The fallen companion within reach, if any. */
  fallenNear(c: Combatant): Combatant | null { let best: Combatant | null = null, near = RULES.reviveRange; if (c.party) for (const o of this.combatants) { const d = flatDistance(c.position, o.position); if (o !== c && o.fallen && o.team === c.team && d <= near && Math.abs(o.position.y - c.position.y) < 1.5) { best = o; near = d; } } return best; }
  /** Where the ability would go now: the lock, or the most likely one ahead. Null when it is out of range. */
  abilityTarget(c: Combatant): Combatant | null { const a = c.ability; if (!a || a.aim !== 'enemy') return null; const t = this.targetOf(c, a.range); return t && flatDistance(c.position, t.position) - t.radius <= a.range ? t : null; }
  private startAbility(c: Combatant): void {
    const a = c.ability, deny = (reason: CombatEvents['denied']['reason']): void => this.events.emit('denied', { combatant: c, reason });
    if (!a) return deny('ability'); if (c.cooldowns.has(ABILITY)) return deny('cooldown');
    const target = this.abilityTarget(c); if (a.aim === 'enemy' && !target) return deny('target');
    const lent = target !== null && c.lock !== target, bow = c.weapon?.ranged && !c.gun, d = a.attack.motion === 'shoot' && !bow && !(a.attack.free && c.gun) ? { ...a.attack, motion: 'cast' } : a.attack;
    // what cannot be done sitting down begins with a leap off the saddle
    if (c.mount && !seated(d)) vault(this, c);
    if (lent) this.setLock(c, target); if (target) c.yaw = yawTo(c.position, target.position);
    c.cooldowns.set(ABILITY, a.cooldown); this.startAttack(c, d); if (c.attack) c.attack.ability = { definition: a, lent };
  }
  damageGuard(c: Combatant, amount: number, by: Combatant | null): void {
    if (!c.alive || c.ride || c.state === 'broken') return;
    c.guard = Math.max(0, c.guard - amount); c.guardDelay = RULES.guardDelay;
    if (c.guard > 0) return;
    if (c.mount) leaveMount(this, c, true);
    this.interrupt(c); this.setState(c, 'broken', RULES.brokenTime); c.guarding = false;
    this.events.emit('guardBreak', { combatant: c, by });
  }
  /** Applies a hit with all the rules: parry, guard, stealth, reactions. */
  hit(attacker: Combatant, target: Combatant, spec: HitSpec, options?: HitOptions): HitResult | null { return dealHit(this, attacker, target, spec, options); }
  /** Damage without a blow: poison, shared or repeated damage. */
  damage(target: Combatant, amount: number, by: Combatant | null): void {
    if (!target.alive || amount <= 0) return;
    target.health = Math.max(0, target.health - amount); target.sinceHurt = 0; if (by) this.addThreat(target, by, amount);
    if (by) this.events.emit('hit', { attacker: by, target, spec: { damage: 0, kind: 'magic', stop: 0 }, attack: null, outcome: 'hit', damage: amount, guardDamage: 0, stun: 'none', stealth: 'none', counter: false, head: false, parryStrength: 0, killed: target.health <= 0, yaw: yawTo(by.position, target.position), point: target.center });
    if (target.health <= 0) this.kill(target, by);
  }
  kill(c: Combatant, by: Combatant | null): void {
    if (!c.alive) return;
    this.interrupt(c); c.helping = c.dragging = null; stopBandage(this, c); relieve(this, c); c.health = 0; for (const e of [...c.effects]) this.removeEffect(c, e);
    this.setState(c, 'dead', Infinity); c.guarding = false; c.buffered = null;
    if (c.mount) leaveMount(this, c, true); if (c.rider) throwRider(this, c.rider, by);
    for (const o of this.combatants) if (o.lock === c) this.passLock(o, c);
    this.events.emit('death', { combatant: c, by });
    if (by?.alive && by.team !== c.team) for (const weapon of new Set([by.weapon, ...by.loadout.map((l) => l.weapon)])) if (weapon?.gun) addAmmo(this, by, Math.ceil(weapon.gun.magazine * GUN_RULES.ammoOnKill), weapon);
  }

  // ---- effects ---------------------------------------------------------------------------------------------------
  applyEffect(target: Combatant, id: string, source: Combatant | null, seconds?: number): ActiveEffect | null {
    if (!target.alive) return null;
    const definition = effects.get(id), duration = (seconds ?? definition.duration) * (definition.kind === 'debuff' && source ? source.stat('magicDuration') : 1), old = target.effect(id);
    if (old) {
      if (definition.stacking === 'ignore') return old;
      if (definition.stacking === 'stack') old.stacks = Math.min(definition.maxStacks ?? 5, old.stacks + 1);
      old.remaining = old.duration = Math.max(old.remaining, duration); old.source = source;
      return old;
    }
    const effect: ActiveEffect = { definition, source, remaining: duration, duration, stacks: 1, tick: 0, data: {} };
    target.effects.push(effect); definition.onApply?.({ world: this, owner: target, effect });
    this.events.emit('effectStart', { owner: target, effect });
    return effect;
  }
  removeEffect(c: Combatant, effect: ActiveEffect | string): void {
    const e = typeof effect === 'string' ? c.effect(effect) : effect, i = e ? c.effects.indexOf(e) : -1;
    if (!e || i < 0) return;
    c.effects.splice(i, 1); e.definition.onExpire?.({ world: this, owner: c, effect: e });
    this.events.emit('effectEnd', { owner: c, effect: e });
  }

  // ---- reactions -------------------------------------------------------------------------------------------------
  /** Interrupts and pushes, unless poise, armor or resilience hold. `force` ignores them. */
  stagger(c: Combatant, stun: Stun, yaw: number, push = 0, seconds?: number, force = false): boolean {
    const level = STUN_LEVEL[stun], poise = c.stat('poise') + (c.attack?.definition.armor ?? 0) + (c.resilience > 0 ? 1 : 0) + (c.prone ? 1 : 0), [x, z] = forward(yaw), k = push / Math.max(0.2, c.stat('weight')), resisted = !force && level <= poise;
    c.velocity.x += x * k * (resisted ? 0.35 : 1); c.velocity.z += z * k * (resisted ? 0.35 : 1);
    if (level === 0 || !c.alive || resisted || c.state === 'broken') return false;
    if (c.mount && level >= 3) { throwRider(this, c, null); return true; }
    this.interrupt(c); c.stun = stun; c.stunYaw = yaw; c.guarding = false; c.buffered = null;
    if (stun === 'launch') { c.velocity.y = 6.5; c.grounded = false; }
    this.setState(c, 'stun', seconds ?? RULES.stunTime[stun]);
    c.stunChainTime = 1.5; if (++c.stunChain >= RULES.stunChain) { c.resilience = RULES.resilience; c.stunChain = 0; }
    return true;
  }
  /** Ends the current attack or cast. */
  interrupt(c: Combatant): void {
    if (c.attack) this.endAttack(c, true);
    if (c.casting) { const spell = spells.get(c.casting.spell), { self } = c.casting; c.casting = null; this.events.emit('castEnd', { caster: c, spell, self, target: null, interrupted: true }); }
    c.invulnerable = 0;
  }
  private setState(c: Combatant, to: CombatState, duration = 0): void {
    const from = c.state; c.state = to; c.stateTime = 0; c.stateDuration = duration;
    if (from !== to || to === 'stun') this.events.emit('state', { combatant: c, from, to });
  }

  // ---- movement --------------------------------------------------------------------------------------------------
  /** Moves on the ground plane, respecting walls and steps. */
  move(c: Combatant, dx: number, dz: number): void {
    if (c.mount) return;   // goes where the mount goes
    const p = c.position, free = (x: number, z: number): boolean => c.flying > 0 || !c.grounded || this.arena.floor(x, z, p.y + CLIMB) - p.y <= CLIMB;
    let x = p.x + dx, z = p.z + dz;
    if (!free(x, z)) { if (free(x, p.z)) z = p.z; else if (free(p.x, z)) x = p.x; else return; }
    [p.x, p.z] = this.arena.pushOut(x, z, c.radius, p.y + 0.4, p.y + c.height);
  }
  /** Bodies do not overlap; the lighter one gives way. */
  private separate(): void {
    const list = this.combatants.filter((c) => c.alive && !c.mount);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!, b = list[j]!, d = flatDistance(a.position, b.position), min = (a.radius + b.radius) * 0.95;
      if (d >= min || a.position.y > b.position.y + b.height || b.position.y > a.position.y + a.height || a.state === 'dodge' || b.state === 'dodge') continue;
      const nx = d > 1e-4 ? (b.position.x - a.position.x) / d : 1, nz = d > 1e-4 ? (b.position.z - a.position.z) / d : 0, wa = a.stat('weight'), wb = b.stat('weight'), gap = (min - d) * 0.5;
      this.move(a, (-nx * gap * wb) / (wa + wb), (-nz * gap * wb) / (wa + wb)); this.move(b, (nx * gap * wa) / (wa + wb), (nz * gap * wa) / (wa + wb));
    }
  }

  // ---- target ----------------------------------------------------------------------------------------------------
  setLock(c: Combatant, target: Combatant | null): void { if (c.lock === target) return; c.lock = target; c.unseenLock = 0; this.events.emit('lock', { combatant: c, target }); }
  /** The locked one died: goes to another near it, or keeps looking for a moment. Brains choose by themselves. */
  private passLock(c: Combatant, dead: Combatant): void {
    const next = c.brain || !c.alive || RULES.relock <= 0 ? null : this.pickTarget(c, yawTo(c.position, dead.position)); this.setLock(c, next);
    if (!next && !c.brain) c.relock = RULES.relock;
  }
  /** Is a target in sight? A player hidden behind something low looks over it, and sees heads. */
  private sees(c: Combatant, o: Combatant): boolean { return !this.smoked(c.center, o.center) && (c.brain ? this.arena.clear(c.center, o.center) : this.exposed(c.cover ? { ...c.position, y: c.position.y + c.height * 0.78 } : c.center, o) !== null); }
  /** Is there a cloud of smoke between two points? Two who are close see each other inside it. */
  smoked(a: Vec3, b: Vec3): boolean {
    for (const z of this.zones) {
      if (!z.definition.smoke) continue; const p = z.position, r = z.radius * 0.9, lx = b.x - a.x, lz = b.z - a.z, l = Math.hypot(lx, lz); if (l < 1.6 || Math.min(a.y, b.y) > p.y + (z.definition.height ?? 2) || Math.max(a.y, b.y) < p.y - 0.5) continue;
      const along = ((p.x - a.x) * lx + (p.z - a.z) * lz) / l, miss = Math.hypot(p.x - a.x - (lx / l) * along, p.z - a.z - (lz / l) * along); if (miss >= r) continue;
      const half = Math.sqrt(r * r - miss * miss); if (Math.min(l, along + half) - Math.max(0, along - half) > 1.2) return true;
    }
    return false;
  }
  /** Best target near a direction. */
  pickTarget(c: Combatant, yaw: number, range = LOCK_RANGE, maxAngle = Math.PI): Combatant | null {
    if (c.brain && c.stat('sight') <= 0) return null;   // a blind enemy aims at nobody
    let best: Combatant | null = null, score = Infinity;
    for (const o of this.enemiesOf(c)) {
      const d = flatDistance(c.position, o.position), a = Math.abs(angleDelta(yaw, yawTo(c.position, o.position)));
      if (d > range || a > maxAngle || o.stat('visibility') <= 0 || !this.sees(c, o)) continue;
      const s = d + a * 5; if (s < score) { score = s; best = o; }
    }
    return best;
  }
  /** Who an attack or spell goes to: the lock, or the most likely one in front. */
  targetOf(c: Combatant, range = 6): Combatant | null {
    if (c.lock?.alive) return c.lock;
    const moving = Math.hypot(c.intent.x, c.intent.z) > 0.2, yaw = c.mount || c.intent.face ? c.intent.aimYaw : moving ? Math.atan2(c.intent.x, c.intent.z) : c.aiming ? c.intent.aimYaw : c.yaw;
    return this.pickTarget(c, yaw, range, c.mount ? 1.8 : 1.4);
  }
  private switchLock(c: Combatant, direction: -1 | 1): void {
    if (!c.lock) return;
    const base = yawTo(c.position, c.lock.position); let best: Combatant | null = null, score = Infinity;
    for (const o of this.enemiesOf(c)) {
      // yaw grows to the left of who looks at +Z, so the right is negative
      const a = -angleDelta(base, yawTo(c.position, o.position)) * direction;
      if (o === c.lock || a <= 0 || flatDistance(c.position, o.position) > LOCK_RANGE || o.stat('visibility') <= 0 || !this.sees(c, o)) continue;
      if (a < score) { score = a; best = o; }
    }
    if (best) this.setLock(c, best);
  }

  /** The part of a body one can shoot at from a point: the middle, or the head over a low wall. */
  exposed(from: Vec3, t: Combatant): Vec3 | null {
    const middle = t.center; if (this.arena.clear(from, middle)) return middle;
    const head = { ...middle, y: t.position.y + t.top * 0.88 }; return !t.prone && this.arena.clear(from, head) ? head : null;
  }
  /** Metres to the first enemy of `c` or wall in a direction, at most `max`. For crosshairs. */
  raycast(c: Combatant, from: Vec3, yaw: number, pitch: number, max: number): number {
    const flat = Math.cos(pitch), dx = Math.sin(yaw) * flat, dy = Math.sin(pitch), dz = Math.cos(yaw) * flat, at = (t: number): Vec3 => ({ x: from.x + dx * t, y: from.y + dy * t, z: from.z + dz * t }); let best = max;
    for (const o of this.bodiesAgainst(c)) {
      const x = o.position.x - from.x, z = o.position.z - from.z, along = (x * dx + z * dz) / Math.max(1e-6, flat * flat), miss = Math.hypot(x - dx * along, z - dz * along), r = o.prone ? 0.6 : o.radius;
      if (miss >= r) continue;
      const t = along - Math.sqrt(r * r - miss * miss) / Math.max(1e-3, flat), y = from.y + dy * t - o.position.y; if (t > 0 && t < best && y > -0.05 && y < o.top + 0.05) best = t;
    }
    if (this.arena.clear(from, at(best))) return best;
    let low = 0, high = best; for (let i = 0; i < 9; i++) { const mid = (low + high) / 2; if (this.arena.clear(from, at(mid))) low = mid; else high = mid; }
    return high;
  }

  // ---- projectiles and zones ---------------------------------------------------------------------------------------
  /** `lift`: the most it raises the aim to make up for the fall, radians. */
  aimOf(c: Combatant, p: ProjectileDefinition, lift = Infinity): { from: Vec3; yaw: number; pitch: number } {
    const [fx, fz] = forward(c.yaw), from = c.gun ? muzzleOf(c) : { x: c.position.x + fx * (c.radius + 0.25), y: c.position.y + c.height * 0.75, z: c.position.z + fz * (c.radius + 0.25) }, t = c.lock ?? (c.aiming ? null : this.targetOf(c, 14));
    if (!t) return { from, yaw: c.aiming ? c.intent.aimYaw : c.yaw, pitch: c.aiming ? c.intent.aimPitch : 0 };
    const at = { ...(this.exposed(from, t) ?? t.center) }, ridden = t.mount ?? (t.ride ? t : null);
    // who rides goes straight and fast: aims at where it is going to be. Brains are not so sure of it
    if (ridden) { const k = Math.min(1, flatDistance(from, at) / p.speed) * (c.brain ? RIDE_RULES.lead[0] + this.random() * (RIDE_RULES.lead[1] - RIDE_RULES.lead[0]) : 1); at.x += ridden.velocity.x * k; at.z += ridden.velocity.z * k; }
    const d = Math.max(0.1, flatDistance(from, at)), time = d / p.speed;
    // who does not see, or has its head down, misses
    const off = c.brain && c.gun && (c.pinned || this.smoked(from, at)) ? ((this.random() * 2 - 1) * PRESSURE_RULES.miss * Math.PI) / 180 : 0;
    return { from, yaw: yawTo(from, at) + off, pitch: Math.min(Math.atan2(at.y - from.y + 0.5 * (p.gravity ?? 0) * time * time, d), Math.atan2(at.y - from.y, d) + lift) };
  }
  /** The last free point before a wall between two points, or null when nothing is in the way. */
  wallAt(from: Vec3, to: Vec3): Vec3 | null {
    if (this.arena.clear(from, to)) return null;
    const at = (t: number): Vec3 => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t }); let low = 0, high = 1;
    for (let i = 0; i < 7; i++) { const mid = (low + high) / 2; if (this.arena.clear(from, at(mid))) low = mid; else high = mid; } return at(low);
  }
  /** Where a small body that goes from one point to another touches somebody, or null. */
  touches(t: Combatant, from: Vec3, to: Vec3, radius: number): Vec3 | null {
    const lx = to.x - from.x, lz = to.z - from.z, l2 = lx * lx + lz * lz, u = l2 ? clamp(((t.position.x - from.x) * lx + (t.position.z - from.z) * lz) / l2, 0, 1) : 1, x = from.x + lx * u, y = from.y + (to.y - from.y) * u, z = from.z + lz * u;
    return Math.hypot(x - t.position.x, z - t.position.z) > (t.prone ? 0.6 : t.radius) + radius || y < t.position.y - radius || y > t.position.y + t.top + radius ? null : { x, y, z };
  }
  shoot(owner: Combatant, definition: ProjectileDefinition, from: Vec3, yaw: number, pitch: number, attack: AttackDefinition | null = null, power = 1): Projectile {
    const h = Math.cos(pitch) * definition.speed, p: Projectile = { id: this.nextId++, owner, definition, attack, power, position: { ...from }, velocity: { x: Math.sin(yaw) * h, y: Math.sin(pitch) * definition.speed, z: Math.cos(yaw) * h }, age: 0, hit: new Set(), target: owner.lock };
    this.projectiles.push(p); this.events.emit('projectile', { projectile: p });
    return p;
  }
  private stepProjectile(p: Projectile, dt: number): void {
    const d = p.definition, v = p.velocity; p.age += dt; v.y -= (d.gravity ?? 0) * dt;
    if (d.homing && p.target?.alive) {
      const c = p.target.center, tx = c.x - p.position.x, ty = c.y - p.position.y, tz = c.z - p.position.z, l = Math.hypot(tx, ty, tz) || 1, k = Math.min(1, d.homing * dt);
      v.x += ((tx / l) * d.speed - v.x) * k; v.y += ((ty / l) * d.speed - v.y) * k; v.z += ((tz / l) * d.speed - v.z) * k;
    }
    // fast ones cover more than a metre per step: a wall in the way ends the step there, before who is behind it
    const from = { ...p.position }, ahead = { x: from.x + v.x * dt, y: from.y + v.y * dt, z: from.z + v.z * dt }, wall = d.ghost ? null : this.wallAt(from, ahead), to = wall ?? ahead;
    Object.assign(p.position, to);
    for (const t of this.bodiesAgainst(p.owner)) {
      if (p.hit.has(t.id)) continue;
      const at = this.touches(t, from, to, d.radius); if (!at) continue; const { x, y, z } = at;
      p.hit.add(t.id);
      const head = d.head !== undefined && !t.prone && t.height > t.radius * 3 && y - t.position.y > t.top * 0.8, far = d.falloff ? clamp((p.age * d.speed - d.falloff[0]) / (d.falloff[1] - d.falloff[0]), 0, 1) * (1 - d.falloff[2]) : 0;
      const r = this.hit(p.owner, t, d.hit, { attack: p.attack, head, power: p.power * (1 - far) * (head ? d.head! : 1), from: { x: from.x - v.x * 0.05, y, z: from.z - v.z * 0.05 } });
      if (!r) continue;
      if (r.outcome === 'parry' && r.parryStrength >= 0.7) {
        // a shield, or a weapon of higher rank, sends it back
        const o = p.owner, back = o.center, dx = back.x - x, dy = back.y - y, dz = back.z - z, n = Math.hypot(dx, dy, dz) || 1;
        Object.assign(v, { x: (dx / n) * d.speed, y: (dy / n) * d.speed, z: (dz / n) * d.speed }); p.owner = t; p.target = o; p.age = 0; p.hit.clear(); return;
      }
      if (d.pressure) { (p.felt ??= new Set()).add(t.id); pressOn(this, t, d.pressure * PRESSURE_RULES.hit, p.owner); }
      if (r.outcome !== 'hit' || p.hit.size > (d.pierce ?? 0)) { this.endProjectile(p, true); return; }
    }
    if (d.pressure) for (const t of this.enemiesOf(p.owner)) {
      if (!t.gun || p.felt?.has(t.id) || Math.abs(t.position.y + 0.9 - to.y) > 3) continue; const x = to.x - from.x, z = to.z - from.z, u = clamp(((t.position.x - from.x) * x + (t.position.z - from.z) * z) / (x * x + z * z || 1), 0, 1);
      if (Math.hypot(from.x + x * u - t.position.x, from.z + z * u - t.position.z) > PRESSURE_RULES.near) continue; (p.felt ??= new Set()).add(t.id); pressOn(this, t, d.pressure, p.owner);
    }
    const floor = this.arena.floor(to.x, to.z, Math.max(from.y, to.y) + 0.3);
    if (to.y <= floor || wall) { if (to.y <= floor) p.position.y = floor; this.endProjectile(p, false); } else if (p.age >= d.life) this.endProjectile(p, false);
  }
  private endProjectile(p: Projectile, struck: boolean): void {
    const i = this.projectiles.indexOf(p); if (i < 0) return;
    this.projectiles.splice(i, 1);
    if (p.definition.zone) this.spawnZone(p.owner, p.definition.zone, { ...p.position, y: this.arena.floor(p.position.x, p.position.z, p.position.y + 0.3) }, p.attack);
    this.events.emit('projectileEnd', { projectile: p, struck });
  }
  spawnZone(owner: Combatant, definition: ZoneDefinition, at: Vec3, attack: AttackDefinition | null = null): Zone {
    const y = Math.max(this.arena.floor(at.x, at.z, at.y + 0.5), -1e6), z: Zone = { id: this.nextId++, owner, definition, attack, position: { x: at.x, y, z: at.z }, age: 0, radius: definition.radius, hit: new Map() };
    this.zones.push(z); this.events.emit('zone', { zone: z });
    return z;
  }
  private stepZone(z: Zone, dt: number): void {
    const d = z.definition, delay = d.delay ?? 0;
    if (d.trigger && !z.armed) { if ((z.waited = (z.waited ?? 0) + dt) > 40) { this.zones.splice(this.zones.indexOf(z), 1); this.events.emit('zoneEnd', { zone: z }); } else if (z.waited > 0.8 && this.enemiesOf(z.owner).some((t) => flatDistance(t.position, z.position) - t.radius < d.trigger! && Math.abs(t.position.y - z.position.y) < 1.5)) z.armed = true; return; }
    z.age += dt;
    if (z.age < delay) return;
    if (z.age >= delay + d.duration + 1e-6) { this.zones.splice(this.zones.indexOf(z), 1); this.events.emit('zoneEnd', { zone: z }); return; }
    z.radius = d.radius + (d.grow ?? 0) * (z.age - delay);
    if (!d.smoke) for (const t of this.enemiesOf(z.owner)) {
      const dist = flatDistance(z.position, t.position), last = z.hit.get(t.id);
      if (dist - t.radius > z.radius || (d.band && dist + t.radius < z.radius - d.band)) continue;
      if ((t.mount ?? t).position.y > z.position.y + (d.height ?? 2) || t.position.y + t.height < z.position.y - 0.5) continue;
      if (last !== undefined && (d.interval === undefined || z.age - last < d.interval)) continue;
      z.hit.set(t.id, z.age); this.hit(z.owner, t, d.hit, { attack: z.attack, from: { ...z.position }, area: true });
    }
  }

  // ---- one combatant ---------------------------------------------------------------------------------------------
  private stepCombatant(c: Combatant, dt: number): void {
    if (c.freeze > 0) { c.freeze -= dt; return; }
    c.stateTime += dt;
    this.stepTimers(c, dt);
    if (c.state === 'stun' && c.stateTime >= c.stateDuration && c.grounded) { c.stun = 'none'; this.setState(c, 'free'); }
    if (c.state === 'broken' && c.stateTime >= c.stateDuration) { c.guard = c.stat('maxGuard'); this.setState(c, 'free'); }
    if (c.state === 'dodge') { c.invulnerable = c.stateTime < DODGE_TIME * 0.72 ? 1 : 0; if (c.stateTime >= DODGE_TIME) { c.invulnerable = 0; c.sinceDodge = 0; this.setState(c, 'free'); } }
    this.stepHelp(c, dt); stepAid(this, c, dt); stepPressure(this, c, dt);
    if (c.alive) this.stepPosture(c, dt);
    stepCover(this, c, dt);
    if (c.lockCommands.length) { for (const command of c.lockCommands) this.tryCommand(c, command); c.lockCommands.length = 0; }
    if (c.buffered) { c.buffered.age += dt; if (this.tryCommand(c, c.buffered.command)) c.buffered = null; else if (c.buffered && c.buffered.age > 0.9) c.buffered = null; }
    stepGrenade(this, c, dt);
    if (c.attack) this.stepAttack(c, dt);
    stepGun(this, c, dt);
    if (c.casting && c.stateTime >= c.stateDuration) this.finishCast(c);
    this.stepMotion(c, dt);
    for (const e of [...c.effects]) {
      e.remaining -= dt;
      if (e.definition.interval && (e.tick += dt) >= e.definition.interval) { e.tick -= e.definition.interval; e.definition.onTick?.({ world: this, owner: c, effect: e }); }
      if (e.remaining <= 0) this.removeEffect(c, e);
    }
  }
  /** Kneeling beside a fallen one: stops with any step, guard or blow. */
  private stepHelp(c: Combatant, dt: number): void {
    const h = c.helping; if (!h) return;
    if (c.state !== 'free' || !h.target.fallen || Math.hypot(c.intent.x, c.intent.z) > 0.2 || c.intent.guard || flatDistance(c.position, h.target.position) > RULES.reviveRange + 0.4) { c.helping = null; return; }
    c.yaw += angleDelta(c.yaw, yawTo(c.position, h.target.position)) * Math.min(1, dt * 10);
    if ((h.time += dt * c.aid) >= RULES.reviveTime) { c.helping = null; this.revive(h.target, RULES.reviveHealth, c); }
  }
  private stepTimers(c: Combatant, dt: number): void {
    c.sinceDodge += dt; c.sinceGuard += dt; c.counter = Math.max(0, c.counter - dt); c.resilience = Math.max(0, c.resilience - dt);
    if ((c.stunChainTime -= dt) <= 0) c.stunChain = 0;
    c.offBalance = Math.max(0, c.offBalance - dt); c.swapTime = Math.max(0, c.swapTime - dt); c.postureTime = Math.max(0, c.postureTime - dt);
    if (c.state === 'free' && (c.comboTime -= dt) <= 0) c.combo = 0;
    for (const [k, v] of c.cooldowns) if (v <= dt) c.cooldowns.delete(k); else c.cooldowns.set(k, v - dt);
    if (!c.alive) return;
    for (const [id, v] of c.threat) if (v < 0.5) c.threat.delete(id); else c.threat.set(id, v * (1 - RULES.threatFade * dt));
    if ((c.staminaDelay -= dt) <= 0) { c.stamina = Math.min(c.stat('maxStamina'), c.stamina + c.stat('staminaRegen') * (c.guarding && !c.aiming ? 0.35 : 1) * dt); if (c.stamina > c.stat('maxStamina') * 0.3) c.exhausted = false; }
    if ((c.guardDelay -= dt) <= 0 && c.state !== 'broken') c.guard = Math.min(c.stat('maxGuard'), c.guard + c.stat('guardRegen') * dt);
    c.mana = Math.min(c.stat('maxMana'), c.mana + c.stat('manaRegen') * dt);
    if (c.lock) {
      const lost = !c.lock.alive || c.lock.team === c.team || c.lock.stat('visibility') <= 0 || flatDistance(c.position, c.lock.position) > LOCK_RANGE + 4;
      c.unseenLock = this.sees(c, c.lock) ? 0 : c.unseenLock + dt;
      if (lost || (c.unseenLock > 2 && !c.brain)) this.setLock(c, null);
    } else if (c.relock > 0) { c.relock -= dt; const next = this.pickTarget(c, c.intent.aimYaw); if (next) { c.relock = 0; this.setLock(c, next); } }
  }
  private stepPosture(c: Combatant, dt: number): void {
    const free = c.state === 'free', down = free && c.intent.prone && c.grounded && !c.flying && !c.mount;
    if (!free) { c.prone = false; c.postureTime = 0; } else if (down !== c.prone && c.postureTime <= 0) { c.prone = down; c.postureTime = down ? GUN_RULES.proneDown : GUN_RULES.proneUp; this.events.emit('prone', { combatant: c, down }); }
    const wants = free && !c.throwing && c.intent.guard && c.grounded && c.swapTime <= 0 && c.postureTime <= 0 && (!c.prone || c.weapon?.gun !== undefined);
    if (wants && !c.guarding) {
      c.guarding = true; c.guardTime = 0; c.parryWindow = c.sinceGuard < RULES.parryHurry ? RULES.parryWindowHurried : RULES.parryWindow; c.sinceGuard = 0;
      this.events.emit('guardRaise', { combatant: c });
    } else if (!wants) c.guarding = false; else { c.guardTime += dt; c.sinceGuard = 0; }
    if (free) c.crouching = c.helping || (c.tending && !c.cover) ? true : c.intent.crouch && !c.mount && c.grounded && !c.intent.sprint && !c.prone;
    const moving = Math.hypot(c.intent.x, c.intent.z) > 0.2;
    c.sprinting = free && !c.mount && !c.throwing && !c.dragging && !c.tending && c.grounded && c.intent.sprint && moving && !c.guarding && !c.exhausted && !c.prone && c.postureTime <= 0 && !(c.gun && (c.gun.reload >= 0 || c.gun.hot > 0.4 || c.intent.trigger));
    if (c.sprinting) { this.spendStamina(c, 11 * c.stat('staminaCost') * dt); if (Math.floor(c.stateTime * 3) !== Math.floor((c.stateTime - dt) * 3)) this.events.emit('noise', { position: c.position, radius: 7 * c.stat('visibility'), by: c }); }
  }
  /** Can it start something new now? After contact, attacks open a window; pressing before contact makes it open later. */
  /** Takes the set of that place in the hands. */
  private wield(c: Combatant, slot: number): void {
    if (c.attack) this.endAttack(c, false);
    const from = c.weapon, g = c.gun, set = c.loadout[slot]!; if (g) { g.reload = -1; g.aimed = g.spin = 0; }
    c.slot = slot; c.weapon = set.weapon; c.offhand = set.offhand ?? null; c.combo = 0; c.guarding = false; c.swapTime = GUN_RULES.swapTime;
    this.events.emit('swap', { combatant: c, from, to: c.weapon });
  }
  /**
   * Changes what is carried in a place of the loadout (default: what is in the hands; the next one after the last adds a place).
   * False when it cannot be done now, in the middle of a blow or a fall: try again in the next frame.
   */
  equip(c: Combatant, set: Loadout, slot = c.slot): boolean {
    if (!c.alive || slot < 0 || slot > c.loadout.length) return false;
    if (slot === c.slot) { if (set.weapon === c.weapon && (set.offhand ?? null) === c.offhand) return true; if (!this.ready(c, 'attack') || c.throwing || c.swapTime > 0 || c.postureTime > 0) return false; }
    c.loadout[slot] = set; if (slot === c.slot) this.wield(c, slot); return true;
  }
  private ready(c: Combatant, kind: 'attack' | 'escape' | 'cast'): boolean {
    if (c.state === 'free') return true;
    const a = c.attack;
    if (!a || c.state !== 'attack') return false;
    // what is being held can be given up at any moment
    if (a.charge) return kind !== 'attack';
    const { active, recovery } = a.definition, into = (a.time - active) / recovery;
    // escapes: early in the windup or right after the dangerous part
    if (kind === 'escape') return into >= 0.05 || a.time < -a.definition.windup * 0.6;
    if (kind === 'cast') return into >= 0.1;
    return into >= (a.rushed ? 0.8 : 0.3);
  }
  private tryCommand(c: Combatant, command: Command): boolean {
    const type = command.type;
    if (type === 'throw') { releaseGrenade(this, c); return true; }
    // the hands are busy
    if (c.throwing && (type === 'light' || type === 'heavy' || type === 'charge' || type === 'attack' || type === 'cast' || type === 'ability' || type === 'reload')) return true;
    if (type === 'reload') { if (c.gun && c.swapTime > 0) return false; startReload(this, c); return true; }
    if (type === 'sight') { const g = c.gun, d = c.weapon?.gun; if (g && d && d.sights.length > 1) { g.sight = (g.sight + 1) % d.sights.length; g.aimed = 0; this.events.emit('sight', { combatant: c, sight: d.sights[g.sight]! }); } return true; }
    if (type === 'mount') { if (!c.mount && (c.prone || c.postureTime > 0 || !c.grounded)) return false; if (c.swapTime > 0 || c.throwing || !this.ready(c, 'escape')) return false; if (c.attack) this.endAttack(c, true); if (c.state !== 'free') this.setState(c, 'free'); toggleMount(this, c); return true; }
    if (type === 'aid') { if (c.state !== 'free' || c.swapTime > 0 || c.postureTime > 0 || c.throwing) return false; firstAid(this, c); return true; }
    if (type === 'revive' || (type === 'cover' && !c.mount && !c.cover)) {
      // lifting someone comes before climbing or hiding
      const down = c.helping ? null : this.fallenNear(c);
      if (down) { if (c.state !== 'free' || !c.grounded || c.prone || c.postureTime > 0) return false; c.dragging = null; stopBandage(this, c); c.helping = { target: down, time: 0 }; return true; }
      if (c.helping || type === 'revive') return true;
    }
    if (type === 'cover') {
      // the same button climbs on what is beside, and gets off; brains say which of the two they want
      const near = c.mount || c.cover || c.brain ? null : mountNear(this, c); if (c.mount || near) { if (c.swapTime > 0 || c.state !== 'free' || !c.grounded || c.prone || c.postureTime > 0) return false; if (near) enterMount(this, c, near); else leaveMount(this, c); return true; }
      if (c.cover) leaveCover(this, c); else if (c.state !== 'free' || !c.grounded || c.prone || c.postureTime > 0) return false; else if (!enterCover(this, c)) this.events.emit('denied', { combatant: c, reason: 'cover' });
      return true;
    }
    // the trigger works in any posture
    if (type === 'light' && c.gun) { c.gun.wanted = Math.max(c.gun.wanted, 0.18); return true; }
    if (type !== 'lock' && (c.prone || c.postureTime > 0 || c.swapTime > 0) && !(type === 'swap' && c.prone)) return type === 'jump' && !c.swapTime;   // jumping only gets up
    switch (command.type) {
      case 'swap': {
        if (!this.ready(c, 'attack')) return false;
        const n = c.loadout.length, to = command.slot ?? (c.slot + 1) % n, set = c.loadout[to]; if (!set || to === c.slot) return true;
        this.wield(c, to); return true;
      }
      case 'lock': c.relock = 0; if (command.direction) this.switchLock(c, command.direction); else this.setLock(c, c.lock ? null : this.pickTarget(c, c.intent.aimYaw, LOCK_RANGE, 1.2) ?? this.pickTarget(c, c.intent.aimYaw)); return true;
      case 'jump': {
        if (c.mount) return jumpMount(this, c.mount);
        if (!this.ready(c, 'escape') || !c.grounded || c.forbids('noJump') || c.flying) return false;
        if (c.attack) this.endAttack(c, true);
        this.setState(c, 'free'); c.crouching = c.guarding = false; c.velocity.y = Math.sqrt(2 * GRAVITY * c.stat('jumpHeight')); c.grounded = false; c.airAttacked = false;
        this.events.emit('jump', { combatant: c }); return true;
      }
      case 'dodge': {
        const m = c.mount; if (!this.ready(c, 'escape') || (!c.grounded && !c.flying) || c.forbids('noDodge') || m?.forbids('noDodge')) return false;
        if (c.exhausted) { this.events.emit('denied', { combatant: c, reason: 'stamina' }); return true; }
        if (c.attack) this.endAttack(c, true);
        this.spendStamina(c, 22 * c.stat('staminaCost'));
        const moving = Math.hypot(c.intent.x, c.intent.z) > 0.2;
        c.dodgeYaw = moving ? Math.atan2(c.intent.x, c.intent.z) : c.yaw + Math.PI; c.dodgePerfect = false; c.guarding = false; c.crouching = false; c.invulnerable = 1;
        // in the saddle it ducks, and the mount hops to the side it was told
        if (m) { const [fx, fz] = forward(m.yaw), side = moving ? c.intent.x * fz - c.intent.z * fx : 0; m.ride!.hop = Math.abs(side) > 0.4 && !m.exhausted && m.ride!.rearing <= 0 ? (side > 0 ? 1 : -1) : 0; if (m.ride!.hop) { c.dodgeYaw = m.yaw + (m.ride!.hop * Math.PI) / 2; this.spendStamina(m, RIDE_RULES.hopCost); } }
        else if (c.grounded) { c.velocity.y = 2.7; c.grounded = false; }
        this.setState(c, 'dodge', DODGE_TIME);
        for (const e of [...c.effects]) e.definition.onDodge?.({ world: this, owner: c, effect: e }, false);
        this.events.emit('dodge', { combatant: c, attacker: null, perfect: false }); return true;
      }
      case 'light': case 'heavy': case 'charge': case 'attack': {
        if (!this.ready(c, 'attack')) return false;
        if (c.offBalance > 0) { if (c.offBalance < 0.25) return false; this.events.emit('denied', { combatant: c, reason: 'offBalance' }); return true; }
        // let go while it waited its turn: it was a tap
        const held = command.type === 'charge' && c.intent.charge, type = command.type !== 'charge' ? command.type : held && command.heavy ? 'heavy' : 'light';
        const id = type === 'attack' ? (command as { attack: string }).attack : this.chooseAttack(c, type);
        if (id) this.startAttack(c, this.affordable(c, attacks.get(id)), held || (c.weapon?.draw === true && type === 'light') ? 'held' : 'auto');
        return true;
      }
      case 'cast': return this.ready(c, 'cast') ? (this.startCast(c, command.slot, command.self), true) : false;
      case 'ability': if (!this.ready(c, 'cast')) return false; this.startAbility(c); return true;
      default: return true;
    }
  }
  private chooseAttack(c: Combatant, type: 'light' | 'heavy'): string | null {
    const m = c.weapon?.moves; if (!m) return null;
    if (c.mount) {
      const seated = (type === 'heavy' ? [m.heavy, m.light] : [m.light]).map((l) => l.filter((id) => fromSaddle(attacks.get(id)))).find((l) => l.length); if (!seated) return null;
      const id = seated[c.combo % seated.length]!; c.combo = type === 'light' ? (c.combo + 1) % seated.length : 0; return id;
    }
    if (!c.grounded && !c.flying) { if (c.airAttacked) return null; c.airAttacked = true; return type === 'light' ? m.airLight : m.airHeavy; }
    if (type === 'heavy') { const t = this.targetOf(c, 2.6); if (t?.state === 'broken' && flatDistance(c.position, t.position) < 2.6 + t.radius) return m.finisher; }
    if (c.crouching) return m.sneak;
    if (type === 'light' && (c.sinceDodge < 0.25 || c.sprinting)) { c.combo = 0; return m.dash; }
    const list = type === 'light' ? m.light : m.heavy, id = list[c.combo % list.length]!;
    c.combo = type === 'light' ? (c.combo + 1) % m.light.length : 0;
    return id;
  }
  /** The attack, or the one for when there is no mana left. */
  private affordable(c: Combatant, a: AttackDefinition): AttackDefinition {
    if (!a.mana || c.mana >= a.mana * c.stat('manaCost')) return a;
    this.events.emit('denied', { combatant: c, reason: 'mana' });
    const empty = c.weapon?.moves.empty; return empty && c.grounded ? attacks.get(empty) : { ...a, mana: 0, charge: undefined as never, steps: a.steps.filter((s) => s.do !== 'projectile') };
  }
  /** Pays for the attack. Held ones pay when they are let go. */
  private commit(c: Combatant, d: AttackDefinition): void {
    if (c.exhausted && !c.brain) this.events.emit('denied', { combatant: c, reason: 'stamina' });
    if (!c.brain || d.stamina) this.spendStamina(c, d.stamina * c.stat('staminaCost'));
    if (d.mana) c.mana = Math.max(0, c.mana - d.mana * c.stat('manaCost'));
    for (const e of [...c.effects]) e.definition.onAttack?.({ world: this, owner: c, effect: e });
  }
  /** `held`: an attack with a bar waits for `intent.charge` to be let go; `auto` lets go when it is full. */
  startAttack(c: Combatant, definition: AttackDefinition, mode: 'auto' | 'held' = 'auto'): void {
    if (c.attack) this.endAttack(c, false);
    const target = this.targetOf(c, 6);
    c.aimedShot = false; c.guarding = false; c.sprinting = false;
    c.attack = { definition, time: -definition.windup, running: new Map(), started: new Set(), finished: new Set(), rushed: false, contacted: false, level: 1, power: 1,
      ...(definition.charge ? { charge: { time: 0, seconds: definition.charge.seconds, auto: mode === 'auto', full: false, guard: c.intent.guard } } : {}) };
    if (target && !c.aiming) c.yaw += angleDelta(c.yaw, yawTo(c.position, target.position)) * 0.5;
    this.setState(c, 'attack');
    if (!definition.charge) this.commit(c, definition);
    this.events.emit('attackStart', { attacker: c, attack: definition });
  }
  private endAttack(c: Combatant, interrupted: boolean): void {
    const a = c.attack; if (!a) return;
    c.attack = null; c.comboTime = 0.55; c.aimedShot = false;
    // stopped before it did anything: it comes back soon
    if (a.ability) { if (interrupted && !a.contacted) c.cooldowns.set(ABILITY, Math.min(3, a.ability.definition.cooldown)); if (a.ability.lent && !c.brain) this.setLock(c, null); }
    for (const ctx of a.running.values()) stepHandler(ctx.step.do).end?.(ctx);
    this.events.emit('attackEnd', { attacker: c, attack: a.definition, interrupted });
    if (!interrupted && c.state === 'attack') this.setState(c, 'free');
  }
  /** Holds the attack at the top of the windup. True while it is still held. */
  private stepCharge(c: Combatant, dt: number): boolean {
    const a = c.attack!, h = a.charge!, d = a.definition, draw = d.charge!.draw, i = c.intent; h.time += dt;
    // enemies hesitate a beat longer, so that the blow can be read
    a.time = Math.min(-(c.brain ? Math.min(0.4, d.windup * 0.7) : Math.min(0.15, d.windup * 0.5)), a.time + dt);
    const level = Math.min(1, h.time / h.seconds);
    if (level >= 1 && !h.full) { h.full = true; this.events.emit('charged', { combatant: c, attack: d }); }
    if (!i.guard) h.guard = false;
    // raising the guard gives it up, unless that button aims
    if (!h.auto && !c.weapon?.ranged && i.guard && !h.guard) { this.endAttack(c, true); this.setState(c, 'free'); return true; }
    if (h.auto ? level < 1 : i.charge) return true;
    if (!draw && level < 0.92) {
      this.endAttack(c, true); this.setState(c, 'free'); const id = this.chooseAttack(c, 'light'); if (id) this.startAttack(c, this.affordable(c, attacks.get(id)));
      return true;
    }
    c.aimedShot = c.aiming && !c.intent.guard; a.charge = undefined; a.level = level; a.power = draw ? draw.damage + (1 - draw.damage) * level : 1; this.commit(c, d);
    return false;
  }
  private stepAttack(c: Combatant, dt: number): void {
    const a = c.attack!, d = a.definition; let advance = dt * c.stat('attackSpeed') * (c.exhausted && !c.brain ? 0.7 : 1);
    // a plunge waits for the ground at the edge of contact
    if (d.air === 'plunge' && !c.grounded && a.time + advance >= 0 && !a.contacted) { advance = Math.max(0, -1e-3 - a.time); c.velocity.y = Math.min(c.velocity.y, -15); }
    const target = this.targetOf(c, 8), rate = a.time < 0 ? d.tracking ?? 420 : d.trackingActive ?? 40, wanted = c.aiming && !c.lock ? c.intent.aimYaw : target ? yawTo(c.position, target.position) : c.brain ? c.yaw : c.mount || c.intent.face ? c.intent.aimYaw : Math.hypot(c.intent.x, c.intent.z) > 0.2 && a.time < 0 ? Math.atan2(c.intent.x, c.intent.z) : c.yaw;
    const turn = angleDelta(c.yaw, wanted), max = ((rate * Math.PI) / 180) * advance; c.yaw += clamp(turn, -max, max);
    if (a.charge) { if (this.stepCharge(c, advance)) return; } else a.time += advance;
    if (!a.contacted && a.time >= 0) { a.contacted = true; this.events.emit('attackContact', { attacker: c, attack: d }); if (d.noise ?? 5) this.events.emit('noise', { position: c.position, radius: d.noise ?? 5, by: c }); }
    for (const [i, step] of d.steps.entries()) {
      if (a.finished.has(i) || a.time < step.time) continue;
      const handler = stepHandler(step.do); let ctx = a.running.get(i);
      if (!a.started.has(i)) { a.started.add(i); a.running.set(i, ctx = { world: this, attacker: c, attack: d, step: step as StepContext['step'], memory: { hit: new Set() } }); handler.start?.(ctx); }
      if (c.attack !== a) return;   // the step ended the attack (parried, killed)
      if (ctx && advance > 0) handler.update?.(ctx, advance);
      if (c.attack !== a) return;
      if (a.time >= step.time + (step.duration ?? 0)) { a.running.delete(i); a.finished.add(i); if (ctx) handler.end?.(ctx); }
    }
    if (a.time >= d.active + d.recovery) this.endAttack(c, false);
  }
  private startCast(c: Combatant, slot: number, self: boolean): void {
    const id = c.spells[slot]; if (!id) return;
    const spell = spells.get(id), side = self ? spell.onSelf : spell.onTarget, deny = (reason: CombatEvents['denied']['reason']): void => this.events.emit('denied', { combatant: c, reason });
    if (!side || c.forbids('noCast')) return;
    if (c.cooldowns.has(id)) return deny('cooldown');
    if (c.mana < spell.mana * c.stat('manaCost')) return deny('mana');
    if (!self && !this.targetOf(c, spell.range)) return deny('target');
    if (c.attack) this.endAttack(c, true);
    c.guarding = false; c.casting = { spell: id, slot, self }; this.setState(c, 'cast', spell.castTime / c.stat('castSpeed'));
    this.events.emit('castStart', { caster: c, spell, self });
  }
  private finishCast(c: Combatant): void {
    const { spell: id, self } = c.casting!, spell = spells.get(id), side = (self ? spell.onSelf : spell.onTarget)!, target = self ? null : this.targetOf(c, spell.range);
    c.casting = null; this.setState(c, 'free');
    if (!self && (!target || flatDistance(c.position, target.position) > spell.range + 2)) { this.events.emit('denied', { combatant: c, reason: 'target' }); this.events.emit('castEnd', { caster: c, spell, self, target: null, interrupted: true }); return; }
    c.mana -= spell.mana * c.stat('manaCost'); c.cooldowns.set(id, spell.cooldown);
    if (side.effect) {
      this.applyEffect(target ?? c, side.effect, c);
      // a staff spreads the debuff to who is around
      const area = 2.5 * (c.stat('magicArea') - 1);
      if (target && area > 0) for (const o of this.enemiesOf(c)) if (o !== target && flatDistance(o.position, target.position) <= area) this.applyEffect(o, side.effect, c);
    }
    side.run?.({ world: this, caster: c, target });
    this.events.emit('castEnd', { caster: c, spell, self, target, interrupted: false });
  }
  private stepMotion(c: Combatant, dt: number): void {
    if (c.mount) { turnRider(c, dt); return; }
    if (c.ride) steerMount(this, c, dt); else this.walk(c, dt);
    const p = c.position, v = c.velocity, hover = c.attack?.definition.air === 'hover', before = { x: p.x, z: p.z };
    if (Math.abs(v.x) + Math.abs(v.z) > 1e-4) this.move(c, v.x * dt, v.z * dt);
    if (c.ride) finishStride(this, c, before, dt);
    this.fall(c, dt, hover);
  }
  private walk(c: Combatant, dt: number): void {
    const p = c.position, v = c.velocity, i = c.intent, strength = Math.min(1, Math.hypot(i.x, i.z));
    let wx = 0, wz = 0;
    if ((c.state === 'free' || c.state === 'cast' || c.attack?.charge) && strength > 0.05 && !c.forbids('noMove')) {
      const speed = c.stat('moveSpeed') * (c.dragging ? AID_RULES.drag : c.attack ? 0.45 : c.postureTime > 0 ? 0 : c.prone ? GUN_RULES.proneSpeed * (c.guarding ? 0.5 : 1) : c.sprinting ? c.stat('sprint') : c.throwing ? THROW_RULES.speed * (c.crouching ? 0.7 : 1) : c.crouching ? (c.guarding && c.gun ? 0.35 : 0.45) : c.guarding ? c.weapon?.gun ? c.weapon.gun.aimSpeed ?? 0.55 : 0.5 : c.gun && c.gun.reload >= 0 ? 0.75 : c.state === 'cast' ? 0.4 : 1), n = Math.max(1, Math.hypot(i.x, i.z));
      wx = (i.x / n) * speed; wz = (i.z / n) * speed;
    } else if (c.state === 'dodge') {
      const t = c.stateTime / DODGE_TIME, s = (c.stat('dodgeDistance') / DODGE_TIME) * (1.7 - 1.4 * t), [x, z] = forward(c.dodgeYaw); wx = x * s; wz = z * s;
    }
    const grip = c.state === 'dodge' ? 40 : !c.grounded ? 3.5 : c.state === 'stun' || c.state === 'broken' || c.state === 'dead' ? 6 : 14, k = 1 - Math.exp(-dt * grip);
    const hide = c.cover && (c.state === 'free' || c.state === 'attack' || c.state === 'cast') ? coverPoint(c.cover) : null;
    if (hide) { const n = Math.hypot(hide.x - p.x, hide.z - p.z), s = Math.min(6, n * 22) / (n || 1); v.x = (hide.x - p.x) * s; v.z = (hide.z - p.z) * s; } else { v.x += (wx - v.x) * k; v.z += (wz - v.z) * k; }
    if (c.state === 'free' || c.state === 'cast') {
      const wanted = c.throwing ? c.throwing.yaw : c.cover && c.cover.out < 0.35 && !c.aiming ? c.cover.yaw + (c.cover.side * Math.PI) / 2 : c.gun && (c.aiming || c.gun.hot > 0 || c.prone) && !c.sprinting ? (c.lock && !c.aiming ? yawTo(p, c.lock.position) : i.aimYaw) : c.aiming || i.face ? i.aimYaw : c.lock && !c.sprinting ? yawTo(p, c.lock.position) : strength > 0.1 ? Math.atan2(i.x, i.z) : c.yaw;
      c.yaw += angleDelta(c.yaw, wanted) * (1 - Math.exp(-dt * (c.prone ? 6 : c.gun ? 22 : 14)));
    }
  }
  private fall(c: Combatant, dt: number, hover: boolean): void {
    const p = c.position, v = c.velocity; if (fly(this, c, dt)) return;
    if (c.attack && [...c.attack.running.values()].some((s) => s.step.do === 'leap')) return;
    const floor = this.arena.floor(p.x, p.z, p.y + CLIMB);
    if (c.flying && c.alive && c.state !== 'broken' && c.stun !== 'knockdown') {
      p.y += (floor + c.flying - p.y) * (1 - Math.exp(-dt * 5)); v.y = 0; c.grounded = true; return;
    }
    if (c.grounded && p.y - floor <= CLIMB && v.y <= 0) { p.y = floor; v.y = 0; return; }
    v.y -= GRAVITY * (hover && v.y < 1 ? 0.15 : 1) * dt; if (hover && v.y < -1) v.y = -1;
    p.y += v.y * dt; c.grounded = false;
    if (p.y <= floor && v.y <= 0) { const speed = -v.y; p.y = floor; v.y = 0; c.grounded = true; c.airAttacked = false; this.events.emit('land', { combatant: c, speed }); if (speed > 4) this.events.emit('noise', { position: p, radius: c.intent.crouch ? 2 : 4, by: c }); }
  }
}
