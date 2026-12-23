import { THEME, type Mode, type Theme } from "./constants";
import { onColor } from "./contrast";

/** Ink colours for text placed on a filled accent (buttons, chips). */
export const INK = { DARK: "#0a0a12", LIGHT: "#ffffff" } as const;

export type Palette = {
  bg: string;
  /** Cards and panels. Always opaque: translucent looks are pre-blended so contrast can be checked. */
  surface: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  truth: string;
  dare: string;
};

export type ThemeDefinition = {
  id: Theme;
  label: string;
  feel: string;
  light: Palette;
  dark: Palette;
  radius: { card: string; control: string };
  shadow: string;
  fonts: { display: string; body: string };
  /** Lucide stroke width: lighter themes use a finer line. */
  iconStroke: number;
};

const SANS_FALLBACK = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const SERIF_FALLBACK = "Georgia, 'Times New Roman', serif";
const MONO_FALLBACK = "ui-monospace, 'Cascadia Mono', Consolas, monospace";

export const THEME_DEFINITIONS: Readonly<Record<Theme, ThemeDefinition>> = {
  [THEME.NEON]: {
    id: THEME.NEON,
    label: "Modern Neon",
    feel: "Gradients and glow",
    dark: { bg: "#0b0b14", surface: "#16162b", border: "#2c2c4f", text: "#f4f4ff", muted: "#a9a9c8", primary: "#a855f7", truth: "#22d3ee", dare: "#f43f5e" },
    light: { bg: "#f7f5ff", surface: "#ffffff", border: "#ddd6f3", text: "#1a1530", muted: "#5b5575", primary: "#7c3aed", truth: "#0891b2", dare: "#e11d48" },
    radius: { card: "16px", control: "12px" },
    shadow: "0 0 28px color-mix(in srgb, var(--primary) 32%, transparent)",
    fonts: { display: `"Sora Variable", ${SANS_FALLBACK}`, body: `"Inter Variable", ${SANS_FALLBACK}` },
    iconStroke: 2,
  },
  [THEME.MINIMAL]: {
    id: THEME.MINIMAL,
    label: "Minimal",
    feel: "Clean and spacious",
    dark: { bg: "#111113", surface: "#1a1a1d", border: "#2e2e33", text: "#ededef", muted: "#a1a1aa", primary: "#ededef", truth: "#60a5fa", dare: "#f87171" },
    light: { bg: "#fafafa", surface: "#ffffff", border: "#e4e4e7", text: "#18181b", muted: "#5c5c66", primary: "#18181b", truth: "#2563eb", dare: "#dc2626" },
    radius: { card: "12px", control: "8px" },
    shadow: "0 0 0 1px var(--border)",
    fonts: { display: `"Geist Variable", ${SANS_FALLBACK}`, body: `"Geist Variable", ${SANS_FALLBACK}` },
    iconStroke: 1.75,
  },
  [THEME.RETRO]: {
    id: THEME.RETRO,
    label: "Retro",
    feel: "Arcade",
    dark: { bg: "#1b1035", surface: "#2a1a4d", border: "#5a41a0", text: "#fff1d0", muted: "#cbbce6", primary: "#ffb000", truth: "#00e5a0", dare: "#ff4d6d" },
    light: { bg: "#fff4d6", surface: "#fffbef", border: "#b88a1a", text: "#2a1a00", muted: "#6b4e16", primary: "#b45309", truth: "#047857", dare: "#be123c" },
    radius: { card: "4px", control: "4px" },
    shadow: "4px 4px 0 var(--border)",
    fonts: { display: `"Press Start 2P", ${MONO_FALLBACK}`, body: `"Space Mono", ${MONO_FALLBACK}` },
    iconStroke: 2.25,
  },
  [THEME.PLAYFUL]: {
    id: THEME.PLAYFUL,
    label: "Playful",
    feel: "Colourful and youthful",
    dark: { bg: "#1e1b2e", surface: "#2b2742", border: "#4a4472", text: "#fff5fa", muted: "#cdc6e4", primary: "#ff7ab6", truth: "#4ade80", dare: "#fb923c" },
    light: { bg: "#fff7ec", surface: "#ffffff", border: "#f0dcc0", text: "#2b1b2e", muted: "#6e5a70", primary: "#db2777", truth: "#15803d", dare: "#c2410c" },
    radius: { card: "24px", control: "999px" },
    shadow: "0 8px 0 -2px color-mix(in srgb, var(--primary) 35%, transparent)",
    fonts: { display: `"Fredoka Variable", ${SANS_FALLBACK}`, body: `"Nunito Variable", ${SANS_FALLBACK}` },
    iconStroke: 2.25,
  },
  [THEME.CLASSIC]: {
    id: THEME.CLASSIC,
    label: "Classic",
    feel: "Elegant",
    dark: { bg: "#14110f", surface: "#1f1b18", border: "#3d352e", text: "#f3ede4", muted: "#b9ad9e", primary: "#c9a227", truth: "#8fb3d9", dare: "#d16a7e" },
    light: { bg: "#faf7f2", surface: "#ffffff", border: "#e6ddd0", text: "#231d17", muted: "#6b5f52", primary: "#8a6a00", truth: "#2f5d8a", dare: "#8c1c3a" },
    radius: { card: "8px", control: "6px" },
    shadow: "0 10px 30px -12px rgb(0 0 0 / 0.45)",
    fonts: { display: `"Playfair Display Variable", ${SERIF_FALLBACK}`, body: `"Source Sans 3 Variable", ${SANS_FALLBACK}` },
    iconStroke: 1.75,
  },
  [THEME.BUBBLE]: {
    id: THEME.BUBBLE,
    label: "Bubble",
    feel: "Glossy and bouncy",
    dark: { bg: "#0e1430", surface: "#1b2454", border: "#3a4894", text: "#eaf0ff", muted: "#b0bdeb", primary: "#7aa2ff", truth: "#5eead4", dare: "#ff8fbf" },
    light: { bg: "#eaf6ff", surface: "#ffffff", border: "#c3dcf5", text: "#12204a", muted: "#4b5e8f", primary: "#3b6cf6", truth: "#0b7a6e", dare: "#e0457f" },
    radius: { card: "28px", control: "999px" },
    shadow: "inset 0 2px 0 rgb(255 255 255 / 0.35), 0 10px 30px -10px color-mix(in srgb, var(--primary) 55%, transparent)",
    fonts: { display: `"Baloo 2 Variable", ${SANS_FALLBACK}`, body: `"Quicksand Variable", ${SANS_FALLBACK}` },
    iconStroke: 2.25,
  },
  // Its main button is a yellow block painted in effects.css; `primary` stays dark enough to read as an icon or outline on cream.
  [THEME.POSTER]: {
    id: THEME.POSTER,
    label: "Party Poster",
    feel: "Bold blocks and outlines",
    dark: { bg: "#17141f", surface: "#242031", border: "#f3e6c8", text: "#fff3dd", muted: "#cbc0ac", primary: "#93a5ff", truth: "#2ee6a6", dare: "#ff6b60" },
    light: { bg: "#fff3dd", surface: "#ffffff", border: "#161616", text: "#161616", muted: "#4d473d", primary: "#2b47d9", truth: "#087a55", dare: "#d0342c" },
    radius: { card: "14px", control: "14px" },
    shadow: "5px 5px 0 var(--ink-shadow, #161616)",
    fonts: { display: `"Inter Variable", ${SANS_FALLBACK}`, body: `"Inter Variable", ${SANS_FALLBACK}` },
    iconStroke: 2.5,
  },
};

/** The accent text colours, derived from each fill so a button label is always readable. */
export function onColors(palette: Palette): { primary: string; truth: string; dare: string } {
  return {
    primary: onColor(palette.primary, INK.DARK, INK.LIGHT),
    truth: onColor(palette.truth, INK.DARK, INK.LIGHT),
    dare: onColor(palette.dare, INK.DARK, INK.LIGHT),
  };
}

export const paletteOf = (theme: Theme, mode: Mode): Palette => THEME_DEFINITIONS[theme][mode];
