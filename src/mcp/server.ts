import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { attacks } from '../core/index.js';
import { CONTENT_KINDS, isMolded, MOLD_NAMES, resolveAttack, type ContentKind, type MoldedAttack } from './content.js';
import { catalogIndex, catalogText, details } from './describe.js';
import { contentModule } from './export.js';
import { GUIDES, GUIDE_TOPICS, type GuideTopic } from './guides.js';
import { POLICIES, simulate, type Policy, type SimulationOptions } from './simulate.js';
import { timeline } from './timeline.js';
import type { Workspace } from './workspace.js';

type Output = { content: { type: 'text'; text: string }[]; isError?: boolean };
const text = (value: string | object): Output => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 1) }] });
/** Errors become readable tool results, so the model can correct the call. */
const safe = <A>(fn: (args: A) => Output) => async (args: A): Promise<Output> => {
  try { return fn(args); } catch (e) { return { ...text(`Error: ${(e as Error).message}`), isError: true }; }
};
export function readVersion(): string {
  // dist/mcp and src/mcp are two levels deep, bundle/ is one
  for (const up of ['../../package.json', '../package.json']) try { const p = JSON.parse(readFileSync(new URL(up, import.meta.url), 'utf8')) as { name?: string; version?: string }; if (p.name === 'guigo-voxel-combat' && p.version) return p.version; } catch { /* the other one */ }
  return '0.0.0';
}

const data = z.record(z.string(), z.unknown()), overwrite = z.boolean().optional().describe('Replace an existing definition with this id'), readOnly = { readOnlyHint: true }, writes = { destructiveHint: true };

