import { describe, expect, it } from "vitest";
import { cryptoRng, pickOne, randomInt, seededRng } from "./rng";

describe("seededRng", () => {
  it("is reproducible and stays in [0, 1)", () => {
    const a = seededRng(42);
    const b = seededRng(42);
    for (let i = 0; i < 1000; i++) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("differs between seeds", () => {
    expect(seededRng(1)()).not.toBe(seededRng(2)());
  });
});

describe("cryptoRng", () => {
  it("returns values in [0, 1)", () => {
    const rng = cryptoRng();
    for (let i = 0; i < 100; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("randomInt and pickOne", () => {
  it("covers the whole range roughly uniformly", () => {
    const rng = seededRng(7);
    const counts = Array.from({ length: 5 }, () => 0);
    for (let i = 0; i < 5000; i++) counts[randomInt(rng, 5)]!++;
    for (const count of counts) expect(count).toBeGreaterThan(800);
  });

  it("never returns the exclusive maximum, even when rng returns just under 1", () => {
    expect(randomInt(() => 0.999999999999, 3)).toBe(2);
  });

  it("rejects invalid sizes", () => {
    expect(() => randomInt(Math.random, 0)).toThrow(RangeError);
    expect(() => randomInt(Math.random, 1.5)).toThrow(RangeError);
    expect(() => pickOne(Math.random, [])).toThrow(RangeError);
  });

  it("picks an element of the array", () => {
    expect(["a", "b", "c"]).toContain(pickOne(seededRng(3), ["a", "b", "c"]));
  });
});
