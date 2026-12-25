import { useState } from "react";
import { Image, Text, View } from "react-native";
import { playerHue } from "../../../src/features/room/viewModel";
import { photoUrl } from "../../../src/features/room/photoApi";
import { avatarAt } from "../../../shared/game/avatars";
import type { PublicPlayer, RoomSnapshot } from "../../../shared/protocol/snapshot";
import { SERVER_URL } from "../config";

type Props = { room: RoomSnapshot; player: PublicPlayer; size?: number; chosen?: string };

/** A player's photo when the room allows photos and they added one, otherwise their preset avatar. */
export function Avatar({ room, player, size = 44, chosen }: Props) {
  const url = room.settings.allowPhotos && player.photoRev > 0 ? photoUrl(SERVER_URL, room.code, player.id, player.photoRev) : null;
  const [failed, setFailed] = useState<string | null>(null);
  const hue = playerHue(player.color);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: chosen ?? `hsl(${hue}, 75%, 50%)`, backgroundColor: `hsla(${hue}, 75%, 50%, 0.25)`, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {url !== null && failed !== url ? <Image alt="" source={{ uri: url }} onError={() => setFailed(url)} style={{ width: size, height: size }} /> : <Text style={{ fontSize: size * 0.5 }}>{avatarAt(player.avatar).glyph}</Text>}
    </View>
  );
}
