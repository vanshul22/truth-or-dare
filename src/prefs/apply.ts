import { APPEARANCE, HTML_ATTRIBUTE, MODE, type Mode } from "../theme/constants";
import type { Prefs } from "./schema";

/** `system` follows the device; the other two are an explicit choice. */
export function resolveMode(appearance: Prefs["appearance"], systemPrefersDark: boolean): Mode {
  if (appearance === APPEARANCE.SYSTEM) return systemPrefersDark ? MODE.DARK : MODE.LIGHT;
  return appearance;
}

export interface AttributeTarget {
  setAttribute(name: string, value: string): void;
}

/** Writes the preferences onto `<html>`, where the generated stylesheet reads them. */
export function applyPrefs(target: AttributeTarget, prefs: Prefs, systemPrefersDark: boolean): void {
  target.setAttribute(HTML_ATTRIBUTE.THEME, prefs.theme);
  target.setAttribute(HTML_ATTRIBUTE.MODE, resolveMode(prefs.appearance, systemPrefersDark));
  target.setAttribute(HTML_ATTRIBUTE.MOTION, prefs.motion);
  target.setAttribute(HTML_ATTRIBUTE.TEXT, prefs.textSize);
}
