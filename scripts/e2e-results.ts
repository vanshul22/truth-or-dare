/**
 * End-to-end check of the game length and the results (real Chrome, real local game server).
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:results
 *
 * The host picks 4 turns in the lobby; two players play them; the screen counts the turns, the game ends by itself,
 * both players see the same results with a share button, the room stays open, and the host can play again.
 */
import { chromium, type Page } from "playwright-core";
import { answerTruth, appears, BUILD_DIR, checks, createRoom, newPage, open, record, ROOM_URL_PATTERN, SITE_PORT, spinAndRead, spinButton } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";
import { FANFARE, START_TUNE } from "../src/features/party/fanfare";
import { BUZZ } from "../src/features/party/usePartyMoments";
import { PREFS_STORAGE_KEY } from "../src/theme/constants";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUEST = "Aman";
const TURNS = 4;
const FIRST_PLACE = "Place 1";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const exactButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** Counts the tones a page starts and the buzzes it asks for, so a test can hear the party without ears. */
async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const heard = { tones: 0, buzzes: [] as string[] };
    Object.assign(globalThis, { heard });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      heard.tones += 1;
      start.call(this, when);
    };
    navigator.vibrate = (pattern) => {
      heard.buzzes.push(String(pattern));
      return true;
    };
  });
}
const heardBy = (page: Page) => page.evaluate(() => (globalThis as unknown as { heard: { tones: number; buzzes: string[] } }).heard);

