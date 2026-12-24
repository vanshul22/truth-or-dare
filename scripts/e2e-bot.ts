/**
 * End-to-end check, on a phone-sized screen, of one person playing against the computer player.
 *
 * Needs the same build and local game server as e2e-entry. Pass a folder to keep screenshots:
 *   pnpm e2e:bot [screenshots-dir]
 */
import { chromium, type Page } from "playwright-core";
import { BOT_NAMES } from "../shared/game/constants";
import { ROUTES } from "../src/features/entry/constants";
import { answerButton, answerTruth, appears, BUILD_DIR, checks, newPage, open, record, REALTIME, ROOM_URL_PATTERN, SITE_PORT, spinButton } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const BOT = BOT_NAMES[0];
const PLAY_FOR_MS = 120_000;
const shots = process.argv[2];
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/bot-${name}.png` });
};

async function main(): Promise<number> {
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const page = await newPage(browser, problems, HOST, PHONE);
    await open(page, ROUTES.HOME);
    await page.getByLabel("On your own? Play with a bot").fill(HOST);
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
    record("one tap makes a room with a bot in it", await appears(page.getByText(BOT, { exact: true })));
    await shot(page, "0-lobby");
    await page.getByRole("button", { name: "Start game", exact: true }).click();

    const caption = page.locator(".spinner-caption");
    const picked = (name: string) => caption.filter({ hasText: `${name} was picked.` });
    let mine = false;
    let bots = false;
    const until = Date.now() + PLAY_FOR_MS;
    // Play whatever the screen offers, until both of us have had a turn.
    while (!(mine && bots) && Date.now() < until) {
      const truth = page.getByRole("button", { name: "Truth", exact: true });
      const done = page.getByRole("button", { name: "Done", exact: true });
      if (await truth.isVisible()) await truth.click();
      else if (await answerButton(page).isVisible()) {
        await answerTruth(page, "Never ever");
        mine = true;
        await shot(page, "1-after-mine");
      } else if (await done.isVisible()) {
        await done.click();
        mine = true;
      } else if (await picked(BOT).isVisible()) {
        await shot(page, "2-bot-turn");
        // The bot finishes by itself: the next spin becomes possible without a tap from us.
        bots = await appears(spinButton(page).or(page.getByText(new RegExp(`Waiting for ${BOT}`))), 20_000);
      } else if (await spinButton(page).isVisible()) await spinButton(page).click();
      await page.waitForTimeout(700);
    }
    record("I get turns", mine);
    record("the bot plays its turns by itself", bots);
    record("no Done button for the bot's turn", (await page.getByRole("button", { name: `Done for ${BOT}` }).count()) === 0);
    await page.waitForTimeout(3000);
    record("its messages do not throw the chat open", (await page.locator("dialog[open]").count()) === 0);
    await page.getByRole("button", { name: /^Chat/ }).click();
    const log = page.getByRole("log");
    record("the bot chats", await appears(log.getByText(BOT).first()));
    await page.getByRole("dialog").getByRole("textbox").fill("are you a real person?");
    await page.keyboard.press("Enter");
    record("asked, it says it is a bot", await appears(log.getByText(/I am a bot/), 8000));
    await shot(page, "3-chat");
    record("no sideways scroll", (await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)));
  } finally {
    await browser.close();
    site.close();
  }
  const failed = checks.filter((check) => !check.ok).length;
  console.log(`${checks.length - failed}/${checks.length} checks passed, ${problems.length} browser problems`);
  for (const problem of problems) console.log(problem);
  return failed === 0 && problems.length === 0 ? 0 : 1;
}

main().then((code) => process.exit(code));
