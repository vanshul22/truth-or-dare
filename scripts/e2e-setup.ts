/**
 * End-to-end check, on phone-sized screens, of getting a game set up and ended: deck cards on the home page,
 * the footer's contact link, the "i" buttons, switching to "Our own" questions in the middle of a game, and
 * the two-tap End game and Leave buttons.
 *
 * Needs the same build and local game server as e2e-entry. Pass a folder to keep screenshots:
 *   pnpm e2e:setup [screenshots-dir]
 */
import { chromium, type Page } from "playwright-core";
import { ROUTES } from "../src/features/entry/constants";
import { appears, BUILD_DIR, checks, joinByInvite, newPage, next, open, record, REALTIME, ROOM_URL_PATTERN, SITE_PORT, spinAndRead, widest } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUEST = "Aman";
const shots = process.argv[2];
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/setup-${name}.png` });
};
const exactButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const fits = async (page: Page, label: string) =>
  record(`${label}: no sideways scroll on a phone`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, (await widest(page)).join("; "));

async function main(): Promise<number> {
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    // --- home page ---------------------------------------------------------------------------------------
    const host = await newPage(browser, problems, HOST, PHONE);
    await open(host, ROUTES.HOME);
    const footer = host.locator("footer");
    record("footer: contact link, and no source code or system status", (await footer.getByRole("link", { name: "Contact me" }).count()) === 1 && (await footer.getByRole("link", { name: /Source code|System status/ }).count()) === 0);
    await shot(host, "0-footer");
    await host.getByRole("link", { name: /Friends \(Bold\)/ }).click();
    record("home: tapping a deck opens create with that deck", await appears(host.getByText("Deck picked: Friends (Bold)")));
    await shot(host, "1-create");

    // --- the "i" buttons on the create page --------------------------------------------------------------
    await next(host);
    await host.getByLabel("Nickname").fill(HOST);
    await next(host);
    record("create: the tapped deck is the one selected", await host.locator("label", { hasText: "Friends (Bold)" }).locator("input").isChecked());
    const about = exactButton(host, "About Spinner");
    // Nothing on this screen has been clicked: the deck was already selected on arrival.
    await host.keyboard.press("Enter");
    const movedOn = await appears(about, 3000);
    record("create: Enter on the deck step moves to the next one", movedOn);
    if (!movedOn) await next(host);
    await about.click();
    record("info: a tap shows what the setting does", await appears(host.getByRole("tooltip")));
    await shot(host, "2-info");
    await fits(host, "create");
    await about.click();
    record("info: a second tap hides it", (await host.getByRole("tooltip").count()) === 0);
    await host.getByRole("button", { name: "Create room" }).click();
    await host.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
    const code = ROOM_URL_PATTERN.exec(host.url())?.[1] ?? "";
    const guest = await joinByInvite(browser, problems, code, GUEST, GUEST, PHONE);

    // --- "Our own" in the middle of a turn ---------------------------------------------------------------
    await exactButton(host, "Start game").click();
    const picked = await spinAndRead(host, [guest]);
    await exactButton(picked === HOST ? host : guest, "Truth").click();
    await exactButton(host, "Game settings").click();
    const sheet = host.getByRole("dialog").filter({ hasText: "Where do the questions come from?" });
    const escaped = sheet.getByRole("button", { name: "About Who can spin", exact: true });
    await escaped.click();
    await host.keyboard.press("Escape");
    record("info: Escape hides the text and leaves the settings open", (await sheet.getByRole("tooltip").count()) === 0 && (await sheet.count()) === 1);
    const source = sheet.locator("fieldset", { hasText: "Where do the questions come from?" });
    await source.locator("label", { hasText: "Our own" }).click();
    record("mid-game: choosing Our own opens the question box", await appears(sheet.getByLabel("Your question")));
    await shot(host, "3-mid-game");
    await sheet.getByLabel("Your question").fill("What is the silliest thing you ever cried about?");
    await sheet.getByRole("button", { name: "Add truth" }).click();
    await sheet.locator("fieldset", { hasText: "This question is a" }).locator("label", { hasText: "Dare" }).click();
    await sheet.getByLabel("Your question").fill("Do your best catwalk across the room");
    await sheet.getByRole("button", { name: "Add dare" }).click();
    // The deck picker is only shown for ready-made questions, so its absence means the room switched.
    await sheet.getByLabel("Deck", { exact: true }).waitFor({ state: "detached" }).catch(() => {});
    record("mid-game: the game switches once the list is ready", (await sheet.getByLabel("Deck", { exact: true }).count()) === 0);
    await sheet.getByRole("button", { name: "Done" }).click();

    // --- two taps ----------------------------------------------------------------------------------------
    await exactButton(host, "End game").click();
    record("end game: the first tap says to tap again", await appears(exactButton(host, "Tap again to end")));
    await shot(host, "4-end-armed");
    await fits(host, "game");
    await guest.getByRole("button", { name: /^Leave/ }).click();
    record("leave: the first tap says to tap again", await appears(exactButton(guest, "Tap again to leave")));
    await exactButton(host, "Tap again to end").click();
    record("end game: the second tap ends it", await appears(host.getByRole("heading", { name: "The host ended the game" }), 10_000));
  } finally {
    await browser.close();
    site.close();
  }
  for (const problem of problems) console.log(problem);
  const failed = checks.filter((check) => !check.ok).length;
  console.log(`${checks.length - failed}/${checks.length} checks passed, ${problems.length} browser problems`);
  return failed === 0 && problems.length === 0 ? 0 : 1;
}

void main().then(
  (status) => process.exit(status),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
