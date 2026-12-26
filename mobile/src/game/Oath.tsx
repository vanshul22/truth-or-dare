import { useEffect, useState } from "react";
import { Modal, Text, View } from "react-native";
import { pickOath } from "../../../src/features/room/oaths";
import { isGameStart } from "../../../src/features/room/viewModel";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { START_TUNE } from "../../../src/features/party/tunes";
import { playTune } from "../feel";
import { usePalette } from "../theme";
import { Body, Button, Card, Title } from "../ui/kit";

/** The swear a game opens with. Everyone in the room gets the same words. */
export function Oath({ room }: { room: RoomSnapshot }) {
  const palette = usePalette();
  const [open, setOpen] = useState(() => isGameStart(room));
  const [starting] = useState(open);
  useEffect(() => {
    if (starting) void playTune("start", START_TUNE);
  }, [starting]);
  if (!open) return null;
  const oath = pickOath(room.epoch);
  return (
    <Modal transparent animationType="fade" onRequestClose={() => {}}>
      <View style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: "rgba(0,0,0,0.7)" }}>
        <Card>
          <Text style={{ fontSize: 48, textAlign: "center" }}>🤚</Text>
          <Title>{oath.title}</Title>
          <Body>I swear {oath.promise}</Body>
          <Text style={{ color: palette.muted, fontSize: 16 }}>{oath.hinglish}</Text>
          <Button label="Kasam! I swear" onPress={() => setOpen(false)} />
        </Card>
      </View>
    </Modal>
  );
}
