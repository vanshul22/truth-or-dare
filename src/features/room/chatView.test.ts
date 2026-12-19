import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../../../shared/game/chat";
import { unreadCount, unreadLabel } from "./chatView";

const message = (id: string, from: string): ChatMessage => ({ id, from, text: "hi", at: 1 });
const chat = [message("a", "p1"), message("b", "p2"), message("c", "me"), message("d", "p2"), message("e", "p3")];

describe("unreadCount", () => {
  it("counts other people's messages after the last one seen", () => {
    expect(unreadCount(chat, "b", "me", new Set())).toBe(2); // d, e (c is mine)
    expect(unreadCount(chat, "e", "me", new Set())).toBe(0);
  });
  it("counts everything when nothing was seen, but never your own", () => {
    expect(unreadCount(chat, null, "me", new Set())).toBe(4);
  });
  it("ignores muted players", () => {
    expect(unreadCount(chat, null, "me", new Set(["p2"]))).toBe(2);
  });
  it("treats a seen id that is no longer in the list as nothing seen", () => {
    expect(unreadCount(chat, "gone", "me", new Set())).toBe(4);
  });
});

describe("unreadLabel", () => {
  it("caps at 9+", () => {
    expect(unreadLabel(3)).toBe("3");
    expect(unreadLabel(10)).toBe("9+");
  });
});
