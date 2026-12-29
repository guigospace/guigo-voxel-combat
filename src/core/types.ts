/** Metres; X right, Y up, Z forward. Yaw in radians: 0 looks at +Z, PI/2 looks at +X (same as the other packages). */
export interface Vec3 { x: number; y: number; z: number }

/** The scenery, as the rules see it. `flatArena` is enough for tests; games plug in their own world. */
export interface Arena {
  /** Highest walkable surface at (x, z) that is not above `limit`. */
  floor(x: number, z: number, limit: number): number;
  /** Moves an upright cylinder out of walls. */
  pushOut(x: number, z: number, radius: number, feet: number, head: number): [x: number, z: number];
  /** True when nothing solid is between two points: sight, projectiles and camera. */
  clear(from: Vec3, to: Vec3): boolean;
}

export type Command =
  /** `heavy` fills its bar and strikes by itself; `charge` waits until `intent.charge` is let go: the light attack of a bow, or the heavy one with `heavy`. */
  | { type: 'light' | 'heavy' | 'dodge' | 'jump' }
  | { type: 'charge'; heavy?: boolean }
  /** Without direction: lock or release. With it: next target to the left (-1) or right (1). */
  | { type: 'lock'; direction?: -1 | 1 }
  /** Slot in `combatant.spells`. `self`: cast on yourself instead of on the target. */
  | { type: 'cast'; slot: number; self: boolean }
  /** Any attack by id. What enemies use. */
  | { type: 'attack'; attack: string }
  /** Firearms: fills the magazine; mounts the next sight that fits. */
  | { type: 'reload' | 'sight' }
  /** Next set of `combatant.loadout`, or a certain one. */
  | { type: 'swap'; slot?: number };

/** What a player or a brain wants right now. Commands (one-time presses) go through `combatant.press`. */
export interface Intent {
  /** Wanted direction on the ground, in world axes, length 0 to 1. */
  x: number; z: number;
  sprint: boolean; crouch: boolean;
  /** Lies down. */
  prone: boolean;
  /** Raises the guard; with a ranged weapon, aims. */
  guard: boolean;
  /** Holds the attack started with the `charge` command. */
  charge: boolean;
  /** Finger on the trigger of a firearm. */
  trigger: boolean;
  /** Where the camera (or the eyes) point: free aim and target choice. */
  aimYaw: number; aimPitch: number;
}
export const idleIntent = (): Intent => ({ x: 0, z: 0, sprint: false, crouch: false, prone: false, guard: false, charge: false, trigger: false, aimYaw: 0, aimPitch: 0 });

/** Reaction strength of a hit; higher ones interrupt more. */
export type Stun = 'none' | 'flinch' | 'stagger' | 'knockdown' | 'launch';
export const STUN_LEVEL: Record<Stun, number> = { none: 0, flinch: 1, stagger: 2, knockdown: 3, launch: 3 };

export const forward = (yaw: number): [x: number, z: number] => [Math.sin(yaw), Math.cos(yaw)];
export const angleDelta = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
export const flatDistance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
export const yawTo = (from: Vec3, to: Vec3): number => Math.atan2(to.x - from.x, to.z - from.z);

/** Flat square ground with invisible walls. */
export function flatArena(half = 50): Arena {
  return {
    floor: () => 0,
    pushOut: (x, z, r) => [clamp(x, r - half, half - r), clamp(z, r - half, half - r)],
    clear: () => true,
  };
}
