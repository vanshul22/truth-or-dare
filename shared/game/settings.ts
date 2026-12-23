import { z } from "zod";
import { HARD_MAX_PLAYERS, MIN_PLAYERS } from "./constants";
import { DECKS, isDeckAllowed } from "./decks";
import {
  DECK_ID,
  DIFFICULTIES,
  DIFFICULTY,
  PROMPT_TYPE_RULE,
  QUESTION_SOURCE,
  SELECTION_MODE,
  SETTINGS_FAILURE,
  SKIP_UNLIMITED,
  SPIN_LENGTH,
  SPINNER,
  WHO_CAN_SPIN,
  type SettingsPhase,
} from "./enums";

/** Host-controlled settings (PROJECT.md §7.1). The mode and the 18+ flag are creation-only and live in the room config. */
export const roomSettingsSchema = z.strictObject({
  deck: z.enum(DECK_ID),
  difficulties: z.array(z.enum(DIFFICULTY)).min(1).max(DIFFICULTIES.length),
  promptTypes: z.enum(PROMPT_TYPE_RULE),
  /** Built-in decks, or the questions the host typed for this room (kept only in the room, never in a database). */
  questionSource: z.enum(QUESTION_SOURCE),
  selection: z.enum(SELECTION_MODE),
  avoidRepeat: z.boolean(),
  spinner: z.enum(SPINNER),
  spinLength: z.enum(SPIN_LENGTH),
  whoCanSpin: z.enum(WHO_CAN_SPIN),
  passesPerGame: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(5)]),
  totalTurns: z.union([z.literal(4), z.literal(6), z.literal(10), z.literal(16), z.literal(20), z.literal(30), z.literal(50)]),
  skipsPerGame: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(SKIP_UNLIMITED)]),
  respinsPerTurn: z.number().int().min(0).max(3),
  /** Seconds the player has to do a prompt; 0 = no timer. The host decides what happens at zero. */
  turnTimerSec: z.union([z.literal(0), z.literal(30), z.literal(60), z.literal(90), z.literal(120)]),
  maxPlayers: z.number().int().min(MIN_PLAYERS).max(HARD_MAX_PLAYERS),
  lateJoin: z.boolean(),
  showPassCounts: z.boolean(),
  /** Players may add a photo next to their avatar. Off by default; the host can turn it off again at any time. */
  allowPhotos: z.boolean(),
  /** Players may chat and send reactions (remote rooms only: a shared-screen room has nobody to chat with). */
  chat: z.boolean(),
  /** Open rooms only: newcomers wait until the host lets them in. Has no effect in a private room. */
  joinApproval: z.boolean(),
  /** Players may replace the card with their own question for the picked player. */
  playerQuestions: z.boolean(),
});

export type RoomSettings = z.infer<typeof roomSettingsSchema>;
export type SettingKey = keyof RoomSettings;

export const settingsPatchSchema = roomSettingsSchema.partial();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export { canChangeSetting, defaultSettings } from "./settings-options";
import { canChangeSetting } from "./settings-options";

export type SettingsContext = { isAdult: boolean; playerCount: number; /** An open room (strangers can ask to join). */ isPublic?: boolean };

export type SettingsProblem = { field: SettingKey; message: string };

/** Cross-field rules that a per-field schema cannot express. */
export function validateSettings(settings: RoomSettings, context: SettingsContext): SettingsProblem[] {
  const problems: SettingsProblem[] = [];
  if (!isDeckAllowed(settings.deck, context.isAdult)) {
    problems.push({ field: "deck", message: "This deck is only available in 18+ rooms." });
  }
  const allowed = DECKS[settings.deck].difficulties;
  const seen = new Set<string>();
  for (const difficulty of settings.difficulties) {
    if (!allowed.includes(difficulty)) {
      problems.push({ field: "difficulties", message: `"${difficulty}" is not available in this deck.` });
    }
    if (seen.has(difficulty)) {
      problems.push({ field: "difficulties", message: `"${difficulty}" is listed twice.` });
    }
    seen.add(difficulty);
  }
  if (context.isPublic === true && settings.allowPhotos) {
    problems.push({ field: "allowPhotos", message: "Photos are not allowed in open rooms." });
  }
  if (settings.maxPlayers < context.playerCount) {
    problems.push({
      field: "maxPlayers",
      message: `There are already ${context.playerCount} players; the limit cannot be lower.`,
    });
  }
  return problems;
}

export type ApplyPatchResult =
  | { ok: true; settings: RoomSettings; changed: SettingKey[] }
  | { ok: false; reason: typeof SETTINGS_FAILURE.INVALID_PHASE; fields: SettingKey[] }
  | { ok: false; reason: typeof SETTINGS_FAILURE.INVALID; problems: SettingsProblem[] };

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Applies a (schema-validated) patch to the current settings.
 * - Fields that would not actually change are ignored, even in a locked phase.
 * - Changing the deck without sending difficulties resets them to that deck's levels.
 * - Nothing is applied unless the whole patch is valid.
 */
export function applySettingsPatch(
  current: RoomSettings,
  patch: SettingsPatch,
  context: SettingsContext & { phase: SettingsPhase },
): ApplyPatchResult {
  const next: RoomSettings = { ...current, ...definedEntries(patch) };
  if (patch.deck !== undefined && patch.deck !== current.deck && patch.difficulties === undefined) {
    next.difficulties = [...DECKS[next.deck].difficulties];
  }

  const changed = (Object.keys(next) as SettingKey[]).filter((key) => !sameValue(next[key], current[key]));
  const blocked = changed.filter((key) => !canChangeSetting(key, context.phase));
  if (blocked.length > 0) return { ok: false, reason: SETTINGS_FAILURE.INVALID_PHASE, fields: blocked };

  const problems = validateSettings(next, context);
  if (problems.length > 0) return { ok: false, reason: SETTINGS_FAILURE.INVALID, problems };

  return { ok: true, settings: next, changed };
}

function definedEntries(patch: SettingsPatch): Partial<RoomSettings> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as Partial<RoomSettings>;
}
