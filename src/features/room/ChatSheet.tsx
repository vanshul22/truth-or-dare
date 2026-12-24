"use client";

import { useEffect, useRef, useState, useEffectEvent } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { usePrefs } from "@/prefs/usePrefs";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { CHAT_MAX_CHARS, cleanChatText, CHAT_REFUSAL_MESSAGE, type ChatMessage } from "../../../shared/game/chat";
import { PLAYER_KIND } from "../../../shared/game/enums";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { Avatar } from "./Avatar";
import type { ChatProps } from "./ChatControls";
import { previewMessage, QUICK_REPLIES, unreadCount, unreadLabel } from "./chatView";

/** Where someone may be in the middle of typing. */
const TYPING = "input, textarea, select";

type Props = {
  room: RoomSnapshot;
  me: string | null;
  chat: ChatProps;
  /** Hide the words on the button on narrow screens (the top bar of the game). */
  compact?: boolean;
};

function Message({ message, room, mine }: { message: ChatMessage; room: RoomSnapshot; mine: boolean }) {
  const player = room.players.find((candidate) => candidate.id === message.from);
  return (
    <li className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
      {player ? <Avatar player={player} size={32} /> : <span aria-hidden="true" className="size-8 shrink-0 rounded-full border-[3px] border-border" />}
      <div className={`grid min-w-0 max-w-[80%] gap-0.5 rounded-card px-3 py-2 ${mine ? "bg-primary text-on-primary" : "border border-border bg-surface"}`}>
        <p className={`text-xs font-bold ${mine ? "opacity-90" : "text-muted"}`}>{mine ? "You" : (player?.nickname ?? "Someone who left")}</p>
        <p className="break-words">{message.text}</p>
      </div>
    </li>
  );
}

/**
 * Room chat in a sheet. Messages are never stored: they come live from the room and a late joiner gets the last
 * few. People can mute anyone for themselves (that stays on this device) and the host can switch chat off.
 */
