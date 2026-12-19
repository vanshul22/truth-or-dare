import { describe, expect, it } from "vitest";
import { createPromptProvider, matchingPrompts, type Prompt, type PromptQuery } from "./prompts";
import { seededRng } from "./rng";
import { DECK_ID, DIFFICULTY, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE, ROOM_MODE } from "./enums";

let counter = 0;
const prompt = (overrides: Partial<Prompt> = {}): Prompt => ({
  id: `p${++counter}`,
  deck: DECK_ID.FRIENDS_BOLD,
  type: PROMPT_TYPE.TRUTH,
  difficulty: DIFFICULTY.MEDIUM,
  setting: PROMPT_SETTING.ANY,
  audience: PROMPT_AUDIENCE.ALL,
  minPlayers: 2,
  text: "Some prompt text",
  hinglish: "Kuch prompt text",
  answer: null,
  ...overrides,
});

const query = (overrides: Partial<PromptQuery> = {}): PromptQuery => ({
  deck: DECK_ID.FRIENDS_BOLD,
  difficulties: [DIFFICULTY.MEDIUM, DIFFICULTY.HARD, DIFFICULTY.EXTREME],
  type: PROMPT_TYPE.TRUTH,
  isAdult: false,
  mode: ROOM_MODE.REMOTE,
  playerCount: 4,
  usedIds: new Set(),
  ...overrides,
});

describe("matchingPrompts", () => {
  it("filters by deck, type and difficulty", () => {
    const wanted = prompt();
    const pool = [
      wanted,
      prompt({ deck: DECK_ID.GROUP_BOLD }),
      prompt({ type: PROMPT_TYPE.DARE }),
      prompt({ difficulty: DIFFICULTY.EASY }),
    ];
    expect(matchingPrompts(pool, query())).toEqual([wanted]);
  });

  it("uses adult prompts only in 18+ rooms", () => {
    const normal = prompt();
    const adult = prompt({ audience: PROMPT_AUDIENCE.ADULT });
    expect(matchingPrompts([normal, adult], query({ isAdult: false }))).toEqual([normal]);
    expect(matchingPrompts([normal, adult], query({ isAdult: true }))).toEqual([normal, adult]);
  });

  it("never serves an adult-only deck to a non-18+ room, whatever the prompt flags say", () => {
    const sneaky = prompt({ deck: DECK_ID.COUPLES_BOLD, audience: PROMPT_AUDIENCE.ALL });
    expect(matchingPrompts([sneaky], query({ deck: DECK_ID.COUPLES_BOLD, isAdult: false }))).toEqual([]);
    expect(matchingPrompts([sneaky], query({ deck: DECK_ID.COUPLES_BOLD, isAdult: true }))).toEqual([sneaky]);
  });

  it("matches the setting to the room mode", () => {
    const any = prompt();
    const inPerson = prompt({ setting: PROMPT_SETTING.IN_PERSON });
    const remote = prompt({ setting: PROMPT_SETTING.REMOTE });
    const pool = [any, inPerson, remote];
    expect(matchingPrompts(pool, query({ mode: ROOM_MODE.LOCAL }))).toEqual([any, inPerson]);
    expect(matchingPrompts(pool, query({ mode: ROOM_MODE.REMOTE }))).toEqual([any, remote]);
    expect(matchingPrompts(pool, query({ mode: ROOM_MODE.MIXED }))).toEqual([any]);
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
    const provider = createPromptProvider([truth, prompt({ type: PROMPT_TYPE.DARE })]);
    const result = provider.draw(query({ usedIds: new Set([truth.id]) }), seededRng(1));
    expect(result!.exhaustedIds).toEqual([truth.id]);
  });

  it("returns null when nothing matches", () => {
    expect(createPromptProvider([]).draw(query(), seededRng(1))).toBeNull();
    expect(createPromptProvider([prompt({ audience: PROMPT_AUDIENCE.ADULT })]).draw(query(), seededRng(1))).toBeNull();
  });
});
