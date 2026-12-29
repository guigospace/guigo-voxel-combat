import type { AbilityDefinition } from './ability.js';
import type { AttackDefinition, StepContext } from './attack.js';
import { duckedTop, type CoverState } from './cover.js';
import type { ActiveEffect } from './effect.js';
import { grenades, type GrenadeDefinition, type ThrowState } from './grenade.js';
import { newRide, type MountDefinition, type RideState } from './mount.js';
import { newGun, type GunState } from './firearm.js';
import { BASE_STATS, type StatName, type Stats } from './stats.js';
import { angleDelta, idleIntent, type Command, type Intent, type Stun, type Vec3 } from './types.js';
import type { WeaponDefinition } from './weapon.js';
import type { CombatWorld } from './world.js';

export type CombatState = 'free' | 'attack' | 'dodge' | 'cast' | 'stun' | 'broken' | 'dead';

export interface AttackRun {
  definition: AttackDefinition;
  /** Seconds from contact, already scaled by the attack speed. Starts at -windup. */
  time: number;
  /** Step index → its memory, while the step is running. */
  running: Map<number, StepContext>;
  started: Set<number>;
  finished: Set<number>;
  /** Pressed too early: the next attack comes out later. This is what makes mashing pointless. */
  rushed: boolean;
  contacted: boolean;
  /** While the bar fills. `auto`: lets go by itself. */
  charge?: { time: number; seconds: number; auto: boolean; full: boolean; guard: boolean } | undefined;
  /** How full the bar was, 0 to 1, and what it does to the damage. */
  level: number; power: number;
  /** The attack is an ability; `lent`: it locked its target only for this. */
  ability?: { definition: AbilityDefinition; lent: boolean };
}
/** Decides what a combatant without a player does. */
export interface Brain { think(world: CombatWorld, self: Combatant, dt: number): void }

export interface Loadout { weapon: WeaponDefinition | null; offhand?: WeaponDefinition | null }
export interface CombatantOptions {
  name?: string; team: string;
  position?: Partial<Vec3>; yaw?: number;
  /** Metres. */
  height?: number; radius?: number;
  stats?: Partial<Stats>;
  weapon?: WeaponDefinition | null; offhand?: WeaponDefinition | null;
  /** Sets of weapons to change between with the `swap` command. The first one is in the hands. */
  loadout?: readonly Loadout[];
  /** How many grenades it carries, and which (default `frag`); and how many of smoke. */
  grenades?: number; grenade?: string; smokes?: number;
  /** Splits the health in this many blocks: only the one in use recovers by itself, out of danger. 0 (default): none does. */
  blocks?: number;
  /** Bandages it carries, and how fast it treats and lifts others (default 1). */
  bandages?: number; aid?: number;
  spells?: readonly string[];
  brain?: Brain | null;
  /** One of a group that fights together: falls instead of dying, and can be lifted by the others. */
  party?: boolean;
  /** Speciality (see `roles`), and the ability its button uses. */
  role?: string; ability?: AbilityDefinition | null;
  /** Enemy definition or anything the game wants to remember. */
  kind?: string;
  /** Makes it something to ride. Use `spawnMount`. */
  ride?: MountDefinition;
  flying?: number;
}

export class Combatant {
  readonly name: string; readonly kind: string;
  team: string;
  /** Where to draw it: between the last two steps, so that it moves evenly on any screen. */
  readonly seen: Vec3; seenYaw: number; private readonly last: Vec3; private lastYaw: number;
  readonly position: Vec3; readonly velocity: Vec3 = { x: 0, y: 0, z: 0 };
  yaw: number;
  readonly height: number; readonly radius: number;
  /** Hover height, for who flies. */
  readonly flying: number;
  base: Stats;
  weapon: WeaponDefinition | null; offhand: WeaponDefinition | null;
  loadout: Loadout[]; slot = 0;
  /** Seconds left of changing weapons: no attacks, shots or guard. */
  swapTime = 0;
  /** Lying on the ground, and the seconds left of lying down or getting up. */
  prone = false; postureTime = 0;
  /** Against a wall, hiding or coming out to shoot. */
  cover: CoverState | null = null;
  /** Grenades left, their kind, and the one being aimed or thrown. */
  grenades: number; grenade: GrenadeDefinition | null; throwing: ThrowState | null = null;
  /** The button is still down after giving up a throw. */
  throwSpent = false;
  smokes: number;
  /** Health in blocks, bandages, speed of first aid, and seconds since it was last hurt. */
  blocks: number; bandages: number; aid: number; sinceHurt = 99;
  /** Whom it is bandaging, and for how long already; the fallen one it is dragging. */
  tending: { target: Combatant; time: number; calm: number } | null = null; dragging: Combatant | null = null;
  /** Weight of the bullets around, 0 to 1; `pinned`: held down by them. */
  pressure = 0; pressureWait = 0; pinned = false;
  /** What makes this one a mount, and who is on it. */
  readonly ride: RideState | null; rider: Combatant | null = null;
  /** What it is riding, the one that comes when it whistles, and the seconds left of climbing on (from where). */
  mount: Combatant | null = null; steed: Combatant | null = null; mountTime = 0; mountFrom: Vec3 | null = null;
  private readonly guns = new Map<string, GunState>();
  spells: string[];
  brain: Brain | null;

