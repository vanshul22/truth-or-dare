/**
 * End-to-end check of the entry flows in a real Chrome, against a real local game server.
 *
 *   1. pnpm build   (with NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 and NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000)
 *   2. pnpm dev:worker   (needs worker/.dev.vars, copied from worker/.dev.vars.example)
 *   3. pnpm e2e:entry
 *
 * It starts a static server for out/ on 127.0.0.1:3000, drives the create wizard and the join page,
 * and also pokes the server directly to prove the 18+ rules are enforced there, not just in the UI.
 */
import { chromium, type Browser, type Locator, type Page } from "playwright-core";
import { ERROR_CODE } from "../shared/protocol/errors";
import { STORAGE_KEY } from "../src/features/entry/constants";
import { serveBuild } from "./lib/static-site";

const BUILD_DIR = "out";
const SITE_PORT = 3000;
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const REALTIME = "http://localhost:8787";
const CONSOLE_ERROR = "error";
const GENERIC_LOAD_ERROR = "Failed to load resource";
const HTTP_ERROR_FROM = 400;
/** The unknown-room lookup is expected to answer 404; the page turns it into friendly text. */
const IGNORED_URLS = /\/v1\/rooms\/ZZZZZZ$/;
const ROOM_URL_PATTERN = /\/room\/?\?code=([A-Z0-9]{6})/;
const DEVICE_ID = "e2e-device-0123456789abcdef";
const HOST_NICKNAME = "Riya";

type Check = { name: string; ok: boolean; detail?: string };
const checks: Check[] = [];
const record = (name: string, ok: boolean, detail?: string) => {
  checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
};

/** True when the element shows up within a few seconds (pages render a moment after navigation). */
async function appears(locator: Locator, timeout = 5000): Promise<boolean> {
  try {
    await locator.first().waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}

async function newPage(browser: Browser, problems: string[], label: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await context.newPage();
  // A failed request already says which URL it was; the browser's generic "Failed to load resource" line adds nothing.
  page.on("console", (message) => message.type() === CONSOLE_ERROR && !message.text().startsWith(GENERIC_LOAD_ERROR) && problems.push(`${label}: console error: ${message.text()}`));
  page.on("response", (response) => response.status() >= HTTP_ERROR_FROM && !IGNORED_URLS.test(response.url()) && problems.push(`${label}: ${response.status()} for ${response.url()}`));
  page.on("pageerror", (error) => problems.push(`${label}: page error: ${error.message}`));
  return page;
}

/** Opens a page and waits for hydration; the wizard restarts once with remembered values right after. */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(`${SITE}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
}

const next = (page: Page) => page.getByRole("button", { name: "Next" }).click();
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

async function createRoom(page: Page, options: { adult: boolean; attest: boolean; nickname: string; deck: RegExp }): Promise<string | null> {
  await open(page, "/create");
  await next(page); // mode: remote is pre-selected
  if (options.adult) await page.getByRole("switch", { name: /18\+ room/ }).click();
  if (options.adult && options.attest) await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await next(page);
  if (options.adult && !options.attest) return null;
  await page.getByLabel("Nickname").fill(options.nickname);
  await next(page);
  await page.locator("label", { hasText: options.deck }).first().click();
  await next(page);
  await page.getByRole("button", { name: "Create room" }).click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
  return ROOM_URL_PATTERN.exec(page.url())?.[1] ?? null;
}

async function post(path: string, body: unknown): Promise<{ status: number; code: string | undefined }> {
  const response = await fetch(`${REALTIME}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE }, body: JSON.stringify(body) });
  const json = (await response.json()) as { error?: { code?: string } };
  return { status: response.status, code: json.error?.code };
}

