import { describe, expect, it } from "vitest";
import { DECK_ID, ROOM_MODE } from "../../../shared/game/enums";
import { defaultSettings, RESPIN_CHOICES, SKIP_CHOICES } from "../../../shared/game/settings-options";
import { roomSettingsSchema } from "../../../shared/game/settings";
import { isValidDeviceId } from "../../../shared/protocol/ids";
import { deviceIdSchema } from "../../../shared/protocol/messages";
import { STORAGE_KEY } from "./constants";
import { getDeviceId } from "./device";
import { loadLastSession, loadSession, saveSession, clearSession, type RoomSession } from "./session";
import { loadSavedSetup, sanitizeSettings, saveSetup } from "./setup";
import { createMemoryStorage, readJson, writeJson, type KeyValueStorage } from "./storage";

const throwingStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

const fixedBytes = (length: number) => Uint8Array.from({ length }, (_, index) => (index * 37 + 11) % 256);

describe("settings options (no Zod) stay in step with the schema", () => {
  it("the default settings pass the real schema, for every deck", () => {
    for (const deck of Object.values(DECK_ID)) expect(roomSettingsSchema.safeParse(defaultSettings(deck)).success).toBe(true);
  });
  it("every skip and re-spin choice is accepted by the schema", () => {
    for (const skips of SKIP_CHOICES) expect(roomSettingsSchema.safeParse({ ...defaultSettings(), skipsPerGame: skips }).success).toBe(true);
    for (const respins of RESPIN_CHOICES) expect(roomSettingsSchema.safeParse({ ...defaultSettings(), respinsPerTurn: respins }).success).toBe(true);
  });
});

describe("device ids", () => {
  it("the client check and the server schema agree", () => {
    for (const value of ["abcdefghijklmnop", "A_b-C_d-E_f-G_h-", "x".repeat(64), "short", "x".repeat(65), "has space!!!!!!!!!!", "", "a".repeat(15)]) {
      expect(isValidDeviceId(value)).toBe(deviceIdSchema.safeParse(value).success);
    }
  });

  it("makes a valid id and keeps it", () => {
    const storage = createMemoryStorage();
    const first = getDeviceId(storage, fixedBytes);
    expect(isValidDeviceId(first)).toBe(true);
    expect(first).toHaveLength(22);
    expect(getDeviceId(storage, () => new Uint8Array(16))).toBe(first);
    expect(storage.getItem(STORAGE_KEY.DEVICE)).toBe(first);
  });

  it("replaces a stored value that is not a valid id", () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY.DEVICE, "nope");
    const id = getDeviceId(storage, fixedBytes);
    expect(isValidDeviceId(id)).toBe(true);
    expect(id).not.toBe("nope");
  });

  it("still returns a valid id when storage is blocked or missing", () => {
    expect(isValidDeviceId(getDeviceId(throwingStorage, fixedBytes))).toBe(true);
    expect(isValidDeviceId(getDeviceId(null, fixedBytes))).toBe(true);
  });

  it("different random bytes give different ids", () => {
    const a = getDeviceId(null, (length) => new Uint8Array(length).fill(1));
    const b = getDeviceId(null, (length) => new Uint8Array(length).fill(2));
    expect(a).not.toBe(b);
  });
});

