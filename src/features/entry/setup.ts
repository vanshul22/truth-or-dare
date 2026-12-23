import { HARD_MAX_PLAYERS, MIN_PLAYERS } from "../../../shared/game/constants";
import { DECKS } from "../../../shared/game/decks";
import {
  DECK_IDS,
  DIFFICULTIES,
  PROMPT_TYPE_RULE,
  QUESTION_SOURCE,
  ROOM_MODE,
  SELECTION_MODE,
  SPIN_LENGTH,
  SPINNER,
  WHO_CAN_SPIN,
  type DeckId,
  type RoomMode,
} from "../../../shared/game/enums";
import { defaultSettings, PASS_CHOICES, RESPIN_CHOICES, SKIP_CHOICES, TURN_LIMIT_CHOICES, TURN_TIMER_CHOICES } from "../../../shared/game/settings-options";
import type { RoomSettings } from "../../../shared/game/settings";
import { STORAGE_KEY } from "./constants";
import { readJson, writeJson, type KeyValueStorage } from "./storage";

/** What "remember my last game setup" keeps. The 18+ choice and the age confirmation are never remembered. */
export type SavedSetup = { mode: RoomMode; settings: RoomSettings };

const oneOf =
  <T extends string>(values: Record<string, T>) =>
  (value: unknown): value is T =>
    typeof value === "string" && (Object.values(values) as string[]).includes(value);
const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";
const isIntegerBetween = (min: number, max: number) => (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const isOneOfList = <T>(list: readonly T[]) => (value: unknown): value is T => list.includes(value as T);

const isMode = oneOf(ROOM_MODE);
const isDeck = isOneOfList<DeckId>(DECK_IDS);

/** Each setting is checked on its own, so one bad value falls back to its default and keeps the rest. */
const SETTING_CHECKS: { [K in keyof RoomSettings]: (value: unknown) => value is RoomSettings[K] } = {
  deck: isDeck,
  difficulties: (value): value is RoomSettings["difficulties"] =>
    Array.isArray(value) && value.length > 0 && value.length <= DIFFICULTIES.length && value.every(isOneOfList(DIFFICULTIES)),
  promptTypes: oneOf(PROMPT_TYPE_RULE),
  questionSource: oneOf(QUESTION_SOURCE),
  selection: oneOf(SELECTION_MODE),
  avoidRepeat: isBoolean,
  spinner: oneOf(SPINNER),
  spinLength: oneOf(SPIN_LENGTH),
  whoCanSpin: oneOf(WHO_CAN_SPIN),
  totalTurns: isOneOfList(TURN_LIMIT_CHOICES),
  skipsPerGame: isOneOfList(SKIP_CHOICES),
  passesPerGame: isOneOfList(PASS_CHOICES),
  respinsPerTurn: isOneOfList(RESPIN_CHOICES),
  turnTimerSec: isOneOfList(TURN_TIMER_CHOICES),
  maxPlayers: isIntegerBetween(MIN_PLAYERS, HARD_MAX_PLAYERS),
  lateJoin: isBoolean,
  showPassCounts: isBoolean,
  allowPhotos: isBoolean,
  chat: isBoolean,
  joinApproval: isBoolean,
  playerQuestions: isBoolean,
};

/** Merges whatever was stored over the defaults, field by field. */
export function sanitizeSettings(raw: unknown): RoomSettings {
  const source = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const deck = isDeck(source.deck) ? source.deck : defaultSettings().deck;
  const result: Record<string, unknown> = { ...defaultSettings(deck) };
  for (const key of Object.keys(SETTING_CHECKS) as (keyof RoomSettings)[]) {
    if (SETTING_CHECKS[key](source[key])) result[key] = source[key];
  }
  // A new room always starts with the ready-made questions: the host's own list does not carry over.
  result.questionSource = defaultSettings().questionSource;
  // Difficulties must belong to the deck; otherwise use the deck's own levels.
  const allowed = DECKS[result.deck as DeckId].difficulties;
  const difficulties = result.difficulties as RoomSettings["difficulties"];
  if (!difficulties.every((level) => allowed.includes(level))) result.difficulties = [...allowed];
  return result as RoomSettings;
}

export function loadSavedSetup(storage: KeyValueStorage | null): SavedSetup | null {
  const raw = readJson(storage, STORAGE_KEY.SETUP);
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  return { mode: isMode(record.mode) ? record.mode : ROOM_MODE.REMOTE, settings: sanitizeSettings(record.settings) };
}

export function saveSetup(storage: KeyValueStorage | null, setup: SavedSetup): boolean {
  return writeJson(storage, STORAGE_KEY.SETUP, setup);
}
