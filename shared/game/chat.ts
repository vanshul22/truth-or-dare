import type { ValueOf } from "./enums";

/*
 * Chat and reactions (owner request, 2026-12-19). Chat is the one thing in a room that is never stored: the
 * Worker keeps the last few messages in memory only, so a message costs no database writes and vanishes with
 * the room. These rules run on the server; the browser uses the same function to give quick feedback.
 */

export const CHAT_MAX_CHARS = 200;
/** How many recent messages a room remembers (in memory) for people who join or reconnect. */
export const CHAT_HISTORY_SIZE = 50;

/** The reactions people can float over the screen. Display data: these are the emoji themselves. */
export const REACTION_EMOJI = ["😂", "❤️", "🔥", "😮", "👏", "😈", "🙈", "💀"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export const CHAT_REFUSAL = {
  EMPTY: "empty",
  TOO_LONG: "tooLong",
  INVISIBLE: "invisible",
  LINK: "link",
  BLOCKED: "blocked",
} as const;
export type ChatRefusal = ValueOf<typeof CHAT_REFUSAL>;

export const CHAT_REFUSAL_MESSAGE: Readonly<Record<ChatRefusal, string>> = {
  [CHAT_REFUSAL.EMPTY]: "Type something first.",
  [CHAT_REFUSAL.TOO_LONG]: `Messages can be up to ${CHAT_MAX_CHARS} characters.`,
  [CHAT_REFUSAL.INVISIBLE]: "That message has characters we can't show.",
  [CHAT_REFUSAL.LINK]: "Links aren't allowed in chat.",
  [CHAT_REFUSAL.BLOCKED]: "That message isn't allowed here.",
};

/**
 * Control, bidi-override and zero-width characters, surrogates, private-use and unassigned code points and
 * line separators. The zero-width joiner is allowed because emoji sequences need it.
 */
const FORBIDDEN = /[\p{Cc}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]|(?!\u200D)\p{Cf}/u;
const LINK = /https?:\/\/|www\.|t\.me\/|wa\.me\/|bit\.ly|\b[\p{L}\p{N}-]{2,}\.(?:com|net|org|in|io|co|me|app|xyz|ly|gg|tv|link|ru|cn)\b/iu;

const codePointLength = (value: string) => Array.from(value).length;

export type CleanChat = { ok: true; text: string } | { ok: false; reason: ChatRefusal };

/** Unicode NFC, every run of whitespace (and line breaks) becomes one space, then the length and link rules. */
export function cleanChatText(raw: string): CleanChat {
  const text = raw.normalize("NFC").replace(/[\s\p{Zs}]+/gu, " ").trim();
  if (FORBIDDEN.test(text)) return { ok: false, reason: CHAT_REFUSAL.INVISIBLE };
  if (text.length === 0) return { ok: false, reason: CHAT_REFUSAL.EMPTY };
  if (codePointLength(text) > CHAT_MAX_CHARS) return { ok: false, reason: CHAT_REFUSAL.TOO_LONG };
  if (LINK.test(text)) return { ok: false, reason: CHAT_REFUSAL.LINK };
  return { ok: true, text };
}

/** One chat message as everyone sees it. The id is unique but carries no order: messages are shown in arrival order. */
export type ChatMessage = { id: string; from: string; text: string; at: number };
