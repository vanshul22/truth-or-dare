/** Shared pieces of the real-browser checks: recording results, opening pages, creating rooms. */
import { ADULT_ACCESS_VALUE, QUERY, ROUTES } from "../../src/features/entry/constants";
import type { Browser, Locator, Page, WebSocketRoute } from "playwright-core";

export const BUILD_DIR = "out";
export const SITE_PORT = 3000;
export const SITE = `http://127.0.0.1:${SITE_PORT}`;
/** The create page with the private parameter that unlocks the 18+ options (nothing on the site links to it). */
export const ADULT_CREATE = `${ROUTES.CREATE}?${QUERY.ADULT_ACCESS}=${ADULT_ACCESS_VALUE}`;
export const REALTIME = "http://localhost:8787";
const CONSOLE_ERROR = "error";
const GENERIC_LOAD_ERROR = "Failed to load resource";
const HTTP_ERROR_FROM = 400;
/** The unknown-room lookup is expected to answer 404; the page turns it into friendly text. */
const IGNORED_URLS = /\/v1\/rooms\/ZZZZZZ$/;
export const ROOM_URL_PATTERN = /\/room\/?\?code=([A-Z0-9]{6})/;
export const DEVICE_ID = "e2e-device-0123456789abcdef";
export const HOST_NICKNAME = "Riya";

export type Check = { name: string; ok: boolean; detail?: string };
export const checks: Check[] = [];
export const record = (name: string, ok: boolean, detail?: string) => {
  checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
};

