import { describe, expect, it } from "vitest";
import { DECKS, isDeckAllowed } from "./decks";
import { DECK_ID, DECK_IDS, DIFFICULTY, PROMPT_TYPE_RULE, SELECTION_MODE, SETTINGS_FAILURE, SETTINGS_PHASE, SKIP_UNLIMITED, SPINNER, SPIN_LENGTH, WHO_CAN_SPIN, type SettingsPhase } from "./enums";
import {
  applySettingsPatch,
  canChangeSetting,
  defaultSettings,
  roomSettingsSchema,
  settingsPatchSchema,
  validateSettings,
  type SettingKey,
} from "./settings";
import { limitsForTurns, TURN_LIMIT_CHOICES } from "./settings-options";

const ctx = (overrides: Partial<{ isAdult: boolean; playerCount: number; phase: SettingsPhase }> = {}) => ({
  isAdult: false,
  playerCount: 2,
  phase: SETTINGS_PHASE.LOBBY as SettingsPhase,
  ...overrides,
});

describe("defaults", () => {
  it("are valid for every non-adult deck and for every deck in an 18+ room", () => {
    for (const deck of DECK_IDS) {
      const settings = defaultSettings(deck);
      expect(roomSettingsSchema.safeParse(settings).success).toBe(true);
      expect(validateSettings(settings, { isAdult: true, playerCount: 2 })).toEqual([]);
      expect(validateSettings(settings, { isAdult: false, playerCount: 2 }).length > 0).toBe(DECKS[deck].adultOnly);
    }
  });

  it("match the documented defaults", () => {
    expect(defaultSettings()).toMatchObject({
      promptTypes: PROMPT_TYPE_RULE.BOTH,
      selection: SELECTION_MODE.RANDOM,
      avoidRepeat: true,
      spinner: SPINNER.BOTTLE,
      spinLength: SPIN_LENGTH.NORMAL,
      whoCanSpin: WHO_CAN_SPIN.HOST_AND_CURRENT,
      totalTurns: 6,
      skipsPerGame: 1,
      passesPerGame: 1,
      respinsPerTurn: 0,
      maxPlayers: 8,
      lateJoin: true,
      showPassCounts: true,
    });
  });
});

describe("schema", () => {
  it("rejects unknown keys, bad enums and out-of-range numbers", () => {
    expect(roomSettingsSchema.safeParse({ ...defaultSettings(), extra: 1 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ spinner: "fork" }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ maxPlayers: 17 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ maxPlayers: 1 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ respinsPerTurn: 4 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ skipsPerGame: 4 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ difficulties: [] }).success).toBe(false);
  });

  it("accepts partial patches including unlimited skips", () => {
    expect(settingsPatchSchema.parse({ skipsPerGame: SKIP_UNLIMITED })).toEqual({ skipsPerGame: SKIP_UNLIMITED });
    expect(settingsPatchSchema.parse({})).toEqual({});
  });
});

describe("when settings can change", () => {
  const between: SettingKey[] = [
    "deck",
    "difficulties",
    "promptTypes",
    "selection",
    "avoidRepeat",
    "spinner",
    "spinLength",
    "whoCanSpin",
    "skipsPerGame",
    "respinsPerTurn",
  ];

  it("allows turn-level settings in lobby, paused and between turns, but not mid-turn", () => {
    for (const key of between) {
      expect(canChangeSetting(key, SETTINGS_PHASE.LOBBY)).toBe(true);
      expect(canChangeSetting(key, SETTINGS_PHASE.PAUSED)).toBe(true);
      expect(canChangeSetting(key, SETTINGS_PHASE.AWAITING_SPIN)).toBe(true);
      expect(canChangeSetting(key, SETTINGS_PHASE.LOCKED)).toBe(false);
    }
  });

  it("allows maxPlayers only in the lobby", () => {
    expect(canChangeSetting("maxPlayers", SETTINGS_PHASE.LOBBY)).toBe(true);
    for (const phase of [SETTINGS_PHASE.PAUSED, SETTINGS_PHASE.AWAITING_SPIN, SETTINGS_PHASE.LOCKED] as const) {
      expect(canChangeSetting("maxPlayers", phase)).toBe(false);
    }
  });

  it("allows lateJoin and showPassCounts at any time", () => {
    for (const phase of [SETTINGS_PHASE.LOBBY, SETTINGS_PHASE.PAUSED, SETTINGS_PHASE.AWAITING_SPIN, SETTINGS_PHASE.LOCKED] as const) {
      expect(canChangeSetting("lateJoin", phase)).toBe(true);
      expect(canChangeSetting("showPassCounts", phase)).toBe(true);
    }
  });
});

