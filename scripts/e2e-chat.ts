/**
 * End-to-end check of room chat and emoji reactions in real Chrome windows against a real local game server.
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:chat
 *
 * Two phones in a remote room: a message reaches the other player and shows as unread until they open the
 * chat; a link is refused; a muted player disappears for the person who muted them; a reload brings the recent
 * messages back; reactions float over the other player's screen; the chat button is in the game's top bar and the
 * game screen still does not scroll; the host can turn chat off for everyone; and a shared-screen room has no chat.
 */
import { chromium, type Page } from "playwright-core";
import { appears, BUILD_DIR, checks, createRoom, newPage, open, record, ROOM_URL_PATTERN, SITE_PORT } from "./lib/e2e-kit";
import { PREFS_STORAGE_KEY } from "../src/theme/constants";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUEST = "Aman";
const FIRST = "Hello from Aman";
const SECOND = "Hi Aman, Riya here";
const CHAT_BUTTON = /^Chat/;

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

async function joinAs(page: Page, code: string, nickname: string): Promise<void> {
  await open(page, `/join?code=${code}`);
  await page.getByLabel("Your nickname").fill(nickname);
  await button(page, "Join room").click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
}

async function openChat(page: Page): Promise<void> {
  await button(page, CHAT_BUTTON).click();
  await page.getByRole("dialog", { name: "Chat" }).waitFor();
}

async function closeChat(page: Page): Promise<void> {
  await page.getByRole("dialog", { name: "Chat" }).getByRole("button", { name: "Done" }).click();
}

