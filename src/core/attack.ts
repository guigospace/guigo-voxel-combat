import type { Combatant } from './combatant.js';
import type { HitSpec } from './hit.js';
import { Registry, type Definition } from './registry.js';
import type { Shape } from './shapes.js';
import type { CombatWorld } from './world.js';

/** Body movements an attack may ask for. Each body plays the closest one it has, so attacks work with people and creatures. */
export const MOTIONS = [
  'slashRight', 'slashLeft', 'diagonalRight', 'diagonalLeft', 'risingRight', 'risingLeft', 'spinDown', 'spin', 'overhead', 'uppercut', 'thrust', 'stab', 'stabLeft', 'heavySlash', 'heavyThrust', 'bash', 'kick',
  'airSlash', 'plunge', 'sneak', 'finisher', 'dashSlash', 'shoot', 'shootAir', 'throw', 'cast', 'castHeavy',
  'bite', 'claw', 'pounce', 'charge', 'tail', 'breath', 'stomp', 'roar', 'lash', 'grab', 'peck', 'dive',
] as const;
export type Motion = (typeof MOTIONS)[number] | (string & {});

export interface ProjectileDefinition {
  speed: number; radius: number;
  /** Seconds. */
  life: number;
  /** m/s², 0 flies straight. */
  gravity?: number;
  /** Radians per second it can turn towards the target. */
  homing?: number;
  /** Multiplies the damage on the head of who stands upright. */
  head?: number;
  /** Loses damage with distance: metres where it starts and ends, and the part that is left. */
  falloff?: readonly [from: number, to: number, least: number];
  /** Extra targets it goes through. */
  pierce?: number;
  hit: HitSpec;
  /** Weight of passing close to someone with a firearm: 1 fills the bar (see `PRESSURE_RULES`). */
  pressure?: number;
  /** Goes through walls. */
  ghost?: boolean;
  /** What it looks like: 'arrow', 'bolt', 'rock', 'venom', 'fire'... The view decides how to draw it. */
  look: string;
  /** Left where it lands. */
  zone?: ZoneDefinition;
}
export interface ZoneDefinition {
  radius: number;
  /** Radius gained per second; with `band`, an expanding ring to jump over. */
  grow?: number;
  /** Thickness of the ring in metres. Without it the whole disc hurts. */
  band?: number;
  /** Warning before it starts to hurt, seconds. */
  delay?: number;
  /** Seconds it stays active after the warning. */
  duration: number;
  /** Seconds between hits on the same target. Without it, each target is hit once. */
  interval?: number;
  /** Hurts nobody and hides: nobody sees through it, though bullets pass. */
  smoke?: boolean;
  /** A trap: waits, for up to 40 s, until an enemy is this near. Only then the delay starts. */
  trigger?: number;
  /** Metres above the ground that it reaches (default 2). */
  height?: number;
  hit: HitSpec;
  look: string;
}

/**
 * Kinds of step. Games add theirs by extending this interface and calling `registerStep`:
 *
 *   declare module 'guigo-voxel-combat' { interface StepTypes { quake: { power: number } } }
 *   registerStep('quake', { start: ({ step, world, attacker }) => { ... } });
 */
export interface StepTypes {
  /** Hits every enemy inside the shape, once each, while it lasts. */
  strike: { shape: Shape; hit: HitSpec };
  /** Moves ahead (negative `distance` retreats). `toTarget`: runs up to the target, at most `distance`. */
  lunge: { distance: number; toTarget?: boolean };
  /** Jumps `height` metres and lands `distance` ahead, or on the target. `duration` is the time in the air. */
  leap: { height: number; distance: number; toTarget?: boolean };
  /** `spread` in degrees between shots; `sky`: they fall around the target from above, within `scatter` metres. */
  projectile: { projectile: ProjectileDefinition; count?: number; spread?: number; sky?: boolean; scatter?: number };
  /** `at` the feet, ahead, or where the target is. */
  zone: { zone: ZoneDefinition; place?: 'self' | 'target'; forward?: number };
  effect: { effect: string; on: 'self' | 'target' | 'allies'; seconds?: number; range?: number };
  /** Calls reinforcements through `world.summoner`. */
  summon: { enemy: string; count: number; limit?: number };
  /** Drags the target towards the attacker. */
  pull: { range: number; speed: number };
  heal: { amount: number };
}
/** `time` in seconds from the moment of contact: negative happens during the windup. */
export type AttackStep = { [K in keyof StepTypes]: { do: K; time: number; duration?: number } & StepTypes[K] }[keyof StepTypes];

