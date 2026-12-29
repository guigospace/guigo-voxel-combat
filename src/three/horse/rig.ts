/**
 * The horse: a body of its own, carved in voxels of the same size as those of the people who ride it.
 * `createCreature('horse', { fur: '8A4B2A', build: 'light' })`, or as the body of a mount. It has no clips: `HorseBody`
 * (`../actor/horse.ts`) moves the bones, foot by foot.
 */
import { registerCreatureType } from 'guigo-voxel-creature-creator';
import { darken, hash, mix } from 'guigo-voxel-engine';

type Colour = number[] | string;
interface Pen { box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, colour: Colour | ((x: number, y: number, z: number) => Colour | null)): unknown }
interface Context { m: Record<string, number>; cfg: Record<string, string | number | boolean>; colors: Record<string, number[]>; i: number; last: boolean }

/** Measures shared with the animation, in voxels. The middle of the barrel is the origin of the body. */
export const HORSE = {
  body: 36.5,
  /** Joint of each kind of leg, seen from the body, and the length of its two segments. */
  fore: { x: 5, y: 1, z: 15, upper: 18.4, lower: 13.8 }, hind: { x: 5.5, y: -1, z: -15, upper: 16.5, lower: 15.2 },
  /** From the ground to the fetlock, standing. */
  fetlock: 5.5,
  /** Where one sits: height above the origin of the body, and how far forward. */
  seat: { y: 11.5, z: -1 }, neck: { y: 5, z: 21, tilt: 50, step: 7 }, headDown: 40, bit: { x: 3.2, y: -2.5, z: 12 },
};
const WIDTH: Record<string, number> = { light: 0.92, sturdy: 1, heavy: 1.08 };
/** Rounded solids that together make the barrel, chest and croup: centre, then radii. */
const BLOBS: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 0, -1, 8.6, 10, 20], [0, 0.4, 14, 8.4, 10.4, 11], [0, 1.6, -15, 9, 9.8, 12], [0, 7, 12, 3.6, 5, 10], [0, -2.5, 22, 6.4, 7, 5.5],
  [5.4, -3, -17, 4.2, 9.5, 8], [-5.4, -3, -17, 4.2, 9.5, 8], [5, -2.5, 15, 4, 9, 6.6], [-5, -2.5, 15, 4, 9, 6.6],
];
const soft = (a: number): number => Math.abs(a) ** 2.7;
const inBody = (x: number, y: number, z: number, wide: number): boolean => BLOBS.some(([cx, cy, cz, rx, ry, rz]) => soft((x + 0.5 - cx * wide) / (rx * wide)) + soft((y + 0.5 - cy) / ry) + soft((z + 0.5 - cz) / rz) < 1);
/** Value along a list of [place, value]. */
function along(points: readonly (readonly [number, number])[], at: number): number {
  for (let i = 1; i < points.length; i++) { const [a, u] = points[i - 1]!, [b, w] = points[i]!; if (at <= b) return u + (w - u) * Math.max(0, (at - a) / (b - a)); }
  return points[points.length - 1]![1];
}
const inside = (x: number, y: number, rx: number, ry: number): boolean => soft((x + 0.5) / rx) + soft((y + 0.5) / ry) < 1;

/** Colour of the coat at a voxel; `salt` changes the pattern from part to part. */
function coat({ cfg, colors }: Context, salt: number): (x: number, y: number, z: number) => number[] {
  const light = colors['light']!, fur = colors['fur']!, mark = colors['mark']!;
  return (x, y, z) => {
    if (cfg['coat'] === 'pinto' && hash(Math.floor((x + 40) / 7), Math.floor((y + 40) / 6), Math.floor((z + 40) / 7), salt) < 0.42) return mark;
    if (cfg['coat'] === 'dapple' && hash(x >> 1, y >> 1, z >> 1, salt) < 0.16) return light;
    return fur;
  };
}

