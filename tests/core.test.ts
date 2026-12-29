import { describe, expect, it, vi } from 'vitest';
import { EventBus, Registry } from '../src/index.js';

describe('EventBus', () => {
  it('delivers events until the listener stops', () => {
    const bus = new EventBus<{ hit: { damage: number } }>(), seen = vi.fn(), stop = bus.on('hit', seen);
    bus.emit('hit', { damage: 5 }); stop(); bus.emit('hit', { damage: 9 });
    expect(seen.mock.calls).toEqual([[{ damage: 5 }]]);
  });
  it('lets a listener remove itself without skipping the others', () => {
    const bus = new EventBus<{ hit: number }>(), seen = vi.fn(), stop = bus.on('hit', () => stop());
    bus.on('hit', seen); bus.emit('hit', 1);
    expect(seen).toHaveBeenCalledOnce();
  });
});

describe('Registry', () => {
  interface Weapon { id: string; damage: number; reach: number }
  const create = (): Registry<Weapon> => { const r = new Registry<Weapon>('weapon'); r.register({ id: 'sword', damage: 10, reach: 1 }); return r; };
  it('refuses to replace by accident', () => { expect(() => create().register({ id: 'sword', damage: 1, reach: 1 })).toThrow('already exists'); });
  it('extends into a new definition and keeps the original', () => {
    const r = create();
    expect(r.extend('sword', { id: 'rapier', reach: 2 })).toEqual({ id: 'rapier', damage: 10, reach: 2 });
    expect(r.get('sword').reach).toBe(1);
  });
  it('lists what exists when the id is wrong', () => { expect(() => create().get('axe')).toThrow('Available: sword'); });
});
