import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HTML_ATTRIBUTE, MODES, THEMES } from "./constants";
import { generateThemeCss, generateThemeInitScript } from "./generate";
import { onColors, paletteOf } from "./themes";

const normalizeNewlines = (text: string) => text.replace(/\r\n/g, "\n");

describe("generated theme assets", () => {
  it("keeps the committed stylesheet in step with the tokens (run `pnpm theme:generate`)", () => {
    expect(normalizeNewlines(readFileSync("src/theme/themes.generated.css", "utf8"))).toBe(generateThemeCss());
  });

  it("keeps the committed pre-paint script in step with the tokens (run `pnpm theme:generate`)", () => {
    expect(normalizeNewlines(readFileSync("public/theme-init.js", "utf8"))).toBe(generateThemeInitScript());
  });

  it("defines every theme and mode with its real colours", () => {
    const css = generateThemeCss();
    for (const theme of THEMES) {
      for (const mode of MODES) {
        const palette = paletteOf(theme, mode);
        expect(css).toContain(`[${HTML_ATTRIBUTE.THEME}="${theme}"][${HTML_ATTRIBUTE.MODE}="${mode}"],`);
        expect(css).toContain(`[${HTML_ATTRIBUTE.MODE}="${mode}"] [${HTML_ATTRIBUTE.THEME}="${theme}"] {`);
        expect(css).toContain(`--bg: ${palette.bg};`);
        expect(css).toContain(`--on-primary: ${onColors(palette).primary};`);
      }
    }
  });

  it("falls back to a complete theme before the script has run", () => {
    expect(generateThemeCss()).toContain(`:root:not([${HTML_ATTRIBUTE.THEME}]) {`);
  });

  it("makes a pre-paint script that is valid and sets every attribute", () => {
    const script = generateThemeInitScript();
    expect(() => new Function(script)).not.toThrow();
    for (const attribute of Object.values(HTML_ATTRIBUTE)) expect(script).toContain(`"${attribute}"`);
  });

  describe("running the pre-paint script", () => {
    function run(stored: string | null, media: { dark: boolean; reduced: boolean } = { dark: true, reduced: false }) {
      const attributes = new Map<string, string>();
      const root = { setAttribute: (name: string, value: string) => attributes.set(name, value) };
      const matchMedia = (query: string) => ({ matches: query.includes("dark") ? media.dark : media.reduced });
      const localStorage = {
        getItem: () => {
          if (stored === null) return null;
          return stored;
        },
      };
      new Function("document", "window", "localStorage", generateThemeInitScript())({ documentElement: root }, { matchMedia }, localStorage);
      return Object.fromEntries(attributes);
    }

    it("applies saved preferences", () => {
      const result = run(JSON.stringify({ theme: "bubble", appearance: "light", motion: "off", textSize: "large" }));
      expect(result).toEqual({ "data-theme": "bubble", "data-mode": "light", "data-motion": "off", "data-text": "large" });
    });

    it("uses the system appearance and reduced-motion setting when nothing is saved", () => {
      expect(run(null, { dark: false, reduced: true })).toEqual({ "data-theme": "neon", "data-mode": "light", "data-motion": "reduced", "data-text": "normal" });
      expect(run(null, { dark: true, reduced: false })).toMatchObject({ "data-mode": "dark", "data-motion": "full" });
    });

    it("ignores unknown or corrupt values", () => {
      expect(run(JSON.stringify({ theme: "hacker", appearance: 7, motion: "warp" }))).toMatchObject({ "data-theme": "neon", "data-motion": "full" });
      expect(run("{not json")).toMatchObject({ "data-theme": "neon" });
    });
  });
});
