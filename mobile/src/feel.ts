import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { Vibration } from "react-native";
import type { Note } from "../../src/features/party/tunes";
import { renderTune } from "../../src/features/party/wav";
import { prefsStore } from "./prefs";

const players = new Map<string, AudioPlayer>();

/** Plays one of the game's tunes, if sound is on. The file is made once per tune and volume, on first use. */
export async function playTune(name: string, notes: readonly Note[]): Promise<void> {
  const { sound, volume } = prefsStore.getState();
  if (!sound || volume <= 0) return;
  try {
    const key = `${name}-${volume}`;
    let player = players.get(key);
    if (!player) {
      const file = new File(Paths.cache, `${key}.wav`);
      file.create({ overwrite: true });
      await file.write(renderTune(notes, volume));
      player = createAudioPlayer(file.uri);
      players.set(key, player);
    }
    await player.seekTo(0);
    player.play();
  } catch {
    // Sound is a nicety: a phone that cannot play it carries on with the game.
  }
}

/** Buzzes, if vibration is on. Android reads a pattern as wait, buzz, wait…, so it starts with no wait. */
export function buzz(pattern: readonly number[]): void {
  if (prefsStore.getState().haptics) Vibration.vibrate([0, ...pattern]);
}
