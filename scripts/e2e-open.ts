/**
 * End-to-end check of open rooms in a real Chrome, on phone-sized screens: a host opens a room, strangers
 * find it on the join page, and the host lets one in, turns one away and blocks one.
 *
 * Needs the same build and local game server as e2e-entry. Pass a folder to keep screenshots:
 *   pnpm e2e:open [screenshots-dir]
 */
import { chromium, type Browser, type Page } from "playwright-core";
import { ROUTES } from "../src/features/entry/constants";
import { appears, BUILD_DIR, checks, newPage, next, open, record, REALTIME, ROOM_URL_PATTERN, SITE_PORT, widest } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Meera";
/** The first stranger is the one photographed. */
const FIRST_GUEST = "Aman";
const shots = process.argv[2];
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/open-${name}.png` });
};

/** A stranger finds the host's room in the list and asks to join it. */
async function ask(browser: Browser, problems: string[], nickname: string): Promise<Page> {
  const page = await newPage(browser, problems, nickname, PHONE);
  await open(page, ROUTES.JOIN);
  await page.locator("label", { hasText: "Random group" }).click();
  const row = page.getByRole("button", { name: new RegExp(`${HOST}'s room`) }).first();
  await row.waitFor({ timeout: 10_000 });
  if (nickname === FIRST_GUEST) await shot(page, "1-list");
  await row.click();
  await page.getByLabel("Your nickname").fill(nickname);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  if (nickname === FIRST_GUEST) await shot(page, "2-ask");
  await page.getByRole("button", { name: "Ask to join" }).click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
  return page;
}

async function main(): Promise<number> {
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const host = await newPage(browser, problems, "host", PHONE);
    await open(host, ROUTES.CREATE);
    await host.locator("label", { hasText: "Anyone (list my room)" }).click();
    await next(host);
    record("create: an open room needs the host's age confirmation", (await host.getByRole("alert").filter({ hasText: /18 or older/ }).count()) > 0);
    await host.getByRole("checkbox", { name: /18 or older/ }).check();
    await shot(host, "0-create");
    await next(host);
    await host.getByLabel("Nickname").fill(HOST);
    await next(host);
    await next(host);
    await host.getByRole("button", { name: "Create room" }).click();
    await host.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
    record("create: the open room's lobby opens", await appears(host.getByRole("heading", { name: "Lobby" })));

    const guest = await ask(browser, problems, FIRST_GUEST);
    record("guest: waits for the host, with no room shown", (await appears(guest.getByText("Waiting for the host to let you in…"))) && (await guest.getByRole("heading", { name: "Lobby" }).count()) === 0);
    await shot(guest, "3-waiting");
    const card = host.getByRole("region", { name: "Join requests" });
    record("host: sees who is asking", await appears(card.getByText("Aman")));
    await shot(host, "4-request");
    await card.getByRole("button", { name: "Let in" }).click();
    record("guest: is in the lobby once let in", await appears(guest.getByRole("heading", { name: "Lobby" })));
    await shot(guest, "5-in");
    await guest.reload();
    record("guest: keeps the seat after a reload", await appears(guest.getByRole("heading", { name: "Lobby" }), 10_000));

    const turnedAway = await ask(browser, problems, "Bela");
    await card.getByText("Bela").waitFor();
    await card.getByRole("button", { name: "Not now" }).click();
    record("declined: the guest is told", await appears(turnedAway.getByRole("heading", { name: "You weren't let in" })));
    await shot(turnedAway, "6-declined");

    const blocked = await ask(browser, problems, "Chirag");
    await card.getByText("Chirag").waitFor();
    await card.getByRole("button", { name: "Block" }).click();
    await blocked.getByRole("heading", { name: "You weren't let in" }).waitFor();
    const code = ROOM_URL_PATTERN.exec(host.url())?.[1] ?? "";
    await open(blocked, `${ROUTES.JOIN}?code=${code}`);
    await blocked.getByLabel("Your nickname").fill("Chirag2");
    await blocked.getByRole("checkbox", { name: /18 or older/ }).check();
    await blocked.getByRole("button", { name: "Ask to join" }).click();
    record("blocked: asking again is refused", await appears(blocked.getByRole("heading", { name: "You couldn't join" }), 10_000));

    for (const [label, page] of [["host", host], ["guest", guest]] as const) {
      record(`${label}: no sideways scroll on a phone`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, (await widest(page)).join("; "));
    }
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
