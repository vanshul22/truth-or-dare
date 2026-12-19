import type { ChatMessage } from "../../../shared/game/chat";
import { ROOM_MODE, ROOM_STATUS } from "../../../shared/game/enums";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";

/** Chat and reactions exist only in rooms where everyone has their own device, only while the host leaves them on, and stop when the game is over. */
export function chatAvailable(room: RoomSnapshot): boolean {
  return room.mode !== ROOM_MODE.LOCAL && room.settings.chat && room.status !== ROOM_STATUS.ENDED;
}

/** How many messages from other people, not muted, came after the last one this person saw. */
export function unreadCount(chat: readonly ChatMessage[], seenId: string | null, me: string | null, muted: ReadonlySet<string>): number {
  const seenIndex = seenId === null ? -1 : chat.findIndex((message) => message.id === seenId);
  return chat.slice(seenIndex + 1).filter((message) => message.from !== me && !muted.has(message.from)).length;
}

/** What the unread badge says: a number up to 9, then "9+". */
export const unreadLabel = (count: number): string => (count > 9 ? "9+" : String(count));

/** One-tap replies shown above the message box. */
export const QUICK_REPLIES = ["Haha 😂", "Nice one!", "Your turn!", "So brave 🔥"] as const;

/** The newest message from someone else (not muted) that this person has not seen: what the pop-up preview shows. */
export function previewMessage(chat: readonly ChatMessage[], seenId: string | null, me: string | null, muted: ReadonlySet<string>): ChatMessage | null {
  const last = chat[chat.length - 1];
  if (last === undefined || last.id === seenId || last.from === me || muted.has(last.from)) return null;
  return last;
}
