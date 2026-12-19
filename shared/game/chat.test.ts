import { describe, expect, it } from "vitest";
import { CHAT_MAX_CHARS, CHAT_REFUSAL, cleanChatText } from "./chat";

describe("cleanChatText", () => {
  it("trims and collapses whitespace, including line breaks", () => {
    expect(cleanChatText("  hello \n\n  there\t friend ")).toEqual({ ok: true, text: "hello there friend" });
  });

  it("keeps emoji, including joined sequences", () => {
    expect(cleanChatText("lol 😂 👨‍👩‍👧")).toEqual({ ok: true, text: "lol 😂 👨‍👩‍👧" });
  });

  it("refuses empty and whitespace-only messages", () => {
    expect(cleanChatText("")).toEqual({ ok: false, reason: CHAT_REFUSAL.EMPTY });
    expect(cleanChatText("   \n ")).toEqual({ ok: false, reason: CHAT_REFUSAL.EMPTY });
  });

  it("counts characters, not bytes", () => {
    expect(cleanChatText("😂".repeat(CHAT_MAX_CHARS)).ok).toBe(true);
    expect(cleanChatText("😂".repeat(CHAT_MAX_CHARS + 1))).toEqual({ ok: false, reason: CHAT_REFUSAL.TOO_LONG });
  });

  it("refuses control, zero-width and direction-override characters", () => {
    expect(cleanChatText("hi\u0007there")).toEqual({ ok: false, reason: CHAT_REFUSAL.INVISIBLE });
    expect(cleanChatText("hi\u200Bthere")).toEqual({ ok: false, reason: CHAT_REFUSAL.INVISIBLE });
    expect(cleanChatText("hi\u202Etxet")).toEqual({ ok: false, reason: CHAT_REFUSAL.INVISIBLE });
  });

  it.each(["see https://example.com", "go to www.example.org", "t.me/somegroup", "visit scam.xyz now", "bit.ly/abc"])("refuses a link: %s", (text) => {
    expect(cleanChatText(text)).toEqual({ ok: false, reason: CHAT_REFUSAL.LINK });
  });

  it("does not mistake ordinary sentences for links", () => {
    expect(cleanChatText("I scored 3.5 points. Good game.").ok).toBe(true);
    expect(cleanChatText("nahi yaar...kal baat karte hain").ok).toBe(true);
  });
});
