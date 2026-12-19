import type { ChatMessage } from "../../../shared/game/chat";
import { ROOM_MODE } from "../../../shared/game/enums";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";

/** Chat and reactions exist only in rooms where everyone has their own device, and only while the host leaves them on. */
export function chatAvailable(room: RoomSnapshot): boolean {
  return room.mode !== ROOM_MODE.LOCAL && room.settings.chat;
}

/** How many messages from other people, not muted, came after the last one this person saw. */
export function unreadCount(chat: readonly ChatMessage[], seenId: string | null, me: string | null, muted: ReadonlySet<string>): number {
  const seenIndex = seenId === null ? -1 : chat.findIndex((message) => message.id === seenId);
  return chat.slice(seenIndex + 1).filter((message) => message.from !== me && !muted.has(message.from)).length;
}

/** What the unread badge says: a number up to 9, then "9+". */
export const unreadLabel = (count: number): string => (count > 9 ? "9+" : String(count));