async function main(): Promise<number> {
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    // --- Landing -----------------------------------------------------------------------------
    const landing = await newPage(browser, problems, "landing");
    await open(landing, "/");
    record("landing: title, create and join links", (await heading(landing).textContent())?.includes("Truth or Dare") === true && (await landing.getByRole("link", { name: /Create a room/ }).first().isVisible()) && (await landing.getByRole("link", { name: /Join with a code/ }).isVisible()));
    record("landing: no horizontal overflow on a phone", (await landing.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
    for (const path of ["/rules", "/privacy"]) {
      await open(landing, path);
      record(`${path}: renders`, (await heading(landing).count()) === 1);
    }

    // --- Create: an all-ages room ----------------------------------------------------------------
    const host = await newPage(browser, problems, "host");
    const allAgesCode = await createRoom(host, { adult: false, attest: false, nickname: HOST_NICKNAME, deck: /Group \(Bold\)/ });
    record("create: an all-ages room is made and the browser lands on /room", allAgesCode !== null, host.url());
    const seat = JSON.parse((await host.evaluate((key) => window.localStorage.getItem(key), `${STORAGE_KEY.SESSION_PREFIX}${allAgesCode}`)) ?? "null") as { isHost?: boolean; token?: string } | null;
    record("create: the host's seat key is kept in this browser", seat?.isHost === true && (seat.token?.length ?? 0) > 10);
    record("room page: says you are the host", await appears(host.getByText("You're the host of this room.")));
    record("room page: shows the code and an invite link", (await host.getByRole("textbox", { name: /Invite link/ }).inputValue()).includes(`code=${allAgesCode}`));

    // --- Create: remembered setup and nickname ---------------------------------------------------
    await open(host, "/create");
    await next(host);
    await next(host);
    record("create: the nickname is remembered", (await host.getByLabel("Nickname").inputValue()) === HOST_NICKNAME);
    await next(host);
    record("create: the last deck is pre-selected", await host.getByRole("radio", { name: /Group \(Bold\)/ }).isChecked());

    // --- Create: deck lock in an all-ages room, unlock in 18+, relock when turned off ----------------
    const lock = await newPage(browser, problems, "lock");
    await open(lock, "/create");
    await next(lock);
    await next(lock);
    await lock.getByLabel("Nickname").fill("Lock Test");
    await next(lock);
    record("deck lock: Couples (Bold) is disabled in an all-ages room", await lock.getByRole("radio", { name: /Couples \(Bold\)/ }).isDisabled());
    await lock.getByRole("button", { name: "Back" }).click();
    await lock.getByRole("button", { name: "Back" }).click();
    await lock.getByRole("switch", { name: /18\+ room/ }).click();
    await next(lock);
    record("18+ attestation: cannot leave the audience step without confirming", (await lock.getByRole("alert").filter({ hasText: /18 or older/ }).count()) > 0 && (await heading(lock).textContent())?.includes("Who is this room for") === true);
    await lock.getByRole("checkbox", { name: /18 or older/ }).check();
    await next(lock);
    await next(lock);
    record("deck lock: Couples (Bold) becomes available in an 18+ room", await lock.getByRole("radio", { name: /Couples \(Bold\)/ }).isEnabled());
    await lock.locator("label", { hasText: /Couples \(Bold\)/ }).first().click();
    await lock.getByRole("button", { name: "Back" }).click();
    await lock.getByRole("button", { name: "Back" }).click();
    await lock.getByRole("switch", { name: /18\+ room/ }).click();
    await next(lock);
    await next(lock);
    record("deck lock: turning 18+ off drops the adult-only deck", (await lock.getByRole("radio", { name: /Couples \(Bold\)/ }).isDisabled()) && (await lock.getByRole("radio", { name: /Friends \(Normal\)/ }).isChecked()));

    // --- Create: an 18+ room ---------------------------------------------------------------------
    const adultHost = await newPage(browser, problems, "adultHost");
    const adultCode = await createRoom(adultHost, { adult: true, attest: true, nickname: "Kabir", deck: /Couples \(Bold\)/ });
    record("create: an 18+ room is made with the host's confirmation", adultCode !== null, adultHost.url());
    record("room page: shows the 18+ badge", await appears(adultHost.getByLabel(`Room ${adultCode}`).getByText("18+")));

    // --- Join --------------------------------------------------------------------------------------
    const guest = await newPage(browser, problems, "guest");
    await open(guest, `/join?code=${allAgesCode}`);
    record("join: an invite link shows the room", await appears(guest.getByLabel(`Room ${allAgesCode}`)));
    await guest.getByLabel("Your nickname").fill("Aman");
    await guest.getByRole("button", { name: "Join room" }).click();
    await guest.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
    record("join: lands on the room page as a joiner", await appears(guest.getByText("Ready to join as Aman.")));

    const adultGuest = await newPage(browser, problems, "adultGuest");
    await open(adultGuest, `/join?code=${adultCode}`);
    record("join: an 18+ room shows the age confirmation", await appears(adultGuest.getByRole("checkbox", { name: /18 or older/ })));
    await adultGuest.getByLabel("Your nickname").fill("Zoya");
    await adultGuest.getByRole("button", { name: "Join room" }).click();
    record("join: 18+ room cannot be entered without confirming", (await adultGuest.getByRole("alert").filter({ hasText: /18 or older/ }).count()) > 0 && !ROOM_URL_PATTERN.test(adultGuest.url()));
    await adultGuest.getByRole("checkbox", { name: /18 or older/ }).check();
    await adultGuest.getByRole("button", { name: "Join room" }).click();
    await adultGuest.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
    record("join: 18+ room is entered once confirmed", true);

    const hostAgain = await newPage(browser, problems, "hostAgain");
    await open(hostAgain, "/join");
    await hostAgain.getByLabel("Room code").fill("ABC");
    await hostAgain.getByRole("button", { name: "Find room" }).click();
    record("join: a short code is explained", (await hostAgain.getByRole("alert").filter({ hasText: /6 letters/ }).count()) > 0);
    await hostAgain.getByLabel("Room code").fill("ZZZZZZ");
    await hostAgain.getByRole("button", { name: "Find room" }).click();
    await hostAgain.getByText(/couldn't find that room/i).waitFor({ timeout: 10_000 });
    record("join: an unknown room says so", true);

    await open(host, `/join?code=${allAgesCode}`);
    record("join: the host's own browser is offered the room instead of a second seat", await appears(host.getByText(/already has a seat/i)));

    // --- The server enforces the rules itself --------------------------------------------------------
    const base = { mode: "remote", nickname: "Direct", deviceId: DEVICE_ID };
    const noAttest = await post("/v1/rooms", { ...base, isAdult: true, ageAttested: false });
    record("server: an 18+ room is refused without the host's confirmation", noAttest.status === 400 && noAttest.code === ERROR_CODE.AGE_ATTESTATION_REQUIRED, JSON.stringify(noAttest));
    const lockedDeck = await post("/v1/rooms", { ...base, isAdult: false, ageAttested: false, settings: { deck: "couples-bold" } });
    record("server: the adult-only deck is refused in an all-ages room", lockedDeck.status >= 400, JSON.stringify(lockedDeck));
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
