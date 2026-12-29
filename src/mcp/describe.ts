import * as api from '../index.js';
import { BEHAVIOURS } from '../ai/behaviours.js';
import { Registry, type Definition } from '../core/registry.js';

type Item = Definition & { name?: string; description?: string; tags?: readonly string[] };
/** Every registry the package exports, by its export name: new catalogs appear by themselves. */
export const registries = (): Record<string, Registry<Item>> => Object.fromEntries(Object.entries(api).filter((e): e is [string, Registry<Item> & typeof e[1]] => e[1] instanceof Registry));
const brainsInUse = (): string[] => [...new Set([...Object.keys(BEHAVIOURS), ...api.enemies.list().map((e) => e.brain)])].sort();

const line = (kind: string, d: Item): string => {
  const o = d as unknown as Record<string, unknown>, bits: string[] = [];
  if (kind === 'attacks') { const a = d as unknown as api.AttackDefinition; bits.push(a.motion, `${a.windup}/${a.active}/${a.recovery}s`, a.steps.map((s) => s.do).join('+')); if (a.telegraph) bits.push(`warns ${a.telegraph}`); }
  if (kind === 'weapons') bits.push(`tier ${String((o['stats'] as { tier?: number }).tier ?? 2)}`, String(o['hands']), ...(o['shield'] ? ['shield'] : []), ...(o['ranged'] ? ['ranged'] : []));
  if (kind === 'enemies') { const e = d as unknown as api.EnemyDefinition; bits.push(e.body.kind === 'creature' ? e.body.type : 'character', `brain ${e.brain}`, e.attacks.join(' ')); if (e.boss) bits.push('boss'); }
  if (kind === 'effects') bits.push(String(o['kind']), `${String(o['duration'])}s`);
  if (kind === 'spells') bits.push(`${String(o['mana'])} mana`);
  return `${d.id}: ${[d.name && d.name !== d.id ? d.name : '', d.description ?? '', ...bits].filter(Boolean).join('; ')}`;
};
export function catalogIndex(): string {
  return `${Object.entries(registries()).map(([k, r]) => `${k} (${r.list().length}): ${r.list().map((d) => d.id).join(', ') || '-'}`).join('\n')}\nbrains: ${brainsInUse().join(', ') || '-'}\nmotions: ${api.MOTIONS.join(', ')}`;
}
export function catalogText(o: { kind?: string; query?: string }): string {
  const all = registries(), q = o.query?.toLowerCase();
  if (o.kind === 'brains') return brainsInUse().map((b) => `${b}: ${JSON.stringify(BEHAVIOURS[b] ?? {})}; used by ${api.enemies.list().filter((e) => e.brain === b).map((e) => e.id).join(', ') || 'nobody'}`).join('\n');
  if (o.kind && !all[o.kind]) throw new Error(`Unknown kind "${o.kind}". Kinds: ${[...Object.keys(all), 'brains'].join(', ')}`);
  const rows = Object.entries(all).filter(([k]) => !o.kind || k === o.kind).map(([k, r]) => [k, r.list().map((d) => line(k, d)).filter((l, i) => !q || `${l} ${(r.list()[i]!.tags ?? []).join(' ')}`.toLowerCase().includes(q))] as const).filter(([, l]) => l.length);
  return rows.map(([k, l]) => `## ${k}\n${l.join('\n')}`).join('\n') || `Nothing matches "${o.query ?? ''}"`;
}
/** Definitions with this id, in whichever catalog. Code shows as "[code]". */
export function details(id: string, kind?: string): string {
  const found = Object.entries(registries()).filter(([k, r]) => (!kind || k === kind) && r.has(id));
  if (!found.length) throw new Error(`"${id}" not found${kind ? ` in ${kind}` : ''}. Search with catalog({ query })`);
  return found.map(([k, r]) => `${k}: ${JSON.stringify(r.get(id), (_key, v: unknown) => (typeof v === 'function' ? '[code]' : v), 1)}`).join('\n');
}
