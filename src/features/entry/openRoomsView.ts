import { DECKS } from "../../../shared/game/decks";
import { QUESTION_SOURCE } from "../../../shared/game/enums";
import type { PublicRoomEntry } from "../../../shared/protocol/public-rooms";

/** What a listed room plays, in words: its deck, or the host's own questions when they typed them. */
export function describePlay(room: Pick<PublicRoomEntry, "deck" | "source" | "turns">): string {
  const what = room.source === QUESTION_SOURCE.CUSTOM ? "Host's own questions" : DECKS[room.deck].label;
  return `${what} · ${room.turns} turns`;
}

/** One random room from the list, or null when the list is empty. */
export function pickRandomRoom(rooms: readonly PublicRoomEntry[], random: () => number = Math.random): PublicRoomEntry | null {
  if (rooms.length === 0) return null;
  return rooms[Math.min(rooms.length - 1, Math.floor(random() * rooms.length))] ?? null;
}
