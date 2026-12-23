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

/**
 * What a per-address limit counts by. An IPv4 address is used whole; an IPv6 one by its /64 network,
 * because one connection is usually handed a whole /64 and can pick a new address for every request.
 */
export function clientKey(address: string): string {
  if (!address.includes(":")) return address;
  const [head = "", tail] = address.toLowerCase().split("::");
  const left = head === "" ? [] : head.split(":");
  const right = tail === undefined || tail === "" ? [] : tail.split(":");
  const gap = tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...gap, ...right].slice(0, 4).join(":");
}
