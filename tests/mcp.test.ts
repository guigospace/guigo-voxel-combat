import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attacks, BASE_STATS, CombatWorld, effects, enemies, flatArena, weapons } from '../src/index.js';
import { loadContent, MOLD_NAMES, moldFields, validateContent } from '../src/mcp/content.js';
import { GUIDES } from '../src/mcp/guides.js';
import { createServer } from '../src/mcp/server.js';
import { simulate } from '../src/mcp/simulate.js';
import { timeline } from '../src/mcp/timeline.js';
import { Workspace } from '../src/mcp/workspace.js';

const root = mkdtempSync(join(tmpdir(), 'gvc-')), file = join(root, 'combat-content.json');
const client = new Client({ name: 'test', version: '1' });
const call = async (name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> => {
  const r = (await client.callTool({ name, arguments: args })) as { content: { text?: string }[]; isError?: boolean };
  return { text: r.content.map((c) => c.text ?? '').join('\n'), isError: Boolean(r.isError) };
};
const ok = async (name: string, args: Record<string, unknown> = {}): Promise<string> => { const r = await call(name, args); expect(r.isError, r.text).toBe(false); return r.text; };
const bad = async (name: string, args: Record<string, unknown> = {}): Promise<string> => { const r = await call(name, args); expect(r.isError, r.text).toBe(true); return r.text; };

const bite = { motion: 'bite', windup: 0.45, recovery: 0.5, range: 1.2, angle: 70, damage: 0.8, lunge: 0.6, extra: { telegraph: 'parry', ai: { min: 0, max: 1.8, cooldown: 1.2 } } };
const rat = { id: 'x_rat', name: 'Rat', description: 'Bites', body: { kind: 'creature', type: 'quadruped', config: {} }, height: 0.6, radius: 0.35, stats: { maxHealth: 40, power: 8 }, attacks: ['x_bite'], brain: 'melee' };

beforeAll(async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([createServer(new Workspace(root)).connect(a), client.connect(b)]);
});
afterAll(async () => { await client.close(); rmSync(root, { recursive: true, force: true }); });

