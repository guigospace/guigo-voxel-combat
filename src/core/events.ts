export type Listener<T> = (event: T) => void;

/**
 * Typed event bus. The simulation only announces what happened; animation, sound, camera and interface listen, so a
 * game can replace any of them without touching the rules.
 *
 *   interface Events { hit: { damage: number } }
 *   const bus = new EventBus<Events>();
 *   const stop = bus.on('hit', (e) => console.log(e.damage));
 */
export class EventBus<Events extends object> {
  private readonly listeners = new Map<keyof Events, Set<Listener<never>>>();

  /** Returns the function that stops listening. */
  on<K extends keyof Events>(type: K, listener: Listener<Events[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, set = new Set());
    set.add(listener);
    return () => { set.delete(listener); };
  }

  /** Listeners added or removed while an event is being delivered count from the next one. */
  emit<K extends keyof Events>(type: K, event: Events[K]): void {
    for (const listener of [...this.listeners.get(type) ?? []]) (listener as Listener<Events[K]>)(event);
  }
}
