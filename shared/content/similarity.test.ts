import { describe, expect, it } from "vitest";
import { jaccard, normalizeForComparison, trigrams } from "./similarity";

describe("normalizeForComparison", () => {
  it("ignores case, punctuation, apostrophes and spacing", () => {
    expect(normalizeForComparison("Who's your   CRUSH?!")).toBe("whos your crush");
    expect(normalizeForComparison("Who’s your crush")).toBe("whos your crush");
  });

  it("folds full-width characters", () => {
    expect(normalizeForComparison("ＡＢＣ")).toBe("abc");
  });
});

describe("trigrams", () => {
  it("makes every three-character window", () => {
    expect([...trigrams("abcd")].sort()).toEqual(["abc", "bcd"]);
  });

  it("keeps a short text as one window and an empty one as none", () => {
    expect([...trigrams("hi")]).toEqual(["hi"]);
    expect(trigrams("?!").size).toBe(0);
  });
});

describe("jaccard", () => {
  it("is 1 for identical sets and 0 for disjoint ones", () => {
    expect(jaccard(new Set(["a", "b"]), new Set(["a", "b"]))).toBe(1);
    expect(jaccard(new Set(["a"]), new Set(["b"]))).toBe(0);
  });

  it("counts shared over combined items, whichever set is larger", () => {
    const a = new Set(["a", "b", "c"]);
    const b = new Set(["b", "c", "d", "e"]);
    expect(jaccard(a, b)).toBeCloseTo(2 / 5);
    expect(jaccard(b, a)).toBeCloseTo(2 / 5);
  });

  it("treats two empty sets as identical", () => {
    expect(jaccard(new Set(), new Set())).toBe(1);
  });
});