async function say(page: Page, text: string): Promise<void> {
  await page.getByRole("textbox", { name: "Message" }).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

const messages = (page: Page) => page.getByRole("log", { name: "Chat messages" });

async function chatSetting(host: Page, on: boolean): Promise<void> {
  await button(host, /^(Game|View) settings$/).click();
  const sheet = host.getByRole("dialog");
  const toggle = sheet.getByRole("switch", { name: /Chat and reactions/ });
  if ((await toggle.getAttribute("aria-checked")) !== String(on)) await toggle.click();
  await sheet.getByRole("button", { name: "Done" }).click();
}

async function main(): Promise<number> {
  const health = await fetch("http://localhost:8787/v1/health").catch(() => null);
  if (!health?.ok) throw new Error("The game server is not running. Start it with: pnpm dev:worker");
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const host = await newPage(browser, problems, HOST, PHONE);
    const guest = await newPage(browser, problems, GUEST, PHONE);
    // Most of this file is about the badge and the preview, which a chat that opens itself would cover.
    for (const page of [host, guest]) await page.addInitScript((key) => window.localStorage.setItem(key, JSON.stringify({ chatPopup: false })), PREFS_STORAGE_KEY);

    const code = await createRoom(host, { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ });
    record("setup: the host created a room", code !== null);
    if (code === null) return 1;
    await joinAs(guest, code, GUEST);
    await appears(host.locator("[data-player-name]", { hasText: GUEST }).first());

    // --- messages -----------------------------------------------------------------------------------
    record("lobby: both players have a Chat button and a React button", (await Promise.all([host, guest].map(async (page) => (await button(page, CHAT_BUTTON).count()) === 1 && (await button(page, "React").count()) === 1))).every(Boolean));
    await openChat(guest);
    record("chat: an empty chat says so", await appears(guest.getByText(/No messages yet/)));
    await say(guest, FIRST);
    record("chat: the sender sees their own message", await appears(messages(guest).getByText(FIRST)));
    await closeChat(guest);
    record("chat: the other player sees an unread badge on the Chat button", await appears(host.getByRole("button", { name: /^Chat.*1 unread/ })));
    record("chat: a pop-up preview shows the new message over the screen, and opens the chat when tapped", await appears(host.getByRole("status").filter({ hasText: FIRST }).first(), 4000));
    await host.getByRole("status").filter({ hasText: FIRST }).first().click();
    record("chat: tapping the preview opens the chat", await appears(host.getByRole("dialog", { name: "Chat" })));
    record("chat: opening the chat shows the message with the sender's name", (await appears(messages(host).getByText(FIRST))) && (await messages(host).getByText(GUEST, { exact: true }).count()) >= 1);
    await say(host, SECOND);
    await host.getByRole("button", { name: "Haha 😂" }).click();
    record("chat: a one-tap quick reply is sent without typing", await appears(messages(host).getByText("Haha 😂")));
    await closeChat(host);
    await openChat(guest);
    record("chat: the quick reply reaches the first player", await appears(messages(guest).getByText("Haha 😂")));
    record("chat: the reply reaches the first player", await appears(messages(guest).getByText(SECOND)));

    // --- refused messages -----------------------------------------------------------------------------
    await say(guest, "join here http://spam.example");
    record("chat: a link is refused with a reason and is not sent", (await appears(guest.getByRole("alert").filter({ hasText: /Links aren't allowed/ }))) && (await messages(guest).getByText(/spam\.example/).count()) === 0);
    await guest.getByRole("textbox", { name: "Message" }).fill("");
    await closeChat(guest);

    // --- muting -------------------------------------------------------------------------------------
    await openChat(host);
    await host.getByText("Mute people for yourself").click();
    await button(host, "Mute").click();
    record("mute: a muted player's messages disappear for the person who muted them", (await messages(host).getByText(FIRST).count()) === 0 && (await messages(host).getByText(SECOND).count()) === 1);
    await button(host, "Unmute").click();
    record("mute: unmuting brings them back", await appears(messages(host).getByText(FIRST)));
    await closeChat(host);

    // --- reactions ----------------------------------------------------------------------------------------
    await button(guest, "React").click();
    await button(guest, "Send 🔥").click();
    record("reaction: the other player sees the emoji float over their screen, with the sender's name", (await appears(host.locator(".reaction-float", { hasText: "🔥" }), 4000)) && (await host.locator(".reaction-float", { hasText: GUEST }).count()) >= 1);
    record("reaction: it is also announced to screen readers", await appears(host.getByRole("status").filter({ hasText: `${GUEST} reacted 🔥` }), 4000));

    // --- history after a reload -------------------------------------------------------------------------
    await guest.reload({ waitUntil: "networkidle" });
    await openChat(guest);
    record("reload: the recent messages are still there after reloading", (await appears(messages(guest).getByText(FIRST))) && (await appears(messages(guest).getByText(SECOND))));
    await closeChat(guest);

    // --- in the game ------------------------------------------------------------------------------------
    await button(host, "Start game").click();
    await appears(host.getByRole("heading", { name: "The game is on" }));
    await appears(guest.getByRole("heading", { name: "The game is on" }));
    record("game: the Chat and React buttons are in the top bar", (await Promise.all([host, guest].map(async (page) => (await page.locator(".game-bar").getByRole("button", { name: CHAT_BUTTON }).count()) === 1 && (await page.locator(".game-bar").getByRole("button", { name: "React" }).count()) === 1))).every(Boolean));
    record("game: the game screen still does not scroll", (await host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)) <= 1);
    await openChat(host);
    await say(host, "good luck!");
    await closeChat(host);
    record("game: a message sent in the game reaches the other player's badge", await appears(guest.locator(".game-bar").getByRole("button", { name: /^Chat.*1 unread/ })));

    // A busy room must not keep old pop-ups alive: reactions keep both screens changing past a pop-up's lifetime.
    await button(guest, "React").click();
    for (let sent = 0; sent < 4; sent += 1) {
      await button(guest, "Send 🔥").click();
      await host.waitForTimeout(2000);
    }
    record("notices: pop-ups clear by themselves even while the room is busy", (await host.getByRole("log", { name: "Room updates" }).locator("p").count()) === 0);

    // --- the host turns it off ----------------------------------------------------------------------------
    await chatSetting(host, false);
    record("settings: turning chat off removes it for everyone", (await Promise.all([host, guest].map(async (page) => {
      const stop = Date.now() + 6000;
      while (Date.now() < stop) {
        if ((await button(page, CHAT_BUTTON).count()) === 0 && (await button(page, "React").count()) === 0) return true;
        await new Promise<void>((resolve) => setTimeout(resolve, 150));
      }
      return false;
    }))).every(Boolean));

    // --- the chat opens by itself (the default) --------------------------------------------------------------
    const one = await newPage(browser, problems, "one", PHONE);
    const two = await newPage(browser, problems, "two", PHONE);
    const popCode = (await createRoom(one, { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ })) ?? "";
    await joinAs(two, popCode, GUEST);
    await appears(one.locator("[data-player-name]", { hasText: GUEST }).first());
    await openChat(two);
    await say(two, "Are you there?");
    record("pop-up: the chat opens by itself when a message arrives", await appears(one.getByRole("dialog", { name: "Chat" }), 4000));
    record("pop-up: it shows the message", await appears(messages(one).getByText("Are you there?"), 2000));
    await one.reload({ waitUntil: "networkidle" });
    await one.waitForTimeout(1500);
    record("pop-up: old messages do not open it again after a reload", (await one.getByRole("dialog", { name: "Chat" }).count()) === 0);

    // --- a shared-screen room ----------------------------------------------------------------------------
    const local = await newPage(browser, problems, "local", PHONE);
    const localCode = await createRoom(local, { adult: false, attest: false, nickname: "Mira", deck: /Friends \(Normal\)/, mode: /Local group/ });
    record("local room: there is no chat or reaction button", localCode !== null && (await appears(local.getByRole("heading", { name: "Lobby" }))) && (await button(local, CHAT_BUTTON).count()) === 0 && (await button(local, "React").count()) === 0);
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
