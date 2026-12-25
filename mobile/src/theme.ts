import { useColorScheme } from "react-native";
import { MODE, THEME } from "../../src/theme/constants";
import { INK, THEME_DEFINITIONS, type Palette } from "../../src/theme/themes";

export { INK };

/** The website's default colours, following the phone's light or dark setting. */
export function usePalette(): Palette {
  const theme = THEME_DEFINITIONS[THEME.NEON];
  return useColorScheme() === MODE.DARK ? theme.dark : theme.light;
}
