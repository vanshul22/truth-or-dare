import { z } from "zod";
import { ANSWER_MODE, OPTION_MAX_CHARS, OPTIONS_MAX, OPTIONS_MIN, type AnswerSpec } from "../game/answers";
import { HARD_MAX_PLAYERS, MIN_PLAYERS } from "../game/constants";
import { DECK_ID, DIFFICULTY, PROMPT_AUDIENCE, PROMPT_SETTING, PROMPT_TYPE } from "../game/enums";
import type { Prompt } from "../game/prompts";

/** Authoring rules for prompt text. The same numbers appear in `content/GUIDELINES.md`. */
export const TEXT_MIN_LENGTH = 12;
export const TEXT_MAX_LENGTH = 180;
export const TAGS_MAX = 5;

/** Lower-case words and digits joined by single hyphens. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const TERMINAL_PUNCTUATION = /[.?!…]["')\]]?$/;

const codePointLength = (value: string) => Array.from(value).length;

const textSchema = z
  .string()
  .refine((text) => text === text.trim(), "must not start or end with whitespace")
  .refine((text) => !/\s{2,}/.test(text), "must not contain repeated whitespace")
  .refine((text) => !CONTROL_CHARACTERS.test(text), "must not contain control or invisible characters")
  .refine((text) => codePointLength(text) >= TEXT_MIN_LENGTH, `must be at least ${TEXT_MIN_LENGTH} characters`)
  .refine((text) => codePointLength(text) <= TEXT_MAX_LENGTH, `must be at most ${TEXT_MAX_LENGTH} characters`)
  .refine((text) => TERMINAL_PUNCTUATION.test(text), "must end with . ? ! or …");

const optionText = z
  .string()
  .refine((text) => text === text.trim() && !/\s{2,}/.test(text), "must not have extra spaces")
  .refine((text) => !CONTROL_CHARACTERS.test(text), "must not contain control or invisible characters")
  .refine((text) => codePointLength(text) >= 1 && codePointLength(text) <= OPTION_MAX_CHARS, `must be 1 to ${OPTION_MAX_CHARS} characters`);
const optionList = z.array(z.strictObject({ text: optionText, hinglish: optionText })).min(OPTIONS_MIN).max(OPTIONS_MAX);

/** Options for a truth that can be answered by picking. A truth without this gets a text box. */
const answerSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal(ANSWER_MODE.SINGLE), options: optionList }),
  z
    .strictObject({ mode: z.literal(ANSWER_MODE.MULTI), options: optionList, max: z.number().int().min(2).max(OPTIONS_MAX) })
    .refine((answer) => answer.max <= answer.options.length, "max cannot exceed the number of options"),
]);

/** One authored prompt. `deck` comes from the file it lives in. */
export const contentPromptSchema = z
  .object({
    id: z.string().regex(SLUG).min(3).max(48),
    type: z.enum(PROMPT_TYPE),
    difficulty: z.enum(DIFFICULTY),
    setting: z.enum(PROMPT_SETTING),
    audience: z.enum(PROMPT_AUDIENCE),
    minPlayers: z.number().int().min(MIN_PLAYERS).max(HARD_MAX_PLAYERS),
    text: textSchema,
    /** The same prompt in Hinglish: Hindi written in Roman letters, the way friends text each other. */
    hinglish: textSchema,
    answer: answerSchema.optional(),
    tags: z.array(z.string().regex(SLUG).max(24)).max(TAGS_MAX),
    /** Bumped whenever the wording changes; the id stays stable so no-repeat history keeps working. */
    rev: z.number().int().min(1),
  })
  .strict();
export type ContentPrompt = z.infer<typeof contentPromptSchema>;

export const deckFileSchema = z
  .object({
    deck: z.enum(DECK_ID),
    prompts: z.array(contentPromptSchema),
  })
  .strict();
export type DeckFile = z.infer<typeof deckFileSchema>;

/** The shape of `content/blocklist.json`. Every list holds lower-case words or phrases; a trailing `*` matches any word ending. */
export const blocklistSchema = z
  .object({
    /** Never allowed anywhere, in any room: category name -> terms. */
    banned: z.record(z.string(), z.array(z.string().min(2))),
    /** Allowed only in prompts whose audience is `adult`. */
    adultOnly: z.array(z.string().min(2)),
    /** Need people in the same room, so the prompt's setting must be `in-person`. */
    contact: z.array(z.string().min(2)),
  })
  .strict();
export type Blocklist = z.infer<typeof blocklistSchema>;

function answerOf(prompt: ContentPrompt): AnswerSpec | null {
  if (prompt.type !== PROMPT_TYPE.TRUTH) return null;
  return prompt.answer ?? { mode: ANSWER_MODE.TEXT };
}

/** The engine's view of an authored prompt: the deck is filled in and editorial fields are dropped. */
export function toEnginePrompt(deck: DeckFile["deck"], prompt: ContentPrompt): Prompt {
  return {
    id: prompt.id,
    deck,
    type: prompt.type,
    difficulty: prompt.difficulty,
    setting: prompt.setting,
    audience: prompt.audience,
    minPlayers: prompt.minPlayers,
    text: prompt.text,
    hinglish: prompt.hinglish,
    answer: answerOf(prompt),
  };
}
