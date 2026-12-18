/**
 * End-to-end check of the lobby in real Chrome windows against a real local game server (milestone 6).
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:lobby
 *
 * Three separate browser profiles (host, Aman, Zoya) stay in sync; the host hands over and removes
 * people; a dropped connection comes back; a second tab of one browser is held back until "Use here";
 * and one browser cannot take two seats. A shared-screen room is checked too.
 */
import { chromium, type Page, type WebSocketRoute } from "playwright-core";
import { appears, BUILD_DIR, checks, createRoom, joinByInvite, newPage, open, record, SITE_PORT, watch, widest } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";
import { STORAGE_KEY } from "../src/features/entry/constants";

const REALTIME = "http://localhost:8787";
const SOCKET_URL = /\/v1\/rooms\/[A-Z0-9]{6}\/ws/;
const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 320, height: 640 };

const players = (page: Page) => page.getByRole("list", { name: /^Players,/ }).getByRole("listitem");
const names = async (page: Page) => (await players(page).locator("[data-player-name]").allInnerTexts()).map((text) => text.trim());
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const lobbyHeading = (page: Page) => page.getByRole("heading", { name: "Lobby", level: 1 });

/** Waits until the player list has exactly these names (in seat order). */
async function listIs(page: Page, expected: string[], timeout = 8000): Promise<boolean> {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const now = await names(page).catch(() => []);
    if (now.length === expected.length && expected.every((name, index) => now[index]?.startsWith(name))) return true;
    await page.waitForTimeout(150);
  }
  return false;
}

