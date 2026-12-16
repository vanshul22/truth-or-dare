import { describe, expect, it } from "vitest";
import { NICKNAME_FAILURE } from "./enums";
import {
  foldNickname,
  isBlockedNickname,
  makeUniqueNickname,
  normalizeNickname,
  validateNickname,
} from "./nickname";

describe("normalizeNickname", () => {
  it("trims, collapses whitespace (including no-break spaces) and applies NFC", () => {
    expect(normalizeNickname("  Riya    Sharma  ")).toBe("Riya Sharma");
    expect(normalizeNickname("Café")).toBe("Café");
  });
});

describe("validateNickname", () => {
  it("accepts ordinary names, accents, other scripts and emoji", () => {
    for (const name of ["Riya", "José", "रिया", "李雷", "Mr. Fox", "Sam 🔥", "ab"]) {
      expect(validateNickname(name)).toEqual({ ok: true, nickname: normalizeNickname(name) });
    }
  });

  it("enforces 2 to 20 characters, counted as code points", () => {
    expect(validateNickname("a")).toEqual({ ok: false, reason: NICKNAME_FAILURE.TOO_SHORT });
    expect(validateNickname("   a   ")).toEqual({ ok: false, reason: NICKNAME_FAILURE.TOO_SHORT });
    expect(validateNickname("x".repeat(20)).ok).toBe(true);
    expect(validateNickname("x".repeat(21))).toEqual({ ok: false, reason: NICKNAME_FAILURE.TOO_LONG });
    expect(validateNickname("🔥".repeat(20)).ok).toBe(true);
    expect(validateNickname("🔥".repeat(21))).toEqual({ ok: false, reason: NICKNAME_FAILURE.TOO_LONG });
  });

  it("rejects control, zero-width and direction-override characters", () => {
    for (const name of ["Ri\u0000ya", "Ri​ya", "Ri‮ya", "Ri‍ya", "Ri\u0007ya"]) {
      expect(validateNickname(name)).toEqual({ ok: false, reason: NICKNAME_FAILURE.INVALID_CHARACTERS });
    }
  });

  it("treats tabs, newlines and line separators as ordinary spaces", () => {
    for (const name of ["Ri\tya", "Ri\nya", "Ri ya"]) {
      expect(validateNickname(name)).toEqual({ ok: true, nickname: "Ri ya" });
    }
  });

  it("requires at least one letter, number or emoji", () => {
    expect(validateNickname("....")).toEqual({ ok: false, reason: NICKNAME_FAILURE.NO_LETTERS });
    expect(validateNickname("-_-")).toEqual({ ok: false, reason: NICKNAME_FAILURE.NO_LETTERS });
  });

  it("applies the blocklist, including simple obfuscation", () => {
    const blocklist = ["badword"];
    expect(validateNickname("BadWord", blocklist)).toEqual({ ok: false, reason: NICKNAME_FAILURE.BLOCKED });
    expect(validateNickname("b4d_w0rd", blocklist)).toEqual({ ok: false, reason: NICKNAME_FAILURE.BLOCKED });
    expect(validateNickname("Riya", blocklist).ok).toBe(true);
  });
});

describe("isBlockedNickname", () => {
  it("ignores blocklist entries shorter than 3 characters (too many false positives)", () => {
    expect(isBlockedNickname("Anna", ["an"])).toBe(false);
    expect(isBlockedNickname("anything", [])).toBe(false);
  });
});

describe("foldNickname", () => {
  it("treats case and full-width forms as equal", () => {
    expect(foldNickname("Riya")).toBe(foldNickname("rIYA"));
    expect(foldNickname("ＲＩＹＡ")).toBe(foldNickname("riya"));
  });
});

describe("makeUniqueNickname", () => {
  it("keeps a free name unchanged", () => {
    expect(makeUniqueNickname("Riya", ["Sam"])).toBe("Riya");
  });

  it("adds the next free number for duplicates, ignoring case", () => {
    expect(makeUniqueNickname("Riya", ["riya"])).toBe("Riya 2");
    expect(makeUniqueNickname("Riya", ["Riya", "Riya 2", "riya 3"])).toBe("Riya 4");
  });

  it("stays within 20 characters by shortening the base", () => {
    const longName = "x".repeat(20);
    const result = makeUniqueNickname(longName, [longName]);
    expect(Array.from(result)).toHaveLength(20);
    expect(result.endsWith(" 2")).toBe(true);
    const emoji = "🔥".repeat(20);
    expect(Array.from(makeUniqueNickname(emoji, [emoji])).length).toBeLessThanOrEqual(20);
  });
});
