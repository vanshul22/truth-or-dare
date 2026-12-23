/** Names for the theme system. Values are what is stored in preferences and written to HTML attributes. */

export const THEME = {
  NEON: "neon",
  MINIMAL: "minimal",
  RETRO: "retro",
  PLAYFUL: "playful",
  CLASSIC: "classic",
  BUBBLE: "bubble",
  POSTER: "poster",
} as const;
export type Theme = (typeof THEME)[keyof typeof THEME];
export const THEMES = Object.values(THEME);

/** The mode actually shown. A preference of `system` resolves to one of these. */
export const MODE = { LIGHT: "light", DARK: "dark" } as const;
export type Mode = (typeof MODE)[keyof typeof MODE];
export const MODES = Object.values(MODE);

export const APPEARANCE = { LIGHT: "light", DARK: "dark", SYSTEM: "system" } as const;
export type Appearance = (typeof APPEARANCE)[keyof typeof APPEARANCE];

export const MOTION = { FULL: "full", REDUCED: "reduced", OFF: "off" } as const;
export type Motion = (typeof MOTION)[keyof typeof MOTION];

export const TEXT_SIZE = { NORMAL: "normal", LARGE: "large" } as const;
export type TextSize = (typeof TEXT_SIZE)[keyof typeof TEXT_SIZE];

/** The attributes written on `<html>`; the generated stylesheet and the tests select on these. */
export const HTML_ATTRIBUTE = {
  THEME: "data-theme",
  MODE: "data-mode",
  MOTION: "data-motion",
  TEXT: "data-text",
} as const;

/** localStorage key and cross-tab channel for personal preferences. */
export const PREFS_STORAGE_KEY = "tod:prefs:v1";
export const PREFS_CHANNEL = "tod:prefs";

export const THEME_INIT_SCRIPT_PATH = "/theme-init.js";