describe('MCP server', () => {
  it('lists tools, guides and the catalog', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(expect.arrayContaining(['guide', 'catalog', 'create_attack', 'create_enemy', 'create_weapon', 'create_effect', 'delete_content', 'timeline', 'simulate', 'validate', 'export']));
    expect(await ok('guide', { topic: 'attacks' })).toContain('shockwave');
    const index = await ok('catalog'); for (const k of ['attacks', 'weapons', 'enemies', 'effects', 'spells', 'resonances', 'brains']) expect(index).toContain(k);
    expect(await ok('catalog', { kind: 'weapons', query: 'shield' })).toContain('shield:');
    expect(await ok('catalog', { id: 'sword1H' })).toContain('"moves"');
    expect(await bad('catalog', { kind: 'potions' })).toContain('Kinds:');
  });
  it('creates content from effect to enemy, simulates it and exports it', async () => {
    await ok('create_effect', { effect: { id: 'x_rabies', name: 'Rabies', kind: 'debuff', tags: ['poison'], duration: 3, interval: 0.5, perTick: { damage: 2 }, multiply: { staminaRegen: 0.5 } } });
    expect(await ok('create_attack', { id: 'x_bite', mold: 'swing', params: { ...bite, effects: [{ effect: 'x_rabies' }] } })).toContain('Check (as enemy): fine');
    await ok('create_weapon', { weapon: { ...weapons.get('sword1H'), id: 'x_blade', name: 'Blade', stats: { tier: 2, power: 14 } } });
    await ok('create_enemy', { enemy: rat });
    const report = JSON.parse(await ok('simulate', { enemies: { x_rat: 2 }, weapon: 'x_blade', runs: 3 }));
    expect(report.runs).toBe(3); expect(report.enemyAttacks.x_bite.uses).toBeGreaterThan(0); expect(report.damageDealt).toBeGreaterThan(20);
    expect(await ok('validate')).toContain('valid. 1 effects, 1 attacks, 1 weapons, 1 enemies');
    await ok('export', { file: 'src/content.ts', format: 'ts' });
    const code = readFileSync(join(root, 'src/content.ts'), 'utf8'); expect(code).toContain("from 'guigo-voxel-combat'"); expect(code).toContain('"x_rat"');
    await ok('export', { file: 'c.json', format: 'json', expand: true });
    expect(JSON.parse(readFileSync(join(root, 'c.json'), 'utf8')).attacks[0].steps.length).toBeGreaterThan(1);
    expect(await bad('export', { file: 'c.json', format: 'json' })).toContain('already exists');
    expect(await bad('export', { file: '../out.json', format: 'json' })).toContain('outside the workspace');
  });
  it('refuses mistakes with explanations and changes nothing', async () => {
    const before = readFileSync(file, 'utf8');
    expect(await bad('create_attack', { id: 'x_bad', mold: 'swing', params: { windup: 0.4, damage: 1, rnge: 2, angle: 90 } })).toMatch(/rnge: unknown field. Did you mean "range"[\s\S]*range: required/);
    expect(await bad('create_attack', { id: 'x_bad', mold: 'leap', params: { windup: 0.3, damage: 1, height: 2, distance: 5, air: 0.6, radius: 1 } })).toContain('at least 0.6');
    expect(await bad('create_attack', { attack: { id: 'x_bad', name: 'x', motion: 'bite', windup: 0.4, active: 0.1, recovery: 0.4, stamina: 0, steps: [{ do: 'stryke', time: 0 }] } })).toContain('Did you mean "strike"');
    expect(await bad('create_attack', { id: 'x_bite', mold: 'swing', params: bite })).toContain('overwrite');
    expect(await bad('create_enemy', { enemy: { ...rat, id: 'x_rat2', attacks: ['x_bitee'], brain: 'melle' } })).toMatch(/Did you mean "x_bite"[\s\S]*Did you mean "melee"/);
    expect(await bad('create_enemy', { enemy: { ...rat, id: 'x_rat2', brainOptions: { pauze: 2 } } })).toContain('Did you mean "pause"');
    expect(await bad('create_effect', { effect: { id: '../x', name: 'x', kind: 'debuff', tags: [], duration: 1, multiply: { speed: 2 } } })).toMatch(/must be an id[\s\S]*speed: unknown field/);
    expect(await bad('delete_content', { kind: 'attacks', id: 'x_bite' })).toContain('still used');
    expect(await bad('simulate', { enemies: { nobody: 1 }, weapon: 'sword1H' })).toContain('not found');
    expect(readFileSync(file, 'utf8')).toBe(before);
  });
  it('follows edits made by hand and gives back what the package had', async () => {
    const original = weapons.get('dagger'), c = JSON.parse(readFileSync(file, 'utf8'));
    writeFileSync(file, JSON.stringify({ ...c, weapons: [...c.weapons, { ...original, block: 0.99 }] }));
    await ok('validate'); expect(weapons.get('dagger').block).toBe(0.99);
    await ok('delete_content', { kind: 'weapons', id: 'dagger' }); expect(weapons.get('dagger').block).toBe(original.block);
    await ok('delete_content', { kind: 'enemies', id: 'x_rat' }); await ok('delete_content', { kind: 'attacks', id: 'x_bite' });
    expect(await bad('create_enemy', { enemy: rat })).toContain('"x_bite" does not exist');
    writeFileSync(file, '{ nope'); expect(await bad('validate')).toContain('not valid JSON');
  });
});

