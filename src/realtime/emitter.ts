/** A tiny observable state holder for `useSyncExternalStore`: the state object is replaced on every change. */
export class Emitter<T extends object> {
  private listeners = new Set<() => void>();
  protected state: T;

  constructor(initial: T) {
    this.state = initial;
  }

  readonly getState = (): T => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  protected set(patch: Partial<T>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of [...this.listeners]) listener();
  }
}
