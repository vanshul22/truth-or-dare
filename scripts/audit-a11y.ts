/**
 * Accessibility audit: runs axe-core on every public page in all six themes, light and dark, at phone
 * width. Fails on any "serious" or "critical" problem and lists the rest. Needs a built site and Chrome.
 *
 *   pnpm build && pnpm audit:a11y
 */
import { createRequire } from "node:module";
import { chromium, type Page } from "playwright-core";
import { ADULT_ACCESS_VALUE, QUERY, ROUTES } from "../src/features/entry/constants";
import { APPEARANCE, MODE, MODES, PREFS_STORAGE_KEY, THEMES } from "../src/theme/constants";
import { serveBuild } from "./lib/static-site";

const BUILD_DIR = "out";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const BLOCKING = new Set(["serious", "critical"]);

type AxeResult = { violations: { id: string; impact: string | null; help: string; nodes: { target: unknown[] }[] }[] };
declare global {
  interface Window {
    axe: { run: (context?: unknown, options?: unknown) => Promise<AxeResult> };
  }
}

type Scenario = { name: string; path: string; prepare?: (page: Page) => Promise<void> };

const next = (page: Page) => page.getByRole("button", { name: "Next" }).click();

const ADULT_CREATE = `${ROUTES.CREATE}?${QUERY.ADULT_ACCESS}=${ADULT_ACCESS_VALUE}`;

const SCENARIOS: Scenario[] = [
  { name: "landing", path: ROUTES.HOME },
  { name: "rules", path: ROUTES.RULES },
  { name: "privacy", path: ROUTES.PRIVACY },
  { name: "join", path: ROUTES.JOIN },
  { name: "join (bad code)", path: `${ROUTES.JOIN}?code=ZZZZZZ` },
  { name: "room (bad link)", path: `${ROUTES.ROOM}?code=x` },
  { name: "create: mode", path: ROUTES.CREATE },
  {
    name: "create: 18+ audience",
    path: ADULT_CREATE,
    prepare: async (page) => {
      await next(page);
      await page.getByRole("switch", { name: /18\+ room/ }).click();
    },
  },
  {
    name: "create: nickname error",
    path: ADULT_CREATE,
    prepare: async (page) => {
      await next(page);
      await next(page);
      await next(page);
    },
  },
  {
    name: "create: deck",
    path: ADULT_CREATE,
    prepare: async (page) => {
      await next(page);
      await next(page);
      await page.getByLabel("Nickname").fill("Axe Test");
      await next(page);
    },
  },
  {
    name: "create: rules",
    path: ADULT_CREATE,
    prepare: async (page) => {
      await next(page);
      await next(page);
      await page.getByLabel("Nickname").fill("Axe Test");
      await next(page);
      await next(page);
    },
  },
];

async function main(): Promise<number> {
  const site = await serveBuild({ dir: BUILD_DIR, port: 0 });
  const browser = await chromium.launch({ channel: "chrome" });
  const blocking: string[] = [];
  const minor = new Map<string, number>();
  let runs = 0;
  try {
    for (const theme of THEMES) {
      for (const mode of MODES) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
        const prefs = JSON.stringify({ theme, appearance: mode === MODE.DARK ? APPEARANCE.DARK : APPEARANCE.LIGHT });
        await context.addInitScript(([key, value]) => window.localStorage.setItem(key as string, value as string), [PREFS_STORAGE_KEY, prefs]);
        for (const scenario of SCENARIOS) {
          const page = await context.newPage();
          await page.goto(`${site.url}${scenario.path}`, { waitUntil: "networkidle" });
          await page.waitForTimeout(350);
          await scenario.prepare?.(page);
          await page.addScriptTag({ path: axePath });
          const result = await page.evaluate(() => window.axe.run(document, { resultTypes: ["violations"] }));
          runs += 1;
          for (const violation of result.violations) {
            const where = `${theme}/${mode} ${scenario.name}: ${violation.id} (${violation.impact}) ${violation.help} -> ${violation.nodes.slice(0, 2).map((node) => String(node.target)).join(" ; ")}`;
            if (BLOCKING.has(violation.impact ?? "")) blocking.push(where);
            else minor.set(violation.id, (minor.get(violation.id) ?? 0) + 1);
          }
          await page.close();
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
    site.close();
  }
  console.log(`${runs} page checks (${THEMES.length} themes x ${MODES.length} modes x ${SCENARIOS.length} screens).`);
  if (minor.size > 0) console.log(`Minor or moderate findings: ${[...minor].map(([id, count]) => `${id} x${count}`).join(", ")}`);
  console.log(blocking.length === 0 ? "No serious or critical accessibility problems." : `Serious or critical problems:\n  ${blocking.join("\n  ")}`);
  return blocking.length === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
