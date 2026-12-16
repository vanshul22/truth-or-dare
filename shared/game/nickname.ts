import { NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH } from "./constants";
import { NICKNAME_FAILURE, type NicknameFailure } from "./enums";

export type NicknameResult = { ok: true; nickname: string } | { ok: false; reason: NicknameFailure };

/**
 * Control, format (zero-width, bidi override, ZWJ), surrogate, private-use,
 * unassigned and line/paragraph separator characters. Rejecting format
 * characters also rejects the joiner used in some emoji sequences; that is an
 * accepted trade-off for blocking invisible and direction-spoofing characters.
 */
const FORBIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;
const HAS_VISIBLE_SYMBOL = /[\p{L}\p{N}\p{Extended_Pictographic}]/u;

const codePointLength = (value: string) => Array.from(value).length;

/** Unicode NFC, all whitespace runs (including no-break spaces) become a single space, trimmed. */
export function normalizeNickname(raw: string): string {
  return raw.normalize("NFC").replace(/[\s\p{Zs}]+/gu, " ").trim();
}

/** Comparison key: two nicknames with the same key count as duplicates ("Riya" = "riya" = "ＲＩＹＡ"). */
export function foldNickname(nickname: string): string {
  return nickname.normalize("NFKC").toLowerCase();
}

const LEET: Readonly<Record<string, string>> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s" };

/** Folded, de-obfuscated form used only for blocklist matching ("n4me" -> "name", "a_b" -> "ab"). */
function blocklistKey(nickname: string): string {
  return Array.from(foldNickname(nickname))
    .map((character) => LEET[character] ?? character)
    .join("")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function isBlockedNickname(nickname: string, blocklist: readonly string[]): boolean {
  const key = blocklistKey(nickname);
  return blocklist.some((term) => {
    const needle = blocklistKey(term);
    return needle.length >= 3 && key.includes(needle);
  });
}

export function validateNickname(raw: string, blocklist: readonly string[] = []): NicknameResult {
  const nickname = normalizeNickname(raw);
  if (FORBIDDEN.test(nickname)) return { ok: false, reason: NICKNAME_FAILURE.INVALID_CHARACTERS };
  const length = codePointLength(nickname);
  if (length < NICKNAME_MIN_LENGTH) return { ok: false, reason: NICKNAME_FAILURE.TOO_SHORT };
  if (length > NICKNAME_MAX_LENGTH) return { ok: false, reason: NICKNAME_FAILURE.TOO_LONG };
  if (!HAS_VISIBLE_SYMBOL.test(nickname)) return { ok: false, reason: NICKNAME_FAILURE.NO_LETTERS };
  if (isBlockedNickname(nickname, blocklist)) return { ok: false, reason: NICKNAME_FAILURE.BLOCKED };
  return { ok: true, nickname };
}

/** Returns `desired` if free, otherwise "Riya 2", "Riya 3", ... (always within the length limit). */
export function makeUniqueNickname(desired: string, taken: Iterable<string>): string {
  const takenKeys = new Set(Array.from(taken, foldNickname));
  if (!takenKeys.has(foldNickname(desired))) return desired;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const base = Array.from(desired).slice(0, NICKNAME_MAX_LENGTH - suffix.length).join("").trimEnd();
    const candidate = `${base}${suffix}`;
    if (!takenKeys.has(foldNickname(candidate))) return candidate;
  }
}
