/** WCAG 2.x contrast maths, used by the theme tests and by `onColor`. */

export type Rgb = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const channel = (value: number): number => {
  const scaled = value / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio between two colours, 1 (identical) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

/** Blends `top` at `alpha` over `bottom`: what a translucent surface really looks like. */
export function composite(top: string, alpha: number, bottom: string): string {
  const [tr, tg, tb] = hexToRgb(top);
  const [br, bg, bb] = hexToRgb(bottom);
  const mix = (t: number, b: number) => Math.round(t * alpha + b * (1 - alpha));
  return `#${[mix(tr, br), mix(tg, bg), mix(tb, bb)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Whichever of the two ink colours reads better on `background`. */
export function onColor(background: string, darkInk: string, lightInk: string): string {
  return contrastRatio(background, darkInk) >= contrastRatio(background, lightInk) ? darkInk : lightInk;
}
