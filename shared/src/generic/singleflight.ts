/**
 * Generic in-process request coalescer (inspired by Go's `x/sync/singleflight`).
 * Ensures concurrent callers requesting the same `key` share a single in-flight
 * async execution (e.g., OAuth token refreshes, eBay public key fetches).
 */
export class Singleflight<T = unknown> {
  private readonly inflight = new Map<string, Promise<T>>();

  run(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) {
      return existing;
    }
    const promise = Promise.resolve()
      .then(fn)
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, promise);
    return promise;
  }

  get activeCount(): number {
    return this.inflight.size;
  }
}
