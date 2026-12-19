import type { ValueOf } from "./enums";

/**
 * How a truth is answered on screen: typed in a box, or picked from a few options. Dares are never answered
 * in writing. This module is shared so the phone's Send button and the server's check follow one rule.
 */
export const ANSWER_MODE = { TEXT: "text", SINGLE: "single", MULTI: "multi" } as const;
export type AnswerMode = ValueOf<typeof ANSWER_MODE>;

/** Four short options still fit a 320 px phone as a two by two grid. */
export const OPTIONS_MIN = 2;
export const OPTIONS_MAX = 4;
export const OPTION_MAX_CHARS = 28;
export const ANSWER_MAX_CHARS = 140;

export type AnswerOption = { text: string; hinglish: string };

export type AnswerSpec =
  | { mode: typeof ANSWER_MODE.TEXT }
  | { mode: typeof ANSWER_MODE.SINGLE; options: AnswerOption[] }
  | { mode: typeof ANSWER_MODE.MULTI; options: AnswerOption[]; max: number };

/** What a player sends: option positions for a pick, or words for a text box. Never both. */
export type AnswerInput = { choices?: readonly number[] | undefined; text?: string | undefined };

/** An accepted answer as everyone sees it afterwards, kept on the finished turn in both wordings. */
export type RevealedAnswer = {
  question: AnswerOption;
  picked: AnswerOption[];
  /** The typed words; empty for a pick. */
  text: string;
};

/** How many options may be selected at once. */
export function maxChoices(spec: AnswerSpec): number {
  if (spec.mode === ANSWER_MODE.MULTI) return spec.max;
  return spec.mode === ANSWER_MODE.SINGLE ? 1 : 0;
}

/**
 * The cleaned answer, or `null` when it does not fit the question. Word and link filtering is a separate,
 * server-side step: this is only about shape and size.
 */
export function checkAnswer(spec: AnswerSpec, input: AnswerInput): { choices: number[]; text: string } | null {
  if (spec.mode === ANSWER_MODE.TEXT) {
    if (input.choices !== undefined) return null;
    const text = (input.text ?? "").replace(/\s+/g, " ").trim();
    const length = Array.from(text).length;
    return length > 0 && length <= ANSWER_MAX_CHARS ? { choices: [], text } : null;
  }
  if (input.text !== undefined) return null;
  const choices = [...new Set(input.choices ?? [])].sort((a, b) => a - b);
  const inRange = choices.every((choice) => Number.isInteger(choice) && choice >= 0 && choice < spec.options.length);
  const fits = choices.length >= 1 && choices.length <= maxChoices(spec) && choices.length === (input.choices?.length ?? 0);
  return inRange && fits ? { choices, text: "" } : null;
}
