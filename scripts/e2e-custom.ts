/**
 * End-to-end check of "Our own questions" in real Chrome windows against a real local game server.
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:custom
 *
 * The host chooses "Our own" in the lobby, cannot start with an empty list, types a truth and a dare (a link is
 * refused), the list survives a reload, the guest sees only the counts, and the questions drawn in the game are the host's.
 */
import { chromium, type Page } from "playwright-core";
import { answerButton, appears, BUILD_DIR, checks, createRoom, joinByInvite, newPage, record, SITE_PORT, spinAndRead } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUEST = "Aman";
const TRUTH = "What is the silliest thing you ever cried about?";
const DARE = "Do your best catwalk across the room";
const LINK_TRY = "Open https://example.com and read it out";

const exactButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function openSettings(host: Page) {
  await exactButton(host, "Game settings").click();
  const sheet = host.getByRole("dialog");
  await sheet.waitFor();
  return sheet;
}

async function main(): Promise<number> {
  const health = await fetch("http://localhost:8787/v1/health").catch(() => null);
  if (!health?.ok) throw new Error("The game server is not running. Start it with: pnpm dev:worker");
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const host = await newPage(browser, problems, HOST, PHONE);
    const code = await createRoom(host, { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ });
    record("setup: the host created a room", code !== null);
    if (code === null) return 1;
    const guest = await joinByInvite(browser, problems, code, GUEST, GUEST, PHONE);
    const both = [host, guest];

    // --- choose "Our own" ---------------------------------------------------------------------------
    let sheet = await openSettings(host);
    record("settings: ready-made is the default and no question box is shown", (await sheet.getByLabel("Your question").count()) === 0 && (await sheet.getByLabel("Deck", { exact: true }).count()) === 1);
    await sheet.locator("fieldset", { hasText: "Where do the questions come from?" }).locator("label", { hasText: "Our own" }).click();
    record("settings: choosing Our own shows the question box and hides the deck", (await appears(sheet.getByLabel("Your question"))) && (await sheet.getByLabel("Deck", { exact: true }).count()) === 0);
    await sheet.getByRole("button", { name: "Done" }).click();

    await exactButton(host, "Start game").click();
    record("start: refused with a clear reason while the list is empty", await appears(host.getByText(/Add at least one truth and one dare/)));

    // --- type the questions --------------------------------------------------------------------------
    sheet = await openSettings(host);
    await sheet.getByLabel("Your question").fill(LINK_TRY);
    await sheet.getByRole("button", { name: "Add truth" }).click();
    record("add: a link is refused and nothing is added", (await appears(sheet.getByText(/link or a blocked word/))) && (await appears(sheet.getByText(/^0 of 40 questions/))));
    await sheet.getByLabel("Your question").fill(TRUTH);
    await sheet.getByRole("button", { name: "Add truth" }).click();
    record("add: a truth is added and counted", await appears(sheet.getByText(/^1 of 40 questions.*at least one dare/)));
    await sheet.locator("fieldset", { hasText: "This question is a" }).locator("label", { hasText: "Dare" }).click();
    await sheet.getByLabel("Your question").fill(DARE);
    await sheet.getByRole("button", { name: "Add dare" }).click();
    record("add: a dare is added and the list is ready", (await appears(sheet.getByText(/^2 of 40 questions/))) && (await appears(sheet.getByText(DARE, { exact: true }))));
    await sheet.getByRole("button", { name: "Done" }).click();

    // --- a reload keeps the list; the guest sees only counts ------------------------------------------
    await host.reload({ waitUntil: "networkidle" });
    sheet = await openSettings(host);
    record("reload: the host's list is still there", (await appears(sheet.getByText(TRUTH, { exact: true }))) && (await appears(sheet.getByText(DARE, { exact: true }))));
    await sheet.getByRole("button", { name: "Done" }).click();

    await exactButton(guest, "View settings").click();
    const guestSheet = guest.getByRole("dialog");
    record("guest: sees the counts and not the questions", (await appears(guestSheet.getByText(/Our own \(1 truths, 1 dares\)/))) && !(await guest.content()).includes(DARE));
    await guestSheet.getByRole("button", { name: "Done" }).click();

    // --- play ------------------------------------------------------------------------------------------
    await exactButton(host, "Start game").click();
    const picked = await spinAndRead(host, [guest]);
    const target = picked === HOST ? host : guest;
    await exactButton(target, "Truth").click();
    record("game: the truth drawn is the host's own, on every screen", (await Promise.all(both.map((page) => appears(page.getByText(TRUTH, { exact: true }), 8000)))).every(Boolean));
    record("game: a typed truth is answered in a text box", await appears(answerButton(target)));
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
