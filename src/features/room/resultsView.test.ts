import { describe, expect, it } from "vitest";
import type { PublicPlayer } from "../../../shared/protocol/snapshot";
import { joinNames, placesOf, rankPlayers, winnersOf } from "./resultsView";

const player = (id: string, seat: number, stats: Partial<PublicPlayer["stats"]> = {}): PublicPlayer =>
  ({ id, seat, nickname: id.toUpperCase(), stats: { turns: 0, truths: 0, dares: 0, done: 0, passed: 0, skipped: 0, absent: 0, ...stats } }) as PublicPlayer;

describe("results", () => {
  it("ranks by challenges done, then fewer passes, then fewer skips, then seat", () => {
    const ranked = rankPlayers([player("a", 0, { done: 2 }), player("b", 1, { done: 3, passed: 1 }), player("c", 2, { done: 3 }), player("d", 3, { done: 2, skipped: 1 })]);
    expect(ranked.map((p) => p.id)).toEqual(["c", "b", "a", "d"]);
  });

  it("gives equal scores the same place and skips the next one", () => {
    const ranked = rankPlayers([player("a", 0, { done: 2 }), player("b", 1, { done: 2 }), player("c", 2, { done: 1 })]);
    expect(placesOf(ranked)).toEqual([1, 1, 3]);
  });

  it("names every player sharing first place, and nobody when nothing was finished", () => {
    expect(winnersOf([player("a", 0, { done: 2 }), player("b", 1, { done: 2 }), player("c", 2, { done: 1 })]).map((p) => p.id)).toEqual(["a", "b"]);
    expect(winnersOf([player("a", 0), player("b", 1)])).toEqual([]);
    expect(winnersOf([])).toEqual([]);
  });

  it("joins names in plain English", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["A"])).toBe("A");
    expect(joinNames(["A", "B"])).toBe("A and B");
    expect(joinNames(["A", "B", "C"])).toBe("A, B and C");
  });
});
