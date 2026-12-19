/**
 * The screens of the site, set up with real rooms on a local game server, so audits can visit every one
 * of them: public pages, each create step, and the lobby from the host's, a guest's and a shared-screen
 * point of view, with dialogs open, a held-back tab, a removed player, and a game in progress.
 */
import type { Browser, Page } from "playwright-core";
import { ADULT_CREATE, acceptOathWhenBlocking, createRoom, joinByInvite, newPage, next, open, ROOM_URL_PATTERN, SITE_PORT } from "./e2e-kit";

export type Scene = {
  name: string;
  /** The page that shows it. */
  page: Page;
  /** Gets the page into this state. */
  enter: (page: Page) => Promise<void>;
  /** Undoes `enter`, so the next scene starts clean. */
  leave?: (page: Page) => Promise<void>;
};

const LONG_NAME = "Maximilian-Alexander";
const HOST = "Riya";
const SITE = `http://127.0.0.1:${SITE_PORT}`;

const goto = (path: string) => (page: Page) => open(page, path);
const openChat = async (page: Page) => {
  await page.getByRole("button", { name: /^Chat/ }).click();
  await page.getByRole("dialog", { name: "Chat" }).waitFor();
};
const sayInChat = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: "Message" }).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByRole("log", { name: "Chat messages" }).getByText(text).waitFor();
};
const closeDialog = async (page: Page) => {
  const dialog = page.getByRole("dialog");
  if (await dialog.count()) await dialog.getByRole("button", { name: "Done" }).click();
};

export type SceneSet = { scenes: Scene[]; startLocalGame: () => Promise<Scene[]>; close: () => Promise<void> };

