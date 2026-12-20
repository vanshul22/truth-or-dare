/**
 * End-to-end check of the turn loop in real Chrome windows against a real local game server (milestone 8).
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:turn
 *
 * Three browsers play a remote room: choose truth or dare, skip until the limit, pass at any time, finish; settings
 * are locked mid-turn and open between turns; a dropped connection mid-turn resumes the same prompt; an offline
 * player's turn is skipped by the host; the host leaves, the next player takes over and can pause and resume.
 */
import { chromium, type Page } from "playwright-core";
import { answerButton, answerDialog, appears, BUILD_DIR, checks, createRoom, Link, newPage, open, record, ROOM_URL_PATTERN, SITE_PORT, spinButton } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUESTS = ["Aman", "Zoya"];

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const exactButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const passButton = (page: Page) => page.getByRole("button", { name: /^Pass( \(\d+ left\))?$/ });
const caption = (page: Page) => page.locator(".spinner-caption");
const promptText = (page: Page) => page.locator("article p").first();
const settled = (page: Page) => page.locator('.spinner[data-spin-state="settled"]').waitFor({ timeout: 15_000 }).then(() => true, () => false);

async function joinAs(page: Page, code: string, nickname: string): Promise<void> {
  await open(page, `/join?code=${code}`);
  await page.getByLabel("Your nickname").fill(nickname);
  await button(page, "Join room").click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
}