export interface ChargeDefinition {
  /** Seconds to fill the bar. */
  seconds: number;
  /**
   * With it, letting go early shoots anyway, weaker: parts of the damage and of the projectile speed with the bar empty.
   * Without it, only a full bar gives this attack, and letting go early gives a light one.
   */
  draw?: { damage: number; speed: number };
  /** Extra targets a projectile goes through with the bar full. */
  pierce?: number;
}
/** An attack is a list of steps over a timeline. Damage and sizes are relative to who uses it, so anyone can use it. */
export interface AttackDefinition extends Definition {
  name: string;
  motion: Motion;
  /** Seconds before contact, dangerous, and exposed after it. */
  windup: number; active: number; recovery: number;
  steps: readonly AttackStep[];
  stamina: number;
  /** Mana of those who fight with magic. Without enough, the weapon uses `moves.empty`. */
  mana?: number;
  /** Held at the top of the windup until the bar fills. Enemies let go by themselves when it is full. */
  charge?: ChargeDefinition;
  /** Degrees per second it can turn: during the windup, and after it. */
  tracking?: number; trackingActive?: number;
  /** Reactions up to this level do not interrupt it. */
  armor?: number;
  /** Warning shown by enemies: 'parry' can be parried, 'dodge' can only be avoided. */
  telegraph?: 'parry' | 'dodge';
  /** hover: floats while it lasts. plunge: falls fast and the contact is the landing. */
  air?: 'hover' | 'plunge';
  /** Radius within which others hear it. */
  noise?: number;
  /** Brains know: support, back (from behind), brace (against who comes at a gallop) and saddle (only on horseback). */
  tags?: readonly string[];
  /** A shot that does not come out of the magazine: abilities with a pose of shooting. */
  free?: boolean;
  /** Goes over what is in the way, or needs no line to the target: brains do not look for a clear one. */
  arc?: boolean;
  /** Hints for brains. Distances in metres, already final (not scaled by reach). */
  ai?: { min: number; max: number; cooldown: number; weight?: number; /** Only below this part of the health. */ below?: number };
}
export const attacks = new Registry<AttackDefinition>('attack');

export interface StepContext<K extends keyof StepTypes = keyof StepTypes> {
  world: CombatWorld; attacker: Combatant; attack: AttackDefinition;
  step: { do: K; time: number; duration?: number } & StepTypes[K];
  /** Lives as long as the step. */
  memory: { hit: Set<number>; [key: string]: unknown };
}
export interface StepHandler<K extends keyof StepTypes> {
  start?(c: StepContext<K>): void;
  /** `dt` is already scaled by the attack speed. */
  update?(c: StepContext<K>, dt: number): void;
  end?(c: StepContext<K>): void;
}
const handlers = new Map<string, StepHandler<never>>();
export function registerStep<K extends keyof StepTypes>(kind: K, handler: StepHandler<K>): void { handlers.set(kind, handler as StepHandler<never>); }
export function stepHandler(kind: string): StepHandler<keyof StepTypes> {
  const h = handlers.get(kind);
  if (!h) throw new Error(`Unknown attack step "${kind}". Known: ${[...handlers.keys()].join(', ')}`);
  return h as unknown as StepHandler<keyof StepTypes>;
}
