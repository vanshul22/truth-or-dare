/**
 * Random source injected into the engine. Returns a float in [0, 1).
 * Production uses a cryptographic source; tests use a seeded generator so
 * every game is reproducible.
 */
export type Rng = () => number;

/** Cryptographically strong [0, 1) using 32 random bits (rejection-free; bias is negligible at this range). */
export function cryptoRng(): Rng {
  return () => {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return (buffer[0] ?? 0) / 0x1_0000_0000;
  };
}

/** Small, fast, seedable generator for tests (mulberry32). */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

/** Uniform integer in [0, maxExclusive). */
export function randomInt(rng: Rng, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`randomInt needs a positive integer, got ${maxExclusive}`);
  }
  return Math.min(maxExclusive - 1, Math.floor(rng() * maxExclusive));
}

/** Uniformly picks one element. The array must not be empty. */
export function pickOne<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new RangeError("pickOne needs a non-empty array");
  return items[randomInt(rng, items.length)] as T;
}
