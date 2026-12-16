import { z } from "zod";
import { DEFAULT_MAX_PLAYERS, HARD_MAX_PLAYERS, MIN_PLAYERS } from "./constants";
import { DECKS, isDeckAllowed } from "./decks";
import {
  DECK_ID,
  DIFFICULTIES,
  DIFFICULTY,
  PROMPT_TYPE_RULE,
  SELECTION_MODE,
  SETTINGS_FAILURE,
  SETTINGS_PHASE,
  SKIP_UNLIMITED,
  SPIN_LENGTH,
  SPINNER,
  WHO_CAN_SPIN,
  type DeckId,
  type SettingsPhase,
} from "./enums";

/** Host-controlled settings (PROJECT.md §7.1). The mode and the 18+ flag are creation-only and live in the room config. */
export const roomSettingsSchema = z.strictObject({
  deck: z.enum(DECK_ID),
  difficulties: z.array(z.enum(DIFFICULTY)).min(1).max(DIFFICULTIES.length),
  promptTypes: z.enum(PROMPT_TYPE_RULE),
  selection: z.enum(SELECTION_MODE),
  avoidRepeat: z.boolean(),
  spinner: z.enum(SPINNER),
  spinLength: z.enum(SPIN_LENGTH),
  whoCanSpin: z.enum(WHO_CAN_SPIN),
  skipsPerTurn: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(SKIP_UNLIMITED)]),
  respinsPerTurn: z.number().int().min(0).max(3),
  maxPlayers: z.number().int().min(MIN_PLAYERS).max(HARD_MAX_PLAYERS),
  lateJoin: z.boolean(),
  showPassCounts: z.boolean(),
});

export type RoomSettings = z.infer<typeof roomSettingsSchema>;
export type SettingKey = keyof RoomSettings;

export const settingsPatchSchema = roomSettingsSchema.partial();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export function defaultSettings(deck: DeckId = DECK_ID.FRIENDS_NORMAL): RoomSettings {
  return {
    deck,
    difficulties: [...DECKS[deck].difficulties],
    promptTypes: PROMPT_TYPE_RULE.BOTH,
    selection: SELECTION_MODE.RANDOM,
    avoidRepeat: true,
    spinner: SPINNER.BOTTLE,
    spinLength: SPIN_LENGTH.NORMAL,
    whoCanSpin: WHO_CAN_SPIN.HOST_AND_CURRENT,
    skipsPerTurn: 2,
    respinsPerTurn: 1,
    maxPlayers: DEFAULT_MAX_PLAYERS,
    lateJoin: true,
    showPassCounts: true,
  };
}

const { LOBBY, PAUSED, AWAITING_SPIN, LOCKED } = SETTINGS_PHASE;
const EDITABLE_BETWEEN_TURNS: readonly SettingsPhase[] = [LOBBY, PAUSED, AWAITING_SPIN];
const ANYTIME: readonly SettingsPhase[] = [LOBBY, PAUSED, AWAITING_SPIN, LOCKED];

const CHANGEABLE_IN: Readonly<Record<SettingKey, readonly SettingsPhase[]>> = {
  deck: EDITABLE_BETWEEN_TURNS,
  difficulties: EDITABLE_BETWEEN_TURNS,
  promptTypes: EDITABLE_BETWEEN_TURNS,
  selection: EDITABLE_BETWEEN_TURNS,
  avoidRepeat: EDITABLE_BETWEEN_TURNS,
  spinner: EDITABLE_BETWEEN_TURNS,
  spinLength: EDITABLE_BETWEEN_TURNS,
  whoCanSpin: EDITABLE_BETWEEN_TURNS,
  skipsPerTurn: EDITABLE_BETWEEN_TURNS,
  respinsPerTurn: EDITABLE_BETWEEN_TURNS,
  maxPlayers: [LOBBY],
  lateJoin: ANYTIME,
  showPassCounts: ANYTIME,
};

export function canChangeSetting(key: SettingKey, phase: SettingsPhase): boolean {
  return CHANGEABLE_IN[key].includes(phase);
}

export type SettingsContext = { isAdult: boolean; playerCount: number };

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
