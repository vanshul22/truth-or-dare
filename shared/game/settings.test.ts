import { describe, expect, it } from "vitest";
import { DECK_IDS, DECKS, isDeckAllowed } from "./decks";
import {
  applySettingsPatch,
  canChangeSetting,
  defaultSettings,
  roomSettingsSchema,
  settingsPatchSchema,
  validateSettings,
  type SettingKey,
  type SettingsPhase,
} from "./settings";

const ctx = (overrides: Partial<{ isAdult: boolean; playerCount: number; phase: SettingsPhase }> = {}) => ({
  isAdult: false,
  playerCount: 2,
  phase: "lobby" as SettingsPhase,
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
      promptTypes: "both",
      selection: "random",
      avoidRepeat: true,
      spinner: "bottle",
      spinLength: "normal",
      whoCanSpin: "hostAndCurrent",
      skipsPerTurn: 2,
      respinsPerTurn: 1,
      maxPlayers: 8,
      lateJoin: true,
      showPassCounts: true,
    });
  });
});

describe("schema", () => {
  it("rejects unknown keys, bad enums and out-of-range numbers", () => {
    expect(roomSettingsSchema.safeParse({ ...defaultSettings(), extra: 1 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ spinner: "spoon" }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ maxPlayers: 17 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ maxPlayers: 1 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ respinsPerTurn: 4 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ skipsPerTurn: 4 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ difficulties: [] }).success).toBe(false);
  });

  it("accepts partial patches including unlimited skips", () => {
    expect(settingsPatchSchema.parse({ skipsPerTurn: "unlimited" })).toEqual({ skipsPerTurn: "unlimited" });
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
    "skipsPerTurn",
    "respinsPerTurn",
  ];

  it("allows turn-level settings in lobby, paused and between turns, but not mid-turn", () => {
    for (const key of between) {
      expect(canChangeSetting(key, "lobby")).toBe(true);
      expect(canChangeSetting(key, "paused")).toBe(true);
      expect(canChangeSetting(key, "awaitingSpin")).toBe(true);
      expect(canChangeSetting(key, "locked")).toBe(false);
    }
  });

  it("allows maxPlayers only in the lobby", () => {
    expect(canChangeSetting("maxPlayers", "lobby")).toBe(true);
    for (const phase of ["paused", "awaitingSpin", "locked"] as const) {
      expect(canChangeSetting("maxPlayers", phase)).toBe(false);
    }
  });

  it("allows lateJoin and showPassCounts at any time", () => {
    for (const phase of ["lobby", "paused", "awaitingSpin", "locked"] as const) {
      expect(canChangeSetting("lateJoin", phase)).toBe(true);
      expect(canChangeSetting("showPassCounts", phase)).toBe(true);
    }
  });
});

describe("applySettingsPatch", () => {
  it("applies a valid patch and reports what changed", () => {
    const result = applySettingsPatch(defaultSettings(), { spinner: "wheel", skipsPerTurn: 5 }, ctx());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect([...result.changed].sort()).toEqual(["skipsPerTurn", "spinner"]);
      expect(result.settings).toMatchObject({ spinner: "wheel", skipsPerTurn: 5 });
    }
  });

  it("treats an unchanged value as a no-op even in a locked phase", () => {
    const current = defaultSettings();
    const result = applySettingsPatch(current, { spinner: current.spinner }, ctx({ phase: "locked" }));
    expect(result).toEqual({ ok: true, settings: current, changed: [] });
  });

  it("blocks changes mid-turn with the offending fields", () => {
    const result = applySettingsPatch(defaultSettings(), { spinner: "pen", lateJoin: false }, ctx({ phase: "locked" }));
    expect(result).toEqual({ ok: false, reason: "INVALID_PHASE", fields: ["spinner"] });
  });

  it("changes a field allowed at any time even mid-turn", () => {
    const result = applySettingsPatch(defaultSettings(), { lateJoin: false }, ctx({ phase: "locked" }));
    expect(result.ok).toBe(true);
  });

  it("resets difficulties when the deck changes without new difficulties", () => {
    const result = applySettingsPatch(defaultSettings("friends-normal"), { deck: "group-bold" }, ctx());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.settings.difficulties).toEqual([...DECKS["group-bold"].difficulties]);
  });

  it("keeps explicitly sent difficulties when the deck changes", () => {
    const result = applySettingsPatch(
      defaultSettings("friends-normal"),
      { deck: "group-bold", difficulties: ["hard"] },
      ctx(),
    );
    expect(result.ok && result.settings.difficulties).toEqual(["hard"]);
  });

  it("rejects difficulties the deck does not have", () => {
    const result = applySettingsPatch(defaultSettings("friends-normal"), { difficulties: ["extreme"] }, ctx());
    expect(result).toMatchObject({ ok: false, reason: "INVALID" });
  });

  it("rejects duplicate difficulties", () => {
    const result = applySettingsPatch(defaultSettings("friends-normal"), { difficulties: ["easy", "easy"] }, ctx());
    expect(result).toMatchObject({ ok: false, reason: "INVALID" });
  });

  it("rejects an adult-only deck in a non-18+ room and accepts it in an 18+ room", () => {
    expect(applySettingsPatch(defaultSettings(), { deck: "couples-bold" }, ctx())).toMatchObject({
      ok: false,
      reason: "INVALID",
    });
    expect(applySettingsPatch(defaultSettings(), { deck: "couples-bold" }, ctx({ isAdult: true })).ok).toBe(true);
    expect(isDeckAllowed("couples-bold", false)).toBe(false);
  });

  it("never lets maxPlayers drop below the current player count", () => {
    const result = applySettingsPatch(defaultSettings(), { maxPlayers: 3 }, ctx({ playerCount: 5 }));
    expect(result).toMatchObject({ ok: false, reason: "INVALID" });
    expect(applySettingsPatch(defaultSettings(), { maxPlayers: 5 }, ctx({ playerCount: 5 })).ok).toBe(true);
  });

  it("applies nothing when any part of the patch is invalid", () => {
    const current = defaultSettings();
    const result = applySettingsPatch(current, { spinner: "pen", maxPlayers: 2 }, ctx({ playerCount: 4 }));
    expect(result.ok).toBe(false);
    expect(current.spinner).toBe("bottle");
  });

  it("ignores keys explicitly set to undefined", () => {
    const current = defaultSettings();
    const result = applySettingsPatch(current, { spinner: undefined }, ctx());
    expect(result).toEqual({ ok: true, settings: current, changed: [] });
  });
});