async function main(): Promise<number> {
  const health = await fetch("http://localhost:8787/v1/health").catch(() => null);
  if (!health?.ok) throw new Error("The game server is not running. Start it with: pnpm dev:worker");
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const pages = new Map<string, Page>();
    const links = new Map<string, Link>();
    for (const name of [HOST, ...GUESTS]) {
      const page = await newPage(browser, problems, name, PHONE);
      const link = new Link();
      await link.install(page);
      pages.set(name, page);
      links.set(name, link);
    }
    const page = (name: string) => pages.get(name) as Page;
    const everyone = () => [...pages.values()];

    const code = await createRoom(page(HOST), { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ });
    record("setup: the host created a room", code !== null);
    if (code === null) return 1;
    for (const name of GUESTS) await joinAs(page(name), code, name);
    await button(page(HOST), "Start game").click();
    record("setup: the game starts for everyone", (await Promise.all(everyone().map((p) => appears(p.getByRole("heading", { name: "The game is on" }))))).every(Boolean));

    /** The host spins; returns the name of the player who was picked once every device has settled. */
    async function spin(): Promise<string> {
      await spinButton(page(HOST)).click();
      await Promise.all(everyone().map(settled));
      // The wheel can still look settled from the last turn, so wait for the words that name this one.
      await caption(page(HOST)).filter({ hasText: /was picked\./ }).waitFor({ timeout: 15_000 });
      const text = (await caption(page(HOST)).innerText()).trim();
      return text.replace(/ was picked\.$/, "");
    }
    /** Spins until someone other than `avoid` is picked, ending the turns of the others. */
    async function spinUntilNot(avoid: string): Promise<string> {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const picked = await spin();
        if (picked !== avoid) return picked;
        // One pass per game: someone who has used theirs plays the turn through instead.
        const canPass = await passButton(page(picked)).waitFor({ timeout: 3000 }).then(() => true, () => false);
        if (canPass) {
          await passButton(page(picked)).click();
        } else {
          await exactButton(page(picked), "Dare").click();
          await exactButton(page(picked), "Done").click();
        }
        await spinButton(page(HOST)).waitFor({ timeout: 8000 });
      }
      throw new Error(`could not pick anyone but ${avoid}`);
    }

    // --- Round 1: choose, skip to the limit, finish, settings locked then open -----------------------
    const first = await spin();
    const target = page(first);
    const watchers = everyone().filter((p) => p !== target);
    record("choose: only the picked player gets Truth and Dare", (await appears(exactButton(target, "Truth"))) && (await appears(exactButton(target, "Dare"))) && (await Promise.all(watchers.map((p) => exactButton(p, "Truth").count()))).every((n) => n === 0));
    record("choose: everyone else sees who is choosing", (await Promise.all(watchers.map((p) => appears(p.getByText(`${first} is choosing truth or dare`))))).every(Boolean));
    await exactButton(target, "Dare").click();
    record("prompt: every device shows the same dare", (await Promise.all(everyone().map((p) => appears(p.locator(`article[aria-label="Dare for ${first}"]`))))).every(Boolean) && (await Promise.all(everyone().map((p) => promptText(p).innerText()))).every((text, _i, all) => text === all[0]));
    // Language is a personal choice: one reader flips to Hinglish while the others keep English.
    const reader = watchers[0];
    if (!reader) throw new Error("no watcher");
    const languageButton = (p: Page, name: RegExp) => p.getByRole("group", { name: "Prompt language" }).getByRole("button", { name });
    const english = await promptText(reader).innerText();
    await languageButton(reader, /^HI,/).click();
    const flipped = await reader.waitForFunction((was) => document.querySelector("article p")?.textContent !== was, english, { timeout: 5000 }).then(() => true, () => false);
    record("language: a reader can switch the prompt to Hinglish", flipped && (await languageButton(reader, /^HI,/).getAttribute("aria-pressed")) === String(true));
    record("language: nobody else's prompt changes", (await promptText(target).innerText()) === english);
    await languageButton(reader, /^EN,/).click();
    record("language: switching back restores the English wording", await reader.waitForFunction((was) => document.querySelector("article p")?.textContent === was, english, { timeout: 5000 }).then(() => true, () => false));
    const others = everyone().filter((p) => p !== target && p !== page(HOST));
    record("prompt: the picked player sees Done, Skip (1 left) and Pass", (await appears(exactButton(target, "Done"))) && (await appears(exactButton(target, "Skip (1 left)"))) && (await appears(passButton(target))));
    record("prompt: the host can mark it done but cannot skip or pass for someone else", first === HOST || ((await appears(exactButton(page(HOST), `Done for ${first}`))) && (await page(HOST).getByRole("button", { name: /^(Skip|Pass)/ }).count()) === 0));
    record("prompt: other players have no turn buttons", (await Promise.all(others.map(async (p) => (await p.getByRole("button", { name: /^(Done|Skip|Pass)/ }).count()) === 0))).every(Boolean));

    await button(page(HOST), "Game settings").click();
    const sheet = page(HOST).getByRole("dialog");
    record("settings: locked while a turn is under way", await sheet.getByLabel("Deck").isDisabled());
    await sheet.getByRole("button", { name: "Done" }).click();

    const before = await promptText(target).innerText();
    await exactButton(target, "Skip (1 left)").click();
    const skipped = await target.getByRole("button", { name: /^Skip/ }).waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false);
    const after = await promptText(target).innerText();
    record("skip: a new prompt of the same kind", skipped && after !== before && (await appears(target.locator(`article[aria-label="Dare for ${first}"]`))));
    record("skip: at the limit Skip disappears but Pass stays", skipped && (await passButton(target).isVisible()));
    await exactButton(target, "Done").click();
    record("done: everyone sees how the turn ended", (await Promise.all(everyone().map((p) => appears(p.getByText(`${first} did the dare.`))))).every(Boolean));
    record("done: the next turn waits for the host to spin", await appears(spinButton(page(HOST))));
    await button(page(HOST), "Game settings").click();
    record("settings: open again between turns", !(await page(HOST).getByRole("dialog").getByLabel("Deck").isDisabled()));
    await page(HOST).getByRole("dialog").getByRole("button", { name: "Done" }).click();

    // --- Round 2: pass before choosing --------------------------------------------------------------
    const second = await spin();
    await passButton(page(second)).click();
    record("pass: passing before choosing ends the turn for everyone", (await Promise.all(everyone().map((p) => appears(p.getByText(`${second} passed.`))))).every(Boolean));

    // --- Round 3: a dropped connection mid-turn resumes the same prompt -----------------------------
    const third = await spinUntilNot(HOST);
    await exactButton(page(third), "Truth").click();
    await appears(promptText(page(third)));
    const promptBefore = await promptText(page(third)).innerText();
    await links.get(third)?.outage();
    record("reconnect: the player sees the connection drop", await appears(page(third).getByText(/Reconnecting/), 8000));
    record("reconnect: the host is told the player is offline and may skip them", (await appears(page(HOST).getByText(`${third} is offline`), 8000)) && (await appears(button(page(HOST), `Skip ${third} now`))));
    links.get(third)?.restore();
    const back = await page(third).getByText(/Reconnecting/).waitFor({ state: "hidden", timeout: 30_000 }).then(() => true, () => false);
    record("reconnect: the player is back on the same prompt and can finish it", back && (await promptText(page(third)).innerText()) === promptBefore && (await appears(answerButton(page(third)))));
    await answerButton(page(third)).click();
    await answerDialog(page(third)).getByRole("button", { name: "I said it out loud" }).click();
    record("answer: saying it out loud finishes the truth for everyone", (await Promise.all(everyone().map((p) => appears(p.getByText(`${third} answered the truth.`), 8000)))).every(Boolean));
    await appears(spinButton(page(HOST)));

    // --- Round 4: the host skips an offline player ---------------------------------------------------
    const fourth = await spinUntilNot(HOST);
    await exactButton(page(fourth), "Dare").click();
    await appears(promptText(page(fourth)));
    await links.get(fourth)?.outage();
    await button(page(HOST), `Skip ${fourth} now`).click();
    record("absent: skipping an offline player ends their turn for everyone", (await Promise.all(everyone().filter((p) => p !== page(fourth)).map((p) => appears(p.getByText(`${fourth} was away, so their turn was skipped.`), 8000)))).every(Boolean));
    links.get(fourth)?.restore();
    record("absent: the player comes back to the next turn without joining again", await appears(page(fourth).getByText(/was away/), 30_000));

    // --- Round 5: host leaves, the next player takes over ---------------------------------------------
    const heir = GUESTS[0] as string;
    await button(page(HOST), "Leave").click();
    await button(page(HOST), "Leave?").click();
    record("host: leaving hands the room to the next player straight away", await appears(button(page(heir), "Pause"), 8000));
    record("host: the new host can spin", await appears(spinButton(page(heir))));
    await button(page(heir), "Pause").click();
    const pausedSeen = await Promise.all(["Zoya", heir].map((name) => appears(page(name).getByText("The game is paused.").first(), 8000)));
    const spinCount = await spinButton(page(heir)).count();
    record("pause: everyone is told the game is paused and turn buttons are hidden", pausedSeen.every(Boolean) && spinCount === 0, `seen ${pausedSeen.join(",")}, spin buttons ${spinCount}`);
    await button(page(heir), "Resume").click();
    record("pause: resuming brings the turn back", await appears(spinButton(page(heir))));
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
