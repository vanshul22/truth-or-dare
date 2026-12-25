import { useEffect, useState } from "react";
import { BackHandler, Share, Text, View } from "react-native";
import { roomHref } from "../../../src/features/entry/constants";
import { describeCommandError, describeEnd } from "../../../src/features/room/copy";
import { actionsFor, bySeat, canAddBot, deckLabel, initialOf, isHostPlayer, PLAYER_ACTION, playerHue, startBlocker } from "../../../src/features/room/viewModel";
import { CONNECTION } from "../../../src/realtime/constants";
import type { CommandInput } from "../../../src/realtime/roomClient";
import { PLAYER_KIND, ROOM_STATUS } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import { SITE_URL } from "../config";
import type { Visit } from "../entry";
import { INK, usePalette } from "../theme";
import { Body, Button, BUTTON, Card, styles, Title } from "../ui/kit";
import { useRoom } from "../useRoom";
import { GameScreen } from "./GameScreen";

export function RoomScreen({ visit, onHome }: { visit: Visit; onHome: () => void }) {
  const { controller, state } = useRoom(visit);
  const palette = usePalette();
  const [problem, setProblem] = useState<string | null>(null);
  const { client } = state;
  const room = client.room;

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
  if (!room) {
    return (
      <>
        <Title>Room {visit.code}</Title>
        <Body alert>{client.problem?.message ?? "Connecting to the room…"}</Body>
        <Button label="Back to home" kind={BUTTON.SECONDARY} onPress={onHome} />
      </>
    );
  }

  if (room.status !== ROOM_STATUS.LOBBY) {
    return (
      <>
        {client.connection === CONNECTION.ONLINE ? null : <Body alert>Reconnecting…</Body>}
        <GameScreen room={room} client={client} controller={controller} />
        <Button label="Leave room" kind={BUTTON.SECONDARY} onPress={() => void controller.leave()} />
      </>
    );
  }

  const me = client.playerId;
  const host = isHostPlayer(room, me);
  return (
    <>
      <Title>Room {room.code}</Title>
      <Body muted>{deckLabel(room)}</Body>
      {client.connection === CONNECTION.ONLINE ? null : <Body alert>Reconnecting…</Body>}
      {problem ? <Body alert>{problem}</Body> : null}
      <Button label="Invite friends" onPress={() => void Share.share({ message: `Join my Truth or Dare room ${room.code}: ${SITE_URL}${roomHref(room.code)}` })} />
      <Card>
        <Body>
          Players {room.players.length} of {room.settings.maxPlayers}
        </Body>
        {bySeat(room.players).map((player) => {
          const actions = actionsFor(room, me, player);
          return (
            <View key={player.id} style={[styles.row, { alignItems: "center" }]}>
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: `hsl(${playerHue(player.color)}, 70%, 45%)` }}>
                <Text style={{ color: INK.LIGHT, fontWeight: "800", fontSize: 18 }}>{initialOf(player.nickname)}</Text>
              </View>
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
      {host ? (
        <>
          {startBlocker(room) ? <Body muted>{startBlocker(room)}</Body> : null}
          <Button label="Start game" disabled={startBlocker(room) !== null} onPress={() => void send({ type: COMMAND_TYPE.GAME_START })} />
        </>
      ) : (
        <Body muted>Waiting for the host to start.</Body>
      )}
      <Button label="Leave room" kind={BUTTON.SECONDARY} onPress={() => void controller.leave()} />
    </>
  );
}
