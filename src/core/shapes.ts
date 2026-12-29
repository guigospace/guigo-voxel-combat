import { angleDelta, type Vec3 } from './types.js';

/** Vertical limits in metres from the feet of who strikes. Low waves can be jumped over; high swings pass over who crouches. */
interface Heights { low?: number; high?: number }
export type Shape =
  /** Sweep in front: swords, claws, tails (`turn` rotates it, in degrees; 180 is behind). */
  | { kind: 'arc'; range: number; angle: number; turn?: number } & Heights
  /** Straight ahead: thrusts, bites, charges. */
  | { kind: 'line'; length: number; width: number } & Heights
  /** Around a point `forward` metres ahead: slams, spins. */
  | { kind: 'circle'; radius: number; forward?: number; inner?: number } & Heights;

export interface Volume extends Vec3 { radius: number; height: number }

/** `scale` is the reach of who strikes; the radius of the target always counts. */
export function shapeHits(shape: Shape, origin: Vec3, yaw: number, scale: number, target: Volume): boolean {
  const low = origin.y + (shape.low ?? -0.6), high = origin.y + (shape.high ?? 2.2) * Math.max(1, scale);
  if (target.y > high || target.y + target.height < low) return false;
  const dx = target.x - origin.x, dz = target.z - origin.z, sin = Math.sin(yaw), cos = Math.cos(yaw), ahead = dx * sin + dz * cos, side = dx * cos - dz * sin;
  if (shape.kind === 'line') return ahead > -target.radius && ahead - target.radius <= shape.length * scale && Math.abs(side) <= (shape.width * scale) / 2 + target.radius;
  if (shape.kind === 'circle') {
    const d = Math.hypot(ahead - (shape.forward ?? 0) * scale, side);
    return d - target.radius <= shape.radius * scale && d + target.radius >= (shape.inner ?? 0) * scale;
  }
  const d = Math.hypot(dx, dz);
  if (d - target.radius > shape.range * scale) return false;
  if (d <= target.radius) return true;
  const off = Math.abs(angleDelta(yaw + ((shape.turn ?? 0) * Math.PI) / 180, Math.atan2(dx, dz)));
  return off <= (shape.angle * Math.PI) / 360 + Math.asin(Math.min(1, target.radius / d));
}
