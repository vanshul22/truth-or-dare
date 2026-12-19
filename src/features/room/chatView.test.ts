import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../../../shared/game/chat";
import { ROOM_MODE, ROOM_STATUS } from "../../../shared/game/enums";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { chatAvailable, previewMessage, unreadCount, unreadLabel } from "./chatView";

const roomWith = (mode: string, status: string, chatOn: boolean) => ({ mode, status, settings: { chat: chatOn } }) as unknown as RoomSnapshot;

describe("chatAvailable", () => {
  it("is on in a remote room while the game is going and the host allows it", () => {
    expect(chatAvailable(roomWith(ROOM_MODE.REMOTE, ROOM_STATUS.PLAYING, true))).toBe(true);
    expect(chatAvailable(roomWith(ROOM_MODE.REMOTE, ROOM_STATUS.LOBBY, true))).toBe(true);
  });
  it("is off in a shared-screen room, when the host turned it off, and once the game is over", () => {
    expect(chatAvailable(roomWith(ROOM_MODE.LOCAL, ROOM_STATUS.PLAYING, true))).toBe(false);
    expect(chatAvailable(roomWith(ROOM_MODE.REMOTE, ROOM_STATUS.PLAYING, false))).toBe(false);
    expect(chatAvailable(roomWith(ROOM_MODE.REMOTE, ROOM_STATUS.ENDED, true))).toBe(false);
  });
});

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

describe("previewMessage", () => {
  it("shows the newest message from someone else that has not been seen", () => {
    expect(previewMessage([message("1", "a"), message("2", "b")], "1", "a", new Set())?.id).toBe("2");
  });
  it("shows nothing for my own message, a seen one, or someone I muted", () => {
    expect(previewMessage([message("1", "a")], null, "a", new Set())).toBeNull();
    expect(previewMessage([message("1", "b")], "1", "a", new Set())).toBeNull();
    expect(previewMessage([message("1", "b")], null, "a", new Set(["b"]))).toBeNull();
    expect(previewMessage([], null, "a", new Set())).toBeNull();
  });
});
