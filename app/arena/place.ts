/** The place of the fight: the round court of a ruined temple in an autumn wood. */
import { generateWorld, WorldEditor, type WorldDocument } from 'guigo-voxel-world-creator';

export const COURT = 17;
export function createPlace(seed = 11): WorldDocument {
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
  add('statue', 180, COURT - 0.5, { seed: 2 }); add('statue', 0, COURT - 0.5, { preset: 'ruined' });
  for (const [a, r] of [[80, 9.5], [260, 9.5]] as const) { add('rock', a, r, { seed: a }); add('crate', a + 9, r + 0.6); }
  return e.doc;
}
