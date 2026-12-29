import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { attacks, effects, enemies, Registry, weapons } from '../core/index.js';
import { CONTENT_KINDS, loadContent, validateContent, type CombatContent, type ContentKind } from './content.js';

const registries = { effects, attacks, weapons, enemies } as const;
type Entry = { id: string };

/** The content file of a game. The file is the truth: it is read again whenever somebody else changes it. */
export class Workspace {
  readonly root: string;
  private text = ''; private content: CombatContent = { version: 1 };
  /** Ids that came from the file, so they can be told from the ones of the package. */
  private readonly own = new Set<string>();
  private readonly originals = new Map<string, Entry>();
  constructor(root: string, readonly name = 'combat-content.json') { mkdirSync(root, { recursive: true }); this.root = realpathSync(root); this.path(name); }

  /** Absolute path of a file inside the root; anything that escapes it (also through links) is refused. */
  path(file: string): string {
    const full = resolve(this.root, file);
    let existing = full;
    while (!existsSync(existing)) existing = dirname(existing);
    for (const p of [full, realpathSync(existing)]) {
      const rel = relative(this.root, p);
      if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`"${file}" is outside the workspace ${this.root}`);
    }
    return full;
  }
  get file(): string { return this.path(this.name); }
  /** Ids that were in the file and are not any more. */
  private get gone(): Set<string> { return new Set([...this.own].filter((key) => !this.has(key) && !this.originals.has(key))); }
  private has(key: string): boolean { const [kind, id] = key.split(':') as [ContentKind, string]; return (this.content[kind] as Entry[] | undefined)?.some((e) => e.id === id) ?? false; }

  /** Reads the file if it changed and registers what it has. */
  load(): CombatContent {
    const text = existsSync(this.file) ? readFileSync(this.file, 'utf8') : '';
    if (text === this.text) return this.content;
    let data: unknown;
    try { data = text ? JSON.parse(text) : { version: 1 }; } catch (e) { throw new Error(`${this.name} is not valid JSON: ${(e as Error).message}`); }
    this.apply(data); this.text = text;
    return this.content;
  }
  private apply(data: unknown): void {
    const problems = validateContent(data, { exclude: this.gone });
    if (problems.length) throw new Error(`${this.name} has problems, nothing was changed:\n- ${problems.join('\n- ')}`);
    const next = data as CombatContent;
    for (const kind of CONTENT_KINDS) for (const { id } of (next[kind] ?? []) as Entry[]) {
      const key = `${kind}:${id}`;
      if (!this.own.has(key)) { this.own.add(key); if (registries[kind].has(id)) this.originals.set(key, registries[kind].get(id)); }
    }
    this.content = loadContent(next, { exclude: this.gone });
    // definitions of the package come back when the file stops changing them
    for (const [key, original] of this.originals) if (!this.has(key)) (registries[key.split(':')[0] as ContentKind] as unknown as Registry<Entry>).replace(original);
  }
  /** Adds or replaces an entry and saves. All or nothing. */
  put(kind: ContentKind, entry: Entry, overwrite = false): void {
    this.load();
    const list = [...(this.content[kind] ?? []) as Entry[]], i = list.findIndex((e) => e.id === entry.id);
    if (!overwrite && (i >= 0 || (registries[kind].has(entry.id) && !this.gone.has(`${kind}:${entry.id}`)))) throw new Error(`${kind} "${entry.id}" already exists${i < 0 ? ' in the package' : ''}; choose another id or pass overwrite: true`);
    if (i >= 0) list[i] = entry; else list.push(entry);
    this.save({ ...this.content, [kind]: list });
  }
  remove(kind: ContentKind, id: string): void {
    this.load();
    if (!this.has(`${kind}:${id}`)) throw new Error(`${kind} "${id}" is not in ${this.name}`);
    const next = { ...this.content, [kind]: ((this.content[kind] ?? []) as Entry[]).filter((e) => e.id !== id) }, key = `${kind}:${id}`;
    const problems = validateContent(next, { exclude: this.originals.has(key) ? this.gone : new Set([...this.gone, key]) });
    if (problems.length) throw new Error(`"${id}" is still used:\n- ${problems.join('\n- ')}`);
    this.save(next);
  }
  private save(next: CombatContent): void { this.apply(JSON.parse(JSON.stringify(next))); const text = `${JSON.stringify(next, null, 2)}\n`; this.write(this.file, text); this.text = text; }
  /** Writes through a temporary file so a crash never leaves half a document. */
  private write(file: string, data: string): void { mkdirSync(dirname(file), { recursive: true }); const tmp = `${file}.tmp`; writeFileSync(tmp, data); renameSync(tmp, file); }
  export(file: string, data: string, overwrite = false): string {
    const full = this.path(file);
    if (full === this.file) throw new Error(`"${file}" is the content file itself; choose another name`);
    if (existsSync(full) && !overwrite) throw new Error(`"${file}" already exists; pass overwrite: true to replace it`);
    this.write(full, data);
    return full;
  }
}
