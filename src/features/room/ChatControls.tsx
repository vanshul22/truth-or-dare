"use client";

import type { ChatSendResult } from "@/realtime/roomClient";
import type { ChatMessage, ReactionEmoji } from "../../../shared/game/chat";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { ChatSheet } from "./ChatSheet";
import { chatAvailable } from "./chatView";
import { PICKER_PLACEMENT, ReactionPicker } from "./Reactions";

export type ChatProps = {
  messages: readonly ChatMessage[];
  /** The newest message that came in while connected, which may open the chat by itself. */
  arrived: ChatMessage | null;
  onSend: (text: string) => Promise<ChatSendResult>;
  onReact: (emoji: ReactionEmoji) => void;
  /** The last message this person has seen, and who they muted. Kept above the lobby and game screens so switching between them forgets nothing. */
  seenId: string | null;
  onSeen: (id: string | null) => void;
  muted: ReadonlySet<string>;
  onToggleMute: (playerId: string) => void;
};

type Props = { room: RoomSnapshot; me: string | null; chat: ChatProps; placement: (typeof PICKER_PLACEMENT)[keyof typeof PICKER_PLACEMENT]; compact?: boolean };

/** The Chat and React buttons. Nothing is shown in a shared-screen room or when the host turned chat off. */
export function ChatControls({ room, me, chat, placement, compact = false }: Props) {
  if (!chatAvailable(room)) return null;
  return (
    <>
      <ChatSheet room={room} me={me} chat={chat} compact={compact} />
      <ReactionPicker onReact={chat.onReact} placement={placement} compact={compact} />
    </>
  );
}
