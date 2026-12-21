import { describe, expect, it } from "vitest";
import { countQuestions, CUSTOM_QUESTION_MAX_CHARS, cleanQuestionText, drawCustom, missingTypes, QUESTION_REFUSAL, toPrompt, typesAllowed, type CustomQuestion } from "./custom-questions";
import { DECK_ID, PROMPT_TYPE, PROMPT_TYPE_RULE } from "./enums";
import { seededRng } from "./rng";

const truth = (id: string, text = `Truth ${id} for you`): CustomQuestion => ({ id, type: PROMPT_TYPE.TRUTH, text });
const dare = (id: string, text = `Dare ${id} for you`): CustomQuestion => ({ id, type: PROMPT_TYPE.DARE, text });

describe("cleanQuestionText", () => {
  it("collapses spaces and trims", () => {
    expect(cleanQuestionText("  Who   is\nfunniest? ")).toEqual({ ok: true, text: "Who is funniest?" });
  });
  it("refuses very short and very long text", () => {
    expect(cleanQuestionText("  hi ")).toEqual({ ok: false, reason: QUESTION_REFUSAL.TOO_SHORT });
    expect(cleanQuestionText("x".repeat(CUSTOM_QUESTION_MAX_CHARS + 1))).toEqual({ ok: false, reason: QUESTION_REFUSAL.TOO_LONG });
    expect(cleanQuestionText("x".repeat(CUSTOM_QUESTION_MAX_CHARS)).ok).toBe(true);
  });
  it("counts emoji as one character each", () => {
    expect(cleanQuestionText("😀".repeat(CUSTOM_QUESTION_MAX_CHARS)).ok).toBe(true);
  });
});

describe("what a list needs", () => {
  it("follows the truth-or-dare rule", () => {
    expect(typesAllowed(PROMPT_TYPE_RULE.BOTH)).toEqual([PROMPT_TYPE.TRUTH, PROMPT_TYPE.DARE]);
    expect(typesAllowed(PROMPT_TYPE_RULE.TRUTH)).toEqual([PROMPT_TYPE.TRUTH]);
    expect(missingTypes([truth("a")], PROMPT_TYPE_RULE.BOTH)).toEqual([PROMPT_TYPE.DARE]);
    expect(missingTypes([truth("a")], PROMPT_TYPE_RULE.TRUTH)).toEqual([]);
    expect(missingTypes([], PROMPT_TYPE_RULE.DARE)).toEqual([PROMPT_TYPE.DARE]);
  });
  it("counts each kind", () => {
    expect(countQuestions([truth("a"), dare("b"), dare("c")])).toEqual({ truths: 1, dares: 2 });
  });
});

describe("drawCustom", () => {
  it("returns null when the list has none of that kind", () => {
    expect(drawCustom([truth("a")], PROMPT_TYPE.DARE, new Set(), seededRng(1), DECK_ID.FRIENDS_NORMAL)).toBeNull();
  });
  it("prefers unused questions", () => {
    const result = drawCustom([truth("a"), truth("b")], PROMPT_TYPE.TRUTH, new Set(["a"]), seededRng(1), DECK_ID.FRIENDS_NORMAL)!;
    expect(result.prompt.id).toBe("b");
    expect(result.exhaustedIds).toEqual([]);
  });
  it("starts over, naming what to forget, when all were used", () => {
    const result = drawCustom([truth("a"), truth("b")], PROMPT_TYPE.TRUTH, new Set(["a", "b"]), seededRng(1), DECK_ID.FRIENDS_NORMAL)!;
    expect([...result.exhaustedIds].sort()).toEqual(["a", "b"]);
  });
  it("turns a question into a prompt with the same words in both languages", () => {
    expect(toPrompt(dare("d"))).toMatchObject({ text: "Dare d for you", hinglish: "Dare d for you", answer: null });
  });
});
