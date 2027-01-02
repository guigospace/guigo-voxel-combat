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
  /** Presses the body against the nearest wall, or leaves it. */
  | { type: 'cover' }
  /** The special move of `combatant.ability`. */
  | { type: 'ability' }
  /** Lifts the fallen companion beside. */
  | { type: 'revive' }
  /** Climbs on the mount beside, gets off, or whistles for one's own. */
  | { type: 'mount' }
  /** First aid: drags the fallen one beside (again: lets go), or bandages itself or who is beside. */
  | { type: 'aid' }
  /** Lets go of the grenade that `intent.throw` was aiming. */
  | { type: 'throw' }
  /** Next set of `combatant.loadout`, or a certain one. */
  | { type: 'swap'; slot?: number };

/** What a player or a brain wants right now. Commands (one-time presses) go through `combatant.press`. */
export interface Intent {
  /** Wanted direction on the ground, in world axes, length 0 to 1. */
  x: number; z: number;
  sprint: boolean; crouch: boolean;
  /** Lies down. */
  prone: boolean;
  /** The body always faces where it aims, whatever way it walks: first person. */
  face: boolean;
  /** Raises the guard; with a ranged weapon, aims. */
  guard: boolean;
  /** Holds the attack started with the `charge` command. */
  charge: boolean;
  /** Finger on the trigger of a firearm. */
  trigger: boolean;
  /** Holds a grenade and aims it. It leaves with the `throw` command; without it, it is put away. */
  throw: boolean;
  /** With `throw`: smoke instead of a grenade. */
  smoke: boolean;
  /** Where a brain wants to throw; players use the crosshair or the lock. */
  throwAt: Vec3 | null;
  /** Where the camera (or the eyes) point: free aim and target choice. */
  aimYaw: number; aimPitch: number;
  /** On a mount that flies: 1 goes up, -1 goes down, 0 stays at that height. */
  rise: number;
}
export const idleIntent = (): Intent => ({ x: 0, z: 0, sprint: false, crouch: false, prone: false, face: false, guard: false, charge: false, trigger: false, throw: false, smoke: false, throwAt: null, aimYaw: 0, aimPitch: 0, rise: 0 });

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
/** A solid block standing on the ground: centre, width along X, depth along Z and height. */
export interface Box { x: number; z: number; w: number; d: number; h: number }
/** Flat ground with blocks: enough for tests, simulations and prototypes of fights with cover. */
export function boxArena(boxes: readonly Box[], half = 25): Arena {
  return {
    floor: () => 0,
    pushOut(x, z, r, feet = 0) {
      for (const b of boxes) {
        // over it
        if (feet >= b.h) continue;
        const left = b.x - b.w / 2, right = b.x + b.w / 2, back = b.z - b.d / 2, front = b.z + b.d / 2, nx = clamp(x, left, right), nz = clamp(z, back, front), d = Math.hypot(x - nx, z - nz); if (d >= r) continue;
        if (d > 1e-6) { x = nx + ((x - nx) / d) * r; z = nz + ((z - nz) / d) * r; continue; }
        // inside: out by the nearest face
        const out = [x - left, right - x, z - back, front - z], m = Math.min(...out);
        if (m === out[0]) x = left - r; else if (m === out[1]) x = right + r; else if (m === out[2]) z = back - r; else z = front + r;
      }
      return [clamp(x, r - half, half - r), clamp(z, r - half, half - r)];
    },
    clear(a, b) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      return !boxes.some((o) => {
        // slabs: the part of the segment inside the block on each axis
        let from = 0, to = 1;
        for (const [p, d, low, high] of [[a.x, dx, o.x - o.w / 2, o.x + o.w / 2], [a.z, dz, o.z - o.d / 2, o.z + o.d / 2], [a.y, dy, 0, o.h]] as const) {
          if (Math.abs(d) < 1e-9) { if (p <= low || p >= high) return false; continue; }
          const u = (low - p) / d, v = (high - p) / d; from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v)); if (from >= to) return false;
        }
        return true;
      });
    },
  };
}
