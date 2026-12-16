import { z } from "zod";
import { DEFAULT_MAX_PLAYERS, HARD_MAX_PLAYERS, MIN_PLAYERS } from "./constants";
import { DECK_IDS, DECKS, DIFFICULTIES, isDeckAllowed, type DeckId } from "./decks";

/** Fixed when the room is created; never changes afterwards. */
export const ROOM_MODES = ["local", "remote", "mixed"] as const;
export type RoomMode = (typeof ROOM_MODES)[number];

export const SKIP_LIMITS = [0, 1, 2, 3, 5, "unlimited"] as const;

/** Host-controlled settings (PROJECT.md §7.1). The mode and the 18+ flag are creation-only and live in the room config. */
export const roomSettingsSchema = z.strictObject({
  deck: z.enum(DECK_IDS),
  difficulties: z.array(z.enum(DIFFICULTIES)).min(1).max(DIFFICULTIES.length),
  promptTypes: z.enum(["both", "truth", "dare"]),
  selection: z.enum(["random", "turnwise"]),
  avoidRepeat: z.boolean(),
  spinner: z.enum(["bottle", "pen", "wheel"]),
  spinLength: z.enum(["short", "normal", "long"]),
  whoCanSpin: z.enum(["host", "hostAndCurrent"]),
  skipsPerTurn: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal("unlimited")]),
  respinsPerTurn: z.number().int().min(0).max(3),
  maxPlayers: z.number().int().min(MIN_PLAYERS).max(HARD_MAX_PLAYERS),
  lateJoin: z.boolean(),
  showPassCounts: z.boolean(),
});

export type RoomSettings = z.infer<typeof roomSettingsSchema>;
export type SettingKey = keyof RoomSettings;

export const settingsPatchSchema = roomSettingsSchema.partial();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export function defaultSettings(deck: DeckId = "friends-normal"): RoomSettings {
  return {
    deck,
    difficulties: [...DECKS[deck].difficulties],
    promptTypes: "both",
    selection: "random",
    avoidRepeat: true,
    spinner: "bottle",
    spinLength: "normal",
    whoCanSpin: "hostAndCurrent",
    skipsPerTurn: 2,
    respinsPerTurn: 1,
    maxPlayers: DEFAULT_MAX_PLAYERS,
    lateJoin: true,
    showPassCounts: true,
  };
}

/**
 * Where the room is, as far as settings are concerned.
 * - lobby: before the game starts
 * - paused: the host paused the game
 * - awaitingSpin: playing, between turns
 * - locked: mid-turn, or the game has ended
 */
export type SettingsPhase = "lobby" | "paused" | "awaitingSpin" | "locked";

const EDITABLE_BETWEEN_TURNS: readonly SettingsPhase[] = ["lobby", "paused", "awaitingSpin"];
const ANYTIME: readonly SettingsPhase[] = ["lobby", "paused", "awaitingSpin", "locked"];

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
  maxPlayers: ["lobby"],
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
  | { ok: false; reason: "INVALID_PHASE"; fields: SettingKey[] }
  | { ok: false; reason: "INVALID"; problems: SettingsProblem[] };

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
  if (blocked.length > 0) return { ok: false, reason: "INVALID_PHASE", fields: blocked };

  const problems = validateSettings(next, context);
  if (problems.length > 0) return { ok: false, reason: "INVALID", problems };

  return { ok: true, settings: next, changed };
}

function definedEntries(patch: SettingsPatch): Partial<RoomSettings> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as Partial<RoomSettings>;
}
