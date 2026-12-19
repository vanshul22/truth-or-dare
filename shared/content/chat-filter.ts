import blocklistData from "../../content/blocklist.json";
import { compile, findTerm, type Matchers } from "./lint";
import { normalizeForComparison } from "./similarity";

/** Blocklist categories that apply to what players type: self-harm, anything about minors, and scams that ask for private data. */
const PLAYER_TEXT_CATEGORIES = ["self-harm", "minors", "privacy"] as const;

let matchers: Matchers | null = null;

/** True when typed text contains a blocked term (whole words, or word starts for terms ending in `*`). */
export function isBlockedPlayerText(text: string): boolean {
  if (matchers === null) {
    const banned = blocklistData.banned as Record<string, readonly string[]>;
    matchers = compile(PLAYER_TEXT_CATEGORIES.flatMap((category) => banned[category] ?? []));
  }
  return findTerm(normalizeForComparison(text), matchers) !== undefined;
}
