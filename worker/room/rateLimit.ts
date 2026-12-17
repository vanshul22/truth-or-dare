/** Small, pure rate limiters. Time is passed in, so they are trivial to test. */

/** Allows bursts up to `capacity`, refilling `refillPerSecond` tokens per second. */
export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    now: number,
  ) {
    this.tokens = capacity;
    this.last = now;
  }

  /** Spends one token if there is one. */
  take(now: number): boolean {
    this.tokens = Math.min(this.capacity, this.tokens + ((now - this.last) / 1000) * this.refillPerSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** At most `limit` events in any `windowMs`. */
export class SlidingWindow {
  private events: number[] = [];

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Records an event and says whether it is within the limit (a refused event is not recorded). */
  allow(now: number): boolean {
    const cutoff = now - this.windowMs;
    this.events = this.events.filter((at) => at > cutoff);
    if (this.events.length >= this.limit) return false;
    this.events.push(now);
    return true;
  }
}
