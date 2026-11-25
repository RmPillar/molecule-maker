type Listener<T> = (payload: T) => void;

// Minimal typed emitter: `Events` maps each event name to its payload type
export default class EventEmitter<Events extends Record<string, unknown>> {
  private listeners: { [K in keyof Events]?: Set<Listener<Events[K]>> } = {};

  on<K extends keyof Events>(
    name: K,
    listener: Listener<Events[K]>,
  ): () => void {
    (this.listeners[name] ??= new Set()).add(listener);

    return () => this.off(name, listener);
  }

  off<K extends keyof Events>(name: K, listener?: Listener<Events[K]>) {
    if (listener) {
      this.listeners[name]?.delete(listener);
    } else {
      delete this.listeners[name];
    }
  }

  trigger<K extends keyof Events>(
    name: K,
    ...[payload]: Events[K] extends void ? [] : [Events[K]]
  ) {
    this.listeners[name]?.forEach((listener) => listener(payload as Events[K]));
  }

  removeAllListeners() {
    this.listeners = {};
  }
}
