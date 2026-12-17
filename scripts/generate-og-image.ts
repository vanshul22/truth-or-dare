/**
 * Draws the social-share picture (1200x630) from the Neon theme's colours and writes it to
 * app/opengraph-image.png, which Next.js serves as the Open Graph and Twitter image.
 *
 *   pnpm og:generate
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { THEME } from "../src/theme/constants";
import { THEME_DEFINITIONS } from "../src/theme/themes";

const OUTPUT = resolve("app/opengraph-image.png");
const FONT = pathToFileURL(resolve("node_modules/@fontsource-variable/sora/files/sora-latin-wght-normal.woff2")).href;
const { dark } = THEME_DEFINITIONS[THEME.NEON];

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Sora; src: url("${FONT}"); font-weight: 100 800; }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; font-family: Sora, system-ui, sans-serif; color: ${dark.text}; overflow: hidden;
  background:
    radial-gradient(640px 380px at 12% 8%, ${dark.primary}55, transparent 70%),
    radial-gradient(560px 340px at 95% 18%, ${dark.truth}33, transparent 70%),
    radial-gradient(640px 360px at 60% 110%, ${dark.dare}33, transparent 70%),
    ${dark.bg}; }
.wrap { height: 100%; padding: 72px 80px; display: flex; flex-direction: column; justify-content: center; gap: 28px; position: relative; }
h1 { font-size: 150px; line-height: 1; font-weight: 800; letter-spacing: -0.04em;
  background: linear-gradient(100deg, ${dark.primary}, ${dark.truth} 55%, ${dark.dare}); -webkit-background-clip: text; color: transparent; }
p { font-size: 40px; color: ${dark.muted}; max-width: 700px; line-height: 1.3; }
.chips { display: flex; gap: 16px; }
.chip { font-size: 30px; font-weight: 800; padding: 10px 26px; border-radius: 14px; }
.truth { background: ${dark.truth}; color: #0a0a12; } .dare { background: ${dark.dare}; color: #0a0a12; }
svg { position: absolute; right: 60px; top: 290px; width: 310px; height: 310px; }
</style>
<div class="wrap">
  <h1>Truth or Dare</h1>
  <p>The free party game for friends. No sign-up, any device.</p>
  <div class="chips"><span class="chip truth">Truth</span><span class="chip dare">Dare</span></div>
  <svg viewBox="0 0 200 200" fill="none">
    <circle cx="100" cy="100" r="86" stroke="${dark.border}" stroke-width="4" stroke-dasharray="3 12" stroke-linecap="round"/>
    <circle cx="100" cy="14" r="12" fill="${dark.primary}"/><circle cx="174" cy="57" r="12" fill="${dark.truth}"/><circle cx="174" cy="143" r="12" fill="${dark.dare}"/>
    <circle cx="100" cy="186" r="12" fill="${dark.primary}"/><circle cx="26" cy="143" r="12" fill="${dark.truth}"/><circle cx="26" cy="57" r="12" fill="${dark.dare}"/>
    <g transform="translate(100 100) rotate(52)"><rect x="-8" y="-62" width="16" height="30" rx="6" fill="${dark.surface}" stroke="${dark.text}" stroke-width="4"/>
      <rect x="-22" y="-32" width="44" height="86" rx="18" fill="${dark.truth}" stroke="${dark.text}" stroke-width="4"/></g>
  </svg>
</div>`;

async function main(): Promise<void> {
  const file = join(mkdtempSync(join(tmpdir(), "tod-og-")), "og.html");
  writeFileSync(file, html);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: OUTPUT });
  } finally {
    await browser.close();
  }
  console.log(`Wrote ${OUTPUT}`);
}

void main();
