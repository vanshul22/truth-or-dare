/**
 * Fails if any prompt text appears in the static web build (`out/`). The library, and above all the
 * 18+ prompts, must exist only in the Worker bundle: the browser only ever receives the one prompt
 * currently being played. Run after `pnpm build`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadDeckFiles } from "../shared/content/library";

const BUILD_DIR = "out";
const TEXT_FILE = /\.(html|js|css|json|txt|map|svg)$/;

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (TEXT_FILE.test(name)) yield path;
  }
}

function main(): number {
  const texts = loadDeckFiles().flatMap((file) => file.prompts.map((prompt) => ({ id: prompt.id, text: prompt.text })));
  const leaks: string[] = [];
  let scanned = 0;
  for (const path of walk(BUILD_DIR)) {
    const content = readFileSync(path, "utf8");
    scanned++;
    for (const { id, text } of texts) if (content.includes(text)) leaks.push(`${path}: ${id}`);
  }
  if (leaks.length > 0) {
    console.log(`Prompt text found in the web build:\n  ${leaks.join("\n  ")}`);
    return 1;
  }
  console.log(`Web build clean: ${texts.length} prompts checked against ${scanned} files.`);
  return 0;
}

process.exitCode = main();