/** Builds every scene. Rooms are created through the real create wizard and joined through the real invite flow. */
export async function buildScenes(browser: Browser, problems: string[]): Promise<SceneSet> {
  const phone = { width: 390, height: 844 };
  const contexts: Array<() => Promise<void>> = [];
  const keep = async (page: Page) => {
    contexts.push(() => page.context().close());
    return page;
  };

  // A page that only visits public pages.
  const visitor = await keep(await newPage(browser, problems, "visitor", phone));

  // A remote room: the host and two guests, one with the longest allowed name.
  const host = await keep(await newPage(browser, problems, "host", phone));
  const code = await createRoom(host, { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ });
  if (code === null) throw new Error("scenes: the remote room was not created");
  const guest = await keep(await joinByInvite(browser, problems, code, LONG_NAME, "guest"));
  const kicked = await keep(await joinByInvite(browser, problems, code, "Zoya", "kicked"));

  // A shared-screen room with a crowd of seats.
  const local = await keep(await newPage(browser, problems, "local", phone));
  const localCode = await createRoom(local, { adult: false, attest: false, nickname: "Mira", deck: /Friends \(Normal\)/, mode: /Local group/ });
  if (localCode === null) throw new Error("scenes: the local room was not created");
  for (const name of ["Dev", LONG_NAME, "Åsa Lindqvist", "Sana", "Tom"]) {
    await local.getByLabel("Name", { exact: true }).fill(name);
    await local.getByRole("button", { name: "Add", exact: true }).click();
    await local.getByText(name, { exact: true }).first().waitFor();
  }

  // An 18+ room, to see the join form with the confirmation.
  const adultHost = await keep(await newPage(browser, problems, "adult", phone));
  const adultCode = await createRoom(adultHost, { adult: true, attest: true, nickname: "Kabir", deck: /Couples \(Bold\)/ });
  if (adultCode === null) throw new Error("scenes: the 18+ room was not created");
  const stranger = await keep(await newPage(browser, problems, "stranger", phone));
  const strangerAdult = await keep(await newPage(browser, problems, "strangerAdult", phone));

  const second = await host.context().newPage();
  await acceptOathWhenBlocking(second);
  contexts.push(() => second.close());

  const manage = (page: Page, who: string) => async () => {
    await page.getByRole("button", { name: `Manage ${who}` }).click();
  };
  const settings = (page: Page, label: string) => async () => {
    await page.getByRole("button", { name: label }).click();
    await page.getByRole("dialog").waitFor();
  };

  const scenes: Scene[] = [
    { name: "landing", page: visitor, enter: goto("/") },
    { name: "create-1-mode", page: visitor, enter: goto("/create") },
    {
      name: "create-2-audience",
      page: visitor,
      enter: async (page) => {
        await open(page, ADULT_CREATE);
        await next(page);
      },
    },
    {
      name: "create-2-audience-18plus",
      page: visitor,
      enter: async (page) => {
        await open(page, ADULT_CREATE);
        await next(page);
        await page.getByRole("switch", { name: /18\+ room/ }).click();
      },
    },
    {
      name: "create-3-nickname-error",
      page: visitor,
      enter: async (page) => {
        await open(page, ADULT_CREATE);
        await next(page);
        await next(page);
        await next(page);
      },
    },
    {
      name: "create-4-deck",
      page: visitor,
      enter: async (page) => {
        await open(page, ADULT_CREATE);
        await next(page);
        await next(page);
        await page.getByLabel("Nickname").fill(LONG_NAME);
        await next(page);
      },
    },
    {
      name: "create-5-settings",
      page: visitor,
      enter: async (page) => {
        await open(page, ADULT_CREATE);
        await next(page);
        await next(page);
        await page.getByLabel("Nickname").fill(LONG_NAME);
        await next(page);
        await next(page);
      },
    },
    {
      name: "create-plain-deck",
      page: visitor,
      enter: async (page) => {
        // Without the private parameter there is no audience step: mode, nickname, deck.
        await open(page, "/create");
        await next(page);
        await page.getByLabel("Nickname").fill(LONG_NAME);
        await next(page);
      },
    },
    { name: "join", page: visitor, enter: goto("/join") },
    { name: "join-found", page: visitor, enter: goto(`/join?code=${code}`) },
    { name: "join-unknown", page: visitor, enter: goto("/join?code=ZZZZZZ") },
    { name: "rules", page: visitor, enter: goto("/rules") },
    { name: "privacy", page: visitor, enter: goto("/privacy") },
    { name: "design", page: visitor, enter: goto("/design") },
    { name: "status", page: visitor, enter: goto("/status") },
    { name: "room-closed", page: visitor, enter: goto("/room?code=ZZZZZZ") },
    { name: "room-bad-link", page: visitor, enter: goto("/room?code=x") },
    {
      name: "header-preferences",
      page: visitor,
      enter: async (page) => {
        await open(page, "/");
        await page.getByRole("button", { name: "Look and settings" }).click();
        await page.getByRole("dialog").waitFor();
      },
      leave: async (page) => {
        await page.keyboard.press("Escape");
      },
    },
    { name: "join-form-in-room", page: stranger, enter: goto(`/room?code=${code}`) },
    { name: "join-form-in-room-18plus", page: strangerAdult, enter: goto(`/room?code=${adultCode}`) },
    { name: "lobby-host", page: host, enter: async (page) => void (await page.getByRole("heading", { name: "Lobby" }).waitFor()) },
    {
      name: "lobby-host-manage",
      page: host,
      enter: manage(host, LONG_NAME),
      leave: manage(host, LONG_NAME),
    },
    { name: "lobby-guest", page: guest, enter: async (page) => void (await page.getByRole("heading", { name: "Lobby" }).waitFor()) },
    { name: "chat-empty", page: guest, enter: openChat, leave: closeDialog },
    {
      name: "chat-messages",
      page: host,
      enter: async (page) => {
        await openChat(page);
        await sayInChat(page, "Welcome everyone!");
        await sayInChat(page, "This one is a long message to see how the bubbles wrap on a very small screen when somebody writes a lot of words in one go.");
      },
      leave: closeDialog,
    },
    {
      name: "reaction-picker",
      page: guest,
      enter: async (page) => {
        await page.getByRole("button", { name: "React" }).click();
        await page.getByRole("group", { name: "Send a reaction" }).waitFor();
      },
      leave: async (page) => {
        await page.keyboard.press("Escape");
      },
    },
    {
      name: "settings-host-game",
      page: host,
      enter: settings(host, "Game settings"),
      leave: closeDialog,
    },
    {
      name: "settings-host-preferences",
      page: host,
      enter: async () => {
        await settings(host, "Game settings")();
        await host.getByRole("tab", { name: "My preferences" }).click();
      },
      leave: closeDialog,
    },
    {
      name: "settings-guest",
      page: guest,
      enter: settings(guest, "View settings"),
      leave: closeDialog,
    },
    {
      name: "tab-takeover",
      page: second,
      enter: async (page) => {
        await page.goto(`${SITE}/room?code=${code}`, { waitUntil: "networkidle" });
        await page.getByRole("heading", { name: "This room is open in another tab" }).waitFor();
      },
    },
    { name: "lobby-local", page: local, enter: async (page) => void (await page.getByRole("heading", { name: "Lobby" }).waitFor()) },
    {
      name: "lobby-local-manage",
      page: local,
      enter: manage(local, "Åsa Lindqvist"),
      leave: manage(local, "Åsa Lindqvist"),
    },
    {
      name: "settings-local-game",
      page: local,
      enter: settings(local, "Game settings"),
      leave: closeDialog,
    },
  ];

  // The removed player's screen is last of the remote scenes: removing them changes the room for the others.
  scenes.push({
    name: "removed-from-room",
    page: kicked,
    enter: async () => {
      await host.getByRole("button", { name: "Manage Zoya" }).click();
      await host.getByRole("button", { name: "Remove from room" }).click();
      await host.getByRole("button", { name: "Tap again to confirm" }).click();
      await kicked.getByRole("heading", { name: "You were removed from the room" }).waitFor();
    },
  });

  return {
    scenes,
    /** Starts the shared-screen game with a full table of sixteen: scenes for after the lobby scenes are done. */
    startLocalGame: async () => {
      const chooseTool = (tool: string) => async (page: Page) => {
        await page.getByRole("button", { name: "Game settings" }).click();
        const sheet = page.getByRole("dialog");
        await sheet.locator("fieldset", { hasText: "Spinner" }).locator("label", { hasText: tool }).first().click();
        await sheet.getByRole("button", { name: "Done" }).click();
        await page.locator(`.spinner[data-spinner-tool="${tool.toLowerCase()}"]`).waitFor();
      };
      return [
        {
          name: "in-game",
          page: local,
          enter: async (page) => {
            // The table holds eight by default; raise it to sixteen to see the busiest ring.
            await page.getByRole("button", { name: "Game settings" }).click();
            const sheet = page.getByRole("dialog");
            for (let more = 0; more < 8; more += 1) {
              await sheet.getByRole("button", { name: "More: Max players" }).click();
              await page.waitForTimeout(300); // each press is sent from the value the server last confirmed
            }
            await sheet.getByRole("button", { name: "Done" }).click();
            for (let seat = 7; seat <= 16; seat += 1) {
              await page.getByLabel("Name", { exact: true }).fill(`Player ${seat}`);
              await page.getByRole("button", { name: "Add", exact: true }).click();
              await page.getByText(`Player ${seat}`, { exact: true }).first().waitFor();
            }
            await page.getByRole("button", { name: "Start game" }).click();
            await page.getByRole("heading", { name: "The game is on" }).waitFor();
            await page.locator('.spinner[data-spin-state="idle"]').waitFor();
          },
        },
        { name: "spinner-pen-idle", page: local, enter: chooseTool("Pen") },
        { name: "spinner-wheel-idle", page: local, enter: chooseTool("Wheel") },
        {
          name: "spinner-wheel-settled",
          page: local,
          enter: async (page) => {
            await page.getByRole("button", { name: "Spin", exact: true }).click();
            await page.locator('.spinner[data-spin-state="settled"]').waitFor({ timeout: 15_000 });
          },
        },
        {
          name: "turn-prompt",
          page: local,
          enter: async (page) => {
            await page.getByRole("button", { name: "Dare", exact: true }).click();
            await page.locator("article").first().waitFor();
          },
        },
        {
          name: "turn-paused",
          page: local,
          enter: async (page) => {
            await page.getByRole("button", { name: "Pause", exact: true }).click();
            await page.getByText("The game is paused.").first().waitFor();
          },
        },
        {
          name: "turn-timer",
          page: local,
          enter: async (page) => {
            // Back from the pause, finish this turn, switch the 30 second timer on between turns, and start a timed prompt.
            await page.getByRole("button", { name: "Resume", exact: true }).click();
            await page.getByRole("button", { name: "Done", exact: true }).click();
            await page.getByRole("button", { name: "Spin", exact: true }).waitFor();
            await page.getByRole("button", { name: "Game settings" }).click();
            const sheet = page.getByRole("dialog");
            await sheet.locator("fieldset", { hasText: "Prompt timer" }).locator("label", { hasText: "30 s" }).first().click();
            await sheet.getByRole("button", { name: "Done" }).click();
            await page.getByRole("button", { name: "Spin", exact: true }).click();
            await page.locator('.spinner[data-spin-state="settled"]').waitFor({ timeout: 15_000 });
            await page.getByRole("button", { name: "Truth", exact: true }).click();
            await page.getByRole("timer").waitFor();
          },
        },
        {
          name: "turn-timeup",
          page: local,
          enter: async (page) => {
            await page.getByText("Time's up!").first().waitFor({ timeout: 45_000 });
          },
        },
        {
          // The host's device answers for the shared-screen seat that was picked, with the timer already run out.
          name: "turn-answer-sheet",
          page: local,
          enter: async (page) => {
            await page.getByRole("button", { name: "Answer", exact: true }).click();
            await page.getByRole("dialog", { name: "Your answer" }).waitFor();
          },
        },
        {
          name: "turn-answer-reveal",
          page: local,
          enter: async (page) => {
            // Whichever kind of question came up, give the longest answer it takes.
            const sheet = page.getByRole("dialog", { name: "Your answer" });
            const box = sheet.getByRole("textbox");
            if ((await box.count()) > 0) await box.fill("a long answer about my weekend ".repeat(5).slice(0, 140));
            else await sheet.locator("fieldset label").first().click();
            await sheet.getByRole("button", { name: "Send answer" }).click();
            await page.getByRole("region", { name: "Last answer" }).waitFor();
          },
        },
        {
          name: "remote-game-bar",
          page: host,
          enter: async (page) => {
            // The remote room gets going: the top bar then holds Chat, React, Players and Settings on one line.
            await page.getByRole("button", { name: "Start game" }).click();
            await page.getByRole("heading", { name: "The game is on" }).waitFor();
            await page.locator(".game-bar").getByRole("button", { name: /^Chat/ }).waitFor();
          },
        },
        {
          name: "chat-game",
          page: host,
          enter: async (page) => {
            await page.locator(".game-bar").getByRole("button", { name: /^Chat/ }).click();
            await page.getByRole("dialog", { name: "Chat" }).waitFor();
          },
          leave: closeDialog,
        },
        {
          name: "reaction-picker-game",
          page: host,
          enter: async (page) => {
            await page.locator(".game-bar").getByRole("button", { name: "React" }).click();
            await page.getByRole("group", { name: "Send a reaction" }).waitFor();
          },
          leave: async (page) => {
            await page.keyboard.press("Escape");
          },
        },
      ] satisfies Scene[];
    },
    close: async () => {
      for (const close of contexts.reverse()) await close().catch(() => undefined);
    },
  };
}

export { ROOM_URL_PATTERN };
