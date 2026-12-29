/**
 * Bundles the CLI + MCP server into one file, so the Claude Code plugin runs without npm install, and writes the
 * references of the skill from the same texts that the `guide` tool serves: node scripts/build-bundle.mjs
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
await build({
  absWorkingDir: root, entryPoints: ['src/mcp/cli.ts'], outfile: 'bundle/cli.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node20', minify: true, legalComments: 'linked', logLevel: 'warning',
  // some dependencies still call require() for Node built-ins
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
const FILES = { attacks: 'attacks', enemies: 'enemies', weapons: 'weapons', magic: 'magic', integration: 'game-integration' };
for (const [topic, file] of Object.entries(FILES)) writeFileSync(`${root}skills/voxel-combat/references/${file}.md`, `${execFileSync(process.execPath, [`${root}bundle/cli.mjs`, 'guide', topic], { encoding: 'utf8' }).trimEnd()}\n`);
console.log('bundle/cli.mjs and skills/voxel-combat/references');
