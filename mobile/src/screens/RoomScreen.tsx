import { useCallback, useEffect, useState } from "react";
import { BackHandler, Share, Text, View } from "react-native";
import { roomHref } from "../../../src/features/entry/constants";
import { describeCommandError, describeEnd } from "../../../src/features/room/copy";
import { actionsFor, bySeat, canAddBot, deckLabel, findPlayer, isHostPlayer, PLAYER_ACTION, startBlocker } from "../../../src/features/room/viewModel";
import { CONNECTION } from "../../../src/realtime/constants";
import type { CommandInput } from "../../../src/realtime/roomClient";
import { PLAYER_KIND, ROOM_STATUS } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import { SITE_URL } from "../config";
import type { Visit } from "../entry";
import { Avatar } from "../social/Avatar";
import { ChatBar, type ChatMemory } from "../social/Chat";
import { JoinRequests } from "../social/JoinRequests";
import { PictureButton } from "../social/PictureSheet";
import { ReactionLayer } from "../social/Reactions";
import { usePalette } from "../theme";
import { Body, Button, BUTTON, Card, styles, Title } from "../ui/kit";
import { useRoom } from "../useRoom";
import { GameScreen } from "./GameScreen";

export function RoomScreen({ visit, onHome }: { visit: Visit; onHome: () => void }) {
  const { controller, state } = useRoom(visit);
  const palette = usePalette();
  const [problem, setProblem] = useState<string | null>(null);
  const { client } = state;
  const room = client.room;
  const [memory, setMemory] = useState<ChatMemory>({ seenId: null, muted: new Set() });
  const remember = useCallback((change: Partial<ChatMemory>) => setMemory((previous) => ({ ...previous, ...change })), []);

  // The phone's back button goes home and keeps the seat, like closing a browser tab.
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onHome();
      return true;
    });
    return () => back.remove();
  }, [onHome]);

  async function send(command: CommandInput) {
    const result = await controller.send(command);
    setProblem(result.ok ? null : describeCommandError(result.code, result.details));
  }

  if (client.connection === CONNECTION.ENDED && client.endReason) {
    const end = describeEnd(client.endReason, client.refusal);
    return (
      <>
        <Title>{end.title}</Title>
        <Body>{end.body}</Body>
        <Button label="Back to home" onPress={onHome} />
      </>
    );
  }
  if (!room && client.waiting) {
    return (
      <>
        <Title>Asking the host</Title>
        <Body>Waiting for the host to let you in…</Body>
        <Body muted>Keep the app open. They can see your nickname.</Body>
        <Button label="Cancel request" kind={BUTTON.SECONDARY} onPress={() => { void controller.leave(); onHome(); }} />
      </>
    );
  }
  if (!room) {
    return (
      <>
        <Title>Room {visit.code}</Title>
        <Body alert>{client.problem?.message ?? "Connecting to the room…"}</Body>
        <Button label="Back to home" kind={BUTTON.SECONDARY} onPress={onHome} />
      </>
    );
  }

  const me = client.playerId;
  const mine = findPlayer(room, me);
  const chat = <ChatBar room={room} me={me} messages={client.chat} arrived={client.arrived} memory={memory} onMemory={remember} onSend={(text) => controller.sendChat(text)} onReact={(emoji) => controller.sendReaction(emoji)} />;
  const requests = <JoinRequests room={room} send={(command) => controller.send(command)} />;
  const reactions = <ReactionLayer reactions={client.reactions} players={room.players} />;

  if (room.status !== ROOM_STATUS.LOBBY) {
    return (
      <View style={{ gap: 16 }}>
        {reactions}
        {requests}
        {client.connection === CONNECTION.ONLINE ? null : <Body alert>Reconnecting…</Body>}
        <GameScreen room={room} client={client} controller={controller} />
        {chat}
        <Button label="Leave room" kind={BUTTON.SECONDARY} onPress={() => void controller.leave()} />
      </View>
    );
  }

  const host = isHostPlayer(room, me);
  return (
    <View style={{ gap: 16 }}>
      {reactions}
      <Title>Room {room.code}</Title>
      <Body muted>{deckLabel(room)}</Body>
      {client.connection === CONNECTION.ONLINE ? null : <Body alert>Reconnecting…</Body>}
      {problem ? <Body alert>{problem}</Body> : null}
      <Button label="Invite friends" onPress={() => void Share.share({ message: `Join my Truth or Dare room ${room.code}: ${SITE_URL}${roomHref(room.code)}` })} />
      {requests}
      <Card>
        <Body>
          Players {room.players.length} of {room.settings.maxPlayers}
        </Body>
        {bySeat(room.players).map((player) => {
          const actions = actionsFor(room, me, player);
          return (
            <View key={player.id} style={[styles.row, { alignItems: "center" }]}>
              <Avatar room={room} player={player} size={40} />
              <Text style={{ flex: 1, color: player.online ? palette.text : palette.muted, fontSize: 16, fontWeight: "600" }}>
                {player.nickname}
                {player.id === me ? " (you)" : ""}
                {room.hostId === player.id ? " · host" : ""}
                {player.kind === PLAYER_KIND.BOT ? " · bot" : ""}
                {player.online ? "" : " · away"}
              </Text>
              {actions.includes(PLAYER_ACTION.MAKE_HOST) ? <Button label="Make host" kind={BUTTON.SECONDARY} onPress={() => void send({ type: COMMAND_TYPE.HOST_TRANSFER, playerId: player.id })} /> : null}
              {actions.includes(PLAYER_ACTION.KICK) ? <Button label="Remove" kind={BUTTON.SECONDARY} onPress={() => void send({ type: COMMAND_TYPE.PLAYER_KICK, playerId: player.id })} /> : null}
            </View>
          );
        })}
        {canAddBot(room, me) ? <Button label="Add a bot" kind={BUTTON.SECONDARY} onPress={() => void send({ type: COMMAND_TYPE.BOT_ADD })} /> : null}
      </Card>
      {mine ? <PictureButton room={room} player={mine} controller={controller} /> : null}
      {host && !room.isPublic ? (
        <Button label={room.settings.allowPhotos ? "✓ Player photos are on" : "Allow player photos"} selected={room.settings.allowPhotos} onPress={() => void send({ type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, patch: { allowPhotos: !room.settings.allowPhotos } })} />
      ) : null}
      {host ? <Button label={room.settings.chat ? "✓ Chat is on" : "Turn chat on"} selected={room.settings.chat} onPress={() => void send({ type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, patch: { chat: !room.settings.chat } })} /> : null}
      {chat}
      {host ? (
        <>
          {startBlocker(room) ? <Body muted>{startBlocker(room)}</Body> : null}
          <Button label="Start game" disabled={startBlocker(room) !== null} onPress={() => void send({ type: COMMAND_TYPE.GAME_START })} />
        </>
      ) : (
        <Body muted>Waiting for the host to start.</Body>
      )}
      <Button label="Leave room" kind={BUTTON.SECONDARY} onPress={() => void controller.leave()} />
    </View>
  );
}
