import { describe, expect, it } from "vitest";
import { DECK_ID, DIFFICULTY, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE } from "../game/enums";
import { ANSWER_MODE, OPTION_MAX_CHARS } from "../game/answers";
import { blocklistSchema, contentPromptSchema, deckFileSchema, toEnginePrompt, TEXT_MAX_LENGTH, TEXT_MIN_LENGTH } from "./schema";

const valid = {
  id: "friends-normal-t-001",
  type: PROMPT_TYPE.TRUTH,
  difficulty: DIFFICULTY.EASY,
  setting: PROMPT_SETTING.ANY,
  audience: PROMPT_AUDIENCE.ALL,
  minPlayers: 2,
  text: "What is your favourite childhood snack?",
  hinglish: "Bachpan ka tumhara favourite snack kya tha?",
  tags: ["food"],
  rev: 1,
};

const withText = (text: string) => contentPromptSchema.safeParse({ ...valid, text }).success;

describe("contentPromptSchema", () => {
  it("accepts a well-formed prompt", () => {
    expect(contentPromptSchema.safeParse(valid).success).toBe(true);
  });

  it("enforces the text length window in characters", () => {
    expect(withText("x".repeat(TEXT_MIN_LENGTH - 2) + "?")).toBe(false);
    expect(withText("x".repeat(TEXT_MIN_LENGTH - 1) + "?")).toBe(true);
    expect(withText("x".repeat(TEXT_MAX_LENGTH - 1) + "?")).toBe(true);
    expect(withText("x".repeat(TEXT_MAX_LENGTH) + "?")).toBe(false);
  });

  it("counts an emoji as one character", () => {
    expect(withText("😀".repeat(TEXT_MIN_LENGTH - 1) + "!")).toBe(true);
  });

  it("rejects stray whitespace, invisible characters and a missing full stop", () => {
    expect(withText(" What is your favourite snack?")).toBe(false);
    expect(withText("What is  your favourite snack?")).toBe(false);
    expect(withText("What is your​favourite snack?")).toBe(false);
    expect(withText("What is your favourite snack")).toBe(false);
  });

  it("accepts closing quotes and brackets after the final punctuation", () => {
    expect(withText('Say "I am the best singer here."')).toBe(true);
    expect(withText("Tell us your best secret (the real one!)")).toBe(true);
  });

  it("rejects bad ids, tags, players and revisions, and unknown keys", () => {
    for (const bad of [
      { id: "Bad Id" },
      { id: "ab" },
      { tags: ["UPPER"] },
      { tags: ["a", "b", "c", "d", "e", "f"] },
      { minPlayers: 1 },
      { minPlayers: 17 },
      { rev: 0 },
      { difficulty: "impossible" },
      { extra: true },
    ]) {
      expect(contentPromptSchema.safeParse({ ...valid, ...bad }).success).toBe(false);
    }
  });
});

describe("deckFileSchema", () => {
  it("needs a known deck", () => {
    expect(deckFileSchema.safeParse({ deck: DECK_ID.GROUP_BOLD, prompts: [] }).success).toBe(true);
    expect(deckFileSchema.safeParse({ deck: "mystery", prompts: [] }).success).toBe(false);
  });
});

describe("blocklistSchema", () => {
  it("needs all three lists", () => {
    expect(blocklistSchema.safeParse({ banned: { x: ["term"] }, adultOnly: [], contact: [] }).success).toBe(true);
    expect(blocklistSchema.safeParse({ banned: {}, adultOnly: [] }).success).toBe(false);
  });
});

describe("toEnginePrompt", () => {
  it("drops editorial fields and adds the deck", () => {
    expect(toEnginePrompt(DECK_ID.FRIENDS_NORMAL, valid)).toEqual({
      id: valid.id,
      deck: DECK_ID.FRIENDS_NORMAL,
      type: valid.type,
      difficulty: valid.difficulty,
      setting: valid.setting,
      audience: valid.audience,
      minPlayers: valid.minPlayers,
      text: valid.text,
      hinglish: valid.hinglish,
      answer: { mode: ANSWER_MODE.TEXT },
    });
  });

  it("gives a truth its options, and a dare no answer at all", () => {
    const answer = { mode: ANSWER_MODE.SINGLE, options: [{ text: "Tea", hinglish: "Chai" }, { text: "Coffee", hinglish: "Coffee" }] };
    expect(toEnginePrompt(DECK_ID.FRIENDS_NORMAL, { ...valid, answer }).answer).toEqual(answer);
    expect(toEnginePrompt(DECK_ID.FRIENDS_NORMAL, { ...valid, type: PROMPT_TYPE.DARE }).answer).toBeNull();
  });
});

describe("answer options", () => {
  const option = (text: string) => ({ text, hinglish: text });
  const accepts = (answer: unknown) => contentPromptSchema.safeParse({ ...valid, answer }).success;

  it("needs two to four short options", () => {
    const single = (options: unknown[]) => ({ mode: ANSWER_MODE.SINGLE, options });
    expect(accepts(single([option("Tea"), option("Coffee")]))).toBe(true);
    expect(accepts(single([option("Tea")]))).toBe(false);
    expect(accepts(single(["a", "b", "c", "d", "e"].map(option)))).toBe(false);
    expect(accepts(single([option("Tea"), option("x".repeat(OPTION_MAX_CHARS + 1))]))).toBe(false);
  });

  it("needs a sensible limit for a multiple pick", () => {
    const multi = (max: number) => ({ mode: ANSWER_MODE.MULTI, max, options: [option("Tea"), option("Coffee")] });
    expect(accepts(multi(2))).toBe(true);
    expect(accepts(multi(1))).toBe(false);
    expect(accepts(multi(3))).toBe(false);
  });
});
