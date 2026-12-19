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
import { chromium } from "playwright-core";
import { ERROR_CODE } from "../shared/protocol/errors";
import { STORAGE_KEY } from "../src/features/entry/constants";
import { ADULT_CREATE, appears, BUILD_DIR, createRoom, DEVICE_ID, HOST_NICKNAME, checks, heading, newPage, next, open, post, record, REALTIME, ROOM_URL_PATTERN, SITE_PORT } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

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
    record("room page: opens the lobby with you as the host", await appears(host.getByRole("heading", { name: "Lobby" })) && (await appears(host.getByText("Host", { exact: true }))));
    record("room page: shows the code and an invite link", (await host.getByRole("textbox", { name: /Invite link/ }).inputValue()).includes(`code=${allAgesCode}`));

    // --- Create: remembered setup and nickname ---------------------------------------------------
    await open(host, "/create");
    await next(host);
    record("create: the nickname is remembered", (await host.getByLabel("Nickname").inputValue()) === HOST_NICKNAME);
    await next(host);
    record("create: the last deck is pre-selected", await host.getByRole("radio", { name: /Group \(Bold\)/ }).isChecked());

    // --- Create: deck lock in an all-ages room, unlock in 18+, relock when turned off ----------------
    // Without the private link parameter nothing about 18+ is offered at all.
    const plain = await newPage(browser, problems, "plain");
    await open(plain, "/");
    record("plain: the landing page lists no adult deck and no 18+ wording", (await plain.getByText(/Couples \(Bold\)/).count()) === 0 && (await plain.getByText(/18\+/).count()) === 0);
    await open(plain, "/create");
    await next(plain);
    record("plain: the create wizard has no audience step and no 18+ switch", (await heading(plain).textContent())?.includes("What should we call you") === true && (await plain.getByRole("switch", { name: /18\+/ }).count()) === 0);
    await plain.getByLabel("Nickname").fill("Plain Test");
    await next(plain);
    record("plain: the deck list has no adult-only deck", (await plain.getByRole("radio", { name: /Couples \(Bold\)/ }).count()) === 0 && (await plain.getByText(/18\+/).count()) === 0);
    await plain.close();

    const lock = await newPage(browser, problems, "lock");
    await open(lock, ADULT_CREATE);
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
    record("room page: shows the 18+ badge", await appears(adultHost.getByRole("heading", { name: "Lobby" }).locator("..").locator("..").getByText("18+")));

    // --- Join --------------------------------------------------------------------------------------
    const guest = await newPage(browser, problems, "guest");
    await open(guest, `/join?code=${allAgesCode}`);
    record("join: an invite link shows the room", await appears(guest.getByLabel(`Room ${allAgesCode}`)));
    await guest.getByLabel("Your nickname").fill("Aman");
    await guest.getByRole("button", { name: "Join room" }).click();
    await guest.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
    record("join: lands in the lobby with a seat", await appears(guest.getByText("Aman")) && (await appears(guest.getByText("You", { exact: true }))));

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
