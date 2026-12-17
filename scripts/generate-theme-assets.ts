/** Writes the generated stylesheet and pre-paint script. Run `pnpm theme:generate` after editing src/theme/themes.ts. */
import { writeFileSync } from "node:fs";
import { generateThemeCss, generateThemeInitScript } from "../src/theme/generate";

export const THEME_CSS_PATH = "src/theme/themes.generated.css";
export const THEME_INIT_PATH = "public/theme-init.js";

writeFileSync(THEME_CSS_PATH, generateThemeCss());
writeFileSync(THEME_INIT_PATH, generateThemeInitScript());
console.log(`Wrote ${THEME_CSS_PATH} and ${THEME_INIT_PATH}`);
