/**
 * End-to-end check, on three phone-sized screens, of a player giving the picked player their own question.
 *
 * Needs the same build and local game server as e2e-entry. Pass a folder to keep screenshots:
 *   pnpm e2e:ask [screenshots-dir]
 */
import { chromium, type Browser, type Page } from "playwright-core";
import { answerButton, answerTruth, appears, BUILD_DIR, checks, createRoom, joinByInvite, newPage, record, REALTIME, SITE_PORT, spinAndRead, widest } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUESTS = ["Aman", "Bela"] as const;
const QUESTION = "What is the last lie you told me?";
const SECOND_QUESTION = "What did you eat today?";
const HALF_TYPED = "half typed";
const shots = process.argv[2];
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/ask-${name}.png` });
};
const askButton = (page: Page) => page.getByRole("button", { name: /your own (question|dare)$/ });

/**
 * On one shared phone the same screen offers both "Answer" and "Ask your own". Each must appear once, survive
 * a change of card, and the answer box must close once the answer is sent.
 */
async function sharedPhone(browser: Browser, problems: string[]): Promise<void> {
  const phone = await newPage(browser, problems, "shared", PHONE);
  // Count what the page asks the phone to do; a desktop browser has no motor.
  await phone.addInitScript(() => {
    const window_ = window as unknown as { __buzzes: number };
    window_.__buzzes = 0;
    navigator.vibrate = () => ((window_.__buzzes += 1), true);
  });
  await createRoom(phone, { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/, mode: /Local group/ });
  await phone.getByLabel("Name", { exact: true }).fill(GUESTS[0]);
  await phone.getByRole("button", { name: "Add", exact: true }).click();
  await phone.getByText(GUESTS[0], { exact: true }).first().waitFor();
  await phone.getByRole("button", { name: "Start game", exact: true }).click();
  // Spin until someone other than the phone's owner is picked: that is the case that stayed silent.
  const picked = await spinAndRead(phone, []);
  await phone.waitForTimeout(500);
  record(`shared phone: it buzzes when ${picked} is picked`, (await phone.evaluate(() => (window as unknown as { __buzzes: number }).__buzzes)) > 0);
  await phone.getByRole("button", { name: "Truth", exact: true }).click();
  await appears(askButton(phone));
  const once = async () => (await answerButton(phone).count()) === 1 && (await askButton(phone).count()) === 1;
  record("shared phone: one Answer and one Ask button", await once(), `${await answerButton(phone).count()} Answer`);
  await phone.getByRole("button", { name: /^Skip/ }).click();
  await phone.waitForTimeout(800);
  record("shared phone: still one of each after a new card", await once(), `${await answerButton(phone).count()} Answer`);
  await shot(phone, "3-shared");
  const closed = await answerTruth(phone, "Never").then(() => true, () => false);
  record("shared phone: the answer box closes after sending", closed && (await phone.locator("dialog[open]").count()) === 0);
}

async function main(): Promise<number> {
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  try {
    const host = await newPage(browser, problems, HOST, PHONE);
    const code = (await createRoom(host, { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ })) ?? "";
    const pages: Record<string, Page> = { [HOST]: host };
    for (const guest of GUESTS) pages[guest] = await joinByInvite(browser, problems, code, guest, guest, PHONE);
    const everyone = Object.values(pages);

    await host.getByRole("button", { name: "Start game", exact: true }).click();
    const picked = await spinAndRead(host, everyone.slice(1));
    const target = pages[picked]!;
    const [first, second] = Object.entries(pages).filter(([name]) => name !== picked) as [[string, Page], [string, Page]];
    await target.getByRole("button", { name: "Truth", exact: true }).click();

    record("others can ask", (await appears(askButton(first[1]))) && (await appears(askButton(second[1]))));
    record("the picked player cannot", (await askButton(target).count()) === 0);
    await shot(first[1], "0-card");
    const typing = (page: Page, who: string) => page.getByRole("status").filter({ hasText: new RegExp(`${who}.*typing a question`) });
    await askButton(first[1]).click();
    const passButton = target.getByRole("button", { name: /^Pass/ });
    record("the card waits: the picked player's Pass is off", (await appears(target.getByText(/The card waits/), 4000)) && (await passButton.isDisabled()));
    record("others see who is typing", (await appears(typing(second[1], first[0]), 4000)) && (await appears(typing(target, first[0]), 4000)));
    await shot(target, "0b-typing");
    record("the writer is not told about themselves", (await typing(first[1], first[0]).count()) === 0);
    await first[1].getByRole("button", { name: "Close", exact: true }).click();
    await target.waitForTimeout(800);
    record("the notice goes when the box is closed", (await typing(target, first[0]).count()) === 0);
    record("and the card is free again", await passButton.isEnabled());
    await askButton(first[1]).click();
    await first[1].getByRole("button", { name: /^Who in this room/ }).click();
    record("a starter fills the box", (await first[1].getByLabel("Your question").inputValue()).startsWith("Who in this room"));
    await first[1].getByLabel("Your question").fill(HALF_TYPED);
    await first[1].getByRole("button", { name: "Close", exact: true }).click();
    await askButton(first[1]).click();
    record("words are still there after closing", (await first[1].getByLabel("Your question").inputValue()) === HALF_TYPED);
    await first[1].getByLabel("Your question").fill(QUESTION);
    await shot(first[1], "1-type");
    // The second player has the box open too: the first one to send wins.
    await askButton(second[1]).click();
    await second[1].getByLabel("Your question").fill(SECOND_QUESTION);
    await first[1].getByRole("button", { name: "Send", exact: true }).click();

    record("every screen shows the new question", (await Promise.all(everyone.map((page) => appears(page.getByText(QUESTION, { exact: true }), 8000)))).every(Boolean));
    record("and who asked it", (await Promise.all(everyone.map((page) => appears(page.getByText(`Asked by ${first[0]}`))))).every(Boolean));
    record("no typing notice is left after sending", (await Promise.all(everyone.map(async (page) => (await page.getByText(/typing a question/).count()) === 0))).every(Boolean));
    record("the other writer is told it is too late, with their words kept", (await appears(second[1].getByText(/Too late to send/))) && (await second[1].getByLabel("Your question").inputValue()) === SECOND_QUESTION);
    await second[1].getByRole("button", { name: "Close", exact: true }).click();
    record("nobody can ask again", (await Promise.all(everyone.map(async (page) => (await askButton(page).count()) === 0 && (await page.getByRole("dialog", { name: /^Your truth for/ }).count()) === 0))).every(Boolean));
    record("it cannot be skipped", (await target.getByRole("button", { name: /^Skip/ }).count()) === 0);
    await shot(target, "2-asked");
    for (const [name, page] of Object.entries(pages)) {
      record(`${name}: no sideways scroll`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, (await widest(page)).join("; "));
    }
    await sharedPhone(browser, problems);
  } finally {
    await browser.close();
    site.close();
  }
  for (const problem of problems) console.log(problem);
  const failed = checks.filter((check) => !check.ok).length;
  console.log(`${checks.length - failed}/${checks.length} checks passed, ${problems.length} browser problems`);
  return failed === 0 && problems.length === 0 ? 0 : 1;
}

void main().then(
  (status) => process.exit(status),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
