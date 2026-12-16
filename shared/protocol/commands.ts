import { z } from "zod";
import { PROMPT_TYPES } from "../game/prompts";
import { settingsPatchSchema } from "../game/settings";
import type { ProtocolError } from "./errors";

/** Hard cap on one client frame, checked before parsing (PROJECT.md §10). */
export const MAX_FRAME_BYTES = 4096;

/** Client-generated, unique per intent; re-sent unchanged on retry so the server applies it once. */
const cmdId = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, "cmdId must be 8-64 URL-safe characters");
/** Which turn the client believes it is acting on; stale turns are rejected. */
const turnId = z.number().int().min(1).max(1_000_000);
const playerId = z.string().min(1).max(64);

const simple = <T extends string>(type: T) => z.strictObject({ type: z.literal(type), cmdId });
const turnCommand = <T extends string>(type: T) => z.strictObject({ type: z.literal(type), cmdId, turnId });

/** Commands a connected, authenticated player can send once in the room (the `hello` handshake is separate). */
export const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("room.updateSettings"), cmdId, patch: settingsPatchSchema }),
  z.strictObject({ type: z.literal("seat.add"), cmdId, nickname: z.string().max(100) }),
  z.strictObject({ type: z.literal("seat.remove"), cmdId, playerId }),
  z.strictObject({ type: z.literal("player.kick"), cmdId, playerId }),
  z.strictObject({ type: z.literal("host.transfer"), cmdId, playerId }),
  simple("room.leave"),
  simple("game.start"),
  simple("game.pause"),
  simple("game.resume"),
  simple("game.end"),
  simple("game.playAgain"),
  turnCommand("turn.spin"),
  turnCommand("turn.respin"),
  z.strictObject({ type: z.literal("turn.choose"), cmdId, turnId, promptType: z.enum(PROMPT_TYPES) }),
  turnCommand("turn.skip"),
  turnCommand("turn.pass"),
  turnCommand("turn.done"),
  turnCommand("turn.markAbsent"),
]);

export type Command = z.infer<typeof commandSchema>;
export type CommandType = Command["type"];

export type ParseCommandResult = { ok: true; command: Command } | { ok: false; error: ProtocolError };

const invalid = (message: string): ParseCommandResult => ({
  ok: false,
  error: { code: "INVALID_PAYLOAD", message },
});

/** Validates an already-parsed value. */
export function parseCommand(value: unknown): ParseCommandResult {
  const result = commandSchema.safeParse(value);
  if (result.success) return { ok: true, command: result.data };
  const issue = result.error.issues[0];
  return invalid(issue ? `${issue.path.join(".") || "command"}: ${issue.message}` : "Invalid command.");
}

/** Validates a raw WebSocket text frame: size cap, JSON syntax, then schema. */
export function parseCommandFrame(frame: string): ParseCommandResult {
  if (new TextEncoder().encode(frame).byteLength > MAX_FRAME_BYTES) return invalid("Frame is too large.");
  let value: unknown;
  try {
    value = JSON.parse(frame);
  } catch {
    return invalid("Frame is not valid JSON.");
  }
  return parseCommand(value);
}