describe('content', () => {
  it('describes every parameter of the molds as they are', () => {
    // a value of the right type for each required field must be accepted and give an attack that runs
    const params: Record<string, object> = {
      swing: { range: 1, angle: 90 }, thrust: { length: 2 }, flurry: { hits: 3, every: 0.1, range: 1, angle: 90 }, slam: { radius: 1 }, charge: { distance: 5, seconds: 0.5 }, leap: { height: 2, distance: 5, air: 0.4, radius: 1 },
      shot: { projectile: { speed: 10, radius: 0.1, life: 2, look: 'arrow' } }, barrage: { count: 3, scatter: 2, warning: 0.8, zone: { radius: 1, duration: 0.2, look: 'rock' } }, breath: { range: 4, angle: 50, seconds: 1, interval: 0.2 },
      quake: { radius: 5, speed: 6 }, ground: { zone: { radius: 2, duration: 1, look: 'venom' } }, vortex: { range: 5, speed: 5, seconds: 0.4, radius: 2 },
    };
    expect(Object.keys(params).sort()).toEqual([...MOLD_NAMES].sort());
    const list = MOLD_NAMES.map((mold) => ({ id: `x_${mold}`, mold, params: { windup: 0.5, damage: 1, ...params[mold] } }));
    loadContent({ version: 1, attacks: list });
    for (const { id, mold } of list) {
      expect(Object.keys(moldFields(mold)).length).toBeGreaterThan(5);
      const world = new CombatWorld({ arena: flatArena() }), a = world.spawn({ team: 'a' }), b = world.spawn({ team: 'b', position: { z: 1.2 }, stats: { maxHealth: 1e4 } });
      a.lock = b; a.press({ type: 'attack', attack: id }); for (let i = 0; i < 240; i++) world.step();
      expect(b.health, id).toBeLessThan(1e4); expect(timeline(attacks.get(id), 'enemy'), id).not.toContain('NaN');
    }
  });
  it('perTick hurts over time', () => {
    loadContent(JSON.stringify({ version: 1, effects: [{ id: 'x_poison', name: 'Poison', kind: 'debuff', tags: [], duration: 2, interval: 0.5, perTick: { damage: 3 } }] }));
    const world = new CombatWorld({ arena: flatArena() }), a = world.spawn({ team: 'a' }); world.applyEffect(a, 'x_poison', null); for (let i = 0; i < 180; i++) world.step();
    expect(a.health).toBeLessThanOrEqual(BASE_STATS.maxHealth - 9); expect(effects.has('x_poison')).toBe(true);
  });
  it('survives hostile files', () => {
    for (const c of [null, [], 'x', { version: 2 }, { version: 1, attacks: {} }, { version: 1, attacks: [null, 3, { mold: '__proto__' }] }, { version: 1, enemies: [{ body: null, stats: null }] }, JSON.parse('{"version":1,"weapons":[{"__proto__":{"a":1},"moves":null}]}'), { version: 1, attacks: [{ steps: [null, { do: 'constructor' }, { do: 'strike', shape: { kind: 'toString' }, hit: { damage: NaN } }] }] }]) expect(validateContent(c).length).toBeGreaterThan(0);
  });
  it('accepts every enemy, weapon and attack of the package', () => {
    const list = attacks.list().filter((a) => !a.id.startsWith('x_'));
    expect(validateContent(JSON.parse(JSON.stringify({ version: 1, attacks: list, weapons: weapons.list(), enemies: enemies.list().filter((e) => !e.id.startsWith('x_')) })))).toEqual([]);
  });
});

describe('simulate', () => {
  it('gives the same result for the same seed, and another for another', () => {
    loadContent({ version: 1, attacks: [{ id: 'x_bite', mold: 'swing', params: bite }], enemies: [rat] });
    const run = (seed: number, policy: 'aggressive' | 'defensive' | 'parry' = 'defensive'): string => JSON.stringify(simulate({ enemies: { x_rat: 2 }, weapon: 'sword1H', policy, runs: 2, seed }));
    expect(run(3)).toBe(run(3)); expect(run(3)).not.toBe(run(4));
    const parry = JSON.parse(run(3, 'parry')); expect(parry.enemyAttacks.x_bite.parried).toBeGreaterThan(0);
  });
  it('more skill takes less damage', () => {
    const taken = (skill: number): number => simulate({ enemies: { x_rat: 2 }, weapon: 'sword1H', skill, runs: 8 }).damageTaken;
    expect(taken(1)).toBeLessThan(taken(0));
  });
});

it('the guides have no loose ends', () => { for (const [k, v] of Object.entries(GUIDES)) { expect(v, k).not.toMatch(/: undefined|undefined;|\[object|@@/); expect(v.length).toBeGreaterThan(300); } });
