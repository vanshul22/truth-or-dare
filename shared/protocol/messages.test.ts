import { describe, expect, it } from "vitest";
import { ROOM_MODE } from "../game/enums";
import { COMMAND_TYPE, MAX_FRAME_BYTES } from "./commands";
import { ERROR_CODE } from "./errors";
import { CLIENT_MESSAGE, parseClientFrame } from "./messages";
import { createRoomRequestSchema } from "./rooms";

const deviceId = "device-abcdef123456";
const token = "token_abcdefghijklmnop";
const frame = (value: unknown) => parseClientFrame(JSON.stringify(value));

describe("hello", () => {
  it("accepts a join and a resume", () => {
    expect(frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId, join: { nickname: "Riya", ageAttested: false } }).ok).toBe(true);
    expect(frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId, resume: { playerId: "p1", token } }).ok).toBe(true);
  });

  it("needs exactly one of join and resume", () => {
    expect(frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId }).ok).toBe(false);
    expect(
      frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId, join: { nickname: "Riya", ageAttested: true }, resume: { playerId: "p1", token } }).ok,
    ).toBe(false);
  });

  it("rejects weak device ids, odd tokens and extra keys", () => {
    const join = { nickname: "Riya", ageAttested: true };
    expect(frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId: "short", join }).ok).toBe(false);
    expect(frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId: "has spaces in it!!", join }).ok).toBe(false);
    expect(frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId, resume: { playerId: "p1", token: "no" } }).ok).toBe(false);
    expect(frame({ type: CLIENT_MESSAGE.HELLO, protocol: 1, deviceId, join, admin: true }).ok).toBe(false);
  });
});

describe("parseClientFrame", () => {
  it("routes time pings and commands", () => {
    expect(frame({ type: CLIENT_MESSAGE.TIME_PING, t: 123 })).toMatchObject({ ok: true, frame: { type: CLIENT_MESSAGE.TIME_PING } });
    expect(frame({ type: COMMAND_TYPE.GAME_START, cmdId: "cmd-12345678" })).toMatchObject({ ok: true, frame: { type: COMMAND_TYPE.GAME_START } });
  });

  it("rejects bad pings, unknown types, oversize frames and broken JSON with INVALID_PAYLOAD", () => {
    const results = [
      frame({ type: CLIENT_MESSAGE.TIME_PING, t: "now" }),
      frame({ type: "game.cheat" }),
      parseClientFrame("x".repeat(MAX_FRAME_BYTES + 1)),
      parseClientFrame("{nope"),
      parseClientFrame("null"),
    ];
    for (const result of results) expect(result).toMatchObject({ ok: false, error: { code: ERROR_CODE.INVALID_PAYLOAD } });
  });
});

describe("createRoomRequestSchema", () => {
  const valid = { mode: ROOM_MODE.REMOTE, isAdult: false, nickname: "Riya", deviceId, ageAttested: false };

  it("accepts a minimal request and optional settings", () => {
    expect(createRoomRequestSchema.safeParse(valid).success).toBe(true);
    expect(createRoomRequestSchema.safeParse({ ...valid, settings: { maxPlayers: 4 } }).success).toBe(true);
  });

  it("rejects unknown modes, bad settings and extra keys", () => {
    expect(createRoomRequestSchema.safeParse({ ...valid, mode: "solo" }).success).toBe(false);
    expect(createRoomRequestSchema.safeParse({ ...valid, settings: { maxPlayers: 99 } }).success).toBe(false);
    expect(createRoomRequestSchema.safeParse({ ...valid, role: "admin" }).success).toBe(false);
  });
});
