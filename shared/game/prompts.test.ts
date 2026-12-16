import { describe, expect, it } from "vitest";
import { createPromptProvider, matchingPrompts, type Prompt, type PromptQuery } from "./prompts";
import { seededRng } from "./rng";

let counter = 0;
const prompt = (overrides: Partial<Prompt> = {}): Prompt => ({
  id: `p${++counter}`,
  deck: "friends-bold",
  type: "truth",
  difficulty: "medium",
  setting: "any",
  audience: "all",
  minPlayers: 2,
  text: "Some prompt text",
  ...overrides,
});

const query = (overrides: Partial<PromptQuery> = {}): PromptQuery => ({
  deck: "friends-bold",
  difficulties: ["medium", "hard", "extreme"],
  type: "truth",
  isAdult: false,
  mode: "remote",
  playerCount: 4,
  usedIds: new Set(),
  ...overrides,
});

describe("matchingPrompts", () => {
  it("filters by deck, type and difficulty", () => {
    const wanted = prompt();
    const pool = [
      wanted,
      prompt({ deck: "group-bold" }),
      prompt({ type: "dare" }),
      prompt({ difficulty: "easy" }),
    ];
    expect(matchingPrompts(pool, query())).toEqual([wanted]);
  });

  it("uses adult prompts only in 18+ rooms", () => {
    const normal = prompt();
    const adult = prompt({ audience: "adult" });
    expect(matchingPrompts([normal, adult], query({ isAdult: false }))).toEqual([normal]);
    expect(matchingPrompts([normal, adult], query({ isAdult: true }))).toEqual([normal, adult]);
  });

  it("never serves an adult-only deck to a non-18+ room, whatever the prompt flags say", () => {
    const sneaky = prompt({ deck: "couples-bold", audience: "all" });
    expect(matchingPrompts([sneaky], query({ deck: "couples-bold", isAdult: false }))).toEqual([]);
    expect(matchingPrompts([sneaky], query({ deck: "couples-bold", isAdult: true }))).toEqual([sneaky]);
  });

  it("matches the setting to the room mode", () => {
    const any = prompt();
    const inPerson = prompt({ setting: "in-person" });
    const remote = prompt({ setting: "remote" });
    const pool = [any, inPerson, remote];
    expect(matchingPrompts(pool, query({ mode: "local" }))).toEqual([any, inPerson]);
    expect(matchingPrompts(pool, query({ mode: "remote" }))).toEqual([any, remote]);
    expect(matchingPrompts(pool, query({ mode: "mixed" }))).toEqual([any]);
  });

  it("respects the minimum player count", () => {
    const needsFour = prompt({ minPlayers: 4 });
    expect(matchingPrompts([needsFour], query({ playerCount: 3 }))).toEqual([]);
    expect(matchingPrompts([needsFour], query({ playerCount: 4 }))).toEqual([needsFour]);
  });
});

describe("createPromptProvider", () => {
  it("never repeats a prompt until the pool is used up, then resets", () => {
    const pool = [prompt(), prompt(), prompt()];
    const provider = createPromptProvider(pool);
    const rng = seededRng(11);
    const used = new Set<string>();

    for (let i = 0; i < 3; i++) {
      const result = provider.draw(query({ usedIds: used }), rng);
      expect(result).not.toBeNull();
      expect(result!.exhaustedIds).toEqual([]);
      expect(used.has(result!.prompt.id)).toBe(false);
      used.add(result!.prompt.id);
    }

    const fourth = provider.draw(query({ usedIds: used }), rng);
    expect([...fourth!.exhaustedIds].sort()).toEqual(pool.map((p) => p.id).sort());
  });

  it("only treats the matching pool as exhausted, not unrelated used prompts", () => {
    const truth = prompt();
    const provider = createPromptProvider([truth, prompt({ type: "dare" })]);
    const result = provider.draw(query({ usedIds: new Set([truth.id]) }), seededRng(1));
    expect(result!.exhaustedIds).toEqual([truth.id]);
  });

  it("returns null when nothing matches", () => {
    expect(createPromptProvider([]).draw(query(), seededRng(1))).toBeNull();
    expect(createPromptProvider([prompt({ audience: "adult" })]).draw(query(), seededRng(1))).toBeNull();
  });
});
