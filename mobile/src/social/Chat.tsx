import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { chatAvailable, previewMessage, QUICK_REPLIES, unreadCount, unreadLabel } from "../../../src/features/room/chatView";
import type { ChatSendResult } from "../../../src/realtime/roomClient";
import { CHAT_MAX_CHARS, CHAT_REFUSAL_MESSAGE, cleanChatText, REACTION_EMOJI, type ChatMessage, type ReactionEmoji } from "../../../shared/game/chat";
import { PLAYER_KIND } from "../../../shared/game/enums";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { usePrefs } from "../prefs";
import { usePalette } from "../theme";
import { Body, Button, BUTTON, Field, styles } from "../ui/kit";
import { anySheetOpen, Sheet } from "../ui/Sheet";

/** What outlives the move from the lobby to the game: how far this person has read, and who they muted. */
export type ChatMemory = { seenId: string | null; muted: ReadonlySet<string> };

type Props = {
  room: RoomSnapshot;
  me: string | null;
  messages: readonly ChatMessage[];
  arrived: ChatMessage | null;
  memory: ChatMemory;
  onMemory: (change: Partial<ChatMemory>) => void;
  onSend: (text: string) => Promise<ChatSendResult>;
  onReact: (emoji: ReactionEmoji) => void;
};

/** The Chat and React buttons, with the chat box behind the first. Nothing shows when the host turned chat off. */
export function ChatBar({ room, me, messages, arrived, memory, onMemory, onSend, onReact }: Props) {
  const palette = usePalette();
  const { prefs } = usePrefs();
  const [open, setOpen] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const list = useRef<ScrollViewInstance>(null);
  const lastId = messages[messages.length - 1]?.id ?? null;
  const visible = messages.filter((message) => !memory.muted.has(message.from));
  const unread = open ? 0 : unreadCount(messages, memory.seenId, me, memory.muted);
  const preview = open ? null : previewMessage(messages, memory.seenId, me, memory.muted);
  const nameOf = (id: string) => room.players.find((player) => player.id === id)?.nickname ?? "Someone who left";

  const popUp = useEffectEvent((message: ChatMessage) => {
    // Never over another box or while the person is typing, and not for a bot, which talks often.
    const busy = anySheetOpen() || Keyboard.isVisible();
    const fromBot = room.players.some((player) => player.id === message.from && player.kind === PLAYER_KIND.BOT);
    if (prefs.chatPopup && !busy && !fromBot && message.from !== me && !memory.muted.has(message.from)) setOpen(true);
  });

  // A message already handled when this screen appears (moving from the lobby to the game) does not open it again.
  const handled = useRef(arrived?.id ?? null);
  useEffect(() => {
    if (arrived === null || arrived.id === handled.current) return;
    handled.current = arrived.id;
    popUp(arrived);
  }, [arrived]);

  if (!chatAvailable(room)) return null;

  function close() {
    onMemory({ seenId: lastId });
    setOpen(false);
  }

  async function send(text: string, typed: boolean) {
    if (sending) return;
    const cleaned = cleanChatText(text);
    if (!cleaned.ok) return setProblem(CHAT_REFUSAL_MESSAGE[cleaned.reason]);
    setSending(true);
    setProblem(null);
    const result = await onSend(text);
    setSending(false);
    if (!result.ok) setProblem(result.message);
    else if (typed) setDraft("");
  }

  function toggleMute(id: string) {
    const muted = new Set(memory.muted);
    if (!muted.delete(id)) muted.add(id);
    onMemory({ muted });
  }

  return (
    <View style={{ gap: 8 }}>
      {preview ? (
        <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 12, borderWidth: 2, borderColor: palette.border, backgroundColor: palette.surface }}>
          <Text numberOfLines={1} style={{ color: palette.text }}>
            {nameOf(preview.from)}: {preview.text}
          </Text>
        </Pressable>
      ) : null}
      <View style={[styles.row, { justifyContent: "center" }]}>
        <Button label={unread > 0 ? `Chat (${unreadLabel(unread)})` : "Chat"} kind={BUTTON.SECONDARY} onPress={() => setOpen(true)} />
        <Button label="React" kind={BUTTON.SECONDARY} onPress={() => setEmoji(!emoji)} />
      </View>
      {emoji ? (
        <View style={[styles.row, { justifyContent: "center" }]}>
          {REACTION_EMOJI.map((entry) => (
            <Pressable key={entry} accessibilityRole="button" accessibilityLabel={`Send ${entry}`} onPress={() => onReact(entry)} style={({ pressed }) => ({ width: 48, height: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
              <Text style={{ fontSize: 28 }}>{entry}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {open ? (
        <Sheet title="Chat" onClose={close}>
          <ScrollView ref={list} style={{ height: 260 }} contentContainerStyle={{ gap: 8 }} nestedScrollEnabled onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
            {visible.length === 0 ? <Body muted>No messages yet. Say hi! Messages are never saved and disappear when the room closes.</Body> : null}
            {visible.map((message) => {
              const mine = message.from === me;
              return (
                <View key={message.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: mine ? palette.primary : palette.surface }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: mine ? palette.onPrimary : palette.muted }}>{mine ? "You" : nameOf(message.from)}</Text>
                  <Text style={{ fontSize: 16, color: mine ? palette.onPrimary : palette.text }}>{message.text}</Text>
                </View>
              );
            })}
          </ScrollView>
          {problem ? <Body alert>{problem}</Body> : null}
          <View style={styles.row}>
            {QUICK_REPLIES.map((reply) => (
              <Button key={reply} label={reply} kind={BUTTON.SECONDARY} disabled={sending} onPress={() => void send(reply, false)} />
            ))}
          </View>
          <Field label="Message" value={draft} onChangeText={(value) => { setProblem(null); setDraft(value); }} maxLength={CHAT_MAX_CHARS} returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => void send(draft, true)} />
          <Button label="Send" disabled={sending || draft.trim() === ""} onPress={() => void send(draft, true)} />
          {room.players
            .filter((player) => player.id !== me && player.kind !== PLAYER_KIND.LOCAL)
            .map((player) => (
              <Button key={player.id} label={`${memory.muted.has(player.id) ? "Unmute" : "Mute"} ${player.nickname}`} kind={BUTTON.SECONDARY} onPress={() => toggleMute(player.id)} />
            ))}
        </Sheet>
      ) : null}
    </View>
  );
}
