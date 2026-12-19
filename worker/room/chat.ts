import { CHAT_HISTORY_SIZE, CHAT_REFUSAL, CHAT_REFUSAL_MESSAGE, cleanChatText, type ChatMessage, type ChatRefusal } from "@shared/game/chat";
import { compile, findTerm } from "@shared/content/lint";
import { normalizeForComparison } from "@shared/content/similarity";
import { loadBlocklist } from "@shared/content/library";
import { ERROR_CODE, type ErrorCode } from "@shared/protocol/errors";
import { CHAT_BURST, CHAT_PER_SECOND, REACTION_BURST, REACTION_PER_SECOND } from "./limits";
import { TokenBucket } from "./rateLimit";

/** Blocklist categories that apply to chat: self-harm, anything about minors, and scams that ask for private data. */
const CHAT_CATEGORIES = ["self-harm", "minors", "privacy"] as const;

let matchers: ReturnType<typeof compile> | null = null;

/** True when the text contains a term from the chat blocklist (whole words, or word starts for terms ending in `*`). */
export function isBlockedChat(text: string): boolean {
  if (matchers === null) {
    const banned = loadBlocklist().banned as Record<string, readonly string[]>;
    matchers = compile(CHAT_CATEGORIES.flatMap((category) => banned[category] ?? []));
  }
  return findTerm(normalizeForComparison(text), matchers) !== undefined;
}

export type PostResult =
  | { ok: true; message: ChatMessage }
  | { ok: false; code: ErrorCode; message: string; reason: ChatRefusal | null };

/**
 * One room's chat, in memory only. Nothing here is saved: a message costs no database write and is gone when
 * the room goes. Late joiners and reconnecting players get the recent messages from `history()`.
 */
export class ChatHub {
  private log: ChatMessage[] = [];
  private counter = 0;
  private readonly chatBuckets = new Map<string, TokenBucket>();
  private readonly reactionBuckets = new Map<string, TokenBucket>();

  post(playerId: string, raw: string, now: number): PostResult {
    const cleaned = cleanChatText(raw);
    if (!cleaned.ok) return { ok: false, code: ERROR_CODE.CHAT_REFUSED, message: CHAT_REFUSAL_MESSAGE[cleaned.reason], reason: cleaned.reason };
    if (isBlockedChat(cleaned.text)) {
      return { ok: false, code: ERROR_CODE.CHAT_REFUSED, message: CHAT_REFUSAL_MESSAGE[CHAT_REFUSAL.BLOCKED], reason: CHAT_REFUSAL.BLOCKED };
    }
    if (!this.bucket(this.chatBuckets, playerId, CHAT_BURST, CHAT_PER_SECOND, now).take(now)) {
      return { ok: false, code: ERROR_CODE.RATE_LIMITED, message: "You are chatting too fast.", reason: null };
    }
    this.counter += 1;
    const message: ChatMessage = { id: `${now.toString(36)}-${this.counter}`, from: playerId, text: cleaned.text, at: now };
    this.log.push(message);
    if (this.log.length > CHAT_HISTORY_SIZE) this.log.splice(0, this.log.length - CHAT_HISTORY_SIZE);
    return { ok: true, message };
  }

  /** Whether this player may send a reaction now; a refused reaction is simply dropped. */
  allowReaction(playerId: string, now: number): boolean {
    return this.bucket(this.reactionBuckets, playerId, REACTION_BURST, REACTION_PER_SECOND, now).take(now);
  }

  nextId(now: number): string {
    this.counter += 1;
    return `${now.toString(36)}-${this.counter}`;
  }

  history(): ChatMessage[] {
    return [...this.log];
  }

  private bucket(map: Map<string, TokenBucket>, playerId: string, burst: number, perSecond: number, now: number): TokenBucket {
    let bucket = map.get(playerId);
    if (bucket === undefined) {
      bucket = new TokenBucket(burst, perSecond, now);
      map.set(playerId, bucket);
    }
    return bucket;
  }
}