describe("applySettingsPatch", () => {
  it("applies a valid patch and reports what changed", () => {
    const result = applySettingsPatch(defaultSettings(), { spinner: SPINNER.WHEEL, skipsPerGame: 5 }, ctx());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect([...result.changed].sort()).toEqual(["skipsPerGame", "spinner"]);
      expect(result.settings).toMatchObject({ spinner: SPINNER.WHEEL, skipsPerGame: 5 });
    }
  });

  it("treats an unchanged value as a no-op even in a locked phase", () => {
    const current = defaultSettings();
    const result = applySettingsPatch(current, { spinner: current.spinner }, ctx({ phase: SETTINGS_PHASE.LOCKED }));
    expect(result).toEqual({ ok: true, settings: current, changed: [] });
  });

  it("blocks changes mid-turn with the offending fields", () => {
    const result = applySettingsPatch(defaultSettings(), { spinner: SPINNER.PEN, lateJoin: false }, ctx({ phase: SETTINGS_PHASE.LOCKED }));
    expect(result).toEqual({ ok: false, reason: SETTINGS_FAILURE.INVALID_PHASE, fields: ["spinner"] });
  });

  it("changes a field allowed at any time even mid-turn", () => {
    const result = applySettingsPatch(defaultSettings(), { lateJoin: false }, ctx({ phase: SETTINGS_PHASE.LOCKED }));
    expect(result.ok).toBe(true);
  });

  it("resets difficulties when the deck changes without new difficulties", () => {
    const result = applySettingsPatch(defaultSettings(DECK_ID.FRIENDS_NORMAL), { deck: DECK_ID.GROUP_BOLD }, ctx());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.settings.difficulties).toEqual([...DECKS[DECK_ID.GROUP_BOLD].difficulties]);
  });

  it("keeps explicitly sent difficulties when the deck changes", () => {
    const result = applySettingsPatch(
      defaultSettings(DECK_ID.FRIENDS_NORMAL),
      { deck: DECK_ID.GROUP_BOLD, difficulties: [DIFFICULTY.HARD] },
      ctx(),
    );
    expect(result.ok && result.settings.difficulties).toEqual([DIFFICULTY.HARD]);
  });

  it("rejects difficulties the deck does not have", () => {
    const result = applySettingsPatch(defaultSettings(DECK_ID.FRIENDS_NORMAL), { difficulties: [DIFFICULTY.EXTRA_EXTREME] }, ctx());
    expect(result).toMatchObject({ ok: false, reason: SETTINGS_FAILURE.INVALID });
  });

  it("rejects duplicate difficulties", () => {
    const result = applySettingsPatch(defaultSettings(DECK_ID.FRIENDS_NORMAL), { difficulties: [DIFFICULTY.EASY, DIFFICULTY.EASY] }, ctx());
    expect(result).toMatchObject({ ok: false, reason: SETTINGS_FAILURE.INVALID });
  });

  it("rejects an adult-only deck in a non-18+ room and accepts it in an 18+ room", () => {
    expect(applySettingsPatch(defaultSettings(), { deck: DECK_ID.COUPLES_BOLD }, ctx())).toMatchObject({
      ok: false,
      reason: SETTINGS_FAILURE.INVALID,
    });
    expect(applySettingsPatch(defaultSettings(), { deck: DECK_ID.COUPLES_BOLD }, ctx({ isAdult: true })).ok).toBe(true);
    expect(isDeckAllowed(DECK_ID.COUPLES_BOLD, false)).toBe(false);
  });

  it("never lets maxPlayers drop below the current player count", () => {
    const result = applySettingsPatch(defaultSettings(), { maxPlayers: 3 }, ctx({ playerCount: 5 }));
    expect(result).toMatchObject({ ok: false, reason: SETTINGS_FAILURE.INVALID });
    expect(applySettingsPatch(defaultSettings(), { maxPlayers: 5 }, ctx({ playerCount: 5 })).ok).toBe(true);
  });

  it("applies nothing when any part of the patch is invalid", () => {
    const current = defaultSettings();
    const result = applySettingsPatch(current, { spinner: SPINNER.PEN, maxPlayers: 2 }, ctx({ playerCount: 4 }));
    expect(result.ok).toBe(false);
    expect(current.spinner).toBe("bottle");
  });

  it("ignores keys explicitly set to undefined", () => {
    const current = defaultSettings();
    const result = applySettingsPatch(current, { spinner: undefined }, ctx());
    expect(result).toEqual({ ok: true, settings: current, changed: [] });
  });
});

describe("limitsForTurns", () => {
  it("gives one skip per five turns and one pass per ten, never fewer than one", () => {
    expect(limitsForTurns(4)).toEqual({ skipsPerGame: 1, passesPerGame: 1 });
    expect(limitsForTurns(6)).toEqual({ skipsPerGame: 1, passesPerGame: 1 });
    expect(limitsForTurns(10)).toEqual({ skipsPerGame: 2, passesPerGame: 1 });
    expect(limitsForTurns(16)).toEqual({ skipsPerGame: 3, passesPerGame: 2 });
    expect(limitsForTurns(20)).toEqual({ skipsPerGame: 3, passesPerGame: 2 });
    expect(limitsForTurns(30)).toEqual({ skipsPerGame: 5, passesPerGame: 3 });
    expect(limitsForTurns(50)).toEqual({ skipsPerGame: 5, passesPerGame: 5 });
  });
  it("only ever returns values the schema accepts, for every turn choice", () => {
    for (const turns of TURN_LIMIT_CHOICES) {
      expect(roomSettingsSchema.safeParse({ ...defaultSettings(), totalTurns: turns, ...limitsForTurns(turns) }).success).toBe(true);
    }
  });
});

describe("game length choices", () => {
  it("are all even, so two players always get the same number of turns", () => {
    expect(TURN_LIMIT_CHOICES.filter((turns) => turns % 2 !== 0)).toEqual([]);
  });
});
