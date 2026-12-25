import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { describeCommandError } from "../../../src/features/room/copy";
import type { PhotoData } from "../../../src/features/room/photoApi";
import { QUALITY_STEPS, squareCrop } from "../../../src/features/room/photoCompress";
import type { RoomController } from "../../../src/features/room/RoomController";
import { AVATARS } from "../../../shared/game/avatars";
import { PHOTO_MAX_BYTES, PHOTO_SIZE_PX } from "../../../shared/game/constants";
import { PHOTO_MIME } from "../../../shared/game/photo";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { PublicPlayer, RoomSnapshot } from "../../../shared/protocol/snapshot";
import { usePalette } from "../theme";
import { Body, Button, BUTTON, styles } from "../ui/kit";
import { Sheet } from "../ui/Sheet";

/** Shrinks the chosen picture on the phone, so a full-size photo never leaves it. */
async function makeThumbnail(uri: string, width: number, height: number): Promise<PhotoData> {
  const { sx, sy, side } = squareCrop(width, height);
  const image = await ImageManipulator.manipulate(uri).crop({ originX: sx, originY: sy, width: side, height: side }).resize({ width: PHOTO_SIZE_PX, height: PHOTO_SIZE_PX }).renderAsync();
  for (const compress of QUALITY_STEPS) {
    const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    if (!base64) break;
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    if (bytes.length <= PHOTO_MAX_BYTES) return { type: PHOTO_MIME.JPEG, bytes };
  }
  throw new Error("That picture is too detailed to shrink. Try another one.");
}

type Props = { room: RoomSnapshot; player: PublicPlayer; controller: RoomController };

/** Pick a preset avatar and, when the host allows photos, add or remove a photo. */
export function PictureButton({ room, player, controller }: Props) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function choose(avatar: number) {
    const result = await controller.send({ type: COMMAND_TYPE.PLAYER_SET_AVATAR, playerId: player.id, avatar });
    setMessage(result.ok ? null : describeCommandError(result.code));
  }

  async function addPhoto() {
    setMessage(null);
    const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (!asset) return;
    setBusy(true);
    try {
      const outcome = await controller.uploadPhoto(player.id, await makeThumbnail(asset.uri, asset.width, asset.height));
      setMessage(outcome.ok ? "Photo added." : outcome.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That photo could not be used.");
    }
    setBusy(false);
  }

  async function removePhoto() {
    const result = await controller.send({ type: COMMAND_TYPE.PLAYER_REMOVE_PHOTO, playerId: player.id });
    setMessage(result.ok ? "Photo removed." : describeCommandError(result.code));
  }

  return (
    <>
      <Button label="Change my picture" kind={BUTTON.SECONDARY} onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title="Your picture" onClose={() => setOpen(false)}>
          <View style={[styles.row, { justifyContent: "center" }]}>
            {AVATARS.map((avatar, index) => (
              <Pressable key={avatar.name} accessibilityRole="button" accessibilityLabel={avatar.name} accessibilityState={{ selected: player.avatar === index }} onPress={() => void choose(index)} style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: player.avatar === index ? palette.primary : palette.border }}>
                <Text style={{ fontSize: 24 }}>{avatar.glyph}</Text>
              </Pressable>
            ))}
          </View>
          {room.settings.allowPhotos ? (
            <>
              <Body muted>Choosing a photo shows it to everyone in this room. It is deleted when the room closes. Add one only if you are 18 or older, or a parent or guardian agrees.</Body>
              <Button label={busy ? "Preparing…" : player.photoRev > 0 ? "Change photo" : "Add a photo"} disabled={busy} onPress={() => void addPhoto()} />
              {player.photoRev > 0 ? <Button label="Remove photo" kind={BUTTON.SECONDARY} onPress={() => void removePhoto()} /> : null}
            </>
          ) : (
            <Body muted>The host has not turned on photos for this room.</Body>
          )}
          {message ? <Body alert>{message}</Body> : null}
        </Sheet>
      ) : null}
    </>
  );
}