describe("room sessions", () => {
  const session: RoomSession = { code: "K7M2QX", playerId: "p1", token: "secret-token-value", epoch: "e1", isHost: true };

  it("saves, loads and clears a seat", () => {
    const storage = createMemoryStorage();
    expect(saveSession(storage, session)).toBe(true);
    expect(loadSession(storage, "K7M2QX")).toEqual(session);
    expect(loadLastSession(storage)).toEqual(session);
    clearSession(storage, "K7M2QX");
    expect(loadSession(storage, "K7M2QX")).toBeNull();
    expect(loadLastSession(storage)).toBeNull();
  });

  it("keeps rooms apart and only forgets the last room it was asked to", () => {
    const storage = createMemoryStorage();
    saveSession(storage, session);
    saveSession(storage, { ...session, code: "ABCDEF", isHost: false });
    clearSession(storage, "K7M2QX");
    expect(loadSession(storage, "ABCDEF")?.isHost).toBe(false);
    expect(loadLastSession(storage)?.code).toBe("ABCDEF");
  });

  it("ignores damaged or mismatched records", () => {
    const storage = createMemoryStorage();
    storage.setItem(`${STORAGE_KEY.SESSION_PREFIX}K7M2QX`, "{not json");
    expect(loadSession(storage, "K7M2QX")).toBeNull();
    writeJson(storage, `${STORAGE_KEY.SESSION_PREFIX}K7M2QX`, { ...session, code: "ABCDEF" });
    expect(loadSession(storage, "K7M2QX")).toBeNull();
    writeJson(storage, `${STORAGE_KEY.SESSION_PREFIX}K7M2QX`, { ...session, token: "" });
    expect(loadSession(storage, "K7M2QX")).toBeNull();
  });

  it("refuses codes that are not room codes, without touching storage", () => {
    const storage = createMemoryStorage();
    expect(loadSession(storage, "../etc")).toBeNull();
    clearSession(storage, "bad code");
    expect(loadSession(storage, "ABC")).toBeNull();
  });

  it("never throws when storage is blocked", () => {
    expect(saveSession(throwingStorage, session)).toBe(false);
    expect(loadSession(throwingStorage, "K7M2QX")).toBeNull();
    expect(loadLastSession(null)).toBeNull();
    expect(() => clearSession(throwingStorage, "K7M2QX")).not.toThrow();
  });
});

describe("storage helpers", () => {
  it("readJson gives undefined for missing, damaged and blocked values", () => {
    const storage = createMemoryStorage();
    expect(readJson(storage, "missing")).toBeUndefined();
    storage.setItem("bad", "{");
    expect(readJson(storage, "bad")).toBeUndefined();
    expect(readJson(throwingStorage, "x")).toBeUndefined();
    expect(readJson(null, "x")).toBeUndefined();
  });
});

describe("remembered setup", () => {
  it("round-trips a setup", () => {
    const storage = createMemoryStorage();
    const settings = { ...defaultSettings(DECK_ID.GROUP_BOLD), skipsPerGame: 5 as const };
    expect(saveSetup(storage, { mode: ROOM_MODE.LOCAL, settings })).toBe(true);
    expect(loadSavedSetup(storage)).toEqual({ mode: ROOM_MODE.LOCAL, settings });
  });

  it("returns null when nothing usable is stored", () => {
    expect(loadSavedSetup(createMemoryStorage())).toBeNull();
    expect(loadSavedSetup(null)).toBeNull();
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY.SETUP, '"a string"');
    expect(loadSavedSetup(storage)).toBeNull();
  });

  it("keeps good fields and defaults the bad ones", () => {
    const storage = createMemoryStorage();
    writeJson(storage, STORAGE_KEY.SETUP, { mode: "nonsense", settings: { deck: DECK_ID.COUPLES_LOVE, skipsPerGame: 4, respinsPerTurn: 2, maxPlayers: 99, spinner: "wheel" } });
    const loaded = loadSavedSetup(storage);
    expect(loaded?.mode).toBe(ROOM_MODE.REMOTE);
    expect(loaded?.settings.deck).toBe(DECK_ID.COUPLES_LOVE);
    expect(loaded?.settings.respinsPerTurn).toBe(2);
    expect(loaded?.settings.spinner).toBe("wheel");
    expect(loaded?.settings.skipsPerGame).toBe(defaultSettings().skipsPerGame); // 4 is not a choice
    expect(loaded?.settings.maxPlayers).toBe(defaultSettings().maxPlayers); // 99 is above the limit
  });

  it("sanitised settings always pass the real schema", () => {
    const samples: unknown[] = [null, 5, [], {}, { deck: "nope" }, { difficulties: ["extra-extreme"], deck: DECK_ID.FRIENDS_NORMAL }, { difficulties: [], maxPlayers: 1.5 }, { lateJoin: "yes" }];
    for (const sample of samples) expect(roomSettingsSchema.safeParse(sanitizeSettings(sample)).success).toBe(true);
  });

  it("resets difficulties that the deck does not have", () => {
    const settings = sanitizeSettings({ deck: DECK_ID.FRIENDS_NORMAL, difficulties: ["extra-extreme"] });
    expect(settings.difficulties).not.toContain("extra-extreme");
  });
});