  health: number; stamina: number; mana: number; guard: number;
  state: CombatState = 'free';
  /** Seconds in the current state, and how long it lasts (stun, broken, dodge, cast). */
  stateTime = 0; stateDuration = 0;
  /** Kind of the current stun and where the push came from, for the animation. */
  stun: Stun = 'none'; stunYaw = 0;
  grounded = true; crouching = false; sprinting = false;
  /** Guard up. With a ranged weapon: aiming. */
  guarding = false;
  guardTime = 0;
  /** The parry window of this raise, seconds; shrinks when repeated in a hurry. */
  parryWindow = 0;
  /** Stops in time for a moment on impact, seconds. */
  freeze = 0;
  invulnerable = 0;
  /** Next attack within this time hits harder (after a perfect dodge or a parry). */
  counter = 0;
  attack: AttackRun | null = null;
  /** Seconds it still cannot attack after being parried, and how long that was. It can move, defend and dodge. */
  offBalance = 0; offBalanceTotal = 1;
  /** Place in the light combo. */
  combo = 0; comboTime = 0;
  dodgeYaw = 0; dodgePerfect = false;
  casting: { spell: string; slot: number; self: boolean } | null = null;
  readonly cooldowns = new Map<string, number>();
  lock: Combatant | null = null;
  /** Seconds left looking for another target after the locked one died. */
  relock = 0;
  readonly effects: ActiveEffect[] = [];
  /** How much a brain has noticed each combatant, by id: 0 to 1. Players notice everyone. */
  readonly awareness = new Map<number, number>();
  /** What each one did to deserve the attention of this brain, by id. Fades little by little. */
  readonly threat = new Map<number, number>();
  party: boolean; role: string; ability: AbilityDefinition | null;
  /** Who it is lifting from the ground, and for how long already. */
  helping: { target: Combatant; time: number } | null = null;
  /** Forces brains to attack this one (decoys, panic). */
  taunt: Combatant | null = null;

  intent: Intent = idleIntent();
  /** Target changes wait apart: they are not blows, so they neither replace nor are replaced by one. */
  readonly lockCommands: Command[] = [];
  /** Only one command waits: pressing ten times is the same as pressing once. */
  buffered: { command: Command; age: number } | null = null;
  staminaDelay = 0; guardDelay = 0; exhausted = false;
  airAttacked = false; stunChain = 0; stunChainTime = 0; resilience = 0; sinceDodge = 9; sinceGuard = 9; unseenLock = 0;

  constructor(readonly id: number, options: CombatantOptions) {
    this.name = options.name ?? `#${id}`; this.kind = options.kind ?? ''; this.team = options.team;
    this.position = { x: 0, y: 0, z: 0, ...options.position }; this.yaw = this.lastYaw = this.seenYaw = options.yaw ?? 0; this.last = { ...this.position }; this.seen = { ...this.position };
    this.height = options.height ?? 1.6; this.radius = options.radius ?? 0.35; this.flying = options.flying ?? 0;
    this.base = { ...BASE_STATS, ...options.stats };
    this.loadout = options.loadout?.length ? [...options.loadout] : [{ weapon: options.weapon ?? null, offhand: options.offhand ?? null }];
    this.weapon = this.loadout[0]!.weapon; this.offhand = this.loadout[0]!.offhand ?? null;
    this.ride = options.ride ? newRide(options.ride) : null;
    this.grenades = options.grenades ?? 0; this.grenade = options.grenade || this.grenades > 0 ? grenades.get(options.grenade ?? 'frag') : null;
    this.smokes = options.smokes ?? 0; this.blocks = options.blocks ?? 0; this.bandages = options.bandages ?? 0; this.aid = options.aid ?? 1;
    this.party = options.party ?? false; this.role = options.role ?? ''; this.ability = options.ability ?? null;
    this.spells = [...options.spells ?? []]; this.brain = options.brain ?? null;
    this.health = this.stat('maxHealth'); this.stamina = this.stat('maxStamina'); this.mana = this.stat('maxMana') * 0.4; this.guard = this.stat('maxGuard');
  }

