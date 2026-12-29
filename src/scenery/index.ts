/**
 * Connects the fight to a scenery made with guigo-voxel-world-creator (or anything with the same queries). Nothing is
 * imported from that package, so games with another scenery do not need it.
 *
 *   const scene = resolveScene(doc), terrain = createTerrain(scene.terrain!.spec), solids = createCollisionWorld(scene.models);
 *   const world = new CombatWorld({ arena: createSceneryArena({ terrain, solids }) });
 */
import { clamp, type Arena, type Vec3 } from '../core/index.js';

export interface SceneryTerrain { readonly spec: { readonly size: readonly [number, number] }; floorBelow(x: number, y: number, z: number): number; height(x: number, z: number): number }
export interface ScenerySolids {
  support(x: number, z: number, radius: number, limit: number): number;
  pushOut(x: number, z: number, radius: number, feet: number, head: number): [x: number, z: number];
  contains(x: number, y: number, z: number): boolean;
}
export interface SceneryOptions {
  terrain?: SceneryTerrain | null; solids?: ScenerySolids | null;
  /** Keeps the fight inside a circle. */
  bounds?: { x: number; z: number; radius: number };
  /** Metres between samples of a line of sight (default 0.2). */
  precision?: number;
}
/** Free distance kept from the border of the map. */
const EDGE = 1.5;

export function createSceneryArena({ terrain, solids, bounds, precision = 0.2 }: SceneryOptions): Arena {
  const inside = (x: number, z: number, radius: number): [number, number] => {
    if (bounds) { const dx = x - bounds.x, dz = z - bounds.z, d = Math.hypot(dx, dz), max = bounds.radius - radius; if (d > max) { x = bounds.x + (dx / d) * max; z = bounds.z + (dz / d) * max; } }
    if (terrain) { const [w, h] = terrain.spec.size; x = clamp(x, EDGE - w / 2, w / 2 - EDGE); z = clamp(z, EDGE - h / 2, h / 2 - EDGE); }
    return [x, z];
  };
  return {
    floor: (x, z, limit) => Math.max(terrain?.floorBelow(x, limit, z) ?? 0, solids?.support(x, z, 0.16, limit) ?? -Infinity),
    pushOut(x, z, radius, feet, head) {
      [x, z] = inside(x, z, radius);
      if (solids) [x, z] = solids.pushOut(x, z, radius, feet, head);
      return inside(x, z, radius);
    },
    clear(from: Vec3, to: Vec3): boolean {
      const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / precision));
      for (let i = 1; i <= n; i++) {
        const t = i / n, x = from.x + dx * t, y = from.y + dy * t, z = from.z + dz * t;
        if (terrain && y < terrain.height(x, z) - 0.05 || solids?.contains(x, y, z)) return false;
      }
      return true;
    },
  };
}