function drawBody(v: Pen, c: Context): void {
  const { cfg, colors, m } = c, fur = coat(c, 1), wide = m['wide']!, tack = cfg['tack'] === true, bard = cfg['barding'] === true, solid = (x: number, y: number, z: number): boolean => inBody(x, y, z, wide);
  const belly = colors['belly']!, cloth = colors['cloth']!, trim = colors['trim']!, leather = colors['leather']!, steel = colors['steel']!;
  v.box(-14, -14, -30, 14, 14, 30, (x, y, z) => {
    if (solid(x, y, z)) return y < -7 || (y < -5 && hash(x, y, z, 3) < 0.5) ? belly : fur(x, y, z);
    if (!tack) return null;
    // what it wears is one voxel over the skin
    if (!(solid(x - 1, y, z) || solid(x + 1, y, z) || solid(x, y - 1, z) || solid(x, y + 1, z))) return null;
    const low = bard ? -7 : -1, back = bard ? -23 : -10, front = 8;
    if (z >= back && z < front && y >= low) return y < low + 2 || z === back || z === front - 1 ? trim : cloth;
    if (z >= 3 && z < 5 && y < low) return leather;
    if (bard && z >= 13 && y < 4 && y > -8) return (x + y + z) % 5 === 0 ? trim : steel;
    if (z >= front && y === 0 && Math.abs(x) > 3) return leather;
    return z >= 20 && (y === 0 || y === 1) ? leather : null;
  });
  if (!tack) return;
  // seat, pommel and cantle, on the blanket
  v.box(-5, 10, -8, 5, 12, 6, (x, y, z) => (y === 11 && (x < -4 || x > 3) ? null : z < -7 || z > 4 ? colors['dark']! : leather));
  v.box(-4, 12, -9, 4, 15, -7, (x, y) => (y === 14 && (x < -3 || x > 2) ? null : y === 14 ? colors['dark']! : leather));
  v.box(-2, 12, 4, 2, 14, 6, leather); v.box(-1, 14, 5, 1, 16, 6, colors['dark']!);
}

function drawNeck(v: Pen, c: Context): void {
  const { i, colors, cfg, last } = c, fur = coat(c, 5 + i), step = HORSE.neck.step, from = i * step, wide = c.m['wide']!, mane = colors['mane']!, shade = colors['maneShade']!;
  const half = (s: number): [number, number] => [along([[-5, 6.6], [6, 5], [16, 3.9], [24, 3.8]], s) * (0.5 + 0.5 * wide), along([[-5, 11], [6, 8.2], [16, 6.2], [24, 5.6]], s)];
  v.box(-9, -12, i ? -2 : -6, 9, 14, last ? step + 2 : step + 1, (x, y, z) => {
    const [rx, ry] = half(from + z);
    if (inside(x, y, rx, ry)) return fur(x, y, z);
    if (cfg['mane'] === 'none') return null;
    // stands along the crest and falls to the right side
    const top = Math.floor(ry - 0.5), h = hash(x, 7, from + z, 11), tone = hash(x, y >> 1, from + z, 13) < 0.35 ? shade : mane;
    if (x >= -2 && x < 1 && y >= top - 1 && y <= top + 1 + (h < 0.6 ? 1 : 0)) return tone;
    if (cfg['mane'] === 'cropped') return null;
    const depth = Math.min(ry * 1.1, 7 + 3 * hash(3, 5, (from + z) >> 1, 17)); let edge = 0; for (let k = 1; k < 9; k++) if (inside(-k, y, rx, ry)) edge = k;
    return x < 0 && y <= top && y > top - depth && x >= -edge - 2 && x < -edge + (edge ? 0 : 1) ? (x === -edge - 2 && h < 0.5 ? null : tone) : null;
  });
}

