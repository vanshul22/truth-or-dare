/**
 * End-to-end check of the prompt timer in real Chrome windows against a real local game server.
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:timer
 *
 * Three browsers play a remote room with a 30 second prompt timer: every device counts down to the same
 * moment, Skip gives a fresh clock, a pause freezes it, and when time runs out nothing happens by itself:
 * everyone is told, Skip is gone, and the host decides.
 */
import { chromium, type Page } from "playwright-core";
import { appears, BUILD_DIR, checks, createRoom, newPage, open, record, ROOM_URL_PATTERN, SITE_PORT } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUESTS = ["Aman", "Zoya"];
const TIMER_SECONDS = 30;
const TIME_UP = "Time's up!";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const exactButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const passButton = (page: Page) => page.getByRole("button", { name: /^Pass( \(\d+ left\))?$/ });
const caption = (page: Page) => page.locator(".spinner-caption");
const settled = (page: Page) => page.locator('.spinner[data-spin-state="settled"]').waitFor({ timeout: 15_000 }).then(() => true, () => false);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The seconds shown on a device's countdown, e.g. "0:27" -> 27, or null when there is no countdown. */
async function shown(page: Page): Promise<number | null> {
  const text = await page.getByRole("timer").first().innerText({ timeout: 2000 }).catch(() => null);
  const match = text === null ? null : /(\d+):(\d{2})/.exec(text);
  return match === null ? null : Number(match[1]) * 60 + Number(match[2]);
}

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
    for (const name of [HOST, ...GUESTS]) pages.set(name, await newPage(browser, problems, name, PHONE));
    const page = (name: string) => pages.get(name) as Page;
    const everyone = () => [...pages.values()];

    const code = await createRoom(page(HOST), { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ });
    record("setup: the host created a room", code !== null);
    if (code === null) return 1;
    for (const name of GUESTS) await joinAs(page(name), code, name);

    await button(page(HOST), "Game settings").click();
    const sheet = page(HOST).getByRole("dialog");
    await sheet.locator("fieldset", { hasText: "Prompt timer" }).locator("label", { hasText: `${TIMER_SECONDS} s` }).first().click();
    const timerRadio = sheet.getByRole("radio", { name: `${TIMER_SECONDS} s`, exact: true });
    // The click is answered by the server, so give the choice a moment to come back as checked.
    let switchedOn = false;
    for (let attempt = 0; attempt < 20 && !switchedOn; attempt++) {
      switchedOn = await timerRadio.isChecked();
      if (!switchedOn) await page(HOST).waitForTimeout(250);
    }
    record("settings: the host can switch the prompt timer on in the lobby", switchedOn);
    await sheet.getByRole("button", { name: "Done" }).click();
    await button(page(HOST), "Start game").click();
    await appears(page(HOST).getByRole("heading", { name: "The game is on" }));

    async function spin(): Promise<string> {
      await exactButton(page(HOST), "Spin").click();
      await Promise.all(everyone().map(settled));
      return (await caption(page(HOST)).innerText()).trim().replace(/ was picked\.$/, "");
    }
    // The host decides at zero, so pick someone else: the host then plays both roles in the checks below only as host.
    let picked = await spin();
    for (let attempt = 0; picked === HOST && attempt < 8; attempt += 1) {
      await passButton(page(HOST)).click();
      await exactButton(page(HOST), "Spin").waitFor({ timeout: 8000 });
      picked = await spin();
    }
    if (picked === HOST) throw new Error("could not pick a guest");
    const target = page(picked);
    const bystanders = everyone().filter((p) => p !== target && p !== page(HOST));
    await exactButton(target, "Truth").click();
    await appears(exactButton(target, "Done"));

    // --- every device counts down to the same moment -------------------------------------------------
    const reads = await Promise.all(everyone().map(shown));
    record("timer: every device shows a countdown", reads.every((value) => value !== null));
    const numbers = reads.filter((value): value is number => value !== null);
    record("timer: the countdown starts at the room's setting", numbers.every((value) => value <= TIMER_SECONDS && value >= TIMER_SECONDS - 3), `shown ${reads.join(",")}`);
    record("timer: all devices agree to within a second", Math.max(...numbers) - Math.min(...numbers) <= 1, `shown ${reads.join(",")}`);
    await sleep(3000);
    const later = await shown(target);
    record("timer: it counts down", later !== null && later <= TIMER_SECONDS - 3, `shown ${later}`);

    // --- Skip resets the clock ----------------------------------------------------------------------
    await exactButton(target, "Skip (1 left)").click();
    await target.getByRole("button", { name: /^Skip/ }).waitFor({ state: "detached", timeout: 5000 });
    const afterSkip = await shown(target);
    record("skip: a new question starts a full clock", afterSkip !== null && afterSkip >= TIMER_SECONDS - 2, `shown ${afterSkip}`);

    // --- a pause freezes it -------------------------------------------------------------------------
    await sleep(3000);
    await button(page(HOST), "Pause").click();
    await appears(target.getByText("The game is paused.").first(), 8000);
    await sleep(6000);
    await button(page(HOST), "Resume").click();
    await appears(exactButton(target, "Done"), 8000);
    const afterResume = await shown(target);
    record("pause: the time spent paused is not held against the player", afterResume !== null && afterResume >= TIMER_SECONDS - 8, `shown ${afterResume} (about ${TIMER_SECONDS - 3} left before the pause)`);

    // --- time runs out: nothing happens by itself, the host decides ---------------------------------
    const remaining = afterResume ?? TIMER_SECONDS;
    await sleep((remaining + 2) * 1000);
    record("time-up: everyone is told, and the host is asked to decide", (await appears(page(HOST).getByText(`${TIME_UP} Choose Done or Pass for ${picked}.`), 8000)) && (await Promise.all(bystanders.map((p) => appears(p.getByText(`${TIME_UP} Waiting for the host to decide.`), 8000)))).every(Boolean));
    record("time-up: the turn is still open and the countdown is gone", (await appears(exactButton(target, "Done"))) && (await target.getByRole("timer").count()) === 0);
    record("time-up: Skip is gone for the player, who can still finish or pass", (await target.getByRole("button", { name: /^Skip/ }).count()) === 0 && (await passButton(target).isVisible()));
    record("time-up: the host can now pass for the player", await appears(passButton(page(HOST))));
    await passButton(page(HOST)).click();
    record("time-up: the host's Pass ends the turn for everyone", (await Promise.all(everyone().map((p) => appears(p.getByText(`${picked} passed.`), 8000)))).every(Boolean));
    record("time-up: the next turn waits for a spin, with no countdown", (await appears(exactButton(page(HOST), "Spin"))) && (await Promise.all(everyone().map((p) => p.getByRole("timer").count()))).every((n) => n === 0));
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
