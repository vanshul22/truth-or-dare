import { describe, expect, it } from "vitest";
import { ROOM_MODE, ROOM_STATUS } from "../../../shared/game/enums";
import type { RoomInfoResponse } from "../../../shared/protocol/rooms";
import { STORAGE_KEY } from "./constants";
import {
  cleanCodeInput,
  codeProblem,
  describeMode,
  extractRoomCode,
  joinProblem,
  JOIN_AGE_MESSAGE,
  roomAvailability,
  saveJoinIntent,
  takeJoinIntent, roomCodeFromLink } from "./join";
import { createMemoryStorage } from "./storage";

const info = (overrides: Partial<RoomInfoResponse> = {}): RoomInfoResponse => ({
  code: "K7M2QX",
  mode: ROOM_MODE.REMOTE,
  isAdult: false,
  isPublic: false,
  adultsOnly: false,
  needsApproval: false,
  status: ROOM_STATUS.LOBBY,
  playerCount: 3,
  maxPlayers: 8,
  joinable: true,
  ...overrides,
});

describe("room code input", () => {
  it("makes typed text comparable", () => {
    expect(cleanCodeInput(" k7m-2qx ")).toBe("K7M2QX");
    expect(cleanCodeInput("k7m 2qx extra")).toBe("K7M2QX");
  });

  it("drops characters a code can never contain", () => {
    expect(cleanCodeInput("0O1IL")).toBe("");
    expect(cleanCodeInput("a!b@c")).toBe("ABC");
  });

  it("finds the code in a pasted invite link", () => {
    expect(extractRoomCode("https://example.com/join?code=k7m2qx")).toBe("K7M2QX");
    expect(extractRoomCode("https://example.com/room?foo=1&code=K7M-2QX")).toBe("K7M2QX");
    expect(extractRoomCode("K7M2QX")).toBe("K7M2QX");
  });

  it("explains an incomplete code", () => {
    expect(codeProblem("K7M2QX")).toBeNull();
    expect(codeProblem("K7M2")).not.toBeNull();
    expect(codeProblem("")).not.toBeNull();
  });
});

describe("join details", () => {
  it("needs a valid nickname", () => {
    expect(joinProblem(info(), { nickname: "", ageAttested: false })).not.toBeNull();
    expect(joinProblem(info(), { nickname: "Aman", ageAttested: false })).toBeNull();
  });

  it("an 18+ room needs the joiner's own confirmation", () => {
    expect(joinProblem(info({ isAdult: true, adultsOnly: true }), { nickname: "Aman", ageAttested: false })).toBe(JOIN_AGE_MESSAGE);
    expect(joinProblem(info({ isAdult: true, adultsOnly: true }), { nickname: "Aman", ageAttested: true })).toBeNull();
  });

  it("an open room is for adults even when its questions are not 18+", () => {
    expect(joinProblem(info({ isPublic: true, adultsOnly: true }), { nickname: "Aman", ageAttested: false })).toBe(JOIN_AGE_MESSAGE);
  });

  it("an all-ages room does not ask for a confirmation", () => {
    expect(joinProblem(info({ isAdult: false }), { nickname: "Aman", ageAttested: false })).toBeNull();
  });
});

describe("room availability", () => {
  it("an open room can be joined", () => {
    expect(roomAvailability(info())).toEqual({ canJoin: true, reason: null });
  });
  it("explains why a room cannot be joined", () => {
    expect(roomAvailability(info({ status: ROOM_STATUS.EXPIRED })).canJoin).toBe(false);
    expect(roomAvailability(info({ playerCount: 8 })).reason).toMatch(/full/i);
    expect(roomAvailability(info({ joinable: false })).reason).toMatch(/late/i);
  });
  it("describes every mode in words", () => {
    for (const mode of Object.values(ROOM_MODE)) expect(describeMode(mode).length).toBeGreaterThan(5);
  });
});

describe("join intent", () => {
  it("is handed over once, for the right room", () => {
    const storage = createMemoryStorage();
    expect(saveJoinIntent(storage, { code: "K7M2QX", nickname: "Aman", ageAttested: true })).toBe(true);
    expect(takeJoinIntent(storage, "ABCDEF")).toBeNull();
    expect(takeJoinIntent(storage, "K7M2QX")).toEqual({ code: "K7M2QX", nickname: "Aman", ageAttested: true });
    expect(takeJoinIntent(storage, "K7M2QX")).toBeNull();
  });

  it("ignores damaged values and missing storage", () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY.JOIN_INTENT, '{"code":"K7M2QX","nickname":5}');
    expect(takeJoinIntent(storage, "K7M2QX")).toBeNull();
    expect(takeJoinIntent(null, "K7M2QX")).toBeNull();
    expect(saveJoinIntent(null, { code: "K7M2QX", nickname: "A", ageAttested: false })).toBe(false);
  });
});

describe("roomCodeFromLink", () => {
  it("reads the code from a website link and from an app link", () => {
    expect(roomCodeFromLink("https://truth-or-dare-nu-seven.vercel.app/room?code=K7M2QX")).toBe("K7M2QX");
    expect(roomCodeFromLink("truthordare://room?code=k7m2qx")).toBe("K7M2QX");
  });
  it("ignores links that name no room", () => {
    expect(roomCodeFromLink("exp://192.168.1.4:8081")).toBeNull();
    expect(roomCodeFromLink("truthordare://room?code=12")).toBeNull();
  });
});
