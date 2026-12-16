/** Coordinates replaceable asynchronous requests and rejects stale completions. */

/** Tracks one replaceable operation. A stale completion cannot clear a newer request. */
export class LatestRequest {
  private active?: AbortController;

  constructor(private readonly Controller: typeof AbortController = AbortController) {}

  get pending(): boolean {
    return this.active !== undefined;
  }

  begin(): AbortSignal {
    const previous = this.active;
    const next = this.active = new this.Controller();
    previous?.abort();
    return next.signal;
  }

  finish(signal: AbortSignal): boolean {
    if (signal !== this.active?.signal) return false;
    this.active = undefined;
    return true;
  }

  cancel(): void {
    const previous = this.active;
    this.active = undefined;
    previous?.abort();
  }
}
