export interface Definition { readonly id: string }

/**
 * Open catalog of definitions (weapons, effects, spells...). The package fills it with defaults; games add their own
 * or change the ones that exist.
 */
export class Registry<T extends Definition> {
  private readonly items = new Map<string, T>();
  constructor(private readonly kind: string) {}

  /** Adds a definition. Throws if the id is taken: replacing must be explicit, with `replace` or `extend`. */
  register(definition: T): T {
    if (!definition.id) throw new Error(`${this.kind}: missing id`);
    if (this.items.has(definition.id)) throw new Error(`${this.kind} "${definition.id}" already exists: use replace() or extend()`);
    return this.replace(definition);
  }
  /** Adds a definition or replaces the one with the same id. */
  replace(definition: T): T { this.items.set(definition.id, definition); return definition; }
  /** Creates a definition from another one: `weapons.extend('sword1H', { id: 'rapier', reach: 2 })`. Keep the id to tweak it. */
  extend(baseId: string, changes: Partial<T>): T { return this.replace({ ...this.get(baseId), ...changes }); }

  has(id: string): boolean { return this.items.has(id); }
  get(id: string): T {
    const item = this.items.get(id);
    if (!item) throw new Error(`${this.kind} "${id}" not found. Available: ${[...this.items.keys()].join(', ') || 'none'}`);
    return item;
  }
  list(): T[] { return [...this.items.values()]; }
}
