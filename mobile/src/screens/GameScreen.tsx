import { useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { describeCommandError } from "../../../src/features/room/copy";
import { isHostPlayer } from "../../../src/features/room/viewModel";
import { BUZZ, FANFARE } from "../../../src/features/party/tunes";
import type { ClientState, CommandInput } from "../../../src/realtime/roomClient";
import type { RoomController } from "../../../src/features/room/RoomController";
import { PROMPT_LANGUAGE, ROOM_STATUS } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { Oath } from "../game/Oath";
import { Results } from "../game/Results";
import { Spinner } from "../game/Spinner";
import { TurnPanel } from "../game/TurnPanel";
import { buzz, playTune } from "../feel";
import { usePrefs } from "../prefs";
import { Body, Button, BUTTON, styles } from "../ui/kit";

type Props = { room: RoomSnapshot; client: ClientState; controller: RoomController };

export function GameScreen({ room, client, controller }: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const { prefs, set } = usePrefs();
  const language = prefs.language;
  // Only the change into "ended" celebrates; coming back to the results stays quiet.
  const before = useRef(room.status);
  useEffect(() => {
    const previous = before.current;
    before.current = room.status;
    if (previous !== room.status && room.status === ROOM_STATUS.ENDED) {
      void playTune("end", FANFARE);
      buzz(BUZZ.GAME_OVER);
    }
  }, [room.status]);
  const me = client.playerId;
  const host = isHostPlayer(room, me);
  const send = (command: CommandInput) => controller.send(command);
  async function run(command: CommandInput) {
    const result = await send(command);
    setProblem(result.ok ? null : describeCommandError(result.code, result.details));
  }

  if (room.status === ROOM_STATUS.ENDED) {
    return (
      <>
        {problem ? <Body alert>{problem}</Body> : null}
        <Results room={room} me={me} onPlayAgain={() => void run({ type: COMMAND_TYPE.GAME_PLAY_AGAIN })} />
      </>
    );
  }

  return (
    <>
      <Oath key={room.epoch} room={room} />
      <View style={[styles.row, { alignItems: "center", justifyContent: "space-between" }]}>
        <Body muted>
          Turn {Math.min(room.progress.played + 1, room.progress.total)} of {room.progress.total}
        </Body>
        <View style={styles.row}>
          <Button label="EN" selected={language === PROMPT_LANGUAGE.ENGLISH} onPress={() => set({ language: PROMPT_LANGUAGE.ENGLISH })} />
          <Button label="Hinglish" selected={language === PROMPT_LANGUAGE.HINGLISH} onPress={() => set({ language: PROMPT_LANGUAGE.HINGLISH })} />
        </View>
      </View>
      <Spinner room={room} clockOffsetMs={client.clockOffsetMs} onPicked={(id) => { if (id === me) buzz(BUZZ.PICKED); }} />
      {problem ? <Body alert>{problem}</Body> : null}
      <TurnPanel room={room} me={me} language={language} clockOffsetMs={client.clockOffsetMs} typing={client.typing} onTyping={(on) => controller.sendTyping(on)} send={send} onProblem={setProblem} />
      {host ? (
        <View style={[styles.row, { justifyContent: "center" }]}>
          {room.status === ROOM_STATUS.PAUSED ? (
            <Button label="Resume" onPress={() => void run({ type: COMMAND_TYPE.GAME_RESUME })} />
          ) : (
            <Button label="Pause" kind={BUTTON.SECONDARY} onPress={() => void run({ type: COMMAND_TYPE.GAME_PAUSE })} />
          )}
          <Button
            label="End game"
            kind={BUTTON.SECONDARY}
            onPress={() => Alert.alert("End the game?", "This ends it for everyone.", [{ text: "Keep playing" }, { text: "End game", onPress: () => void run({ type: COMMAND_TYPE.GAME_END }) }])}
          />
        </View>
      ) : null}
    </>
  );
}
