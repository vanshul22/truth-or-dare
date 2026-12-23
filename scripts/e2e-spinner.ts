/**
 * End-to-end check of the spinners in real Chrome windows against a real local game server (milestone 7).
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:spinner
 *
 * Three browser profiles with different themes and motion settings (Full, Reduced, Off) play the same room.
 * For each tool (bottle, pen, wheel) the host spins; every device must show the same picked player and the
 * same final angle, reveal within a moment of each other, and agree after a reload in the middle of a spin.
 */
import { chromium, type Browser, type Page } from "playwright-core";
import { appears, BUILD_DIR, checks, createRoom, open, record, ROOM_URL_PATTERN, SITE_PORT, watch } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";
import { MOTION, PREFS_STORAGE_KEY, THEME, type Motion, type Theme } from "../src/theme/constants";
import { SPINNER } from "../shared/game/enums";
import { angleToSeatIndex } from "../shared/game/spin";

const PHONE = { width: 390, height: 844 };
const REVEAL_TOLERANCE_MS = 700;
const TOOLS = Object.values(SPINNER);
const TOOL_LABEL = { [SPINNER.BOTTLE]: "Bottle", [SPINNER.PEN]: "Pen", [SPINNER.WHEEL]: "Wheel", [SPINNER.ARROW]: "Arrow", [SPINNER.ROCKET]: "Rocket", [SPINNER.MIC]: "Mic", [SPINNER.SPOON]: "Spoon" };
const SPINNER_ATTR = { STATE: "data-spin-state", ANGLE: "data-spinner-angle", TOOL: "data-spinner-tool" };
const STATE = { IDLE: "idle", SPINNING: "spinning", SETTLED: "settled" };

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const spinner = (page: Page) => page.locator(".spinner");
const stateOf = (page: Page) => spinner(page).getAttribute(SPINNER_ATTR.STATE);

async function profile(browser: Browser, problems: string[], label: string, theme: Theme, motion: Motion): Promise<Page> {
  const context = await browser.newContext({ viewport: PHONE, reducedMotion: motion === MOTION.FULL ? "no-preference" : "reduce" });
  const prefs = JSON.stringify({ theme, appearance: "dark", motion });
  await context.addInitScript(([key, value]) => window.localStorage.setItem(key as string, value as string), [PREFS_STORAGE_KEY, prefs]);
  return watch(await context.newPage(), problems, label);
}

async function joinAs(page: Page, code: string, nickname: string): Promise<void> {
  await open(page, `/join?code=${code}`);
  await page.getByLabel("Your nickname").fill(nickname);
  await button(page, "Join room").click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
}

/** Resolves with the local time at which this page's spinner reached `state`, or null on timeout. */
async function whenState(page: Page, state: string, timeout = 12_000): Promise<number | null> {
  try {
    await page.waitForFunction(([attr, wanted]) => document.querySelector(".spinner")?.getAttribute(attr as string) === wanted, [SPINNER_ATTR.STATE, state], { timeout, polling: 30 });
    return await page.evaluate(() => Date.now());
  } catch {
    return null;
  }
}

async function readSpin(page: Page): Promise<{ angle: number; caption: string }> {
  const angle = Number((await spinner(page).getAttribute(SPINNER_ATTR.ANGLE)) ?? "NaN");
  const caption = ((await page.locator(".spinner-caption").innerText()) ?? "").trim();
  return { angle, caption };
}

