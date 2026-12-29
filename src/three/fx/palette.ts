/** Colours and symbols shared by effects and interface. Change the values here (or at run time) to restyle everything. */
export const COMBAT_COLORS = {
  playerTrail: 0xdff3ff, enemyTrail: 0xffa27a, counterTrail: 0xffd24a,
  hit: 0xffe9c4, hurt: 0xff5a48, block: 0x9fb4cc, parry: 0xffd24a, charge: 0xff9a3d, chargeFull: 0xfff0a8, parryPerfect: 0xfff6d0, guardBreak: 0xff9d3c, stealth: 0xb58cff,
  telegraphParry: 0xffcf3f, telegraphDodge: 0xff3b3b, dodge: 0x8fe8ff, dust: 0xb9a88c, heal: 0x7be08a,
  /** Whose side someone is on: line around the body, mark on the ground and labels. */
  ally: 0x3fb8ff, duo: 0xffd24a, foe: 0xff3326,
  health: 0xe2564a, stamina: 0x9fd356, mana: 0x5aa9f0, guard: 0xf0c04a,
};

export interface ThreadStyle { name: string; color: number; second: number; /** 7×7 drawing, '#' is filled. */ glyph: readonly string[] }
/** The five threads of magic, by effect tag. Each has its own shape too, not only colour. */
export const THREADS: Record<string, ThreadStyle> = {
  weight: { name: 'Peso', color: 0xb07a3c, second: 0x5e3f22, glyph: ['.......', '.#####.', '.#####.', '..###..', '..###..', '...#...', '#######'] },
  echo: { name: 'Eco', color: 0x58c4dd, second: 0x2b7f9c, glyph: ['####...', '#......', '#.####.', '#.#....', '#.#.###', '..#.#..', '....###'] },
  veil: { name: 'Véu', color: 0x8d6bd1, second: 0x3f3166, glyph: ['.#.#.#.', '#.#.#.#', '.#.#.#.', '#.....#', '.#.#.#.', '#.#.#.#', '.#.#.#.'] },
  bond: { name: 'Laço', color: 0xe0567a, second: 0x9c3a72, glyph: ['##.....', '##.....', '..#....', '...#...', '....#..', '.....##', '.....##'] },
  breath: { name: 'Fôlego', color: 0x6fbf5b, second: 0x3d8a4a, glyph: ['...#...', '..###..', '.#.#.#.', '...#...', '.#.#.#.', '..###..', '...#...'] },
};
/** Other effects, by any of their tags. `rise`: particles go up; otherwise they fall. */
export const STATUS: Record<string, { color: number; second: number; rise: boolean }> = {
  poison: { color: 0x8fd63f, second: 0x4c8a2a, rise: true }, burn: { color: 0xff8a2b, second: 0xffd24a, rise: true }, fire: { color: 0xff8a2b, second: 0xffd24a, rise: true },
  frost: { color: 0xa8e6ff, second: 0xffffff, rise: false }, ice: { color: 0xa8e6ff, second: 0xffffff, rise: false }, bleed: { color: 0xc4302b, second: 0x7a1a1a, rise: false },
  shock: { color: 0xfff27a, second: 0xffffff, rise: true }, slow: { color: 0x7d8fb0, second: 0x4a5878, rise: false }, web: { color: 0xe8e8e8, second: 0xbababa, rise: false },
  rage: { color: 0xff4a3a, second: 0xff9d3c, rise: true }, holy: { color: 0xfff0a8, second: 0xffffff, rise: true },
  heal: { color: 0x7be08a, second: 0xffffff, rise: true }, sight: { color: 0xd4d8dc, second: 0xffffff, rise: false },
  buff: { color: 0xffe08a, second: 0xffffff, rise: true }, debuff: { color: 0xb05ac8, second: 0x5c2a70, rise: false },
};
/** Small solid boxes along the flight (z forward): [x, y, z, width, height, length, colour]. */
export type LookPart = readonly [number, number, number, number, number, number, number];
export interface Look { color: number; second: number; parts: readonly LookPart[]; /** Rolls as it flies, radians per second. */ roll?: number; /** Particles per second. */ trail: number }
const blob = (color: number, second: number, size: number, trail = 40): Look => ({ color, second, trail, roll: 7, parts: [[0, 0, 0, size, size, size, color], [size * 0.45, size * 0.3, -size * 0.3, size * 0.55, size * 0.55, size * 0.55, second], [-size * 0.4, -size * 0.35, -size * 0.35, size * 0.5, size * 0.5, size * 0.5, second]] });
const shaft = (length: number, wood: number, tip: number, wing: number): Look => ({ color: tip, second: wing, trail: 22, parts: [[0, 0, 0, 0.035, 0.035, length, wood], [0, 0, length / 2 + 0.04, 0.075, 0.075, 0.1, tip], [0, 0, -length / 2 + 0.05, 0.13, 0.02, 0.12, wing], [0, 0, -length / 2 + 0.05, 0.02, 0.13, 0.12, wing]] });
/** Projectiles and zones, by `look`. Unknown names use the entry whose name they contain ('venom_big' → 'venom'), then `default`. */
export const LOOKS: Record<string, Look> = {
  default: blob(0xe8d8b0, 0xa89468, 0.2), arrow: shaft(0.7, 0x8b5a2b, 0xd0d6dc, 0xf4efe2), bolt: shaft(0.42, 0x5a3a22, 0xaab4c0, 0xc4302b), spear: shaft(1.3, 0x7a5230, 0xc8ced6, 0x7a5230), feather: shaft(0.34, 0xe8e2d0, 0x6b5540, 0x6b5540),
  bullet: { color: 0xffd98a, second: 0xb9a88c, trail: 0, parts: [[0, 0, -0.45, 0.022, 0.022, 0.9, 0xffc860], [0, 0, 0.02, 0.034, 0.034, 0.16, 0xffffff]] },
  rocket: { color: 0xd8d2c4, second: 0x8a8478, trail: 150, roll: 0, parts: [[0, 0, 0, 0.13, 0.13, 0.42, 0x5c6a4a], [0, 0, 0.27, 0.09, 0.09, 0.14, 0xc4302b], [0, 0, -0.2, 0.3, 0.03, 0.12, 0x3a4032], [0, 0, -0.2, 0.03, 0.3, 0.12, 0x3a4032], [0, 0, -0.33, 0.1, 0.1, 0.2, 0xffd24a], [0, 0, -0.46, 0.06, 0.06, 0.14, 0xff8a2b]] },
  grenade: { color: 0x6f7f4a, second: 0x3a4032, trail: 26, roll: 9, parts: [[0, 0, 0, 0.13, 0.13, 0.17, 0x55663a], [0, 0, 0, 0.145, 0.05, 0.11, 0x3a4032], [0, 0, 0.11, 0.06, 0.06, 0.07, 0xb9b09a], [0.05, 0, 0.07, 0.025, 0.03, 0.13, 0xd0d6dc]] },
  canister: { color: 0xb8c0c8, second: 0x5a6470, trail: 40, roll: 9, parts: [[0, 0, 0, 0.1, 0.1, 0.24, 0x7c8894], [0, 0, 0.02, 0.112, 0.112, 0.05, 0xf4efe2], [0, 0, 0.14, 0.05, 0.05, 0.06, 0xb9b09a]] },
  smoke: blob(0xc6ccd2, 0xaeb6be, 0.4, 0), flash: blob(0xffffff, 0xfff6d0, 0.2), mine: blob(0xff8a2b, 0xffd24a, 0.2),
  explosion: blob(0xff8a2b, 0xffd24a, 0.3, 70),
  stone: { color: 0x8d8a84, second: 0x5f5c57, trail: 8, roll: 0, parts: [[0, 0, 0, 0.17, 0.14, 0.17, 0x8d8a84], [0.03, 0.04, 0.02, 0.1, 0.1, 0.12, 0x76736d]] },
  knife: { color: 0xd0d6dc, second: 0x5a3a22, trail: 16, roll: 0, parts: [[0, 0, 0.1, 0.03, 0.08, 0.26, 0xd0d6dc], [0, 0, -0.1, 0.04, 0.05, 0.14, 0x5a3a22]] },
  rock: { ...blob(0x8d8678, 0x6a6458, 0.34, 14), roll: 4 }, bone: blob(0xece4cf, 0xc4b998, 0.18, 12), web: blob(0xeeeeee, 0xc8c8c8, 0.22, 24), ink: blob(0x2b2438, 0x584a78, 0.24), water: blob(0x5aa9f0, 0xbfe4ff, 0.24),
  venom: blob(0x8fd63f, 0x4c8a2a, 0.2), poison: blob(0x8fd63f, 0x4c8a2a, 0.2), acid: blob(0xc8e23f, 0x6f8a2a, 0.2), fire: blob(0xff8a2b, 0xffd24a, 0.26, 70), ember: blob(0xff8a2b, 0xffd24a, 0.14, 40), lava: blob(0xff5a1f, 0x5a2a1a, 0.3),
  ice: { ...shaft(0.5, 0xa8e6ff, 0xffffff, 0x7cc4e8), trail: 30 }, frost: blob(0xa8e6ff, 0xffffff, 0.22), lightning: blob(0xfff27a, 0xffffff, 0.18, 60), wind: blob(0xd8f0e4, 0x9cc8b4, 0.22), shadow: blob(0x4a3a78, 0x1c1630, 0.24), arcane: blob(0x9fd8ff, 0xffffff, 0.18, 50), orb: blob(0x9fd8ff, 0xffffff, 0.18, 50),
  shockwave: blob(0xd8b48a, 0x8a6a48, 0.2), dust: blob(0xb9a88c, 0x8a7a60, 0.2), quake: blob(0xd8b48a, 0x8a6a48, 0.2),
};
const cache = new Map<string, Look>();
export function lookOf(name: string): Look {
  const exact = LOOKS[name]; if (exact) return exact;
  let l = cache.get(name); if (!l) cache.set(name, l = LOOKS[Object.keys(LOOKS).filter((k) => name.toLowerCase().includes(k)).sort((a, b) => b.length - a.length)[0] ?? 'default']!);
  return l;
}
/** Thread of an effect, if it belongs to one. */
export function threadOf(tags: readonly string[]): string | null { for (const t of tags) if (THREADS[t]) return t; return null; }
export function statusOf(tags: readonly string[], kind: 'buff' | 'debuff'): { color: number; second: number; rise: boolean } { for (const t of tags) { const s = STATUS[t]; if (s) return s; } return STATUS[kind]!; }

/** Warnings before enemy attacks: a star invites the parry; a triangle asks to get out of the way. */
export const TELEGRAPH_GLYPHS = {
  parry: ['....#....', '....#....', '...###...', '..##.##..', '###...###', '..##.##..', '...###...', '....#....', '....#....'],
  dodge: ['....#....', '...###...', '...###...', '..##.##..', '..##.##..', '.###.###.', '.#######.', '####.####', '#########'],
} as const;
