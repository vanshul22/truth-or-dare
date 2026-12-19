/**
 * Mobile audit: visits every screen (public pages, each create step, and the lobby from several points of
 * view, with dialogs open) at phone, tablet and landscape sizes, and checks what makes a site hard to use on
 * a phone. Saves a screenshot of each visit.
 *
 *   1. build with NEXT_PUBLIC_REALTIME_URL=http://localhost:8787 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
 *   2. pnpm dev:worker
 *   3. pnpm audit:mobile [screenshot-folder]
 *
 * Set AUDIT_SCENES to a regular expression (for example "turn|in-game") to visit only the matching scenes.
 *
 * Checks, per screen and size:
 *   - the page never scrolls sideways;
 *   - the game screen never scrolls up and down and no zone of it is cut off;
 *   - every button, field, tab and switch is at least 44 x 44 px (inline links in sentences are exempt);
 *   - text boxes use 16 px or more, so iOS does not zoom in when one is focused;
 *   - no visible text is smaller than 12 px;
 *   - the viewport allows pinch zoom and covers the notch area (checked once).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { BUILD_DIR, REALTIME, SITE_PORT } from "./lib/e2e-kit";
import { buildScenes, type Scene } from "./lib/scenes";
import { serveBuild } from "./lib/static-site";
import { HTML_ATTRIBUTE, MODE, THEMES } from "../src/theme/constants";

const DEFAULT_THEME = "default";
const MIN_TAP = 44;
const MIN_FIELD_FONT = 16;
const MIN_TEXT = 12;

const SIZES = [
  { name: "phone-small", width: 320, height: 568 },
  { name: "phone", width: 360, height: 740 },
  { name: "phone-large", width: 412, height: 915 },
  { name: "phone-landscape", width: 844, height: 390 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
] as const;
/** Themes are stress-tested where widths matter most. */
const THEME_SIZES = SIZES.filter((size) => size.width <= 412 && size.height > size.width);
const THEME_SCENES = new Set(["landing", "create-1-mode", "create-4-deck", "lobby-host", "lobby-local", "settings-host-game", "in-game", "spinner-wheel-settled", "turn-prompt", "turn-paused", "turn-answer-sheet", "turn-answer-reveal"]);

type Finding = { kind: string; detail: string };

