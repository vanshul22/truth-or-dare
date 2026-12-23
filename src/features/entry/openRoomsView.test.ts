import { describe, expect, it } from "vitest";
import { DECKS } from "../../../shared/game/decks";
import { QUESTION_SOURCE } from "../../../shared/game/enums";
import type { PublicRoomEntry } from "../../../shared/protocol/public-rooms";
import { describePlay, pickRandomRoom } from "./openRoomsView";

const room = (changes: Partial<PublicRoomEntry> = {}): PublicRoomEntry => ({
  code: "K7M2QX",
  host: "Aman",
  deck: "friends-normal",
  source: QUESTION_SOURCE.READY_MADE,
  turns: 20,
  players: 1,
  maxPlayers: 6,
  approval: true,
  createdAt: 1,
  ...changes,
});

describe("what a listed room plays", () => {
  it("names its deck and length", () => {
    expect(describePlay(room())).toBe(`${DECKS["friends-normal"].label} · 20 turns`);
  });

  it("says when the host wrote the questions", () => {
    expect(describePlay(room({ source: QUESTION_SOURCE.CUSTOM }))).toBe("Host's own questions · 20 turns");
  });
});

describe("surprise me", () => {
  const rooms = [room({ code: "AAAAAA" }), room({ code: "BBBBBB" })];

  it("picks across the whole list, never past its end", () => {
    expect(pickRandomRoom(rooms, () => 0)?.code).toBe("AAAAAA");
    expect(pickRandomRoom(rooms, () => 0.99)?.code).toBe("BBBBBB");
    expect(pickRandomRoom(rooms, () => 1)?.code).toBe("BBBBBB");
  });

  it("gives nothing when nothing is open", () => {
    expect(pickRandomRoom([])).toBeNull();
  });
});
