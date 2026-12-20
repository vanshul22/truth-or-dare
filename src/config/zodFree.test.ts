import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The browser must not download the validation library: it costs about 30 KB on every page that reaches it
 * (ADR-017). This follows every runtime import from the pages and reports any path that ends in it.
 */
const LIBRARY = "zod";
const ALIASES = [
  ["@/", "src"],
  ["@shared/", "shared"],
] as const;
/** `import …`/`export … from` that survive compilation; `import type` does not. */
const RUNTIME_IMPORT = /^\s*(?:import|export)(?!\s+type\b)\s+(?:[^'";]*?\sfrom\s+)?["']([^"']+)["']/gm;
const SOURCE = /\.tsx?$/;

function resolveImport(from: string, spec: string): string | null {
  const alias = ALIASES.find(([prefix]) => spec.startsWith(prefix));
  const base = alias ? join(alias[1], spec.slice(alias[0].length)) : spec.startsWith(".") ? join(dirname(from), spec) : null;
  if (base === null) return null;
  const found = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((ending) => base + ending).find((path) => existsSync(path) && statSync(path).isFile());
  return found ? normalize(found) : null;
}

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)]));

/** Every chain of files from a page to the library. */
function pathsToLibrary(): string[] {
  const cameFrom = new Map<string, string | null>(filesUnder("app").filter((file) => SOURCE.test(file)).map((file) => [normalize(file), null]));
  const queue = [...cameFrom.keys()];
  const found: string[] = [];
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    for (const [, spec = ""] of readFileSync(file, "utf8").matchAll(RUNTIME_IMPORT)) {
      if (spec.split("/")[0] === LIBRARY) {
        const chain = [file];
        for (let parent = cameFrom.get(file); parent; parent = cameFrom.get(parent)) chain.unshift(parent);
        found.push(chain.join(" -> ").replaceAll("\\", "/"));
        continue;
      }
      const target = resolveImport(file, spec);
      if (target !== null && SOURCE.test(target) && !cameFrom.has(target)) {
        cameFrom.set(target, file);
        queue.push(target);
      }
    }
  }
  return found;
}

describe("browser bundle", () => {
  it("never reaches the validation library", () => {
    expect(pathsToLibrary()).toEqual([]);
  });
});
