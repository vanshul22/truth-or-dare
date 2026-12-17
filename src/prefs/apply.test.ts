import { describe, expect, it } from "vitest";
import { APPEARANCE, HTML_ATTRIBUTE, MODE, MOTION, TEXT_SIZE, THEME } from "../theme/constants";
import { applyPrefs, resolveMode } from "./apply";
import { defaultPrefs } from "./schema";

describe("resolveMode", () => {
  it("follows the device for system and obeys an explicit choice", () => {
    expect(resolveMode(APPEARANCE.SYSTEM, true)).toBe(MODE.DARK);
    expect(resolveMode(APPEARANCE.SYSTEM, false)).toBe(MODE.LIGHT);
    expect(resolveMode(APPEARANCE.LIGHT, true)).toBe(MODE.LIGHT);
    expect(resolveMode(APPEARANCE.DARK, false)).toBe(MODE.DARK);
  });
});

describe("applyPrefs", () => {
  it("writes the four attributes the stylesheet reads", () => {
    const written = new Map<string, string>();
    applyPrefs(
      { setAttribute: (name, value) => void written.set(name, value) },
      { ...defaultPrefs(false), theme: THEME.RETRO, motion: MOTION.OFF, textSize: TEXT_SIZE.LARGE },
      false,
    );
    expect(Object.fromEntries(written)).toEqual({
      [HTML_ATTRIBUTE.THEME]: THEME.RETRO,
      [HTML_ATTRIBUTE.MODE]: MODE.LIGHT,
      [HTML_ATTRIBUTE.MOTION]: MOTION.OFF,
      [HTML_ATTRIBUTE.TEXT]: TEXT_SIZE.LARGE,
    });
  });
});
