/**
 * End-to-end check of player pictures in real Chrome windows against a real local game server.
 *
 *   1. NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 pnpm build
 *   2. pnpm dev:worker   (needs worker/.dev.vars)
 *   3. pnpm e2e:pictures
 *
 * Two phones in a remote room: everyone has a preset avatar, a player can pick another and everyone sees it;
 * photos are off until the host allows them; a photo shows on every device; the host can take one down; turning
 * photos off removes them everywhere; and in a game the strip above the spinner shows who spins and who is picked.
 */
import { deflateSync } from "node:zlib";
import { chromium, type Page } from "playwright-core";
import { appears, BUILD_DIR, checks, createRoom, newPage, open, record, ROOM_URL_PATTERN, SITE_PORT } from "./lib/e2e-kit";
import { serveBuild } from "./lib/static-site";

const PHONE = { width: 390, height: 844 };
const HOST = "Riya";
const GUEST = "Aman";
const ROCKET = "🚀";
const PHOTO_MIME = "image/png";
const PHOTO_SELECTOR = 'img[src*="/photos/"]';
/** Builds a small, valid, solid-colour PNG (the page shrinks and re-encodes it like any photo). */
function solidPng(size: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes: Buffer) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const rows = Buffer.concat(Array.from({ length: size }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 0xc8)])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
const PNG = solidPng(160);

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const exactButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const settled = (page: Page) => page.locator('.spinner[data-spin-state="settled"]').waitFor({ timeout: 15_000 }).then(() => true, () => false);
const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.locator("[data-player-name]", { hasText: new RegExp(`^${name}$`) }) });

async function joinAs(page: Page, code: string, nickname: string): Promise<void> {
  await open(page, `/join?code=${code}`);
  await page.getByLabel("Your nickname").fill(nickname);
  await button(page, "Join room").click();
  await page.waitForURL(ROOM_URL_PATTERN, { timeout: 15_000 });
}

/** Waits until `count()` reaches `want`, polling (images and snapshots arrive a moment after the click). */
async function reaches(count: () => Promise<number>, want: number, timeout = 8000): Promise<boolean> {
  const stop = Date.now() + timeout;
  while (Date.now() < stop) {
    if ((await count()) === want) return true;
    await new Promise<void>((resolve) => setTimeout(resolve, 150));
  }
  return (await count()) === want;
}

async function setPhotos(host: Page, on: boolean): Promise<void> {
  await button(host, "Game settings").click();
  const sheet = host.getByRole("dialog");
  const toggle = sheet.getByRole("switch", { name: /Allow player photos/ });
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
    const both = [host, guest];

    const code = await createRoom(host, { adult: false, attest: false, nickname: HOST, deck: /Friends \(Normal\)/ });
    record("setup: the host created a room", code !== null);
    if (code === null) return 1;
    await joinAs(guest, code, GUEST);
    await appears(row(host, GUEST));

    // --- preset avatars ---------------------------------------------------------------------------
    const glyphOf = async (page: Page, name: string) => (await row(page, name).locator("span[aria-hidden='true']").first().innerText()).trim();
    const hostDefault = await glyphOf(host, HOST);
    const guestDefault = await glyphOf(host, GUEST);
    record("avatars: everyone starts with a preset avatar, and they differ", hostDefault !== "" && guestDefault !== "" && hostDefault !== guestDefault, `${hostDefault} ${guestDefault}`);

    await button(host, `Change picture for ${HOST}`).click();
    await host.getByRole("button", { name: "Rocket" }).click();
    record("avatars: a player can pick another, and every device sees it", (await Promise.all(both.map((page) => reaches(async () => (await glyphOf(page, HOST)) === ROCKET ? 1 : 0, 1)))).every(Boolean));
    record("avatars: nobody else can change it (the guest has no Picture button for the host)", (await button(guest, `Change picture for ${HOST}`).count()) === 0);

    // --- photos are off until the host allows them ------------------------------------------------
    await button(guest, `Change picture for ${GUEST}`).click();
    record("photos: off by default, so there is no way to add one", (await guest.getByText("The host has not turned on photos for this room.").isVisible()) && (await guest.locator('input[type="file"]').count()) === 0);

    await setPhotos(host, true);
    record("photos: once the host allows them, the guest can add one", await appears(guest.getByText("Add a photo")));

    // --- a photo shows everywhere -----------------------------------------------------------------
    await guest.locator('input[type="file"]').setInputFiles({ name: "me.png", mimeType: PHOTO_MIME, buffer: PNG });
    record("photos: the guest's photo is sent and shown on their own screen", await reaches(() => row(guest, GUEST).locator(PHOTO_SELECTOR).count(), 1, 12_000));
    record("photos: the host sees it too", await reaches(() => row(host, GUEST).locator(PHOTO_SELECTOR).count(), 1, 12_000));
    const loaded = await row(host, GUEST).locator(PHOTO_SELECTOR).first().evaluate((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0);
    record("photos: the picture really loads from the game server", loaded);
    const size = await row(host, GUEST).locator(PHOTO_SELECTOR).first().evaluate((image) => [(image as HTMLImageElement).naturalWidth, (image as HTMLImageElement).naturalHeight]);
    record("photos: it was shrunk to a small square before sending", size[0] === 96 && size[1] === 96, `${size.join("x")}`);

    // --- the host can take one down ---------------------------------------------------------------
    await button(host, `Manage ${GUEST}`).click();
    await button(host, "Remove photo").first().click();
    record("photos: the host can remove a photo, and it disappears everywhere", (await Promise.all(both.map((page) => reaches(() => row(page, GUEST).locator(PHOTO_SELECTOR).count(), 0)))).every(Boolean));

    // --- turning photos off removes them ----------------------------------------------------------
    await guest.locator('input[type="file"]').setInputFiles({ name: "me.png", mimeType: PHOTO_MIME, buffer: PNG });
    await reaches(() => row(host, GUEST).locator(PHOTO_SELECTOR).count(), 1, 12_000);
    await setPhotos(host, false);
    record("photos: turning them off removes every photo on every device", (await Promise.all(both.map((page) => reaches(() => page.locator(PHOTO_SELECTOR).count(), 0)))).every(Boolean));
    record("photos: and the guest can no longer add one", (await guest.locator('input[type="file"]').count()) === 0);

    // --- the strip above the spinner ----------------------------------------------------------------
    await button(host, "Start game").click();
    await appears(host.getByRole("heading", { name: "The game is on" }));
    const strip = (page: Page) => page.locator(".spinner-matchup");
    record("strip: before a spin the strip shows who spins and a question mark for the pick", (await appears(strip(host))) && (await strip(host).getByText("Spins").isVisible()) && (await strip(host).getByText("?").isVisible()));
    await exactButton(host, "Spin").click();
    await Promise.all(both.map(settled));
    const picked = (await host.locator(".spinner-caption").innerText()).trim().replace(/ was picked\.$/, "");
    record("strip: after the spin, everyone sees the picked player next to the spinner", (await Promise.all(both.map((page) => appears(strip(page).getByText(picked, { exact: true }))))).every(Boolean), `picked ${picked}`);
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
