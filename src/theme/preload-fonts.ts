import { preload } from "react-dom";
import interUrl from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
import soraUrl from "@fontsource-variable/sora/files/sora-latin-wght-normal.woff2";

/**
 * Asks the browser to start downloading the default theme's two fonts right away, instead of waiting
 * until the stylesheet has been read. Without this the text first paints in a fallback font and then
 * repaints larger when the real font arrives, which Lighthouse counts as a slow largest paint.
 * Only the default (Neon) fonts are preloaded; another theme's fonts download when it is chosen.
 */
export function preloadDefaultFonts(): void {
  for (const href of [soraUrl, interUrl]) preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
}
