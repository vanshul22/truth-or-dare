import { describe, expect, it } from "vitest";
import { CHAT_HISTORY_SIZE, CHAT_REFUSAL } from "@shared/game/chat";
import { ERROR_CODE } from "@shared/protocol/errors";
import { isBlockedPlayerText } from "@shared/content/chat-filter";
import { ChatHub } from "./chat";
import { CHAT_BURST } from "./limits";

describe("isBlockedPlayerText", () => {
  it.each(["you should kill yourself", "send me your OTP", "what is your password?", "pedophile", "share your aadhaar"])("blocks: %s", (text) => {
    expect(isBlockedPlayerText(text)).toBe(true);
  });

  it.each(["that was hilarious", "I forgot my hotpot", "your turn next", "the doctor said otherwise"])("lets through: %s", (text) => {
    expect(isBlockedPlayerText(text)).toBe(false);
  });
});

describe("ChatHub", () => {
  it("accepts a message and returns it cleaned", () => {
    const hub = new ChatHub();
    const result = hub.post("p1", "  hello   there ", 1000);
    expect(result).toMatchObject({ ok: true, message: { from: "p1", text: "hello there", at: 1000 } });
  });

  it("gives every message its own id", () => {
    const hub = new ChatHub();
    const ids = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const result = hub.post("p1", `message ${i}`, 1000 + i * 2000);
      if (result.ok) ids.add(result.message.id);
    }
    expect(ids.size).toBe(4);
  });

  it("refuses links and blocked words with a reason", () => {
    const hub = new ChatHub();
    expect(hub.post("p1", "look at http://x.com", 1000)).toMatchObject({ ok: false, code: ERROR_CODE.CHAT_REFUSED, reason: CHAT_REFUSAL.LINK });
    expect(hub.post("p1", "tell me your password", 1000)).toMatchObject({ ok: false, code: ERROR_CODE.CHAT_REFUSED, reason: CHAT_REFUSAL.BLOCKED });
    expect(hub.history()).toHaveLength(0);
  });

  it("slows a player who sends too fast, but not other players", () => {
    const hub = new ChatHub();
    for (let i = 0; i < CHAT_BURST; i++) expect(hub.post("p1", `m${i}`, 1000).ok).toBe(true);
    expect(hub.post("p1", "one more", 1000)).toMatchObject({ ok: false, code: ERROR_CODE.RATE_LIMITED });
    expect(hub.post("p2", "I can talk", 1000).ok).toBe(true);
    expect(hub.post("p1", "later", 3000).ok).toBe(true);
  });

  it("keeps only the most recent messages", () => {
    const hub = new ChatHub();
    for (let i = 0; i < CHAT_HISTORY_SIZE + 10; i++) hub.post("p1", `message ${i}`, i * 2000);
    const history = hub.history();
    expect(history).toHaveLength(CHAT_HISTORY_SIZE);
    expect(history[history.length - 1]?.text).toBe(`message ${CHAT_HISTORY_SIZE + 9}`);
  });

  it("limits reactions per player", () => {
    const hub = new ChatHub();
    let allowed = 0;
    for (let i = 0; i < 20; i++) if (hub.allowReaction("p1", 1000)) allowed += 1;
    expect(allowed).toBeGreaterThan(0);
    expect(allowed).toBeLessThan(20);
  });
});
