import { describe, expect, it } from "vitest";
import { ANSWER_MAX_CHARS, ANSWER_MODE, checkAnswer, maxChoices, type AnswerSpec } from "./answers";

const options = ["Tea", "Coffee", "Juice"].map((text) => ({ text, hinglish: `${text} hi` }));
const TEXT: AnswerSpec = { mode: ANSWER_MODE.TEXT };
const SINGLE: AnswerSpec = { mode: ANSWER_MODE.SINGLE, options };
const MULTI: AnswerSpec = { mode: ANSWER_MODE.MULTI, options, max: 2 };

describe("checkAnswer: a text box", () => {
  it("trims and collapses spaces", () => {
    expect(checkAnswer(TEXT, { text: "  my   dog  " })).toEqual({ choices: [], text: "my dog" });
  });
  it("refuses nothing, too much, and picks", () => {
    expect(checkAnswer(TEXT, { text: "   " })).toBeNull();
    expect(checkAnswer(TEXT, {})).toBeNull();
    expect(checkAnswer(TEXT, { text: "x".repeat(ANSWER_MAX_CHARS) })).not.toBeNull();
    expect(checkAnswer(TEXT, { text: "x".repeat(ANSWER_MAX_CHARS + 1) })).toBeNull();
    expect(checkAnswer(TEXT, { text: "hi", choices: [0] })).toBeNull();
  });
});

describe("checkAnswer: options", () => {
  it("takes exactly one for a single pick", () => {
    expect(checkAnswer(SINGLE, { choices: [1] })).toEqual({ choices: [1], text: "" });
    expect(checkAnswer(SINGLE, { choices: [] })).toBeNull();
    expect(checkAnswer(SINGLE, { choices: [0, 1] })).toBeNull();
  });
  it("takes up to the limit for a multiple pick, in option order", () => {
    expect(checkAnswer(MULTI, { choices: [2, 0] })).toEqual({ choices: [0, 2], text: "" });
    expect(checkAnswer(MULTI, { choices: [0, 1, 2] })).toBeNull();
  });
  it("refuses unknown positions, repeats and typed words", () => {
    expect(checkAnswer(SINGLE, { choices: [3] })).toBeNull();
    expect(checkAnswer(SINGLE, { choices: [-1] })).toBeNull();
    expect(checkAnswer(MULTI, { choices: [1, 1] })).toBeNull();
    expect(checkAnswer(SINGLE, { choices: [0], text: "tea" })).toBeNull();
    expect(checkAnswer(SINGLE, { text: "tea" })).toBeNull();
  });
  it("says how many may be selected", () => {
    expect([maxChoices(TEXT), maxChoices(SINGLE), maxChoices(MULTI)]).toEqual([0, 1, 2]);
  });
});
