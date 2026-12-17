/** Text comparison helpers for the near-duplicate check. Pure and deterministic. */

/** Letters and digits only, lower-case, single spaces: "Who's your crush?!" and "whos your crush" compare equal. */
export function normalizeForComparison(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The set of three-character windows of the normalised text (shorter texts give one window). */
export function trigrams(text: string): Set<string> {
  const normalized = normalizeForComparison(text);
  const windows = new Set<string>();
  if (normalized.length <= 3) {
    if (normalized.length > 0) windows.add(normalized);
    return windows;
  }
  for (let i = 0; i <= normalized.length - 3; i++) windows.add(normalized.slice(i, i + 3));
  return windows;
}

/** |A ∩ B| / |A ∪ B|, 1 for identical sets and 0 for disjoint ones (two empty sets count as identical). */
export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const item of small) if (large.has(item)) shared++;
  return shared / (a.size + b.size - shared);
}
