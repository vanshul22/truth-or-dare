/**
 * Accessibility audit for the room screens (lobby, settings, tab guard, removed, in-game): runs axe-core on
 * each in all six themes, light and dark, at phone width. Rooms are created for real, so it needs the local
 * game server and a build made against it (same setup as audit:mobile).
 *
 *   pnpm dev:worker   (in another terminal)
 *   NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   pnpm audit:a11y:rooms
 */
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { BUILD_DIR, REALTIME, SITE_PORT } from "./lib/e2e-kit";
import { buildScenes, type Scene } from "./lib/scenes";
import { serveBuild } from "./lib/static-site";
import { HTML_ATTRIBUTE, MODES, THEMES } from "../src/theme/constants";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const BLOCKING = new Set(["serious", "critical"]);
const ROOM_SCENES = new Set(["join-form-in-room", "join-form-in-room-18plus", "lobby-host", "lobby-host-manage", "lobby-guest", "settings-host-game", "settings-host-preferences", "settings-guest", "tab-takeover", "lobby-local-manage", "removed-from-room"]);

type AxeResult = { violations: { id: string; impact: string | null; help: string; nodes: { target: unknown[] }[] }[] };
declare global {
  interface Window {
    axe: { run: (context?: unknown, options?: unknown) => Promise<AxeResult> };
  }
}

async function main(): Promise<number> {
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  const blocking: string[] = [];
  const minor = new Map<string, number>();
  let runs = 0;
  let sceneSet;

  async function check(scene: Scene) {
    await scene.enter(scene.page);
    // Background tabs do not advance CSS transitions, which would leave colours half-switched when axe measures.
    await scene.page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
    for (const theme of THEMES) {
      for (const mode of MODES) {
        await scene.page.evaluate(
          ({ attr, name, appearance }) => {
            document.documentElement.setAttribute(attr.THEME, name);
            document.documentElement.setAttribute(attr.MODE, appearance);
          },
          { attr: HTML_ATTRIBUTE, name: theme, appearance: mode },
        );
        await scene.page.waitForTimeout(600);
        await scene.page.addScriptTag({ path: axePath });
        const result = await scene.page.evaluate(() => window.axe.run(document, { resultTypes: ["violations"] }));
        runs += 1;
        for (const violation of result.violations) {
          const where = `${theme}/${mode} ${scene.name}: ${violation.id} (${violation.impact}) ${violation.help} -> ${violation.nodes.slice(0, 2).map((node) => String(node.target)).join(" ; ")}`;
          if (BLOCKING.has(violation.impact ?? "")) blocking.push(where);
          else minor.set(violation.id, (minor.get(violation.id) ?? 0) + 1);
        }
      }
    }
    await scene.page.evaluate((attr) => {
      document.documentElement.removeAttribute(attr.THEME);
      document.documentElement.removeAttribute(attr.MODE);
    }, HTML_ATTRIBUTE);
    await scene.leave?.(scene.page);
  }

  try {
    sceneSet = await buildScenes(browser, problems);
    for (const scene of sceneSet.scenes.filter((candidate) => ROOM_SCENES.has(candidate.name))) {
      await check(scene);
      console.log(`done  ${scene.name}`);
    }
    for (const game of await sceneSet.startLocalGame()) await check(game);
  } finally {
    await sceneSet?.close();
    await browser.close();
    site.close();
  }
  console.log(`${runs} room-screen checks.`);
  if (minor.size > 0) console.log(`Minor or moderate findings: ${[...minor].map(([id, count]) => `${id} x${count}`).join(", ")}`);
  console.log(blocking.length === 0 ? "No serious or critical accessibility problems." : `Serious or critical problems:\n  ${blocking.join("\n  ")}`);
  if (problems.length > 0) console.log(`\nPage errors:\n${problems.join("\n")}`);
  return blocking.length === 0 && problems.length === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