/** Everything measured inside the page, in one round trip. */
function measure(limits: { minTap: number; minField: number; minText: number }): Finding[] {
  const { minTap, minField, minText } = limits;
  // Constants live inside: this function is serialised into the page and cannot see the ones outside.
  const HIDDEN = "hidden";
  const NONE = "none";
  const INLINE = "inline";
  const CHECKABLE = ["checkbox", "radio", "range"];
  const findings: Finding[] = [];
  const viewport = window.innerWidth;
  const describe = (element: Element) => {
    const label = element.getAttribute("aria-label") ?? (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 28);
    return `${element.tagName.toLowerCase()}[${label}]`;
  };
  const visible = (element: Element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== HIDDEN && style.display !== NONE && !element.closest("[inert], [hidden]");
  };

  const over = document.documentElement.scrollWidth - viewport;
  if (over > 0) {
    const culprits = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((element) => !element.closest(".backdrop") && element.getBoundingClientRect().right > viewport + 0.5 && visible(element))
      .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)
      .slice(0, 3)
      .map((element) => `${describe(element)} right=${Math.round(element.getBoundingClientRect().right)}`);
    findings.push({ kind: "overflow", detail: `${over}px sideways: ${culprits.join(" | ")}` });
  }

  // The game screen is exactly one screen: the page never scrolls up and down, and nothing inside it is cut off.
  const shell = document.querySelector<HTMLElement>(".game-shell");
  if (shell) {
    const tall = document.documentElement.scrollHeight - window.innerHeight;
    if (tall > 1) findings.push({ kind: "game-scroll", detail: `the game screen scrolls by ${tall}px` });
    for (const zone of shell.querySelectorAll<HTMLElement>(".game-turn, .game-stage")) {
      const cut = zone.scrollHeight - zone.clientHeight;
      if (cut > 1) findings.push({ kind: "game-cut-off", detail: `${zone.className.split(" ")[0]} is ${cut}px too tall for its zone` });
    }
  }

  const targets = document.querySelectorAll<HTMLElement>('a[href], button, select, textarea, input:not([type="hidden"]), [role="tab"], summary');
  for (const element of targets) {
    if (!visible(element) && !(element instanceof HTMLInputElement)) continue;
    // A radio, checkbox or switch is operated through its label too (tapping the text toggles it), so the target is the larger of the two.
    const label = element instanceof HTMLInputElement ? (element.labels?.[0] ?? element.closest("label")) : null;
    const own = element.getBoundingClientRect();
    const labelBox = label?.getBoundingClientRect();
    const box = labelBox && labelBox.width * labelBox.height > own.width * own.height ? labelBox : own;
    if (box.width === 0 || box.height === 0) continue;
    const inline = element instanceof HTMLAnchorElement && getComputedStyle(element).display === INLINE;
    if (!inline && Math.min(box.width, box.height) < minTap - 0.5) findings.push({ kind: "tap-target", detail: `${describe(element)} is ${Math.round(box.width)}x${Math.round(box.height)}` });
    if ((element instanceof HTMLInputElement && !CHECKABLE.includes(element.type)) || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
      const size = Number.parseFloat(getComputedStyle(element).fontSize);
      if (size < minField) findings.push({ kind: "field-font", detail: `${describe(element)} uses ${size}px` });
    }
  }

  // Two controls must never sit on top of each other. Bars and popovers cover the page on purpose, so only
  // controls in the same layer are compared (and only the open dialog's, when there is one).
  const LAYERED = ["fixed", "sticky", "absolute"];
  const layerOf = (element: Element): Element | null => {
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (LAYERED.includes(getComputedStyle(node).position)) return node;
    }
    return null;
  };
  // What is really on screen: a button scrolled out of a list is clipped away and covers nothing.
  const UNCLIPPED = "visible";
  const shownBox = (element: Element) => {
    const box = element.getBoundingClientRect();
    let { left, top, right, bottom } = box;
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      const clip = node.getBoundingClientRect();
      if (style.overflowX !== UNCLIPPED) [left, right] = [Math.max(left, clip.left), Math.min(right, clip.right)];
      if (style.overflowY !== UNCLIPPED) [top, bottom] = [Math.max(top, clip.top), Math.min(bottom, clip.bottom)];
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const dialog = document.querySelector("dialog[open]");
  const controls = [...document.querySelectorAll<HTMLElement>("a[href], button, select, textarea")]
    .filter((element) => visible(element) && element.checkVisibility() && (!dialog || dialog.contains(element)) && getComputedStyle(element).display !== INLINE)
    .map((element) => ({ element, box: shownBox(element), layer: layerOf(element) }))
    .filter(({ box }) => box.width > 4 && box.height > 4);
  controls.forEach((first, index) => {
    for (const second of controls.slice(index + 1)) {
      if (first.layer !== second.layer || first.element.contains(second.element) || second.element.contains(first.element)) continue;
      const wide = Math.min(first.box.right, second.box.right) - Math.max(first.box.left, second.box.left);
      const tall = Math.min(first.box.bottom, second.box.bottom) - Math.max(first.box.top, second.box.top);
      if (wide > 2 && tall > 2) findings.push({ kind: "overlap", detail: `${describe(first.element)} and ${describe(second.element)} overlap by ${Math.round(wide)}x${Math.round(tall)}` });
    }
  });

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || seen.has(parent) || !(node.textContent ?? "").trim() || !visible(parent) || parent.closest("script, style, .backdrop")) continue;
    seen.add(parent);
    // Drawn art (the wheel's letters) is aria-hidden and scaled with the picture; the names are real text in the list.
    if (parent instanceof SVGElement) continue;
    const size = Number.parseFloat(getComputedStyle(parent).fontSize);
    if (size < minText) findings.push({ kind: "tiny-text", detail: `${describe(parent)} uses ${size}px` });
  }
  return findings;
}

async function inspect(page: Page): Promise<Finding[]> {
  // tsx wraps named functions in a helper that does not exist in the page; give it a stand-in first.
  await page.evaluate("window.__name = window.__name || ((fn) => fn)");
  return page.evaluate(measure, { minTap: MIN_TAP, minField: MIN_FIELD_FONT, minText: MIN_TEXT });
}

const slug = (text: string) => text.replace(/[^a-z0-9]+/gi, "-").toLowerCase();

