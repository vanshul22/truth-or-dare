import { useColorScheme } from "react-native";
import { APPEARANCE, MODE, type Mode } from "../../src/theme/constants";
import { INK, onColors, THEME_DEFINITIONS, type Palette } from "../../src/theme/themes";
import { usePrefs } from "./prefs";

export { INK };

/** Whether the screen is shown light or dark: the person's choice, or the phone's. */
export function useMode(): Mode {
  const system = useColorScheme();
  const { prefs } = usePrefs();
  if (prefs.appearance !== APPEARANCE.SYSTEM) return prefs.appearance;
  return system === MODE.DARK ? MODE.DARK : MODE.LIGHT;
}

export type AppPalette = Palette & {
  /** The ink that can be read on a filled `primary`. Some themes have a pale one, where white would vanish. */
  onPrimary: string;
  cardRadius: number;
  controlRadius: number;
};

/** The website's colours and corner shapes for the chosen theme. */
export function usePalette(): AppPalette {
  const mode = useMode();
  const { prefs } = usePrefs();
  const theme = THEME_DEFINITIONS[prefs.theme];
  const palette = theme[mode];
  return { ...palette, onPrimary: onColors(palette).primary, cardRadius: parseInt(theme.radius.card, 10), controlRadius: Math.min(24, parseInt(theme.radius.control, 10)) };
}
