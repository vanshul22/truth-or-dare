import { describe, expect, it } from "vitest";
import { MAX_FRAME_BYTES, parseCommand, parseCommandFrame, type CommandType } from "./commands";
import { CLOSE_CODES, ERROR_CODES } from "./errors";

const cmdId = "cmd-12345678";

const samples: Record<CommandType, Record<string, unknown>> = {
  "room.updateSettings": { patch: { spinner: "pen" } },
  "seat.add": { nickname: "Riya" },
  "seat.remove": { playerId: "p2" },
  "player.kick": { playerId: "p2" },
  "host.transfer": { playerId: "p2" },
  "room.leave": {},
  "game.start": {},
  "game.pause": {},
  "game.resume": {},
  "game.end": {},
  "game.playAgain": {},
  "turn.spin": { turnId: 1 },
  "turn.respin": { turnId: 1 },
  "turn.choose": { turnId: 1, promptType: "truth" },
  "turn.skip": { turnId: 1 },
  "turn.pass": { turnId: 1 },
  "turn.done": { turnId: 1 },
  "turn.markAbsent": { turnId: 1 },
};

describe("commands", () => {
  it.each(Object.entries(samples))("accepts a valid %s", (type, body) => {
    const result = parseCommand({ type, cmdId, ...body });
    expect(result.ok).toBe(true);
  });

  it("rejects unknown command types and non-objects", () => {
    for (const value of [{ type: "game.cheat", cmdId }, null, 5, "game.start", [], {}]) {
      const result = parseCommand(value);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("INVALID_PAYLOAD");
    }
  });

  it("rejects extra keys (strict objects)", () => {
    expect(parseCommand({ type: "game.start", cmdId, admin: true }).ok).toBe(false);
  });

  it("requires a well-formed cmdId", () => {
    for (const bad of [undefined, "", "short", "has spaces here!", "x".repeat(65)]) {
      expect(parseCommand({ type: "game.start", cmdId: bad }).ok).toBe(false);
    }
  });

  it("requires a positive integer turnId on turn commands", () => {
    for (const bad of [undefined, 0, -1, 1.5, "1", null]) {
      expect(parseCommand({ type: "turn.skip", cmdId, turnId: bad }).ok).toBe(false);
    }
  });

  it("validates the choice and the settings patch", () => {
    expect(parseCommand({ type: "turn.choose", cmdId, turnId: 1, promptType: "maybe" }).ok).toBe(false);
    expect(parseCommand({ type: "room.updateSettings", cmdId, patch: { maxPlayers: 99 } }).ok).toBe(false);
    expect(parseCommand({ type: "room.updateSettings", cmdId, patch: { notASetting: 1 } }).ok).toBe(false);
    expect(parseCommand({ type: "room.updateSettings", cmdId, patch: {} }).ok).toBe(true);
  });

  it("caps nickname payloads before the engine sees them", () => {
    expect(parseCommand({ type: "seat.add", cmdId, nickname: "x".repeat(101) }).ok).toBe(false);
  });

  it("explains which field is wrong", () => {
    const result = parseCommand({ type: "turn.skip", cmdId, turnId: "one" });
    expect(!result.ok && result.error.message).toContain("turnId");
  });
});

describe("parseCommandFrame", () => {
  it("parses a valid frame", () => {
    const result = parseCommandFrame(JSON.stringify({ type: "game.start", cmdId }));
    expect(result).toEqual({ ok: true, command: { type: "game.start", cmdId } });
  });

  it("rejects oversized frames before parsing, measuring bytes not characters", () => {
    expect(parseCommandFrame("x".repeat(MAX_FRAME_BYTES + 1)).ok).toBe(false);
    const multibyte = JSON.stringify({ type: "seat.add", cmdId, nickname: "é".repeat(90) }) + " ".repeat(MAX_FRAME_BYTES);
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