async function overflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/** Lets a test cut a page's room connection (both ends) and refuse new ones for a while. */
class Link {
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

async function main(): Promise<number> {
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    // --- A remote room with three separate browsers -------------------------------------------------
    const host = await newPage(browser, problems, "host", PHONE);
    const hostLink = new Link();
    await hostLink.install(host);
    const code = await createRoom(host, { adult: false, attest: false, nickname: "Riya", deck: /Group \(Normal\)/ });
    record("lobby: the host lands in a lobby with a room code", code !== null && (await appears(lobbyHeading(host))));
    if (code === null) throw new Error("the room was not created");

    record("lobby: Start is disabled until a second player arrives, and says why", (await button(host, "Start game").isDisabled()) && (await appears(host.getByText(/Waiting for 1 more player/))));
    record("lobby: the host sees the invite link", await appears(host.getByRole("textbox", { name: /Invite link/ })));

    const aman = await joinByInvite(browser, problems, code, "Aman", "aman");
    const zoya = await joinByInvite(browser, problems, code, "Zoya", "zoya");
    record("sync: all three browsers show the same three players", (await listIs(host, ["Riya", "Aman", "Zoya"])) && (await listIs(aman, ["Riya", "Aman", "Zoya"])) && (await listIs(zoya, ["Riya", "Aman", "Zoya"])));
    record("sync: the host sees a toast when someone joins", await appears(host.getByRole("log").getByText(/Zoya joined/), 4000));
    record("lobby: a guest sees who they are waiting for and no Start button", (await appears(aman.getByText("Waiting for Riya to start the game"))) && (await button(aman, "Start game").count()) === 0);
    record("lobby: Start is enabled for the host now", await button(host, "Start game").isEnabled());
    record("lobby: no horizontal overflow on a 390 px phone", (await overflow(host)) <= 0 && (await overflow(aman)) <= 0);

    const small = await joinByInvite(browser, problems, code, "Mo", "small", SMALL_PHONE);
    record("lobby: no horizontal overflow on a 320 px phone", (await appears(lobbyHeading(small))) && (await overflow(small)) <= 0, (await widest(small)).join(" | "));
    await button(small, "Leave room").click();
    await button(small, /Tap again to leave/).click();
    record("leave: a guest can leave, and the others see it", (await appears(small.getByRole("heading", { name: "You left the room" }))) && (await listIs(host, ["Riya", "Aman", "Zoya"])));
    await small.context().close();

    // --- Settings ----------------------------------------------------------------------------------
    await button(host, "Game settings").click();
    const sheet = host.getByRole("dialog");
    record("settings: the host gets editable controls", await appears(sheet.getByLabel("Deck")));
    record("settings: no horizontal overflow with the sheet open on a phone", (await overflow(host)) <= 0);
    await sheet.getByLabel("Deck").selectOption({ label: "Friends (Bold)" });
    record("settings: the 18+ deck is offered but disabled in an all-ages room", await sheet.getByRole("option", { name: /Couples \(Bold\).*18\+ rooms only/ }).isDisabled());
    await sheet.getByText("Skips per turn").locator("..").getByText("No limit").click();
    await sheet.getByRole("button", { name: "Done" }).click();
    record("settings: a change reaches the guests as a toast", await appears(aman.getByRole("log").getByText(/Host changed: .*deck/), 5000));
    await button(aman, "View settings").click();
    const guestSheet = aman.getByRole("dialog");
    record("settings: a guest sees the new deck, read only", (await appears(guestSheet.getByText("Friends (Bold)", { exact: true }))) && (await guestSheet.getByRole("combobox").count()) === 0);
    await guestSheet.getByRole("tab", { name: "My preferences" }).click();
    record("settings: a guest can open their own preferences", await appears(guestSheet.getByText(/theme/i)));
    await guestSheet.getByRole("button", { name: "Done" }).click();

    // --- Host controls -----------------------------------------------------------------------------
    await button(host, "Manage Zoya").click();
    await button(host, "Remove from room").click();
    await button(host, "Tap again to confirm").click();
    record("host: removing someone drops them from every list", (await listIs(host, ["Riya", "Aman"])) && (await listIs(aman, ["Riya", "Aman"])));
    record("host: the removed person sees why, and their seat is forgotten", (await appears(zoya.getByRole("heading", { name: "You were removed from the room" }))) && (await zoya.evaluate((key) => window.localStorage.getItem(key), `${STORAGE_KEY.SESSION_PREFIX}${code}`)) === null);

    await button(host, "Manage Aman").click();
    await button(host, "Make host").click();
    record("host: handing over moves the Start button to the new host", (await appears(button(aman, "Start game"))) && (await button(host, "Start game").count()) === 0);

    // --- A dropped connection comes back -----------------------------------------------------------
    await hostLink.outage();
    record("reconnect: the host sees that the connection dropped", await appears(host.getByText(/Reconnecting/), 6000));
    record("reconnect: the others see the host as away", await appears(aman.getByText("Away")));
    hostLink.restore();
    const backOnline = await host.getByText(/Reconnecting/).waitFor({ state: "hidden", timeout: 25_000 }).then(() => true, () => false);
    record("reconnect: the host is back in the room without joining again", backOnline && (await listIs(host, ["Riya", "Aman"])) && (await aman.getByText("Away").waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false)));

    // --- One browser, one connection ---------------------------------------------------------------
    const second = watch(await host.context().newPage(), problems, "host-second-tab");
    await second.goto(`http://127.0.0.1:${SITE_PORT}/room?code=${code}`, { waitUntil: "networkidle" });
    record("tab guard: a second tab of the same browser is held back", await appears(second.getByRole("heading", { name: "This room is open in another tab" })));
    await second.getByRole("button", { name: "Use here" }).click();
    record("tab guard: 'Use here' moves the room to the new tab", (await appears(lobbyHeading(second))) && (await appears(host.getByRole("heading", { name: "This room is open in another tab" }))));
    await second.close();
    record("tab guard: closing the active tab hands the room back", await appears(lobbyHeading(host), 8000));

