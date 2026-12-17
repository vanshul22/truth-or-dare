/**
 * Takes a screenshot of the design page for every theme in light and dark, at phone and desktop width,
 * and reports console errors and horizontal overflow. Needs a built site (`pnpm build`) and Chrome.
 *
 *   pnpm theme:screenshots <output-dir>
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { serveBuild } from "./lib/static-site";
import { APPEARANCE, MODE, MODES, PREFS_STORAGE_KEY, THEMES } from "../src/theme/constants";

const BUILD_DIR = "out";
const CONSOLE_ERROR = "error";
const PAGE_PATH = "/design/";
const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

async function main(): Promise<number> {
  const outDir = process.argv[2];
  if (!outDir) throw new Error("Usage: pnpm theme:screenshots <output-dir>");
  mkdirSync(outDir, { recursive: true });
  const site = await serveBuild({ dir: BUILD_DIR, port: 0 });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    for (const theme of THEMES) {
      for (const mode of MODES) {
        for (const viewport of VIEWPORTS) {
          const context = await browser.newContext({ viewport, reducedMotion: "no-preference" });
          const prefs = JSON.stringify({ theme, appearance: mode === MODE.DARK ? APPEARANCE.DARK : APPEARANCE.LIGHT });
          await context.addInitScript(([key, value]) => window.localStorage.setItem(key as string, value as string), [PREFS_STORAGE_KEY, prefs]);
          const page = await context.newPage();
          const label = `${theme}-${mode}-${viewport.name}`;
          page.on("console", (message) => message.type() === CONSOLE_ERROR && !message.text().startsWith("Failed to load resource") && problems.push(`${label}: console error: ${message.text()}`));
          page.on("response", (response) => response.status() >= 400 && problems.push(`${label}: ${response.status()} for ${response.url()}`));
          page.on("pageerror", (error) => problems.push(`${label}: page error: ${error.message}`));
          await page.goto(`${site.url}${PAGE_PATH}`, { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (overflow > 0) problems.push(`${label}: page is ${overflow}px wider than the screen`);
          await page.screenshot({ path: join(outDir, `${label}.png`), fullPage: true });
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
    site.close();
  }
  console.log(problems.length === 0 ? `Screenshots written to ${outDir}; no console errors or overflow.` : `Problems:\n  ${problems.join("\n  ")}`);
  return problems.length === 0 ? 0 : 1;
}

main().then((code) => {
  process.exitCode = code;
});
