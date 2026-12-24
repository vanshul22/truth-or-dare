import { describe, expect, it } from "vitest";
import { COMMAND_TYPE, MAX_FRAME_BYTES, parseCommand, parseCommandFrame, type CommandType } from "./commands";
import { CLOSE_CODES, ERROR_CODE, ERROR_CODES } from "./errors";
import { PROMPT_TYPE, SPINNER } from "../game/enums";

const cmdId = "cmd-12345678";

const samples: Record<CommandType, Record<string, unknown>> = {
  [COMMAND_TYPE.ROOM_UPDATE_SETTINGS]: { patch: { spinner: SPINNER.PEN } },
  [COMMAND_TYPE.SEAT_ADD]: { nickname: "Riya" },
  [COMMAND_TYPE.BOT_ADD]: {},
  [COMMAND_TYPE.SEAT_REMOVE]: { playerId: "p2" },
  [COMMAND_TYPE.PLAYER_KICK]: { playerId: "p2" },
  [COMMAND_TYPE.HOST_TRANSFER]: { playerId: "p2" },
  [COMMAND_TYPE.JOIN_APPROVE]: { requestId: "r1" },
  [COMMAND_TYPE.JOIN_DECLINE]: { requestId: "r1", block: false },
  [COMMAND_TYPE.QUESTION_ADD]: { kind: PROMPT_TYPE.DARE, text: "Do your best dance move." },
  [COMMAND_TYPE.QUESTION_REMOVE]: { questionId: "c-1" },
  [COMMAND_TYPE.TURN_ASK]: { turnId: 1, text: "What made you laugh today?" },
  [COMMAND_TYPE.PLAYER_SET_AVATAR]: { playerId: "p2", avatar: 3 },
  [COMMAND_TYPE.PLAYER_REMOVE_PHOTO]: { playerId: "p2" },
  [COMMAND_TYPE.ROOM_LEAVE]: {},
  [COMMAND_TYPE.GAME_START]: {},
  [COMMAND_TYPE.GAME_PAUSE]: {},
  [COMMAND_TYPE.GAME_RESUME]: {},
  [COMMAND_TYPE.GAME_END]: {},
  [COMMAND_TYPE.GAME_PLAY_AGAIN]: {},
  [COMMAND_TYPE.TURN_SPIN]: { turnId: 1 },
  [COMMAND_TYPE.TURN_RESPIN]: { turnId: 1 },
  [COMMAND_TYPE.TURN_CHOOSE]: { turnId: 1, promptType: PROMPT_TYPE.TRUTH },
  [COMMAND_TYPE.TURN_SKIP]: { turnId: 1 },
  [COMMAND_TYPE.TURN_PASS]: { turnId: 1 },
  [COMMAND_TYPE.TURN_DONE]: { turnId: 1 },
  [COMMAND_TYPE.TURN_ANSWER]: { turnId: 1, choices: [0] },
  [COMMAND_TYPE.TURN_MARK_ABSENT]: { turnId: 1 },
};

describe("commands", () => {
  it.each(Object.entries(samples))("accepts a valid %s", (type, body) => {
    const result = parseCommand({ type, cmdId, ...body });
    expect(result.ok).toBe(true);
  });

  it("rejects unknown command types and non-objects", () => {
    for (const value of [{ type: "game.cheat", cmdId }, null, 5, COMMAND_TYPE.GAME_START, [], {}]) {
      const result = parseCommand(value);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe(ERROR_CODE.INVALID_PAYLOAD);
    }
  });

  it("rejects extra keys (strict objects)", () => {
    expect(parseCommand({ type: COMMAND_TYPE.GAME_START, cmdId, admin: true }).ok).toBe(false);
  });

  it("requires a well-formed cmdId", () => {
    for (const bad of [undefined, "", "short", "has spaces here!", "x".repeat(65)]) {
      expect(parseCommand({ type: COMMAND_TYPE.GAME_START, cmdId: bad }).ok).toBe(false);
    }
  });

  it("requires a positive integer turnId on turn commands", () => {
    for (const bad of [undefined, 0, -1, 1.5, "1", null]) {
      expect(parseCommand({ type: COMMAND_TYPE.TURN_SKIP, cmdId, turnId: bad }).ok).toBe(false);
    }
  });

  it("validates the choice and the settings patch", () => {
    expect(parseCommand({ type: COMMAND_TYPE.TURN_CHOOSE, cmdId, turnId: 1, promptType: "maybe" }).ok).toBe(false);
    expect(parseCommand({ type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, cmdId, patch: { maxPlayers: 99 } }).ok).toBe(false);
    expect(parseCommand({ type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, cmdId, patch: { notASetting: 1 } }).ok).toBe(false);
    expect(parseCommand({ type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, cmdId, patch: {} }).ok).toBe(true);
  });

  it("caps nickname payloads before the engine sees them", () => {
    expect(parseCommand({ type: COMMAND_TYPE.SEAT_ADD, cmdId, nickname: "x".repeat(101) }).ok).toBe(false);
  });

  it("explains which field is wrong", () => {
    const result = parseCommand({ type: COMMAND_TYPE.TURN_SKIP, cmdId, turnId: "one" });
    expect(!result.ok && result.error.message).toContain("turnId");
  });
});

describe("parseCommandFrame", () => {
  it("parses a valid frame", () => {
    const result = parseCommandFrame(JSON.stringify({ type: COMMAND_TYPE.GAME_START, cmdId }));
    expect(result).toEqual({ ok: true, command: { type: COMMAND_TYPE.GAME_START, cmdId } });
  });

  it("rejects oversized frames before parsing, measuring bytes not characters", () => {
    expect(parseCommandFrame("x".repeat(MAX_FRAME_BYTES + 1)).ok).toBe(false);
    const multibyte = JSON.stringify({ type: COMMAND_TYPE.SEAT_ADD, cmdId, nickname: "é".repeat(90) }) + " ".repeat(MAX_FRAME_BYTES);
    expect(parseCommandFrame(multibyte).ok).toBe(false);
  });

  it("rejects invalid JSON", () => {
    const result = parseCommandFrame("{not json");
    expect(!result.ok && result.error.message).toMatch(/JSON/);
  });
});

describe("error and close codes", () => {
  it("has unique error codes and the documented close codes", () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    expect(CLOSE_CODES).toMatchObject({ LEAVE: 4000, KICKED: 4001, ROOM_CLOSED: 4002, AUTH: 4003, REPLACED: 4004, ABUSE: 4008, OUTDATED: 4009 });
  });
});
