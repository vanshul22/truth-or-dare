import { PROMPT_LANGUAGE, type PromptLanguage } from "../../shared/game/enums";
import { APPEARANCE, MOTION, TEXT_SIZE, THEME, type Appearance, type Motion, type TextSize, type Theme } from "../theme/constants";

export const VOLUME_MIN = 0;
export const VOLUME_MAX = 100;
export const NICKNAME_PREF_MAX = 20;

/** Personal preferences: per device, never part of the game state, never sent to the server. */
export type Prefs = {
  theme: Theme;
  appearance: Appearance;
  motion: Motion;
  sound: boolean;
  volume: number;
  haptics: boolean;
  /** Open the chat by itself when a message arrives. */
  chatPopup: boolean;
  textSize: TextSize;
  /** Which wording of each prompt this device shows. */
  language: PromptLanguage;
  /** Pre-fill the create wizard with the last game setup. */
  rememberSetup: boolean;
  lastNickname: string;
};

const oneOf =
  <T extends string>(values: Record<string, T>) =>
  (value: unknown): value is T =>
    typeof value === "string" && (Object.values(values) as string[]).includes(value);

/*
 * Hand-written checks rather than Zod: this module loads on every page, and Zod would add about
 * 30 KB (gzipped) to the first load for six trivial rules.
 */
const FIELD_CHECKS: { [K in keyof Prefs]: (value: unknown) => value is Prefs[K] } = {
  theme: oneOf(THEME),
  appearance: oneOf(APPEARANCE),
  motion: oneOf(MOTION),
  sound: (value): value is boolean => typeof value === "boolean",
  volume: (value): value is number => typeof value === "number" && Number.isInteger(value) && value >= VOLUME_MIN && value <= VOLUME_MAX,
  haptics: (value): value is boolean => typeof value === "boolean",
  chatPopup: (value): value is boolean => typeof value === "boolean",
  textSize: oneOf(TEXT_SIZE),
  language: oneOf(PROMPT_LANGUAGE),
  rememberSetup: (value): value is boolean => typeof value === "boolean",
  lastNickname: (value): value is string => typeof value === "string" && value.length <= NICKNAME_PREF_MAX,
};

/** Where preferences start. A device that asks for reduced motion starts there. */
export function defaultPrefs(prefersReducedMotion: boolean): Prefs {
  return {
    theme: THEME.NEON,
    appearance: APPEARANCE.SYSTEM,
    motion: prefersReducedMotion ? MOTION.REDUCED : MOTION.FULL,
    sound: true,
    volume: 70,
    haptics: true,
    chatPopup: true,
    textSize: TEXT_SIZE.NORMAL,
    language: PROMPT_LANGUAGE.ENGLISH,
    rememberSetup: true,
    lastNickname: "",
  };
}

export function isValidPrefs(value: unknown): value is Prefs {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (Object.keys(FIELD_CHECKS) as (keyof Prefs)[]).every((key) => FIELD_CHECKS[key](record[key]));
}

/**
 * Turns whatever was stored into valid preferences. Each field is checked on its own, so one bad or
 * missing value (an older version, a hand-edited file) loses only that field, never the rest.
 */
export function parsePrefs(raw: unknown, fallback: Prefs): Prefs {
  if (typeof raw !== "object" || raw === null) return fallback;
  const source = raw as Record<string, unknown>;
  const result: Record<string, unknown> = { ...fallback };
  for (const key of Object.keys(FIELD_CHECKS) as (keyof Prefs)[]) {
    if (FIELD_CHECKS[key](source[key])) result[key] = source[key];
  }
  return result as Prefs;
}
