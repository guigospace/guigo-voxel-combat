/** The place of the fight: the round court of a ruined temple in an autumn wood. For gunfights, somebody barricaded it. */
import { generateWorld, WorldEditor, type WorldDocument } from 'guigo-voxel-world-creator';

export const COURT = 17;
/** Things to hide behind: x, z and rotation. Low ones to shoot over, tall ones to shoot past. */
const LOW: readonly (readonly [x: number, z: number, turn: number, length: number])[] = [
  [0, -5.6, 0, 3], [-6, -3.4, 22, 3], [6.2, -2.6, -24, 3], [-2.8, 1.6, -8, 3], [3.8, 3.4, 14, 3], [-7.6, 5.2, 48, 3], [0.2, 8.4, 0, 4], [8.8, 7, -46, 3], [-7.4, -10, -40, 3], [7.6, -10, 40, 3], [12.4, -4.4, 82, 3], [-12.6, -3.8, 96, 3],
], TALL: readonly (readonly [x: number, z: number, turn: number, length: number])[] = [[-10.6, 0.8, 90, 3.5], [10.4, 1.8, 90, 3.5], [-3.4, 12, 8, 3.5], [4.4, 11.6, -10, 3.5], [0, -14.4, 0, 3]];
export function createPlace(barricaded = false, seed = 11): WorldDocument {
  const circle = (radius: number): { shape: 'circle'; x: number; z: number; radius: number } => ({ shape: 'circle', x: 0, z: 0, radius });
  const doc = generateWorld({
    name: 'Ruínas', seed, size: 128, settlements: [], pois: [], rivers: 0, caves: 0, roads: false, nature: { density: 1, meadows: 0 }, weather: { kind: 'sunny', hour: 16.6 },
    terrain: { preset: 'hills', voxelSize: 0.25, edits: [
      { type: 'flatten', area: circle(COURT + 6), height: 5, falloff: 12 },
      { type: 'paint', area: circle(COURT - 1), texture: 'overgrown_paving' },
    ] },
  });
  const e = new WorldEditor(doc);
  // nothing of the wood inside the court
  const add = (asset: string, angle: number, r: number, params: Record<string, string | number | boolean> = {}, turn = 180): void => {
    const a = (angle * Math.PI) / 180;
    e.add({ asset, params: params as never, position: [Math.sin(a) * r, 0, Math.cos(a) * r], rotation: angle + turn });
  };
  for (let i = 0; i < 12; i++) if (i % 4 !== 0) add('broken-column', i * 30, COURT - 3.2, { seed: i % 5 });
  for (const a of [28, 62, 118, 152, 208, 242, 298, 332]) add('ruined-wall', a, COURT + 0.6, { seed: a % 7 });
  for (const a of [45, 135, 225, 315]) add('lamp-post', a, COURT - 6, { style: 'brazier' });
  add('statue', 0, COURT - 0.5, { preset: 'ruined' });
  if (barricaded) {
    for (const [i, [x, z, rotation, length]] of LOW.entries()) e.add({ asset: 'barricade', params: { length, style: i % 3 === 1 ? 'junk' : 'sandbags', seed: i }, position: [x, 0, z], rotation });
    for (const [i, [x, z, rotation, length]] of TALL.entries()) e.add({ asset: 'ruined-wall', params: { length, height: 2.6, seed: i + 2 }, position: [x, 0, z], rotation });
    for (const [x, z] of [[-4.6, 6.6], [2.6, -1.6], [6.6, -6.2]] as const) e.add({ asset: 'crate', params: { size: 1.2, seed: 1 }, position: [x, 0, z], rotation: x * 17 });
  } else for (const [a, r] of [[80, 9.5], [260, 9.5]] as const) { add('rock', a, r, { seed: a }); add('crate', a + 9, r + 0.6); }
  return e.doc;
}

export const ROAM = 150;
/** A whole country to wander through, with nobody in it: hills, woods, ruins and a road. No water, since nobody swims. */
export function createCountry(seed = 5): WorldDocument {
  return generateWorld({
    name: 'Mapa aberto', seed, size: ROAM * 2 + 20, settlements: [],
    pois: [{ id: 'ruins', x: 4, z: 68 }, { id: 'ruins', x: -88, z: -52, params: { seed: 8 } }, { id: 'ruins', x: 92, z: -30, params: { seed: 3 } }], rivers: 0, caves: 0, roads: { toEdge: 2 }, nature: { density: 0.4, meadows: 0.5, avoid: [{ x: 0, z: 0, radius: 16 }] }, weather: { kind: 'sunny', hour: 10 },
    terrain: { preset: 'hills', voxelSize: 0.25, params: { relief: 0.8, scale: 1.7, waterLevel: -30, forest: 0.35 }, edits: [{ type: 'flatten', area: { shape: 'circle', x: 0, z: 0, radius: 12 }, height: 5, falloff: 24 }] },
  });
}

export const FIELD = 46;
/** A meadow to gallop in, with fences and logs low enough for a horse to jump. */
export function createField(seed = 23): WorldDocument {
  const circle = (radius: number): { shape: 'circle'; x: number; z: number; radius: number } => ({ shape: 'circle', x: 0, z: 0, radius });
  const doc = generateWorld({
    name: 'Campo aberto', seed, size: 160, settlements: [], pois: [], rivers: 0, caves: 0, roads: false, nature: { density: 0.8, meadows: 0, avoid: [{ x: 0, z: 0, radius: FIELD - 3 }] }, weather: { kind: 'sunny', hour: 10.5 },
    terrain: { preset: 'hills', voxelSize: 0.25, edits: [{ type: 'flatten', area: circle(FIELD + 4), height: 5, falloff: 14 }] },
  });
  const e = new WorldEditor(doc);
  const add = (asset: string, x: number, z: number, rotation: number, params: Record<string, string | number | boolean> = {}): void => { e.add({ asset, params: params as never, position: [x, 0, z], rotation }); };
  for (const [x, z, r, length] of [[0, 9, 0, 9], [-17, 2, 70, 8], [18, -4, 100, 8], [-9, 27, 20, 9], [14, 24, -25, 9], [2, -24, 5, 10], [-26, -18, 40, 8], [29, 12, 80, 8]] as const) add('fence', x, z, r, { length, style: 'wood', height: 0.9 });
  for (const [x, z, r] of [[-7, -9, 30], [10, 12, -50], [24, -22, 15], [-28, 14, 75], [3, 35, 100]] as const) add('fallen-log', x, z, r, { length: 3.5, diameter: 0.7 });
  for (const [x, z, seed] of [[-13, 15, 1], [21, 6, 2], [-20, -28, 3], [12, -14, 4], [-34, 0, 5], [33, 29, 6]] as const) add('rock', x, z, seed * 50, { seed });
  for (const [x, z, r] of [[-3, 19, 25], [16, 33, -40], [-23, 24, 110]] as const) add('cart', x, z, r, { load: 'hay' });
  for (let i = 0; i < 90; i++) { const a = i * 2.4, r = 5 + Math.sqrt(i / 90) * (FIELD - 7); add(i % 5 ? 'grass-tuft' : 'flowers', Math.sin(a) * r, Math.cos(a) * r, i * 40, { seed: i % 4 }); }
  return e.doc;
}
