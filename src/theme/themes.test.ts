import { describe, expect, it } from "vitest";
import { MODES, THEMES } from "./constants";
import { composite, contrastRatio, hexToRgb, luminance, onColor } from "./contrast";
import { onColors, paletteOf, THEME_DEFINITIONS } from "./themes";

/** WCAG 2.2: 4.5 for normal text, 3 for large text and for icons, borders and other UI graphics. */
const TEXT = 4.5;
const GRAPHIC = 3;

describe("contrast maths", () => {
  it("gives the extremes and known pairs", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });

  it("is symmetric", () => {
    expect(contrastRatio("#123456", "#fedcba")).toBeCloseTo(contrastRatio("#fedcba", "#123456"), 10);
  });

  it("measures luminance of black and white", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
  });

  it("rejects colours that are not #rrggbb", () => {
    expect(() => hexToRgb("red")).toThrow();
    expect(() => hexToRgb("#fff")).toThrow();
  });

  it("blends a translucent colour over its background", () => {
    expect(composite("#ffffff", 0.5, "#000000")).toBe("#808080");
    expect(composite("#ff0000", 1, "#0000ff")).toBe("#ff0000");
    expect(composite("#ff0000", 0, "#0000ff")).toBe("#0000ff");
  });

  it("picks the more readable ink", () => {
    expect(onColor("#ffffff", "#000000", "#ffffff")).toBe("#000000");
    expect(onColor("#000000", "#000000", "#ffffff")).toBe("#ffffff");
  });
});

describe("every theme in both modes meets WCAG AA", () => {
  const combinations = THEMES.flatMap((theme) => MODES.map((mode) => ({ theme, mode })));

  it("covers seven themes in two modes", () => {
    expect(combinations).toHaveLength(14);
  });

  describe.each(combinations)("$theme / $mode", ({ theme, mode }) => {
    const palette = paletteOf(theme, mode);
    const on = onColors(palette);

    it("body text reads on the page and on cards", () => {
      expect(contrastRatio(palette.text, palette.bg)).toBeGreaterThanOrEqual(TEXT);
      expect(contrastRatio(palette.text, palette.surface)).toBeGreaterThanOrEqual(TEXT);
    });

    it("muted text still reads on the page and on cards", () => {
      expect(contrastRatio(palette.muted, palette.bg)).toBeGreaterThanOrEqual(TEXT);
      expect(contrastRatio(palette.muted, palette.surface)).toBeGreaterThanOrEqual(TEXT);
    });

    it("labels on filled primary, truth and dare buttons read", () => {
      expect(contrastRatio(on.primary, palette.primary)).toBeGreaterThanOrEqual(TEXT);
      expect(contrastRatio(on.truth, palette.truth)).toBeGreaterThanOrEqual(TEXT);
      expect(contrastRatio(on.dare, palette.dare)).toBeGreaterThanOrEqual(TEXT);
    });

    it("accent colours stand out as icons and outlines on the page and on cards", () => {
      for (const accent of [palette.primary, palette.truth, palette.dare]) {
        expect(contrastRatio(accent, palette.bg)).toBeGreaterThanOrEqual(GRAPHIC);
        expect(contrastRatio(accent, palette.surface)).toBeGreaterThanOrEqual(GRAPHIC);
      }
    });

    it("truth and dare are different colours (they also differ by icon and label, never colour alone)", () => {
      expect(palette.truth).not.toBe(palette.dare);
    });
  });
});

describe("theme definitions", () => {
  it("has one entry per theme, keyed by its id", () => {
    for (const theme of THEMES) expect(THEME_DEFINITIONS[theme].id).toBe(theme);
  });

  it("uses only #rrggbb colours", () => {
    for (const theme of THEMES) {
      for (const mode of MODES) {
        for (const colour of Object.values(paletteOf(theme, mode))) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});
