import { ANSWER_MODE } from "./answers";
import { DECK_ID, DIFFICULTY, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE, PROMPT_TYPE_RULE, type DeckId, type PromptType, type PromptTypeRule, type ValueOf } from "./enums";
import type { DrawResult, Prompt } from "./prompts";
import { pickOne, type Rng } from "./rng";

/**
 * The host's own questions. They live only in the room they were typed in: they are not part of the shared room
 * data, they are not logged, and they are deleted with the room. This module has no Zod import so the browser
 * can use the same limits and wording rules as the server.
 */

export type CustomQuestion = { id: string; type: PromptType; text: string };

export const CUSTOM_QUESTION_MAX = 40;
export const CUSTOM_QUESTION_MIN_CHARS = 4;
export const CUSTOM_QUESTION_MAX_CHARS = 160;
/** What the wire accepts before trimming; the real limit is `CUSTOM_QUESTION_MAX_CHARS` after whitespace is cleaned. */
export const QUESTION_INPUT_MAX_CHARS = 400;

/** Why a question was not added. */
export const QUESTION_REFUSAL = { TOO_SHORT: "too-short", TOO_LONG: "too-long", TOO_MANY: "too-many", BLOCKED: "blocked" } as const;
export type QuestionRefusal = ValueOf<typeof QUESTION_REFUSAL>;

export type CleanedQuestion = { ok: true; text: string } | { ok: false; reason: QuestionRefusal };

/** Collapses runs of whitespace and checks the length. Links and blocked words are checked by the server. */
export function cleanQuestionText(raw: string): CleanedQuestion {
  const text = raw.replace(/\s+/g, " ").trim();
  const length = Array.from(text).length;
  if (length < CUSTOM_QUESTION_MIN_CHARS) return { ok: false, reason: QUESTION_REFUSAL.TOO_SHORT };
  if (length > CUSTOM_QUESTION_MAX_CHARS) return { ok: false, reason: QUESTION_REFUSAL.TOO_LONG };
  return { ok: true, text };
}

/** The prompt types the room's rule lets players pick. */
export function typesAllowed(rule: PromptTypeRule): PromptType[] {
  if (rule === PROMPT_TYPE_RULE.TRUTH) return [PROMPT_TYPE.TRUTH];
  if (rule === PROMPT_TYPE_RULE.DARE) return [PROMPT_TYPE.DARE];
  return [PROMPT_TYPE.TRUTH, PROMPT_TYPE.DARE];
}

/** The types the room needs but the list does not have yet (empty when the list is enough to play). */
export function missingTypes(questions: readonly CustomQuestion[], rule: PromptTypeRule): PromptType[] {
  return typesAllowed(rule).filter((type) => !questions.some((question) => question.type === type));
}

export function countQuestions(questions: readonly CustomQuestion[]): { truths: number; dares: number } {
  return {
    truths: questions.filter((question) => question.type === PROMPT_TYPE.TRUTH).length,
    dares: questions.filter((question) => question.type === PROMPT_TYPE.DARE).length,
  };
}

/** A custom question as the game's usual prompt. There is no Hinglish wording: both languages show the host's text. */
export function toPrompt(question: CustomQuestion, deck: DeckId = DECK_ID.FRIENDS_NORMAL): Prompt {
  return {
    id: question.id,
    deck,
    type: question.type,
    difficulty: DIFFICULTY.EASY,
    setting: PROMPT_SETTING.ANY,
    audience: PROMPT_AUDIENCE.ALL,
    minPlayers: 1,
    text: question.text,
    hinglish: question.text,
    // A truth is answered in a box; a dare is just done.
    answer: question.type === PROMPT_TYPE.TRUTH ? { mode: ANSWER_MODE.TEXT } : null,
  };
}

/** Draws an unused question of this type; when all were used, starts the list again (same rule as the decks). */
export function drawCustom(questions: readonly CustomQuestion[], type: PromptType, usedIds: ReadonlySet<string>, rng: Rng, deck: DeckId): DrawResult | null {
  const pool = questions.filter((question) => question.type === type);
  if (pool.length === 0) return null;
  const unused = pool.filter((question) => !usedIds.has(question.id));
  if (unused.length > 0) return { prompt: toPrompt(pickOne(rng, unused), deck), exhaustedIds: [] };
  return { prompt: toPrompt(pickOne(rng, pool), deck), exhaustedIds: pool.map((question) => question.id) };
}