/** True when the element shows up within a few seconds (pages render a moment after navigation). */
export async function appears(locator: Locator, timeout = 5000): Promise<boolean> {
  try {
    await locator.first().waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}

/** Records console errors, page errors and failed requests of a page under `label`. */
/** The button that takes the "Kasam!" oath shown at the start of every game. */
export const OATH_BUTTON = /^Kasam! (I|We) swear$/;

/** Takes the oath for a page whenever it is in the way, so tests about other things need not mention it. */
export async function acceptOathWhenBlocking(page: Page): Promise<void> {
  await page.addLocatorHandler(page.getByRole("button", { name: OATH_BUTTON }), (button) => button.click());
}

export function watch(page: Page, problems: string[], label: string): Page {
  void acceptOathWhenBlocking(page);
  // A failed request already says which URL it was; the browser's generic "Failed to load resource" line adds nothing.
  page.on("console", (message) => message.type() === CONSOLE_ERROR && !message.text().startsWith(GENERIC_LOAD_ERROR) && problems.push(`${label}: console error: ${message.text()}`));
  page.on("response", (response) => response.status() >= HTTP_ERROR_FROM && !IGNORED_URLS.test(response.url()) && problems.push(`${label}: ${response.status()} for ${response.url()}`));
  page.on("pageerror", (error) => problems.push(`${label}: page error: ${error.message}`));
  return page;
}

/** A page in a brand-new browser profile (its own storage), phone-sized. */
export async function newPage(browser: Browser, problems: string[], label: string, viewport = { width: 420, height: 900 }): Promise<Page> {
  const context = await browser.newContext({ viewport });
  return watch(await context.newPage(), problems, label);
}

/** Opens a page and waits for hydration; the wizard restarts once with remembered values right after. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(`${SITE}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
}

export const next = (page: Page) => page.getByRole("button", { name: "Next" }).click();
export const heading = (page: Page) => page.getByRole("heading", { level: 1 });

export async function createRoom(page: Page, options: { adult: boolean; attest: boolean; nickname: string; deck: RegExp; mode?: RegExp }): Promise<string | null> {
  await open(page, options.adult ? ADULT_CREATE : ROUTES.CREATE);
  if (options.mode) await page.locator("label", { hasText: options.mode }).first().click(); // remote is pre-selected
  await next(page);
  if (options.adult) {
    // Only visitors who arrive with the private parameter get an audience step.
    await page.getByRole("switch", { name: /18\+ room/ }).click();
    if (options.attest) await page.getByRole("checkbox", { name: /18 or older/ }).check();
    await next(page);
    if (!options.attest) return null;
  }
  await page.getByLabel("Nickname").fill(options.nickname);
  await next(page);
  await page.locator("label", { hasText: options.deck }).first().click();
  await next(page);
  await page.getByRole("button", { name: "Create room" }).click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
  return ROOM_URL_PATTERN.exec(page.url())?.[1] ?? null;
}

export async function post(path: string, body: unknown): Promise<{ status: number; code: string | undefined }> {
  const response = await fetch(`${REALTIME}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE }, body: JSON.stringify(body) });
  const json = (await response.json()) as { error?: { code?: string } };
  return { status: response.status, code: json.error?.code };
}

/** The widest elements on the page, for finding what makes it scroll sideways. */
export async function widest(page: Page, limit = 5): Promise<string[]> {
  return page.evaluate((count) => {
    const viewport = window.innerWidth;
    return [...document.querySelectorAll<HTMLElement>("body *")]
      .map((element) => ({ element, right: element.getBoundingClientRect().right }))
      .filter((entry) => entry.right > viewport + 0.5)
      .sort((a, b) => b.right - a.right)
      .slice(0, count)
      .map(({ element, right }) => `${element.tagName.toLowerCase()}.${String(element.className).split(" ").slice(0, 3).join(".")} right=${Math.round(right)} text="${(element.textContent ?? "").slice(0, 30)}"`);
  }, limit);
}

/** A guest in a new browser profile opens the invite link, picks a nickname and lands in the room. */
export async function joinByInvite(browser: Browser, problems: string[], code: string, nickname: string, label: string, viewport = { width: 390, height: 844 }): Promise<Page> {
  const page = await newPage(browser, problems, label, viewport);
  await open(page, `/join?code=${code}`);
  await page.getByLabel("Your nickname").fill(nickname);
  await page.getByRole("button", { name: "Join room" }).click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
  return page;
}

const SOCKET_URL = /\/v1\/rooms\/[A-Z0-9]{6}\/ws/;

/** Lets a test cut a page's room connection (both ends) and refuse new ones for a while. */
export class Link {
  private pairs: Array<{ page: WebSocketRoute; server: WebSocketRoute }> = [];
  private refusing = false;
  async install(page: Page): Promise<void> {
    await page.routeWebSocket(SOCKET_URL, (route) => {
      if (this.refusing) {
        void route.close();
        return;
      }
      this.pairs.push({ page: route, server: route.connectToServer() });
    });
  }
  async outage(): Promise<void> {
    this.refusing = true;
    for (const pair of this.pairs.splice(0)) {
      void pair.server.close();
      void pair.page.close();
    }
  }
  restore(): void {
    this.refusing = false;
  }
}

/** The spin button reads "Spin", or "Spin for Aman" when the host is standing in for someone. */
export const SPIN_BUTTON = /^Spin( for .+)?$/;
export const spinButton = (page: Page) => page.getByRole("button", { name: SPIN_BUTTON });

/**
 * Spins from `spinner` and returns who was picked, once every watcher shows it. The last turn's "was picked."
 * stays up until the server answers, so wait for this spin to start before reading a name.
 */
export async function spinAndRead(spinner: Page, watchers: readonly Page[]): Promise<string> {
  const caption = spinner.locator(".spinner-caption");
  await spinButton(spinner).click();
  await caption.filter({ hasText: "Spinning" }).waitFor({ timeout: 15_000 });
  await caption.filter({ hasText: /was picked\./ }).waitFor({ timeout: 15_000 });
  const announced = (await caption.innerText()).trim();
  await Promise.all(watchers.map((page) => page.locator(".spinner-caption").filter({ hasText: announced }).waitFor({ timeout: 15_000 })));
  return announced.replace(/ was picked\.$/, "");
}

export const answerButton = (page: Page) => page.getByRole("button", { name: "Answer", exact: true });
export const answerDialog = (page: Page) => page.getByRole("dialog", { name: "Your answer" });

/** Answers the truth on screen, by typing `words` or by tapping the first option. Returns what others should then see. */
export async function answerTruth(page: Page, words: string): Promise<string> {
  await answerButton(page).click();
  const sheet = answerDialog(page);
  await sheet.waitFor();
  const box = sheet.getByRole("textbox");
  let shown = words;
  if ((await box.count()) > 0) {
    await box.fill(words);
  } else {
    const first = sheet.locator("fieldset label").first();
    shown = (await first.innerText()).trim();
    await first.click();
  }
  await sheet.getByRole("button", { name: "Send answer" }).click();
  await sheet.waitFor({ state: "hidden" });
  return shown;
}