const HEAD_TOP = [[-6, 3.6], [-3, 5.4], [2, 5.4], [8, 3.4], [14, 2.2], [17, 1.6]] as const, HEAD_LOW = [[-6, -3], [-2, -6], [4, -6], [9, -3.4], [15, -3.4], [17, -2.6]] as const, HEAD_WIDE = [[-6, 3], [-2, 4.6], [4, 4.6], [9, 3.4], [13, 3.2], [15, 3.7], [17, 3]] as const;
function drawHead(v: Pen, c: Context): void {
  const { colors, cfg } = c, fur = coat(c, 9), tack = cfg['tack'] === true, bard = cfg['barding'] === true, leather = colors['leather']!, eye = colors['eyes']!, dark = colors['dark']!;
  const solid = (x: number, y: number, z: number): boolean => { if (z < -6 || z > 17) return false; const top = along(HEAD_TOP, z), low = along(HEAD_LOW, z), mid = (top + low) / 2; return soft((x + 0.5) / along(HEAD_WIDE, z)) + soft((y + 0.5 - mid) / ((top - low) / 2)) < 1; };
  v.box(-6, -8, -7, 6, 8, 19, (x, y, z) => {
    const skin = !solid(x - 1, y, z) || !solid(x + 1, y, z), side = x + 0.5 > 0 ? x : -1 - x, top = !solid(x, y + 1, z);
    if (!solid(x, y, z)) return bard && z > 1 && z < 14 && side < 3 && solid(x, y - 1, z) ? ((z + side) % 6 === 0 ? colors['trim']! : colors['steel']!) : null;
    if (skin && side > 1 && z >= 2 && z <= 6) {   // eyes: a dark lid, the colour, and a glint
      if (y === 3) return dark;
      if (y >= -1 && y < 3 && z >= 3) return y === 2 && z >= 5 ? colors['glint']! : y === -1 || z === 3 ? dark : eye;
    }
    if (tack && (z === 10 || (z === -1 && y > -5) || (skin && z > -1 && z < 10 && y === -2))) return leather;
    if (z >= 15 && y === 0 && side === 2) return dark;
    if (z >= 13) return colors['muzzle']!;
    if (cfg['blaze'] === true && top && side < (z < 4 ? 2 : 1)) return colors['mark']!;
    return fur(x, y, z);
  });
  if (cfg['mane'] !== 'none') v.box(-2, 3, -3, 2, 8, 7, (x, y, z) => (solid(x, y, z) || !(solid(x, y - 1, z) || solid(x, y - 2, z)) || (z > 3 && hash(x, 1, z, 19) < 0.4) ? null : hash(x, y, z, 23) < 0.35 ? colors['maneShade']! : colors['mane']!));
}
const drawJaw = (v: Pen, { colors }: Context): void => { v.box(-2, -1, 0, 2, 1, 10, (x, y, z) => (y === 0 && z > 3 ? colors['tongue']! : z > 6 ? colors['muzzle']! : colors['fur']!)); };
const drawEar = (v: Pen, { colors }: Context): void => { v.box(-2, -1, -1, 2, 6, 1, (x, y, z) => { const w = y < 1 ? 1 : y < 3 ? 2 : y < 5 ? 1 : 0.5; return Math.abs(x + 0.5) > w || (y === 5 && x !== 0) ? null : z === 0 && Math.abs(x + 0.5) < 1 && y > 0 && y < 4 ? colors['ear']! : colors['fur']!; }); };
function drawTail(v: Pen, { i, colors }: Context): void {
  const r = [1.6, 2.4, 3, 3, 2.2][i]!, next = [2.4, 3, 3, 2.2, 0.8][i]!;
  v.box(-4, -4, -7, 4, 4, 1, (x, y, z) => { const w = r + ((next - r) * Math.max(0, -z)) / 7; return soft((x + 0.5) / w) + soft((y + 0.5) / (w * 0.85)) < 1 && !(i === 4 && z < -3 && hash(x, y, 0, 29) < 0.5) ? (hash(x, y, z >> 1, 31 + i) < 0.35 ? colors['maneShade']! : colors['mane']!) : null; });
}
/** A round segment that hangs from its joint: `radius` across and front to back, by the distance from the joint. */
const limb = (v: Pen, length: number, across: readonly (readonly [number, number])[], deep: readonly (readonly [number, number])[], colour: (x: number, y: number, z: number) => Colour, shift: readonly (readonly [number, number])[] = [[0, 0]]): void => {
  v.box(-8, -Math.ceil(length), -9, 8, 5, 9, (x, y, z) => (soft((x + 0.5) / along(across, -y)) + soft((z + 0.5 - along(shift, -y)) / along(deep, -y)) < 1 ? colour(x, y, z) : null));
};
const sock = (c: Context, salt: number, from: number): ((x: number, y: number, z: number) => Colour) => { const fur = coat(c, salt), socks = c.cfg['socks'], tone = socks === 'light' ? c.colors['mark']! : c.colors['sock']!; return (x, y, z) => (socks !== 'none' && y < -from - (hash(x, 2, z, 37) < 0.5 ? 1 : 0) ? tone : fur(x, y, z)); };

