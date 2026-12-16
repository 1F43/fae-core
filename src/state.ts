/** Provides controlled values and exports shared state helpers. */

export { LatestRequest } from './latestRequest.js';
export { selectKey, selectRange } from './selection.js';

/** An omitted value releases control at the last supplied value. Defaults only seed the initial state. */
export class ControllableValue<T> {
  private controlled = false;

  constructor(private current: T) {}

  get value(): T {
    return this.current;
  }

  sync(value: T | undefined): T {
    this.controlled = value !== undefined;
    if (value !== undefined) this.current = value;
    return this.current;
  }

  /** Returns true when the owner can apply the change locally. */
  set(value: T): boolean {
    if (this.controlled) return false;
    this.current = value;
    return true;
  }
}
