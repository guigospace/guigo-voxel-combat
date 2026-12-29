/**
 * Combat content as plain JSON: attacks, weapons, effects and enemies that an AI, a tool or a player creates without
 * code. `loadContent` validates everything before registering anything. Works in the browser.
 */
import { BEHAVIOURS } from '../ai/behaviours.js';
import { DEFAULT_STYLE } from '../ai/brain.js';
import '../attacks/library/steps.js';
import * as molds from '../attacks/patterns.js';
import { attacks, stepHandler, type AttackDefinition } from '../core/attack.js';
import { effects, type EffectDefinition } from '../core/effect.js';
import { enemies, type EnemyDefinition } from '../core/enemy.js';
import { spells } from '../core/spell.js';
import { BASE_STATS, type Stats } from '../core/stats.js';
import { sights } from '../core/firearm.js';
import { mounts } from '../core/mount.js';
import { weapons, type WeaponDefinition } from '../core/weapon.js';
import { arr, bool, check, closest, free, id, int, num, obj, one, str, type Fields, type Rule } from './check.js';

/** An attack from a mold (`swing`, `leap`...) and its parameters. Smaller and easier to tune than the steps. */
export interface MoldedAttack { id: string; mold: MoldName; params: Record<string, unknown> }
/** An effect made only of numbers. `perTick` covers poison, regeneration and drains. */
export interface EffectData extends Pick<EffectDefinition, 'id' | 'name' | 'kind' | 'tags' | 'duration' | 'stacking' | 'maxStacks' | 'multiply' | 'add' | 'noJump' | 'noDodge' | 'noCast' | 'noMove' | 'interval'> {
  /** Every `interval` seconds (default 0.5), times the stacks. */
  perTick?: { damage?: number; heal?: number; stamina?: number; mana?: number; guard?: number };
}
export interface CombatContent {
  version: 1;
  effects?: EffectData[]; attacks?: (AttackDefinition | MoldedAttack)[]; weapons?: WeaponDefinition[]; enemies?: EnemyDefinition[];
}
export const CONTENT_KINDS = ['effects', 'attacks', 'weapons', 'enemies'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

// ---- shapes of the data ---------------------------------------------------------------------------------------------
const STUN = one('none', 'flinch', 'stagger', 'knockdown', 'launch'), HIT_KIND = one('light', 'heavy', 'aerial', 'finisher', 'ranged', 'magic');
const time = num(0, 20), size = num(0, 60);
const hitEffects = arr(obj({ 'effect!': id, seconds: num(0.05, 600), chance: num(0, 1) }), 0, 8);
const HIT: Fields = { 'damage!': num(0, 100), guard: num(0, 1000), stun: STUN, push: num(-40, 40), blockable: bool, parryable: bool, tier: num(0, 10), kind: HIT_KIND, stop: num(0, 0.5), effects: hitEffects };
const zoneFields: Fields = { 'radius!': size, grow: num(-30, 60), band: num(0, 20), delay: time, 'duration!': num(0, 120), interval: num(0.05, 60), height: num(0, 50), smoke: bool, trigger: num(0.1, 20), 'look!': str(40) };
const ZONE = obj({ ...zoneFields, 'hit!': obj(HIT) });
const projectileFields: Fields = { 'speed!': num(0.1, 200), 'radius!': num(0.01, 10), 'life!': num(0.05, 60), gravity: num(-50, 50), homing: num(0, 30), head: num(0, 100), falloff: arr(num(0, 1000), 3, 3), pierce: int(0, 100), pressure: num(0, 10), ghost: bool, 'look!': str(40), zone: ZONE };
const PROJECTILE = obj({ ...projectileFields, 'hit!': obj(HIT) });
const heights: Fields = { low: num(-20, 20), high: num(-20, 40) };
const SHAPES: Record<string, Fields> = {
  arc: { 'range!': size, 'angle!': num(1, 360), turn: num(-360, 360), ...heights },
  line: { 'length!': size, 'width!': size, ...heights },
  circle: { 'radius!': size, forward: num(-60, 60), inner: size, ...heights },
};
const STEPS: Record<string, Fields> = {
  strike: { 'shape!': free, 'hit!': obj(HIT) },
  lunge: { 'distance!': num(-40, 40), toTarget: bool },
  leap: { 'height!': num(0, 40), 'distance!': num(-40, 60), toTarget: bool },
  projectile: { 'projectile!': PROJECTILE, count: int(1, 64), spread: num(-360, 360), sky: bool, scatter: size },
  zone: { 'zone!': ZONE, place: one('self', 'target'), forward: num(-60, 60) },
  effect: { 'effect!': id, 'on!': one('self', 'target', 'allies'), seconds: num(0.05, 600), range: size },
  summon: { 'enemy!': id, 'count!': int(1, 20), limit: int(1, 50) },
  pull: { 'range!': size, 'speed!': num(0, 60) },
  heal: { 'amount!': num(0, 1e5) },
  swoop: { 'distance!': size, low: num(0, 30) },
  blink: { 'behind!': num(-20, 20), 'range!': size },
};
const AI = obj({ 'min!': num(0, 100), 'max!': num(0, 100), 'cooldown!': num(0, 600), weight: num(0, 100), below: num(0, 1) });
const CHARGE = obj({ 'seconds!': num(0.1, 10), draw: obj({ 'damage!': num(0, 1), 'speed!': num(0.05, 1) }), pierce: int(0, 50) });
const attackOptions: Fields = { mana: num(0, 1000), charge: CHARGE, tracking: num(0, 3600), trackingActive: num(0, 3600), armor: num(0, 9), telegraph: one('parry', 'dodge'), air: one('hover', 'plunge'), noise: num(0, 100), free: bool, arc: bool, tags: arr(str(40), 0, 20), ai: AI };
const ATTACK: Fields = { 'id!': id, 'name!': str(80), 'motion!': str(40), 'windup!': time, 'active!': time, 'recovery!': time, 'steps!': arr(free, 1, 64), 'stamina!': num(0, 1000), ...attackOptions };
const stats = (rule: Rule): Rule => obj(Object.fromEntries(Object.keys(BASE_STATS).map((k) => [k, rule])));
const EFFECT: Fields = {
  'id!': id, 'name!': str(80), 'kind!': one('buff', 'debuff'), 'tags!': arr(str(40), 0, 20), 'duration!': num(0.05, 600), stacking: one('refresh', 'stack', 'ignore'), maxStacks: int(1, 99),
  multiply: stats(num(0, 100)), add: stats(num(-1e4, 1e4)), noJump: bool, noDodge: bool, noCast: bool, noMove: bool, interval: num(0.05, 60),
  perTick: obj({ damage: num(0, 1e4), heal: num(0, 1e4), stamina: num(-1000, 1000), mana: num(-1000, 1000), guard: num(0, 1000) }),
};
const ids = (min: number): Rule => arr(id, min, 24);
const GUN = obj({
  'magazine!': int(1, 1000), 'reserve!': int(0, 1e5), 'mode!': one('auto', 'semi'), 'rate!': num(0.05, 30), pellets: int(1, 40), 'projectile!': PROJECTILE, 'reload!': num(0.05, 30), reloadEach: bool,
  'spread!': obj({ 'hip!': num(0, 45), 'aim!': num(0, 45), 'bloom!': num(0, 45), 'max!': num(0, 45), 'recover!': num(0, 1000) }), 'recoil!': obj({ 'up!': num(0, 45), 'side!': num(0, 45) }),
  spinUp: num(0, 10), aimSpeed: num(0, 2), 'sights!': arr(id, 1, 12), noise: num(0, 100),
});
const WEAPON: Fields = {
  'id!': id, 'name!': str(80), 'model!': str(64), 'hands!': one('one', 'two', 'left'), 'stats!': stats(num(-1e4, 1e5)), 'block!': num(0, 1), shield: bool, ranged: bool, draw: bool, gun: GUN,
  'moves!': obj({ 'light!': ids(1), 'heavy!': ids(1), 'airLight!': id, 'airHeavy!': id, 'sneak!': id, 'dash!': id, 'finisher!': id, empty: id }),
};
const ENEMY: Fields = {
  'id!': id, 'name!': str(80), 'description!': str(600), 'body!': free, 'height!': num(0.1, 30), 'radius!': num(0.05, 15), flying: num(0, 30), 'stats!': stats(num(-1e4, 1e6)),
  weapon: id, offhand: id, mount: id, 'attacks!': ids(1), spells: ids(0), 'brain!': id, brainOptions: free, boss: bool, group: obj({ health: num(-0.3, 5), guard: num(-0.3, 5), power: num(-0.3, 5) }),
};
/** Settings of the ready behaviours, checked against the type of their defaults. */
const range = { t: 'arr', of: num(0, 100), min: 2, max: 2 } as const;
export const BRAIN: Fields = Object.fromEntries(Object.entries(DEFAULT_STYLE).map(([k, v]): [string, Rule] => [k, k === 'distance' ? range : k === 'patrol' ? arr(obj({ 'x!': num(-1e4, 1e4), 'z!': num(-1e4, 1e4) }), 0, 32) : Array.isArray(v) ? arr(num(0, 1), 0, 8) : typeof v === 'boolean' ? bool : typeof v === 'string' ? id : num(0, 100)]));
const BODY: Record<string, Fields> = {
  character: { 'kind!': one('character'), 'config!': free, scale: num(0.1, 20) },
  creature: { 'kind!': one('creature'), 'type!': str(64), 'config!': free, scale: num(0.1, 20) },
};

const common: Fields = {
  name: str(80), motion: str(40), 'windup!': time, active: time, recovery: time, 'damage!': num(0, 100), guard: num(0, 1000), stun: STUN, push: num(-40, 40), stop: num(0, 0.5), kind: HIT_KIND,
  blockable: bool, parryable: bool, effects: hitEffects, stamina: num(0, 1000), extra: obj(attackOptions),
};
/** Parameters of each mold of `attacks/patterns.ts`, besides the common ones. */
const OWN = {
  swing: { 'range!': size, 'angle!': num(1, 360), turn: num(-360, 360), lunge: num(-20, 20), ...heights },
  thrust: { 'length!': size, width: size, lunge: num(-20, 20) },
  flurry: { 'hits!': int(1, 30), 'every!': num(0.03, 5), 'range!': size, 'angle!': num(1, 360), lunge: num(-20, 20) },
  slam: { 'radius!': size, forward: num(-60, 60), lunge: num(-20, 20) },
  charge: { 'distance!': size, width: size, 'seconds!': num(0.05, 10) },
  leap: { 'height!': num(0, 40), 'distance!': size, 'air!': num(0.05, 10), 'radius!': size },
  shot: { 'projectile!': obj(projectileFields), count: int(1, 64), spread: num(-360, 360), volley: obj({ 'times!': int(1, 30), 'every!': num(0.03, 5) }) },
  barrage: { 'count!': int(1, 64), 'scatter!': size, 'warning!': time, 'zone!': obj(Object.fromEntries(Object.entries(zoneFields).filter(([k]) => k !== 'delay'))), every: num(0, 5) },
  breath: { 'range!': size, 'angle!': num(1, 360), 'seconds!': num(0.05, 20), 'interval!': num(0.05, 10) },
  quake: { 'radius!': size, 'speed!': num(0.1, 60), impact: size, forward: num(-60, 60), look: str(40) },
  ground: { 'zone!': obj(zoneFields), place: one('self', 'target') },
  vortex: { 'range!': size, 'speed!': num(0, 60), 'seconds!': num(0.05, 10), 'radius!': size },
} satisfies Record<string, Fields>;
export type MoldName = keyof typeof OWN;
export const MOLD_NAMES = Object.keys(OWN) as MoldName[];
/** Fields of a mold, for guides and forms. */
export const moldFields = (mold: MoldName): Fields => ({ ...common, ...OWN[mold] });
export const contentFields = { effects: EFFECT, attacks: ATTACK, weapons: WEAPON, enemies: ENEMY, hit: HIT, steps: STEPS, shapes: SHAPES } as const;

export const isMolded = (a: AttackDefinition | MoldedAttack): a is MoldedAttack => 'mold' in a;
/** The complete attack of an entry. */
export function resolveAttack(entry: AttackDefinition | MoldedAttack): AttackDefinition {
  if (!isMolded(entry)) return entry;
  const p = entry.params, build = molds[entry.mold] as unknown as (id: string, o: Record<string, unknown>) => AttackDefinition;
  return build(entry.id, p);
}
export function resolveEffect({ perTick, ...data }: EffectData): EffectDefinition {
  if (!perTick) return data;
  return {
    ...data, interval: data.interval ?? 0.5,
    onTick({ world, owner, effect }) {
      const n = effect.stacks;
      if (perTick.stamina) { if (perTick.stamina < 0) world.spendStamina(owner, -perTick.stamina * n); else owner.stamina = Math.min(owner.stat('maxStamina'), owner.stamina + perTick.stamina * n); }
      if (perTick.mana) owner.mana = Math.max(0, Math.min(owner.stat('maxMana'), owner.mana + perTick.mana * n));
      if (perTick.guard) world.damageGuard(owner, perTick.guard * n, effect.source);
      if (perTick.heal) world.heal(owner, perTick.heal * n);
      if (perTick.damage) world.damage(owner, perTick.damage * n, effect.source);
    },
  };
}

export interface ContentOptions {
  /** Behaviours registered by the game that no registered enemy uses yet. */
  brains?: readonly string[];
  /** Ids to treat as missing although they are in the registries: `attacks:my_attack`. */
  exclude?: ReadonlySet<string>;
}
/** Every problem of a document, one line each. Empty: it can be loaded. */
export function validateContent(input: unknown, options: ContentOptions = {}): string[] {
  const problems: string[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return ['content: must be an object { "version": 1, "attacks": [...], ... }'];
  const c = input as Record<string, unknown>;
  if (c['version'] !== 1) problems.push(`version: must be 1, got ${JSON.stringify(c['version'])}`);
  for (const k of Object.keys(c)) if (k !== 'version' && !(CONTENT_KINDS as readonly string[]).includes(k)) problems.push(`${k}: unknown section. Sections: version, ${CONTENT_KINDS.join(', ')}`);
  const list = (kind: ContentKind): Record<string, unknown>[] => {
    const l = c[kind]; if (l === undefined) return [];
    if (!Array.isArray(l)) { problems.push(`${kind}: must be a list`); return []; }
    return l.filter((v, i): v is Record<string, unknown> => { const ok = typeof v === 'object' && v !== null && !Array.isArray(v); if (!ok) problems.push(`${kind}[${i}]: must be an object`); return ok; });
  };
  const all = { effects: list('effects'), attacks: list('attacks'), weapons: list('weapons'), enemies: list('enemies') };
  const label = (kind: ContentKind, o: Record<string, unknown>, i: number): string => (typeof o['id'] === 'string' ? `${kind}.${o['id'].slice(0, 64)}` : `${kind}[${i}]`);
  for (const kind of CONTENT_KINDS) {
    const seen = new Set<unknown>();
    for (const o of all[kind]) { if (seen.has(o['id'])) problems.push(`${kind}.${String(o['id'])}: appears twice`); seen.add(o['id']); }
  }
  const registries = { effects, attacks, weapons, enemies } as const;
  const known = (kind: ContentKind): string[] => [...new Set([...all[kind].map((o) => String(o['id'])), ...registries[kind].list().map((d) => d.id).filter((i) => !options.exclude?.has(`${kind}:${i}`))])];
  const refer = (kind: ContentKind, value: unknown, path: string): void => { if (typeof value !== 'string') return; const k = known(kind); if (!k.includes(value)) problems.push(`${path}: ${kind.slice(0, -1)} "${value}" does not exist.${closest(value, k)}`); };
  const hit = (h: unknown, path: string): void => { const l = (h as { effects?: unknown } | undefined)?.effects; if (Array.isArray(l)) l.forEach((e: { effect?: unknown } | null, i) => refer('effects', e?.effect, `${path}.effects[${i}]`)); };
  const zone = (z: unknown, path: string): void => hit((z as { hit?: unknown } | undefined)?.hit, `${path}.hit`);

  all.effects.forEach((o, i) => check(o, obj(EFFECT), label('effects', o, i), problems));
  all.attacks.forEach((o, i) => {
    const path = label('attacks', o, i), before = problems.length;
    if ('mold' in o) {
      if (!MOLD_NAMES.includes(o['mold'] as MoldName)) { problems.push(`${path}.mold: unknown mold ${JSON.stringify(o['mold'])}. Molds: ${MOLD_NAMES.join(', ')}`); return; }
      check(o, obj({ 'id!': id, 'mold!': str(), 'params!': obj(moldFields(o['mold'] as MoldName)) }), path, problems);
      if (problems.length > before) return;
      const p = o['params'] as Record<string, unknown>; hit(p, `${path}.params`); zone(p['zone'], `${path}.params.zone`); zone((p['projectile'] as { zone?: unknown } | undefined)?.zone, `${path}.params.projectile.zone`);
      const before0 = o['mold'] === 'leap' ? p['air'] : o['mold'] === 'vortex' ? p['seconds'] : 0;
      if ((before0 as number) > (p['windup'] as number)) problems.push(`${path}.params.windup: must be at least ${String(before0)} (${o['mold'] === 'leap' ? 'the flight "air"' : 'the pull "seconds"'} happens during the windup)`);
      return;
    }
    check(o, obj(ATTACK), path, problems);
    if (!Array.isArray(o['steps'])) return;
    const start = -(o['windup'] as number), end = (o['active'] as number) + (o['recovery'] as number);
    (o['steps'] as unknown[]).forEach((raw, n) => {
      const at = `${path}.steps[${n}]`; if (typeof raw !== 'object' || raw === null) return;
      const { do: kind, time: when, duration, ...rest } = raw as Record<string, unknown>;
      if (typeof kind !== 'string') { problems.push(`${at}.do: required. Kinds: ${Object.keys(STEPS).join(', ')}`); return; }
      check(when, num(-20, 60), `${at}.time`, problems); if (duration !== undefined) check(duration, num(0, 60), `${at}.duration`, problems);
      if (typeof when === 'number' && (when < start - 1e-6 || when > end + 1e-6)) problems.push(`${at}.time: ${when} is outside the attack (${start} to ${end}; 0 is the contact)`);
      const fields = Object.hasOwn(STEPS, kind) ? STEPS[kind] : undefined;
      if (!fields) { try { stepHandler(kind); } catch { problems.push(`${at}.do: unknown step "${kind}".${closest(kind, Object.keys(STEPS))} Kinds: ${Object.keys(STEPS).join(', ')}`); } return; }
      check(rest, obj(fields), at, problems);
      if (kind === 'strike' && typeof rest['shape'] === 'object' && rest['shape']) {
        const { kind: shape, ...dims } = rest['shape'] as Record<string, unknown>, own = typeof shape === 'string' && Object.hasOwn(SHAPES, shape) ? SHAPES[shape] : undefined;
        if (own) check(dims, obj(own), `${at}.shape`, problems); else problems.push(`${at}.shape.kind: must be one of ${Object.keys(SHAPES).join(', ')}`);
      }
      hit(rest['hit'], `${at}.hit`); zone(rest['zone'], `${at}.zone`);
      const projectile = rest['projectile'] as { hit?: unknown; zone?: unknown } | undefined; hit(projectile?.hit, `${at}.projectile.hit`); zone(projectile?.zone, `${at}.projectile.zone`);
      if (kind === 'effect') refer('effects', rest['effect'], `${at}.effect`);
      if (kind === 'summon') refer('enemies', rest['enemy'], `${at}.enemy`);
    });
  });
  all.weapons.forEach((o, i) => {
    const path = label('weapons', o, i); check(o, obj(WEAPON), path, problems);
    const m = o['moves']; if (typeof m === 'object' && m) for (const [k, v] of Object.entries(m)) for (const a of Array.isArray(v) ? v : [v]) refer('attacks', a, `${path}.moves.${k}`);
    for (const [n, s] of ((o['gun'] as { sights?: unknown[] } | undefined)?.sights ?? []).entries()) if (typeof s === 'string' && !sights.has(s)) problems.push(`${path}.gun.sights[${n}]: sight "${s}" does not exist. Known: ${sights.list().map((x) => x.id).join(', ')}`);
  });
  const brains = new Set([...Object.keys(BEHAVIOURS), ...enemies.list().map((e) => e.brain), ...options.brains ?? []]), spellIds = spells.list().map((s) => s.id);
  all.enemies.forEach((o, i) => {
    const path = label('enemies', o, i); check(o, obj(ENEMY), path, problems);
    refer('weapons', o['weapon'], `${path}.weapon`); refer('weapons', o['offhand'], `${path}.offhand`); if (typeof o['mount'] === 'string' && !mounts.has(o['mount'])) problems.push(`${path}.mount: mount "${o['mount']}" does not exist. Known: ${mounts.list().map((m) => m.id).join(', ')}`);
    if (Array.isArray(o['attacks'])) o['attacks'].forEach((a, n) => refer('attacks', a, `${path}.attacks[${n}]`));
    if (Array.isArray(o['spells'])) o['spells'].forEach((s, n) => { if (typeof s === 'string' && !spellIds.includes(s)) problems.push(`${path}.spells[${n}]: spell "${s}" does not exist.${closest(s, spellIds)}`); });
    if (typeof o['brain'] === 'string' && !brains.has(o['brain'])) problems.push(`${path}.brain: "${o['brain']}" is not a known behaviour.${closest(o['brain'], [...brains])} Known: ${[...brains].join(', ') || 'none'}`);
    if (o['brainOptions'] !== undefined && Object.hasOwn(BEHAVIOURS, String(o['brain']))) { check(o['brainOptions'], obj(BRAIN), `${path}.brainOptions`, problems); refer('attacks', (o['brainOptions'] as { phaseAttack?: unknown } | null)?.phaseAttack, `${path}.brainOptions.phaseAttack`); }
    const body = o['body'] as { kind?: unknown } | undefined;
    if (typeof body === 'object' && body) { const own = body.kind === 'character' || body.kind === 'creature' ? BODY[body.kind] : undefined; if (own) check(body, obj(own), `${path}.body`, problems); else problems.push(`${path}.body.kind: must be "character" or "creature"`); }
  });
  return problems;
}

/**
 * Registers a document, replacing definitions with the same id. All or nothing: throws with every problem.
 *
 *   import content from './combat-content.json';
 *   loadContent(content);
 */
export function loadContent(input: unknown, options: ContentOptions = {}): CombatContent {
  const data: unknown = typeof input === 'string' ? JSON.parse(input) : input, problems = validateContent(data, options);
  if (problems.length) throw new Error(`Invalid combat content:\n- ${problems.join('\n- ')}`);
  const c = structuredClone(data) as CombatContent;
  for (const e of c.effects ?? []) effects.replace(resolveEffect(e));
  for (const a of c.attacks ?? []) attacks.replace(resolveAttack(a));
  for (const w of c.weapons ?? []) weapons.replace(w);
  for (const e of c.enemies ?? []) enemies.replace(e);
  return c;
}
/** For editors: numbers that a combatant or a weapon can have. */
export const STAT_NAMES = Object.keys(BASE_STATS) as (keyof Stats)[];
