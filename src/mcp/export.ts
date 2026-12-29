import type { CombatContent } from './content.js';
/** A module that registers the content when imported. JSON is valid TypeScript, so nothing is interpreted. */
export function contentModule(content: CombatContent): string {
  // these two are line breaks inside strings for old parsers
  const json = JSON.stringify(content, null, 2).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `/** Written by guigo-voxel-combat (export). Import this file once, before spawning anyone. */\nimport { loadContent } from 'guigo-voxel-combat';\n\nexport const content = loadContent(${json});\n`;
}
