import { useState } from "react";
import { View } from "react-native";
import { describeCommandError } from "../../../src/features/room/copy";
import type { CommandInput, CommandResult } from "../../../src/realtime/roomClient";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { Body, Button, BUTTON, Card, styles } from "../ui/kit";

/** For the host of an open room: who is asking to join, oldest first. The server sends the list only to the host. */
export function JoinRequests({ room, send }: { room: RoomSnapshot; send: (command: CommandInput) => Promise<CommandResult> }) {
  const [error, setError] = useState<string | null>(null);
  const [first, ...rest] = room.joinRequests ?? [];
  if (!first) return null;

  async function answer(command: CommandInput) {
    const result = await send(command);
    setError(result.ok ? null : describeCommandError(result.code, result.details));
  }

  return (
    <Card>
      <Body>
        {first.nickname} wants to join.{rest.length > 0 ? ` ${rest.length} more waiting.` : ""}
      </Body>
      <View style={styles.row}>
        <Button label="Let in" onPress={() => void answer({ type: COMMAND_TYPE.JOIN_APPROVE, requestId: first.id })} />
        <Button label="Not now" kind={BUTTON.SECONDARY} onPress={() => void answer({ type: COMMAND_TYPE.JOIN_DECLINE, requestId: first.id, block: false })} />
        <Button label="Block" kind={BUTTON.SECONDARY} onPress={() => void answer({ type: COMMAND_TYPE.JOIN_DECLINE, requestId: first.id, block: true })} />
      </View>
      {error ? <Body alert>{error}</Body> : null}
    </Card>
  );
}