async function main(): Promise<number> {
  const health = await fetch("http://localhost:8787/v1/health").catch(() => null);
  if (!health?.ok) throw new Error("The game server is not running. Start it with: pnpm dev:worker");
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const host = await newPage(browser, problems, HOST, PHONE);
    const guest = await newPage(browser, problems, GUEST, PHONE);
    const both = [host, guest];
    const page = (name: string) => (name === HOST ? host : guest);
    await Promise.all(both.map(listen));
    // The guest has switched sound off, so only the host’s phone should play the tune.
    await guest.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ sound: false })), PREFS_STORAGE_KEY);

    const code = await createRoom(host, { adult: false, attest: false, nickname: HOST, deck: /Icebreakers/ });
    record("setup: the host created a room", code !== null);
    if (code === null) return 1;
    await open(guest, `/join?code=${code}`);
    await guest.getByLabel("Your nickname").fill(GUEST);
    await button(guest, "Join room").click();
    await guest.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });

    await button(host, "Game settings").click();
    const sheet = host.getByRole("dialog");
    await sheet.locator("fieldset", { hasText: "Number of turns" }).locator("label", { hasText: new RegExp(`^${TURNS}$`) }).first().click();
    let chosen = false;
    for (let attempt = 0; attempt < 20 && !chosen; attempt++) {
      chosen = await sheet.getByRole("radio", { name: String(TURNS), exact: true }).first().isChecked();
      if (!chosen) await host.waitForTimeout(250);
    }
    record("settings: the host can choose the number of turns in the lobby", chosen);
    await sheet.getByRole("button", { name: "Done" }).click();
    await appears(guest.getByText(`${TURNS} turns.`));
    await button(host, "Start game").click();
    record("setup: the game starts for both", (await Promise.all(both.map((p) => appears(p.getByRole("heading", { name: "The game is on" }))))).every(Boolean));

    let lastAnswer = "";
    for (let turn = 1; turn <= TURNS; turn++) {
      const seen = await Promise.all(both.map((p) => appears(p.getByText(`Turn ${turn} of ${TURNS}`, { exact: true }).first())));
      record(`progress: both screens say Turn ${turn} of ${TURNS}`, seen.every(Boolean));
      const picked = await spinAndRead(host, [guest]);
      await exactButton(page(picked), "Truth").click();
      lastAnswer = await answerTruth(page(picked), `My answer number ${turn}`);
      if (turn < TURNS) await appears(spinButton(host));
    }

    record("end: both players see the results when the last turn is done", (await Promise.all(both.map((p) => appears(p.getByRole("heading", { name: "Game over" }).first(), 10_000)))).every(Boolean));
    if (process.env.E2E_SHOTS) await host.screenshot({ path: `${process.env.E2E_SHOTS}/results-host.png` });
    record("end: the results do not repeat the last answer", (await Promise.all(both.map(async (p) => (await p.getByRole("region", { name: "Last answer" }).count()) === 0 && (await p.getByText(lastAnswer, { exact: true }).count()) === 0))).every(Boolean), lastAnswer);
    if (process.env.E2E_SHOTS) {
      const phone = host.viewportSize()!;
      await host.setViewportSize({ width: 1366, height: 800 });
      await host.screenshot({ path: `${process.env.E2E_SHOTS}/results-laptop.png` });
      await host.setViewportSize(phone);
    }
    const rows = await Promise.all(both.map((p) => p.getByRole("list", { name: "Ranking" }).getByRole("listitem").count()));
    record("end: the ranking lists both players", rows.every((n) => n === 2), `rows ${rows.join(",")}`);
    const verdicts = await Promise.all(both.map((p) => p.getByText(/is the winner!|share the win!|Nobody won this time/).first().innerText().catch(() => "")));
    record("end: the card says who won (or that nobody did), and both screens agree", verdicts.every((text) => text.length > 0) && verdicts[0] === verdicts[1], verdicts.join(" | "));
    const places = await Promise.all(both.map((p) => p.getByRole("list", { name: "Ranking" }).getByText(/^Place \d$/).first().innerText().catch(() => "")));
    record("end: the first row of the ranking is marked as a place", places.every((text) => text === FIRST_PLACE), places.join(" | "));
    const chatGone = await Promise.all(both.map(async (p) => (await button(p, /^Chat/).count()) === 0 && (await button(p, "React").count()) === 0));
    record("end: chat and reactions are closed once the game is over", chatGone.every(Boolean));
    record("end: the screen says how many turns were played", (await Promise.all(both.map((p) => appears(p.getByText(`${TURNS} turns played`))))).every(Boolean));
    await host.waitForFunction((tones) => (globalThis as unknown as { heard: { tones: number } }).heard.tones >= tones, START_TUNE.length + FANFARE.length, { timeout: 3000 }).catch(() => undefined);
    const [hostHeard, guestHeard] = await Promise.all([heardBy(host), heardBy(guest)]);
    record("party: one tune when the game starts and one when it ends", hostHeard.tones === START_TUNE.length + FANFARE.length, `${hostHeard.tones} of ${START_TUNE.length + FANFARE.length} tones`);
    record("party: a phone with Sound off stays silent", guestHeard.tones === 0, `${guestHeard.tones} tones`);
    const count = (list: string[], pattern: readonly number[]) => list.filter((entry) => entry === String(pattern)).length;
    record("party: each phone buzzes when its player is picked", [hostHeard, guestHeard].every((heard) => count(heard.buzzes, BUZZ.PICKED) === TURNS / 2), JSON.stringify([hostHeard.buzzes, guestHeard.buzzes]));
    record("party: and once more when the game ends", [hostHeard, guestHeard].every((heard) => count(heard.buzzes, BUZZ.GAME_OVER) === 1));
    record("end: everybody has a Share results button", (await Promise.all(both.map((p) => appears(button(p, "Share results"))))).every(Boolean));
    record("end: the results have a Home link", (await Promise.all(both.map((p) => appears(p.getByLabel("Results").getByRole("link", { name: "Home", exact: true }))))).every(Boolean));
    record("end: only the host can start another game", (await appears(button(host, "Play again"))) && (await button(guest, "Play again").count()) === 0);

    await guest.reload({ waitUntil: "networkidle" });
    record("end: the room stays open, a reload still shows the results", await appears(guest.getByRole("heading", { name: "Game over" }).first(), 10_000));

    await host.reload({ waitUntil: "networkidle" });
    await appears(host.getByRole("heading", { name: "Game over" }).first(), 10_000);
    await host.waitForTimeout(1000);
    const after = await heardBy(host);
    record("party: a reload on the results stays quiet", after.tones === 0 && after.buzzes.length === 0, JSON.stringify(after));
    await button(host, "Play again").click();
    record("again: the host's Play again takes everybody back to the lobby", (await Promise.all(both.map((p) => appears(p.getByRole("heading", { name: "Lobby" }).first(), 10_000)))).every(Boolean));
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