const forearm = (v: Pen, c: Context): void => limb(v, 18, [[-4, 2.6], [0, 3.6], [8, 3.4], [17, 2.6]], [[-4, 3.6], [0, 4.6], [8, 3.9], [14, 2.9], [18, 3]], sock(c, 41, 99));
const cannon = (v: Pen, c: Context): void => limb(v, 14, [[-1, 2.6], [2, 2.3], [10, 2.1], [14, 2.5]], [[-1, 2.8], [2, 2.5], [10, 2.3], [14, 2.7]], sock(c, 43, 3));
const gaskin = (v: Pen, c: Context): void => limb(v, 17, [[-4, 3.4], [0, 4.2], [7, 3.6], [16, 2.4]], [[-4, 5.4], [0, 6.2], [7, 4.8], [13, 3.2], [17, 3]], sock(c, 47, 99));
const hock = (v: Pen, c: Context): void => limb(v, 16, [[-2, 2.4], [3, 2.3], [11, 2.1], [16, 2.5]], [[-2, 3.2], [3, 2.8], [11, 2.4], [16, 2.7]], sock(c, 53, 5));
function hoof(v: Pen, c: Context): void {
  const { colors, cfg } = c, hair = sock(c, 59, -3), feather = cfg['feathers'] === true, long = colors[cfg['socks'] === 'light' ? 'mark' : 'maneShade']!;
  v.box(-5, -6, -5, 5, 2, 6, (x, y, z) => {
    if (y < -2) return soft((x + 0.5) / (3 + (-2 - y) * 0.22)) + soft((z + 0.5 - (-1 - y) * 0.45) / (3.1 + (-2 - y) * 0.22)) < 1 ? colors['hoof']! : feather && y === -3 && soft((x + 0.5) / 4.4) + soft((z + 0.5) / 4.2) < 1 ? long : null;
    if (feather && soft((x + 0.5) / 3.9) + soft((z + 0.5 + 0.4) / 4) < 1) return long;
    return soft((x + 0.5) / 2.5) + soft((z + 0.5 - (-y) * 0.4) / 2.6) < 1 ? hair(x, y, z) : null;
  });
}

const F = HORSE.fore, H = HORSE.hind;
/** Names of the legs in the order of `GAITS`: left hind, left fore, right hind, right fore. The right side is -X. */
export const HORSE_LEGS = [{ id: 'ET', side: 1, hind: true }, { id: 'EF', side: 1, hind: false }, { id: 'DT', side: -1, hind: true }, { id: 'DF', side: -1, hind: false }] as const;

