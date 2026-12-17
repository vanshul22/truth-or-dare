/**
 * Takes a screenshot of the design page for every theme in light and dark, at phone and desktop width,
 * and reports console errors and horizontal overflow. Needs a built site (`pnpm build`) and Chrome.
 *
 *   pnpm theme:screenshots <output-dir>
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { APPEARANCE, MODE, MODES, PREFS_STORAGE_KEY, THEMES } from "../src/theme/constants";

const BUILD_DIR = "out";
const CONSOLE_ERROR = "error";
const PAGE_PATH = "/design/";
const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
] as const;
const MIME: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json", ".txt": "text/plain" };

function serve(): Promise<{ url: string; close: () => void }> {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/"));
    // Like the static host: "/design/" serves design.html, "/" serves index.html.
    const base = join(BUILD_DIR, path.replace(/[\\/]+$/, ""));
    const candidates = [join(base, "index.html"), `${base}.html`, base];
    const file = candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile()) ?? "";
    if (!file) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => server.close() });
    });
  });
}

async function main(): Promise<number> {
  const outDir = process.argv[2];
  if (!outDir) throw new Error("Usage: pnpm theme:screenshots <output-dir>");
  mkdirSync(outDir, { recursive: true });
  const site = await serve();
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