async function main(): Promise<number> {
  const health = await fetch("http://localhost:8787/v1/health").catch(() => null);
  if (!health?.ok) throw new Error("The game server is not running. Start it with: pnpm dev:worker");
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const host = await profile(browser, problems, "host", THEME.NEON, MOTION.FULL);
    const aman = await profile(browser, problems, "aman", THEME.RETRO, MOTION.REDUCED);
    const zoya = await profile(browser, problems, "zoya", THEME.BUBBLE, MOTION.OFF);
    const order = ["Riya", "Aman", "Zoya"];
    const everyone = [host, aman, zoya];

    let previousPick: string | null = null;
    for (const tool of TOOLS) {
      // Ending a game closes its room, so every tool gets a fresh room.
      const code = await createRoom(host, { adult: false, attest: false, nickname: "Riya", deck: /Friends \(Normal\)/ });
      record("setup: the host created a room", code !== null);
      if (code === null) return 1;
      await joinAs(aman, code, "Aman");
      await joinAs(zoya, code, "Zoya");
      // Choose the tool in the lobby, then start.
      await button(host, "Game settings").click();
      const sheet = host.getByRole("dialog");
      await sheet.locator("fieldset", { hasText: "Spinner" }).locator("label", { hasText: TOOL_LABEL[tool] }).first().click();
      // Re-spins are off by default; this script tests them.
      await sheet.locator("fieldset", { hasText: "Re-spins per turn" }).locator("label", { hasText: /^1$/ }).first().click();
      await sheet.getByRole("radio", { name: "1", exact: true }).first().waitFor();
      await sheet.getByRole("button", { name: "Done" }).click();
      await button(host, "Start game").click();
      const allIdle = await Promise.all(everyone.map((page) => appears(spinner(page).and(page.locator(`[${SPINNER_ATTR.TOOL}="${tool}"]`)), 8000)));
      record(`${tool}: every device shows the ${tool} before the first spin`, allIdle.every(Boolean));
      record(`${tool}: it starts idle`, (await Promise.all(everyone.map(stateOf))).every((state) => state === STATE.IDLE));
      record(`${tool}: only the host sees a Spin button first`, (await button(host, "Spin").isVisible()) && (await button(aman, "Spin").count()) === 0 && (await appears(aman.getByText(/Waiting for .* to spin/))));

      await button(host, "Spin").click();
      const spinning = await Promise.all(everyone.map((page) => whenState(page, STATE.SPINNING)));
      record(`${tool}: every device starts spinning`, spinning.every((at) => at !== null));

      // A reload in the middle of the spin must land on the same result (fast-forward from the server clock).
      await zoya.waitForTimeout(500);
      const reloaded = aman.reload({ waitUntil: "domcontentloaded" });
      const settledAt = await Promise.all([host, zoya].map((page) => whenState(page, STATE.SETTLED)));
      await reloaded;
      const amanAt = await whenState(aman, STATE.SETTLED);
      const stamps = [...settledAt, amanAt];
      record(`${tool}: every device reaches the result (one after a reload mid-spin)`, stamps.every((at) => at !== null));
      const times = stamps.filter((at): at is number => at !== null);
      record(`${tool}: the reveal happens at nearly the same moment (within ${REVEAL_TOLERANCE_MS} ms)`, times.length === 3 && Math.max(...times) - Math.min(...times) <= REVEAL_TOLERANCE_MS, `spread ${Math.max(...times) - Math.min(...times)} ms`);

      const results = await Promise.all(everyone.map(readSpin));
      const same = results.every((result) => result.caption === results[0]?.caption && Math.abs(result.angle - (results[0]?.angle ?? NaN)) < 0.01);
      record(`${tool}: the same player and the same angle on all three devices (neon, retro, bubble)`, same, JSON.stringify(results));
      const pickedName = results[0]?.caption.replace(/ was picked\.$/, "") ?? "";
      record(`${tool}: the pointer's angle points at the picked player`, angleToSeatIndex(results[0]?.angle ?? NaN, order.length) === order.indexOf(pickedName), `${pickedName} at ${results[0]?.angle}`);
      record(`${tool}: the host can re-spin and a guest cannot`, (await appears(button(host, /Re-spin/))) && (await button(aman, /Re-spin/).count()) === 0);

      if (tool === SPINNER.BOTTLE) {
        await button(host, /Re-spin/).click();
        const again = await Promise.all(everyone.map((page) => whenState(page, STATE.SETTLED, 15_000)));
        const after = await Promise.all(everyone.map(readSpin));
        previousPick = pickedName;
        record("re-spin: all devices settle again on one new player, never the one just picked", again.every((at) => at !== null) && after.every((result) => result.caption === after[0]?.caption) && !after[0]?.caption.startsWith(previousPick), JSON.stringify(after));
      }

      // Ending the game closes the room for everyone.
      await button(host, "End game").click();
      await button(host, "Tap again to end").click();
      record(`${tool}: ending the game closes the room on every device`, (await Promise.all(everyone.map((page) => appears(page.getByRole("heading", { name: "The host ended the game" }), 8000)))).every(Boolean));
    }
  } finally {
    await browser.close();
    site.close();
  }

  record("no console errors or page errors in any flow", problems.length === 0, problems.join(" | "));
  const failed = checks.filter((check) => !check.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed.`);
  return failed.length === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