export function ChatSheet({ room, me, chat: { messages: chat, arrived, onSend, seenId, onSeen, muted, onToggleMute }, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const { prefs } = usePrefs();
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const lastId = chat[chat.length - 1]?.id ?? null;
  const unread = open ? 0 : unreadCount(chat, seenId, me, muted);
  const preview = open ? null : previewMessage(chat, seenId, me, muted);
  const previewName = room.players.find((player) => player.id === preview?.from)?.nickname ?? "Someone";
  const visible = chat.filter((message) => !muted.has(message.from));
  const others = room.players.filter((player) => player.id !== me && player.kind !== PLAYER_KIND.LOCAL);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  // A message already handled when this screen appears (moving from the lobby to the game) does not open it again.
  const handled = useRef(arrived?.id ?? null);
  const popUp = useEffectEvent((message: ChatMessage) => {
    // Never over another box, and never while the person is typing: the preview and the badge still tell them.
    const busy = document.querySelector("dialog[open]") !== null || document.activeElement?.matches(TYPING) === true;
    // A bot talks often, so its messages only show as the preview and the badge.
    const fromBot = room.players.some((player) => player.id === message.from && player.kind === PLAYER_KIND.BOT);
    if (prefs.chatPopup && !busy && !fromBot && message.from !== me && !muted.has(message.from)) setOpen(true);
  });

  useEffect(() => {
    if (arrived === null || arrived.id === handled.current) return;
    handled.current = arrived.id;
    popUp(arrived);
  }, [arrived]);

  useEffect(() => {
    // Keep the newest message in view.
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, lastId]);

  async function sendQuick(text: string) {
    if (sending) return;
    setSending(true);
    setProblem(null);
    const result = await onSend(text);
    setSending(false);
    if (!result.ok) setProblem(result.message);
  }

  async function submit() {
    if (sending) return;
    const cleaned = cleanChatText(draft);
    if (!cleaned.ok) {
      setProblem(CHAT_REFUSAL_MESSAGE[cleaned.reason]);
      return;
    }
    setSending(true);
    setProblem(null);
    const result = await onSend(draft);
    setSending(false);
    if (result.ok) setDraft("");
    else setProblem(result.message);
  }

  return (
    <>
      <Button variant={BUTTON_VARIANT.SECONDARY} aria-haspopup="dialog" onClick={() => setOpen(true)} icon={<Icon icon={ICON.CHAT} />} className="relative">
        <span className={compact ? "sr-only min-[520px]:not-sr-only" : undefined}>Chat</span>
        {unread > 0 ? (
          <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-dare px-1 text-xs font-extrabold text-on-dare">
            <span aria-hidden="true">{unreadLabel(unread)}</span>
            <span className="sr-only">{unread} unread</span>
          </span>
        ) : null}
      </Button>
      {preview ? (
        // Restarted for every new message (the key), it fades itself out with CSS, so there is no timer to manage.
        // It sits over the spinner, never over the buttons of a turn.
        <button key={preview.id} type="button" role="status" onClick={() => setOpen(true)} className="chat-preview card fixed inset-x-3 top-[calc(7rem+env(safe-area-inset-top))] z-30 mx-auto flex min-h-11 max-w-sm items-center gap-2 px-3 py-2 text-left text-sm shadow-lg">
          <Icon icon={ICON.CHAT} size={18} className="shrink-0" />
          <span className="min-w-0 truncate">
            <strong>{previewName}:</strong> {preview.text}
          </span>
        </button>
      ) : null}
      <dialog
        ref={dialog}
        aria-labelledby="room-chat-title"
        onClose={() => {
          onSeen(lastId);
          setOpen(false);
        }}
        onClick={(event) => event.target === dialog.current && dialog.current?.close()}
        className="m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-visible bg-transparent p-0 text-text backdrop:bg-black/60 sm:m-auto sm:w-[min(32rem,calc(100vw-1.5rem))]"
      >
        {open ? (
          <div className="card flex h-[min(34rem,90dvh)] flex-col rounded-b-none pb-[env(safe-area-inset-bottom)] sm:rounded-b-card">
            <div className="flex items-center justify-between gap-3 p-4 pb-3">
              <h2 id="room-chat-title" className="font-display text-2xl font-bold">
                Chat
              </h2>
              <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => dialog.current?.close()}>
                Done
              </Button>
            </div>
            {/* The log role goes on a wrapper: on the list itself it would replace the list role and leave the items without a list. */}
            <div ref={list} role="log" aria-live="polite" aria-label="Chat messages" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
              <ul className="grid content-start gap-3">
                {visible.length === 0 ? <li className="text-muted">No messages yet. Say hi! Messages are never saved and disappear when the room closes.</li> : null}
                {visible.map((message) => (
                  <Message key={message.id} message={message} room={room} mine={message.from === me} />
                ))}
              </ul>
            </div>
            {others.length > 0 ? (
              <details className="border-t border-border px-4 py-1">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-muted">Mute people for yourself</summary>
                <ul className="grid gap-2 pb-2">
                  {others.map((player) => (
                    <li key={player.id} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold">{player.nickname}</span>
                      <Button variant={BUTTON_VARIANT.GHOST} aria-pressed={muted.has(player.id)} onClick={() => onToggleMute(player.id)}>
                        {muted.has(player.id) ? "Unmute" : "Mute"}
                      </Button>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <form
              className="grid grid-cols-[minmax(0,1fr)] gap-2 border-t border-border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <p role="alert" className="text-sm font-semibold text-dare empty:hidden">
                {problem}
              </p>
              <div className="flex flex-wrap gap-2" aria-label="Quick replies" role="group">
                {QUICK_REPLIES.map((reply) => (
                  <button key={reply} type="button" disabled={sending} onClick={() => void sendQuick(reply)} className="btn motion-lift inline-flex min-h-11 items-center border border-border bg-surface px-3 text-sm font-semibold">
                    {reply}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={CHAT_MAX_CHARS}
                  aria-label="Message"
                  placeholder="Type a message"
                  enterKeyHint="send"
                  autoComplete="off"
                  className="min-h-11 min-w-0 flex-1 rounded-control border-2 border-border bg-surface px-3 text-base text-text"
                />
                <Button type="submit" disabled={sending || draft.trim().length === 0} icon={<Icon icon={ICON.SEND} />}>
                  Send
                </Button>
              </div>
            </form>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