registerCreatureType('horse', {
  id: 'horse', name: 'Cavalo',
  fields: {
    build: { type: 'option', label: 'Porte', default: 'sturdy', options: [['light', 'Leve'], ['sturdy', 'Forte'], ['heavy', 'Pesado']] },
    fur: { type: 'color', label: 'Pelo', default: '8E5030' }, points: { type: 'color', label: 'Patas escuras e focinho', default: '3B2A26' }, mark: { type: 'color', label: 'Marcas claras', default: 'EFE6D8' },
    coat: { type: 'option', label: 'Pelagem', default: 'plain', options: [['plain', 'Lisa'], ['pinto', 'Malhada'], ['dapple', 'Rodada']] },
    socks: { type: 'option', label: 'Meias', default: 'light', options: [['none', 'Nenhuma'], ['light', 'Claras'], ['dark', 'Escuras']] },
    blaze: { type: 'boolean', label: 'Listra na testa', default: true }, feathers: { type: 'boolean', label: 'Pelos nos cascos', default: false },
    mane: { type: 'option', label: 'Crina', default: 'long', options: [['none', 'Nenhuma'], ['cropped', 'Curta'], ['long', 'Comprida']] }, maneColor: { type: 'color', label: 'Cor da crina', default: '2E211B' },
    eyes: { type: 'color', label: 'Olhos', default: '6B3F22' },
    tack: { type: 'boolean', label: 'Sela e cabresto', default: true }, barding: { type: 'boolean', label: 'Armadura', default: false }, cloth: { type: 'color', label: 'Manta', default: '9A2F33' }, trim: { type: 'color', label: 'Borda da manta', default: 'D9B45A' }, leather: { type: 'color', label: 'Couro', default: '5A3420' },
  },
  measure: (cfg: Record<string, unknown>) => ({ wide: WIDTH[cfg['build'] as string]! }),
  colors: ({ colors }: { colors: Record<string, number[]> }) => ({
    belly: darken(colors['fur']!, 0.86), light: mix(colors['fur']!, colors['mark']!, 0.35), muzzle: mix(colors['fur']!, colors['points']!, 0.65), sock: colors['points']!, ear: mix(colors['fur']!, 'E9B8A6', 0.45), maneShade: mix(colors['maneColor']!, '000000', 0.25), mane: colors['maneColor']!,
    hoof: '2C2523', dark: '1D1618', tongue: 'C9666F', glint: 'FFFFFF', steel: '9AA3AE',
  }),
  bones: [
    { name: 'Corpo', pivot: [0, HORSE.body, 0], draw: drawBody },
    { chain: 'Pescoco', parent: 'Corpo', count: 3, pivot: [0, HORSE.neck.y, HORSE.neck.z], step: ({ i }: { i: number }) => [i % 2 ? 0.04 : -0.04, 0, HORSE.neck.step], rotation: ({ i }: { i: number }) => [i ? 0 : -HORSE.neck.tilt, 0, 0], draw: drawNeck },
    { name: 'Cabeca', parent: 'Pescoco:last', pivot: [0, 1, HORSE.neck.step + 1], rotation: [HORSE.neck.tilt + HORSE.headDown, 0, 0], draw: drawHead },
    { name: 'Mandibula', parent: 'Cabeca', pivot: [0, -3, 5], draw: drawJaw },
    ...[['D', -1], ['E', 1]].map(([id, s]) => ({ name: `Orelha${id}`, parent: 'Cabeca', pivot: [2.7 * (s as number), 4, -3], rotation: [-32, 0, -14 * (s as number)], draw: drawEar })),
    { chain: 'Cauda', parent: 'Corpo', count: 5, pivot: [0, 6, -25], step: ({ i }: { i: number }) => [i % 2 ? 0.04 : -0.04, 0, -6], rotation: ({ i }: { i: number }) => [[-28, -34, -18, -6, 4][i]!, 0, 0], draw: drawTail },
    ...HORSE_LEGS.flatMap(({ id, side, hind }) => {
      const l = hind ? H : F;
      return [
        { name: `Pata${id}`, parent: 'Corpo', pivot: [side * l.x, l.y, l.z], rotation: [hind ? 32 : 0, 0, 0], draw: hind ? gaskin : forearm },
        { name: `Canela${id}`, parent: `Pata${id}`, pivot: [0, -l.upper, 0], rotation: [hind ? -44 : 0, 0, 0], draw: hind ? hock : cannon },
        { name: `Casco${id}`, parent: `Canela${id}`, pivot: [0, -l.lower, 0], rotation: [hind ? 12 : 0, 0, 0], draw: hoof },
      ];
    }),
  ],
  sockets: [{ name: 'costas', type: 'back', bone: 'Corpo', position: [0, HORSE.seat.y, HORSE.seat.z], rotation: [90, 0, 0] }, { name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, -1, 17] }],
} as never);