    // --- Same browser cannot take two seats ----------------------------------------------------------
    const neha = await joinByInvite(browser, problems, code, "Neha", "neha");
    record("room: a late joiner appears for everyone", (await listIs(host, ["Riya", "Aman", "Neha"])) && (await listIs(aman, ["Riya", "Aman", "Neha"])));
    await neha.evaluate(
      ({ prefix, last, c }) => {
        window.localStorage.removeItem(`${prefix}${c}`);
        window.localStorage.removeItem(last);
        window.sessionStorage.clear();
      },
      { prefix: STORAGE_KEY.SESSION_PREFIX, last: STORAGE_KEY.LAST_ROOM, c: code },
    );
    await open(neha, `/join?code=${code}`);
    await neha.getByLabel("Your nickname").fill("Neha again");
    await neha.getByRole("button", { name: "Join room" }).click();
    record("one seat per browser: a second join from the same browser is refused with a clear reason", await appears(neha.getByText(/already has a seat in this room/i), 10_000));
    record("one seat per browser: the room still has three players", await listIs(aman, ["Riya", "Aman", "Neha"]));

    // --- Start, pause, end, play again (the new host, Aman) ------------------------------------------
    await button(aman, "Start game").click();
    record("game: starting shows the game screen to everyone", (await appears(aman.getByRole("heading", { name: "The game is on" }))) && (await appears(host.getByRole("heading", { name: "The game is on" }))));
    record("game: only the host gets Pause and End", (await appears(host.getByText("Only the host can pause or end the game."))) && (await button(host, "Pause").count()) === 0);
    await button(aman, "Pause").click();
    record("game: pausing reaches everyone", await appears(host.getByRole("heading", { name: "The game is paused" })));
    await button(aman, "Resume").click();
    await button(aman, "End game").click();
    await button(aman, "Tap again to end").click();
    record("game: ending is shown, with a way to play again", (await appears(host.getByRole("heading", { name: "Game over" }))) && (await appears(button(aman, "Play again"))));
    await button(aman, "Play again").click();
    record("game: playing again returns everyone to the lobby with the same players", (await appears(lobbyHeading(host))) && (await listIs(host, ["Riya", "Aman", "Neha"])));

    // --- A shared-screen room ------------------------------------------------------------------------
    const local = await newPage(browser, problems, "local", PHONE);
    const localCode = await createRoom(local, { adult: false, attest: false, nickname: "Mira", deck: /Friends \(Normal\)/, mode: /Local group/ });
    record("local room: the host gets the seat manager and no invite box", localCode !== null && (await appears(local.getByRole("heading", { name: "Add friends on this screen" }))) && (await local.getByRole("heading", { name: "Invite friends" }).count()) === 0);
    const addSeat = async (name: string) => {
      await local.getByLabel("Name", { exact: true }).fill(name);
      await local.getByRole("button", { name: "Add", exact: true }).click();
    };
    await addSeat("Dev");
    await addSeat("Sana");
    const seated = await listIs(local, ["Mira", "Dev", "Sana"]);
    const shared = await local.getByText("Shared screen", { exact: true }).count();
    record("local room: added seats appear as shared-screen players", seated && shared === 2, `names=${(await names(local)).join(",")} shared=${shared}`);
    record("local room: no horizontal overflow", (await overflow(local)) <= 0);
    await button(local, "Manage Sana").click();
    await button(local, "Remove seat").click();
    await button(local, "Tap again to confirm").click();
    record("local room: a seat can be removed", await listIs(local, ["Mira", "Dev"]));
    await button(local, "Start game").click();
    record("local game: starting shows the game screen", await appears(local.getByRole("heading", { name: "The game is on" })));
    await button(local, "Pause").click();
    record("local game: pausing is shown", await appears(local.getByRole("heading", { name: "The game is paused" })));
    await button(local, "Resume").click();
    await button(local, "End game").click();
    await button(local, "Tap again to end").click();
    record("local game: ending is shown, with a way to play again", await appears(button(local, "Play again")));
    await button(local, "Play again").click();
    record("local game: playing again returns to the lobby with the same players", (await appears(lobbyHeading(local))) && (await listIs(local, ["Mira", "Dev"])));

    // --- Refresh keeps the seat ----------------------------------------------------------------------
    await local.reload({ waitUntil: "networkidle" });
    record("refresh: reloading the page brings the seat and lobby back", (await appears(lobbyHeading(local))) && (await listIs(local, ["Mira", "Dev"])));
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
