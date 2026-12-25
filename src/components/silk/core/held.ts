// Who is holding what. Fingers, computer keys and the focused key are sources;
// each holds one thing, and a thing is let go when its last source leaves it.

/** Hits that reach the speakers, or a controller: `force` 0 is a note let go. */
export type HitSource<T> = { subscribe: (listener: (id: T, force: number) => void) => () => void };

export class Held<T> {
  private by = new Map<string, T>();
  private on: (id: T, force: number) => void;
  private off: (id: T) => void;
  constructor(on: (id: T, force: number) => void, off: (id: T) => void) {
    this.on = on;
    this.off = off;
  }
  /** `source` strikes `id`, and lets go of what it had. */
  take(source: string, id: T, force: number) {
    if (this.by.get(source) === id) return;
    this.drop(source);
    this.by.set(source, id);
    this.on(id, force);
  }
  drop(source: string) {
    if (!this.by.has(source)) return;
    const id = this.by.get(source)!;
    this.by.delete(source);
    if (!this.has(id)) this.off(id);
  }
  /** Nothing is left sounding: the window went, or the part did. */
  clear() {
    for (const s of [...this.by.keys()]) this.drop(s);
  }
  at(source: string) {
    return this.by.get(source);
  }
  has(id: T) {
    for (const v of this.by.values()) if (v === id) return true;
    return false;
  }
}
