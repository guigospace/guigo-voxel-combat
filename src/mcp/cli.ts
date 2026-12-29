#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { catalogIndex, catalogText, details } from './describe.js';
import { GUIDES, GUIDE_TOPICS, type GuideTopic } from './guides.js';
import { simulate, type Policy } from './simulate.js';
import { timeline } from './timeline.js';
import { attacks } from '../core/index.js';
import { Workspace } from './workspace.js';

const HELP = `guigo-voxel-combat <command>
  mcp                                  MCP server over stdio; content is saved in <root>/combat-content.json
  guide <topic>                        reference texts
  list [query] [--kind attacks]        catalog
  describe <id>                        full definition; attacks also show their timeline
  simulate <enemy[:n],...> --weapon id headless fights; --offhand id --policy aggressive|defensive|parry --skill 0.7 --runs 10 --seed 1 --limit 90
  validate [file.json]                 checks a content file
Common: --root dir                     folder of the game (default: current folder)
        --modules file.js[,file.js]    modules that register your own steps, brains, spells...`;

function parse(argv: string[]): { rest: string[]; flags: Record<string, string> } {
  const rest: string[] = [], flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) { const a = argv[i]!; if (a.startsWith('--')) flags[a.slice(2)] = argv[++i] ?? ''; else rest.push(a); }
  return { rest, flags };
}
async function main(): Promise<void> {
  const { rest: [command, a], flags } = parse(process.argv.slice(2)), root = flags['root'] || process.env['GUIGO_COMBAT_ROOT'] || process.cwd();
  for (const file of (flags['modules'] ?? '').split(',').filter(Boolean)) await import(pathToFileURL(resolve(file)).href);
  const open = (): Workspace => { const w = new Workspace(root); w.load(); return w; };
  switch (command) {
    case 'mcp': {
      const [{ StdioServerTransport }, { createServer }] = await Promise.all([import('@modelcontextprotocol/sdk/server/stdio.js'), import('./server.js')]);
      // stdout belongs to the protocol
      console.log = console.info = console.debug = (...args: unknown[]) => console.error(...args);
      await createServer(new Workspace(root)).connect(new StdioServerTransport());
      return;
    }
    case 'guide': if (!a || !Object.hasOwn(GUIDES, a)) { console.log(`Topics: ${GUIDE_TOPICS.join(', ')}`); return; } console.log(GUIDES[a as GuideTopic]); return;
    case 'list': open(); console.log(a || flags['kind'] ? catalogText({ ...(a ? { query: a } : {}), ...(flags['kind'] ? { kind: flags['kind'] } : {}) }) : catalogIndex()); return;
    case 'describe': if (!a) break; open(); console.log(details(a)); if (attacks.has(a)) console.log(timeline(attacks.get(a))); return;
    case 'simulate': {
      if (!a || !flags['weapon']) break;
      open();
      const n = (k: string): Record<string, number> => (flags[k] === undefined ? {} : { [k]: Number(flags[k]) });
      if (flags['policy'] && !['aggressive', 'defensive', 'parry'].includes(flags['policy'])) throw new Error('--policy must be aggressive, defensive or parry');
      console.log(JSON.stringify(simulate({ enemies: Object.fromEntries(a.split(',').map((e) => { const [id, count] = e.split(':'); return [id!, Number(count ?? 1)]; })), weapon: flags['weapon'], ...(flags['offhand'] ? { offhand: flags['offhand'] } : {}), ...(flags['policy'] ? { policy: flags['policy'] as Policy } : {}), ...n('skill'), ...n('runs'), ...n('seed'), ...n('limit') }), null, 2));
      return;
    }
    case 'validate': {
      const file = resolve(root, a ?? 'combat-content.json');
      if (!existsSync(file)) throw new Error(`${file} does not exist`);
      new Workspace(dirname(file), basename(file)).load(); console.log(`${file}: valid`); return;
    }
  }
  console.log(HELP);
  if (command && command !== 'help') process.exitCode = 1;
}
main().catch((e: unknown) => { console.error((e as Error).message); process.exit(1); });
