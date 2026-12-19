/**
 * End-to-end check of answering a truth (real Chrome, real local game server).
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:answers
 *
 * A laptop and a small phone play truths until both kinds of question have come up: a text box and tap-to-pick
 * options. Only the picked player can answer, a link is refused inside the sheet, and the other device sees the answer.
 */
import { chromium, type Page } from "playwright-core";
import { answerButton, answerDialog, answerTruth, appears, BUILD_DIR, checks, createRoom, joinByInvite, newPage, record, SITE_PORT, spinButton } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const LAPTOP = { width: 1280, height: 800 };
const SMALL_PHONE = { width: 320, height: 568 };
const HOST = "Riya";
const GUEST = "Aman";
const TURNS = 16;
const LINK_ANSWER = "see www.example.com";
/** The deck with the most option questions, so both kinds come up quickly. */
const DECK = /Getting to know you/;

const exactButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const caption = (page: Page) => page.locator(".spinner-caption");
const shots = process.env.E2E_SHOTS;

async function main(): Promise<number> {
  const health = await fetch("http://localhost:8787/v1/health").catch(() => null);
  if (!health?.ok) throw new Error("The game server is not running. Start it with: pnpm dev:worker");
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const host = await newPage(browser, problems, HOST, LAPTOP);
    const code = await createRoom(host, { adult: false, attest: false, nickname: HOST, deck: DECK });
    record("setup: the host created a room", code !== null);
    if (code === null) return 1;
    const guest = await joinByInvite(browser, problems, code, GUEST, GUEST, SMALL_PHONE);
    const page = (name: string) => (name === HOST ? host : guest);

    await exactButton(host, "Game settings").click();
    const settings = host.getByRole("dialog");
    await settings.locator("fieldset", { hasText: "Number of turns" }).locator("label", { hasText: new RegExp(`^${TURNS}$`) }).first().click();
    await settings.getByRole("radio", { name: String(TURNS), exact: true }).first().and(settings.locator(":checked")).waitFor();
    await settings.getByRole("button", { name: "Done" }).click();
    await appears(guest.getByText(`${TURNS} turns.`));
    await exactButton(host, "Start game").click();

    const seen = { text: false, options: false };
    let refusalChecked = false;
    for (let turn = 1; turn <= TURNS && !(seen.text && seen.options && refusalChecked); turn += 1) {
      await spinButton(host).click();
      await Promise.all([host, guest].map((p) => caption(p).filter({ hasText: /was picked\./ }).waitFor({ timeout: 15_000 })));
      const picked = (await caption(host).innerText()).trim().replace(/ was picked\.$/, "");
      const target = page(picked);
      const other = picked === HOST ? guest : host;
      await exactButton(target, "Truth").click();
      await answerButton(target).waitFor();
      record(`turn ${turn}: only ${picked} can answer`, (await answerButton(other).count()) === 0);

      await answerButton(target).click();
      const sheet = answerDialog(target);
      await sheet.waitFor();
      const typed = (await sheet.getByRole("textbox").count()) > 0;
      const send = sheet.getByRole("button", { name: "Send answer" });
      record(`turn ${turn}: Send waits for an answer`, await send.isDisabled());
      if (!seen[typed ? "text" : "options"]) {
        // The sheet itself, not the page: the themed backdrop is meant to reach past the edges.
        const fits = await sheet.locator("form").evaluate((form) => {
          const box = form.getBoundingClientRect();
          return box.left >= 0 && box.right <= window.innerWidth && box.top >= 0 && box.bottom <= window.innerHeight + 0.5 && form.scrollWidth <= form.clientWidth;
        });
        record(`${typed ? "text box" : "options"}: the sheet fits ${picked}'s screen`, fits);
        if (shots) await target.screenshot({ path: `${shots}/answer-${typed ? "text" : "options"}-${picked}.png` });
      }
      if (typed && !refusalChecked) {
        await sheet.getByRole("textbox").fill(LINK_ANSWER);
        await send.click();
        record("refusal: a link is turned away inside the sheet", await appears(sheet.getByRole("alert").filter({ hasText: "can't be sent" })));
        refusalChecked = true;
      }
      await sheet.getByRole("button", { name: "Close" }).click();

      const shown = await answerTruth(target, `Chai and a long walk ${turn}`);
      seen[typed ? "text" : "options"] = true;
      const reveal = other.getByRole("region", { name: "Last answer" });
      record(`turn ${turn}: the other player sees the ${typed ? "typed" : "picked"} answer`, (await appears(reveal.getByText(shown, { exact: true }), 8000)) && (await appears(reveal.getByText(`${picked} answered:`))), shown);
      if (shots && turn === 1) await other.screenshot({ path: `${shots}/answer-reveal.png` });
      await spinButton(host).waitFor({ timeout: 8000 });
    }
    record("both kinds of question came up: a text box and options", seen.text && seen.options, JSON.stringify(seen));
    record("the refusal was exercised", refusalChecked);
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
