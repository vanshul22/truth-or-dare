import { useState } from "react";
import { Alert, Vibration, View } from "react-native";
import { describeCommandError } from "../../../src/features/room/copy";
import { isHostPlayer } from "../../../src/features/room/viewModel";
import { readJson, writeJson } from "../../../src/features/entry/storage";
import type { ClientState, CommandInput } from "../../../src/realtime/roomClient";
import type { RoomController } from "../../../src/features/room/RoomController";
import { PROMPT_LANGUAGE, ROOM_STATUS, type PromptLanguage } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { Oath } from "../game/Oath";
import { Results } from "../game/Results";
import { Spinner } from "../game/Spinner";
import { TurnPanel } from "../game/TurnPanel";
import { storage } from "../platform/storage";
import { Body, Button, BUTTON, styles } from "../ui/kit";

const LANGUAGE_KEY = "tod:app:language";

type Props = { room: RoomSnapshot; client: ClientState; controller: RoomController };

export function GameScreen({ room, client, controller }: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const [language, setLanguage] = useState<PromptLanguage>(() => (readJson(storage, LANGUAGE_KEY) === PROMPT_LANGUAGE.HINGLISH ? PROMPT_LANGUAGE.HINGLISH : PROMPT_LANGUAGE.ENGLISH));
  const me = client.playerId;
  const host = isHostPlayer(room, me);
  const send = (command: CommandInput) => controller.send(command);
  async function run(command: CommandInput) {
    const result = await send(command);
    setProblem(result.ok ? null : describeCommandError(result.code, result.details));
  }

  function chooseLanguage(next: PromptLanguage) {
    setLanguage(next);
    writeJson(storage, LANGUAGE_KEY, next);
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
          <Button label="EN" selected={language === PROMPT_LANGUAGE.ENGLISH} onPress={() => chooseLanguage(PROMPT_LANGUAGE.ENGLISH)} />
          <Button label="Hinglish" selected={language === PROMPT_LANGUAGE.HINGLISH} onPress={() => chooseLanguage(PROMPT_LANGUAGE.HINGLISH)} />
        </View>
      </View>
      <Spinner room={room} clockOffsetMs={client.clockOffsetMs} onPicked={(id) => { if (id === me) Vibration.vibrate(400); }} />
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
