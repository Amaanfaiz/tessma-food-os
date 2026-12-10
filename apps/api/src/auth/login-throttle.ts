export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;

interface Entry {
  failures: number;
  windowStart: number;
}

/**
 * Slows down password guessing: after MAX_FAILURES failed sign-ins for one email within
 * WINDOW_MS, that email is blocked until the window ends (even with the right password).
 * In memory, so per API instance: move to Redis before running several instances.
 */
export class LoginThrottle {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Milliseconds until the email may try again, or 0 if it may try now. */
  retryAfterMs(key: string): number {
    const entry = this.current(key);
    if (!entry || entry.failures < MAX_FAILURES) return 0;
    return entry.windowStart + WINDOW_MS - this.now();
  }

  recordFailure(key: string): void {
    const entry = this.current(key);
    if (entry) entry.failures += 1;
    else this.entries.set(key, { failures: 1, windowStart: this.now() });
    if (this.entries.size > 10_000) this.prune();
  }

  recordSuccess(key: string): void {
    this.entries.delete(key);
  }

  private current(key: string): Entry | undefined {
    const entry = this.entries.get(key);
    if (entry && this.now() - entry.windowStart >= WINDOW_MS) {
      this.entries.delete(key);
      return undefined;
    }
    return entry;
  }

  private prune(): void {
    for (const key of this.entries.keys()) this.current(key);
  }
}
