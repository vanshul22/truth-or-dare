import { isBlockedPlayerText } from "@shared/content/chat-filter";
import { cleanChatText, type ChatMessage } from "@shared/game/chat";

/*
 * Optional words from Cloudflare Workers AI. The bot never depends on it: every caller already holds a written
 * line and uses it whenever this returns null (slow, failed, out of the day's free allowance, switched off or
 * something the chat rules would refuse). Only game words are sent: players' nicknames are replaced, and room
 * codes and ids are never included.
 */

export const BOT_MODEL = "@cf/google/gemma-4-26b-a4b-it";
/** The longest a person waits for a better line. */
export const AI_TIMEOUT_MS = 4_000;
/** A cap per room, so one room cannot use up the day's free allowance for everyone. */
export const AI_CALLS_PER_ROOM = 60;
/** After a failed call (usually the allowance is used up), stop asking for a while. */
export const AI_BACKOFF_MS = 10 * 60_000;
const MAX_REPLY_CHARS = 140;
const MAX_TOKENS = 60;
const HISTORY_LINES = 6;

export type AiMessage = { role: "system" | "user" | "assistant"; content: string };
/** The one method used from the `AI` binding, so tests can pass a stand-in. */
export type AiRun = (model: string, input: Record<string, unknown>) => Promise<unknown>;

export const ASK = { REPLY: "reply", ANSWER: "answer", REACT: "react" } as const;
export type AiAsk =
  | { kind: typeof ASK.REPLY }
  | { kind: typeof ASK.ANSWER; question: string }
  | { kind: typeof ASK.REACT; question: string; answer: string };

const PERSONA =
  "You are Bunty, a computer player (a bot) in a Truth or Dare party game with friends. " +
  "Write ONE short line, at most 18 words, like a friendly person texting: playful, teasing, warm. " +
  "Use simple English or Hinglish (Hindi in English letters), matching how the player writes. At most one emoji. " +
  "Never be cruel, sexual, political or religious. Never give links, phone numbers or ask for personal details. " +
  "Never claim to be a real human. Reply with the line only, no quotes.";

const TASK: Readonly<Record<AiAsk["kind"], string>> = {
  [ASK.REPLY]: "Reply to the last message in the game chat.",
  [ASK.ANSWER]: "It is your turn. Answer this truth question yourself with a funny, harmless made-up answer.",
  [ASK.REACT]: "A player just answered a truth question. Praise or tease them about what they said.",
};

/** What players are called in anything sent out. */
const SOMEONE = "friend";

const MIN_NAME_PART = 3;

/** Replaces each nickname, and each longer word of it, where it stands as a word of its own, whatever its case. */
function withoutNames(text: string, names: readonly string[]): string {
  // Longest first, so "Aman K" goes whole rather than leaving the "K" behind.
  const wanted = names.flatMap((name) => {
    const whole = name.normalize("NFKC");
    return [whole, ...whole.split(/\s+/).filter((part) => Array.from(part).length >= MIN_NAME_PART)];
  });
  return wanted.sort((a, b) => b.length - a.length).reduce((out, name) => {
    const literal = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "giu"), SOMEONE);
  }, text.normalize("NFKC"));
}

export function buildMessages(ask: AiAsk, history: readonly ChatMessage[], botIds: ReadonlySet<string>, names: readonly string[] = []): AiMessage[] {
  const safe = (text: string) => withoutNames(text, names);
  const system: AiMessage = { role: "system", content: `${PERSONA} ${TASK[ask.kind]}` };
  if (ask.kind === ASK.ANSWER) return [system, { role: "user", content: safe(ask.question) }];
  if (ask.kind === ASK.REACT) return [system, { role: "user", content: safe(`Question: ${ask.question}\nTheir answer: ${ask.answer}`) }];
  return [system, ...history.slice(-HISTORY_LINES).map((message): AiMessage => ({ role: botIds.has(message.from) ? "assistant" : "user", content: safe(message.text) }))];
}

/** The model's words, fit for the chat, or null. */
export function tidy(raw: unknown): string | null {
  const output = raw as { choices?: { message?: { content?: unknown } }[]; response?: unknown } | null;
  const content = output?.choices?.[0]?.message?.content ?? output?.response;
  if (typeof content !== "string") return null;
  const line = (content.trim().split("\n")[0] ?? "").replace(/^["'“”]+|["'“”]+$/g, "").trim();
  if (line.length === 0 || Array.from(line).length > MAX_REPLY_CHARS) return null;
  const cleaned = cleanChatText(line);
  return cleaned.ok && !isBlockedPlayerText(cleaned.text) ? cleaned.text : null;
}

/** The room's calls so far, kept in storage because a sleeping room forgets its memory. */
export type AiSpend = { used: number; save: (used: number) => void };

/** One room's use of the model: the cap, the back-off and the time limit. */
export class BotAi {
  private calls: number;
  private quietUntil = 0;

  constructor(
    private readonly run: AiRun | null,
    private readonly now: () => number = Date.now,
    private readonly timeoutMs: number = AI_TIMEOUT_MS,
    private readonly spend: AiSpend = { used: 0, save: () => {} },
  ) {
    this.calls = spend.used;
  }

  async line(messages: AiMessage[]): Promise<string | null> {
    if (this.run === null || this.calls >= AI_CALLS_PER_ROOM || this.now() < this.quietUntil) return null;
    this.calls += 1;
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      this.spend.save(this.calls);
      const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), this.timeoutMs)));
      const asked = this.run(BOT_MODEL, { messages, max_completion_tokens: MAX_TOKENS, temperature: 0.9, chat_template_kwargs: { enable_thinking: false } });
      return tidy(await Promise.race([asked, late]));
    } catch (error) {
      console.warn("bot: the AI service did not answer; using written lines", error);
      this.quietUntil = this.now() + AI_BACKOFF_MS;
      return null;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }
}
