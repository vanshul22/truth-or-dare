import { describe, expect, it } from "vitest";
import { PROMPT_LANGUAGE } from "../../shared/game/enums";
import { APPEARANCE, MOTION, TEXT_SIZE, THEME } from "../theme/constants";
import { defaultPrefs, isValidPrefs, parsePrefs } from "./schema";

const DEFAULTS = defaultPrefs(false);

describe("defaultPrefs", () => {
  it("is valid and starts in full motion", () => {
    expect(isValidPrefs(DEFAULTS)).toBe(true);
    expect(DEFAULTS.motion).toBe(MOTION.FULL);
  });

  it("starts in reduced motion when the device asks for it", () => {
    expect(defaultPrefs(true).motion).toBe(MOTION.REDUCED);
  });
});

describe("parsePrefs", () => {
  it("accepts a complete valid object", () => {
    const value = { ...DEFAULTS, theme: THEME.BUBBLE, appearance: APPEARANCE.DARK, volume: 10, lastNickname: "Riya" };
    expect(parsePrefs(value, DEFAULTS)).toEqual(value);
  });

  it("falls back for anything that is not an object", () => {
    for (const raw of [null, undefined, 5, "text", true]) expect(parsePrefs(raw, DEFAULTS)).toEqual(DEFAULTS);
  });

  it("keeps good fields when one is bad", () => {
    const result = parsePrefs({ theme: THEME.RETRO, motion: "warp", volume: 500, textSize: TEXT_SIZE.LARGE }, DEFAULTS);
    expect(result.theme).toBe(THEME.RETRO);
    expect(result.textSize).toBe(TEXT_SIZE.LARGE);
    expect(result.motion).toBe(DEFAULTS.motion);
    expect(result.volume).toBe(DEFAULTS.volume);
  });

  it("starts in English and keeps a saved language, ignoring an unknown one", () => {
    expect(DEFAULTS.language).toBe(PROMPT_LANGUAGE.ENGLISH);
    expect(parsePrefs({ language: PROMPT_LANGUAGE.HINGLISH }, DEFAULTS).language).toBe(PROMPT_LANGUAGE.HINGLISH);
    expect(parsePrefs({ language: "klingon" }, DEFAULTS).language).toBe(PROMPT_LANGUAGE.ENGLISH);
  });

  it("fills in fields an older version never saved", () => {
    expect(parsePrefs({ theme: THEME.CLASSIC }, DEFAULTS)).toEqual({ ...DEFAULTS, theme: THEME.CLASSIC });
  });

  it("drops unknown keys", () => {
    expect(Object.keys(parsePrefs({ ...DEFAULTS, extra: 1 }, DEFAULTS)).sort()).toEqual(Object.keys(DEFAULTS).sort());
  });

  it("rejects a nickname longer than the limit and a fractional volume", () => {
    expect(parsePrefs({ lastNickname: "x".repeat(21), volume: 5.5 }, DEFAULTS)).toEqual(DEFAULTS);
  });
});

describe("isValidPrefs", () => {
  it("accepts complete valid preferences and nothing else", () => {
    expect(isValidPrefs(DEFAULTS)).toBe(true);
    expect(isValidPrefs({ ...DEFAULTS, theme: "nope" })).toBe(false);
    expect(isValidPrefs({ ...DEFAULTS, volume: -1 })).toBe(false);
    expect(isValidPrefs({ ...DEFAULTS, sound: "yes" })).toBe(false);
    expect(isValidPrefs({ theme: THEME.NEON })).toBe(false);
    expect(isValidPrefs(null)).toBe(false);
  });
});