export function createServer(workspace: Workspace, version = readVersion()): McpServer {
  const server = new McpServer({ name: 'guigo-voxel-combat', version }, {
    instructions: 'Create and balance action combat content (attacks, weapons, effects, enemies) for voxel games. Read guide("workflow") once, start with catalog(), check attacks with timeline and numbers with simulate before saying something is done.',
  });

  server.registerTool('guide', { title: 'Guide', description: `Reference texts: ${GUIDE_TOPICS.join(', ')}. Read workflow first.`, inputSchema: { topic: z.enum(GUIDE_TOPICS as [GuideTopic, ...GuideTopic[]]) }, annotations: readOnly },
    safe(({ topic }: { topic: GuideTopic }) => text(GUIDES[topic])));

  server.registerTool('catalog', {
    title: 'Catalog', description: 'What exists: attacks, weapons, enemies, effects, spells, resonances, encounters, brains. No arguments: all ids. kind and/or query: one line each. id: the full definition.',
    inputSchema: { kind: z.string().optional(), query: z.string().optional(), id: z.string().optional() }, annotations: readOnly,
  }, safe((a: { kind?: string; query?: string; id?: string }) => {
    workspace.load();
    if (a.id) return text(details(a.id, a.kind));
    return text(a.kind || a.query ? catalogText(a) : catalogIndex());
  }));

  server.registerTool('create_attack', {
    title: 'Create attack', description: `Saves an attack in the content file and shows its timeline. Either { id, mold, params } (molds: ${MOLD_NAMES.join(', ')}) or a complete { attack } with raw steps. Fields in guide("attacks").`,
    inputSchema: { id: z.string().optional(), mold: z.enum(MOLD_NAMES as [string, ...string[]]).optional(), params: data.optional(), attack: data.optional(), overwrite }, annotations: writes,
  }, safe((a: { id?: string; mold?: string; params?: object; attack?: Record<string, unknown>; overwrite?: boolean }) => {
    if (Boolean(a.attack) === Boolean(a.mold)) throw new Error('pass either { id, mold, params } or { attack }');
    const entry = a.attack ?? { id: a.id, mold: a.mold, params: a.params ?? {} };
    workspace.put('attacks', entry as { id: string }, a.overwrite);
    return text(`Saved in ${workspace.file}\n${timeline(attacks.get(entry.id as string))}`);
  }));
  const creator = (kind: Exclude<ContentKind, 'attacks'>, one: string, description: string): void => {
    server.registerTool(`create_${one}`, { title: `Create ${one}`, description, inputSchema: { [one]: data, overwrite }, annotations: writes },
      safe((a: Record<string, unknown>) => { const entry = a[one] as { id: string }; workspace.put(kind, entry, a['overwrite'] as boolean | undefined); return text(`Saved in ${workspace.file}\n${details(entry.id, kind)}`); }));
  };
  creator('effects', 'effect', 'Saves a buff or debuff made of numbers: multiply/add stats, blocked actions, perTick damage or healing. Fields in guide("magic").');
  creator('weapons', 'weapon', 'Saves a weapon: model, stats (tier, power, reach, attackSpeed...) and moves made of attack ids. Fields in guide("weapons").');
  creator('enemies', 'enemy', 'Saves an enemy: body, stats, attack ids and brain. Fields in guide("enemies").');

  server.registerTool('delete_content', { title: 'Delete content', description: 'Removes a definition from the content file. Refused while something else uses it. Definitions of the package that were changed go back to the original.', inputSchema: { kind: z.enum(CONTENT_KINDS), id: z.string() }, annotations: writes },
    safe((a: { kind: ContentKind; id: string }) => { workspace.remove(a.kind, a.id); return text(`Removed ${a.kind} "${a.id}" from ${workspace.file}`); }));

  server.registerTool('timeline', { title: 'Timeline', description: 'Text view of an attack: phases, steps and problems of readability (windup too short, missing telegraph, no opening...).', inputSchema: { attack: z.string(), side: z.enum(['enemy', 'player']).optional().describe('Who uses it; guessed when absent') }, annotations: readOnly },
    safe((a: { attack: string; side?: 'enemy' | 'player' }) => { workspace.load(); return text(timeline(attacks.get(a.attack), a.side)); }));

  server.registerTool('simulate', {
    title: 'Simulate', description: `Headless fights of a scripted player against enemies on flat ground. Returns win rate, times, damage and how each attack did. Same seed, same result. Policies: ${Object.entries(POLICIES).map(([k, v]) => `${k} (${v})`).join('; ')}.`,
    inputSchema: {
      enemies: z.record(z.string(), z.number().int().min(1).max(20)).describe('Enemy ids and amounts: { "wolf": 2 }'), weapon: z.string(), offhand: z.string().optional(), spells: z.array(z.string()).max(4).optional(),
      policy: z.enum(Object.keys(POLICIES) as [Policy, ...Policy[]]).optional(), skill: z.number().min(0).max(1).optional().describe('Default 0.7'), runs: z.number().int().min(1).max(100).optional().describe('Default 10'), seed: z.number().int().min(0).optional(), limit: z.number().min(5).max(300).optional().describe('Seconds of each fight, default 90'),
    }, annotations: readOnly,
  }, safe((a: SimulationOptions) => { workspace.load(); return text(simulate(a)); }));

  server.registerTool('validate', { title: 'Validate', description: 'Checks the content file and the readability of its attacks.', inputSchema: {}, annotations: readOnly }, safe(() => {
    const c = workspace.load(), notes = (c.attacks ?? []).map((e) => timeline(resolveAttack(e)).split('Check ')[1]!).map((t, i) => (t.endsWith('fine') ? '' : `${c.attacks![i]!.id} ${t}`)).filter(Boolean);
    return text(`${workspace.file}: valid. ${CONTENT_KINDS.map((k) => `${(c[k] ?? []).length} ${k}`).join(', ')}.${notes.length ? `\nWorth a look:\n${notes.join('\n')}` : ''}`);
  }));

  server.registerTool('export', {
    title: 'Export', description: 'Writes the content for the game. ts: a module that registers everything when imported. json: for loadContent(), with molds expanded when "expand" is true.',
    inputSchema: { file: z.string().describe('Path inside the game folder, e.g. src/combat-content.ts'), format: z.enum(['ts', 'json']), expand: z.boolean().optional(), overwrite: z.boolean().optional() }, annotations: writes,
  }, safe((a: { file: string; format: 'ts' | 'json'; expand?: boolean; overwrite?: boolean }) => {
    if (!a.file.endsWith(`.${a.format}`)) throw new Error(`file must end with .${a.format}`);
    const content = workspace.load(), c = a.expand ? { ...content, attacks: (content.attacks ?? []).map((e) => (isMolded(e as MoldedAttack) ? resolveAttack(e) : e)) } : content;
    return text(`Wrote ${workspace.export(a.file, a.format === 'ts' ? contentModule(c) : `${JSON.stringify(c, null, 2)}\n`, a.overwrite)}`);
  }));

  for (const topic of GUIDE_TOPICS) server.registerResource(`guide-${topic}`, `guigo-voxel-combat://guide/${topic}`, { title: `Guide: ${topic}`, mimeType: 'text/markdown' }, (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: GUIDES[topic] }] }));
  return server;
}