async function main(): Promise<number> {
  const folder = process.argv[2] ?? join(process.env.TEMP ?? ".", "mobile-audit");
  mkdirSync(folder, { recursive: true });
  const health = await fetch(`${REALTIME}/v1/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The game server is not running at ${REALTIME}. Start it with: pnpm dev:worker`);
  const site = await serveBuild({ dir: BUILD_DIR, port: SITE_PORT });
  const browser = await chromium.launch({ channel: "chrome" });
  const problems: string[] = [];
  const report: Array<{ scene: string; size: string; theme: string; finding: Finding }> = [];
  let visits = 0;

  async function visit(scene: Scene, size: { name: string; width: number; height: number }, theme: string | null) {
    const { page } = scene;
    await page.setViewportSize({ width: size.width, height: size.height });
    if (theme) {
      await page.evaluate(
        ({ attr, name, mode }) => {
          document.documentElement.setAttribute(attr.THEME, name);
          document.documentElement.setAttribute(attr.MODE, mode);
        },
        { attr: HTML_ATTRIBUTE, name: theme, mode: MODE.DARK },
      );
    }
    await page.waitForTimeout(250);
    visits += 1;
    for (const finding of await inspect(page)) report.push({ scene: scene.name, size: size.name, theme: theme ?? DEFAULT_THEME, finding });
    await page.screenshot({ path: join(folder, `${slug(scene.name)}__${size.name}${theme ? `__${theme}` : ""}.png`), fullPage: false });
  }

  async function run(scene: Scene) {
    await scene.enter(scene.page);
    for (const size of SIZES) await visit(scene, size, null);
    if (THEME_SCENES.has(scene.name)) {
      for (const theme of THEMES) for (const size of THEME_SIZES) await visit(scene, size, theme);
      // Put the page back on its default look.
      await scene.page.evaluate((attr) => {
        document.documentElement.removeAttribute(attr.THEME);
        document.documentElement.removeAttribute(attr.MODE);
      }, HTML_ATTRIBUTE);
    }
    await scene.leave?.(scene.page);
    await scene.page.setViewportSize({ width: 390, height: 844 });
  }

  let sceneSet;
  try {
    // Viewport meta, once.
    const probe = await (await browser.newContext()).newPage();
    await probe.goto(`http://127.0.0.1:${SITE_PORT}/`, { waitUntil: "networkidle" });
    const meta = (await probe.locator('meta[name="viewport"]').getAttribute("content")) ?? "";
    if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?(?![0-9])/.test(meta)) report.push({ scene: "all", size: "-", theme: "-", finding: { kind: "viewport", detail: `pinch zoom is blocked: ${meta}` } });
    if (!/viewport-fit\s*=\s*cover/.test(meta)) report.push({ scene: "all", size: "-", theme: "-", finding: { kind: "viewport", detail: `no viewport-fit=cover, so the notch area is not used or padded: ${meta}` } });
    await probe.context().close();

    sceneSet = await buildScenes(browser, problems);
    const only = process.env.AUDIT_SCENES ? new RegExp(process.env.AUDIT_SCENES) : null;
    for (const scene of sceneSet.scenes) {
      if (only && !only.test(scene.name)) continue;
      try {
        await run(scene);
        console.log(`done  ${scene.name}`);
      } catch (error) {
        report.push({ scene: scene.name, size: "-", theme: "-", finding: { kind: "scene", detail: error instanceof Error ? error.message.split("\n")[0] ?? "failed" : "failed" } });
        console.log(`FAIL  ${scene.name}: ${error instanceof Error ? error.message.split("\n")[0] : "failed"}`);
      }
    }
    for (const game of await sceneSet.startLocalGame()) {
      try {
        await run(game);
        console.log(`done  ${game.name}`);
      } catch (error) {
        report.push({ scene: game.name, size: "-", theme: "-", finding: { kind: "scene", detail: error instanceof Error ? error.message.split("\n")[0] ?? "failed" : "failed" } });
        console.log(`FAIL  ${game.name}: ${error instanceof Error ? error.message.slice(0, 900) : "failed"}`);
      }
    }
  } finally {
    await sceneSet?.close();
    await browser.close();
    site.close();
  }

  // Group identical findings across sizes so the list stays readable.
  const grouped = new Map<string, string[]>();
  for (const { scene, size, theme, finding } of report) {
    const key = `${finding.kind}  ${scene}  ${finding.detail}`;
    grouped.set(key, [...(grouped.get(key) ?? []), theme === DEFAULT_THEME ? size : `${size}/${theme}`]);
  }
  console.log(`\n${visits} visits, screenshots in ${folder}`);
  for (const [key, where] of grouped) console.log(`${key}\n      at ${where.join(", ")}`);
  console.log(report.length === 0 ? "\nNo mobile problems found." : `\n${grouped.size} distinct problems.`);
  if (problems.length > 0) console.log(`\nPage errors:\n${problems.join("\n")}`);
  return report.length === 0 && problems.length === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