  /** The shot being released was aimed. */
  aimedShot = false;
  /** Bar of the attack being held, 0 to 1; null when there is none. */
  get chargeLevel(): number | null { const h = this.attack?.charge; return h ? Math.min(1, h.time / h.seconds) : null; }
  /** Magazine, sight and the rest of the firearm in the hands. */
  get gun(): GunState | null { return this.weapon?.gun ? this.gunOf(this.weapon) : null; }
  /** The same for any firearm it carries: the magazine stays as it was when the weapon is put away. */
  gunOf(w: WeaponDefinition): GunState { let g = this.guns.get(w.id); if (!g) this.guns.set(w.id, g = newGun(w.gun!)); return g; }
  /** On the ground, waiting for someone of its group. */
  get fallen(): boolean { return this.party && this.state === 'dead'; }
  get alive(): boolean { return this.state !== 'dead'; }
  /** A shield in either hand. */
  get shield(): WeaponDefinition | null { return this.offhand?.shield ? this.offhand : this.weapon?.shield ? this.weapon : null; }
  get aiming(): boolean { return (this.guarding || (this.attack !== null && (this.intent.guard || (this.attack.charge?.auto === false && this.attack.charge.time > 0.25 && !this.lock)) || this.aimedShot)) && Boolean(this.weapon?.ranged); }
  /** Metres from the ground to the top of the body in its posture. */
  get top(): number { return this.ride ? this.ride.definition.back : this.prone ? 0.5 : this.crouching ? this.cover ? duckedTop(this, this.cover) * (this.cover.low ? 1 : 0.7) : this.height * 0.7 : this.height; }
  /** What blows from the ground can reach: a rider counts from the feet of the mount. */
  /** What is left of the last step up or down of the ground: the body glides over it, though the rules see it at once. */
  private stair = 0; private lastStair = 0; private stood = true;
  /** After moving: the ground may have changed height. */
  settle(): void { const d = this.position.y - this.last.y; if (this.stood && this.grounded && !this.mount && Math.abs(d) > 0.02 && Math.abs(d) < 0.8) this.stair = Math.max(-0.7, Math.min(0.7, this.stair - d)); }
  /** Before each step: remembers where it was. */
  keep(): void { this.lastStair = this.stair; this.stair *= 0.8; this.stood = this.grounded; const { last, position: p } = this; last.x = p.x; last.y = p.y; last.z = p.z; this.lastYaw = this.yaw; }
  /** After the steps: `k` of the way from the previous one (0) to the last (1). */
  blend(k: number): void {
    const { last, position: p, seen } = this, far = Math.abs(p.x - last.x) + Math.abs(p.y - last.y) + Math.abs(p.z - last.z) > 1.5; if (far) { k = 1; this.stair = this.lastStair = 0; }
    seen.x = last.x + (p.x - last.x) * k; seen.y = last.y + (p.y - last.y) * k + this.lastStair + (this.stair - this.lastStair) * k; seen.z = last.z + (p.z - last.z) * k; this.seenYaw = this.lastYaw + angleDelta(this.lastYaw, this.yaw) * k;
  }
  get body(): Vec3 & { radius: number; height: number } { const m = this.mount, p = this.position; return m ? { x: p.x, y: m.position.y, z: p.z, radius: m.radius, height: p.y - m.position.y + this.top } : { ...p, radius: this.radius, height: this.top }; }
  /** Middle of the body. */
  get center(): Vec3 { return { x: this.position.x, y: this.position.y + (this.prone ? 0.25 : this.crouching && this.cover?.low ? this.top * 0.6 : this.height * 0.55), z: this.position.z }; }

  /**
   * Final value: weapon → effects. The base of the combatant scales the weapon: someone with half the base power hits
   * half as hard with any weapon.
   */
  stat(name: StatName): number {
    const held = this.weapon?.stats[name], usual = BASE_STATS[name];
    let extra = 0, value = held === undefined ? this.base[name] : name === 'tier' ? held : usual === 0 ? held + this.base[name] : (held * this.base[name]) / usual;
    for (const e of this.effects) {
      const m = e.definition.multiply?.[name], a = e.definition.add?.[name];
      if (m !== undefined) value *= m ** e.stacks;
      if (a !== undefined) extra += a * e.stacks;
    }
    return value + extra;
  }
  forbids(what: 'noJump' | 'noDodge' | 'noCast' | 'noMove'): boolean { return this.effects.some((e) => e.definition[what]); }
  effect(id: string): ActiveEffect | undefined { return this.effects.find((e) => e.definition.id === id); }
  effectsTagged(tag: string): ActiveEffect[] { return this.effects.filter((e) => e.definition.tags.includes(tag)); }

  /** Asks for an action. It happens now or as soon as the current one allows. */
  press(command: Command): void {
    if (command.type === 'lock') { if (this.lockCommands.length < 4) this.lockCommands.push(command); return; }
    if ((command.type === 'light' || command.type === 'heavy' || command.type === 'charge') && this.attack && !this.attack.charge && this.attack.time < 0 && this.brain === null) this.attack.rushed = true;
    this.buffered = { command, age: 0 };
  }
  /** Is it aware of `other`? Players always are. */
  notices(other: Combatant): boolean { return this.brain === null || (this.awareness.get(other.id) ?? 0) >= 1; }
}
/** Seconds until the contact of an attack, counting the bar it still has to fill. Infinity while someone holds it. */
export function timeToContact(run: AttackRun): number { const h = run.charge; return h ? (h.auto ? Math.max(0, h.seconds - h.time) : Infinity) + Math.min(-run.time, 0.4) : -run.time; }
