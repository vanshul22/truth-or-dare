import { z } from "zod";
import { OPTIONS_MAX } from "../game/answers";
import { AVATAR_COUNT } from "../game/constants";
import { QUESTION_INPUT_MAX_CHARS } from "../game/custom-questions";
import { PROMPT_TYPE } from "../game/enums";
import { settingsPatchSchema } from "../game/settings";
import { COMMAND_TYPE as T } from "./command-types";
import { ERROR_CODE, type ProtocolError } from "./errors";

/** Hard cap on one client frame, checked before parsing (PROJECT.md §10). */
export const MAX_FRAME_BYTES = 4096;

/** Client-generated, unique per intent; re-sent unchanged on retry so the server applies it once. */
const cmdId = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, "cmdId must be 8-64 URL-safe characters");
/** Which turn the client believes it is acting on; stale turns are rejected. */
const turnId = z.number().int().min(1).max(1_000_000);
const playerId = z.string().min(1).max(64);

const simple = <K extends string>(type: K) => z.strictObject({ type: z.literal(type), cmdId });
const turnCommand = <K extends string>(type: K) => z.strictObject({ type: z.literal(type), cmdId, turnId });

/** Commands a connected, authenticated player can send once in the room (the `hello` handshake is separate). */
export const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal(T.ROOM_UPDATE_SETTINGS), cmdId, patch: settingsPatchSchema }),
  z.strictObject({ type: z.literal(T.SEAT_ADD), cmdId, nickname: z.string().max(100) }),
  z.strictObject({ type: z.literal(T.SEAT_REMOVE), cmdId, playerId }),
  z.strictObject({ type: z.literal(T.PLAYER_KICK), cmdId, playerId }),
  z.strictObject({ type: z.literal(T.HOST_TRANSFER), cmdId, playerId }),
  z.strictObject({ type: z.literal(T.JOIN_APPROVE), cmdId, requestId: playerId }),
  /** `block` also keeps that browser out of this room for good. */
  z.strictObject({ type: z.literal(T.JOIN_DECLINE), cmdId, requestId: playerId, block: z.boolean() }),
  z.strictObject({ type: z.literal(T.QUESTION_ADD), cmdId, kind: z.enum(PROMPT_TYPE), text: z.string().max(QUESTION_INPUT_MAX_CHARS) }),
  z.strictObject({ type: z.literal(T.QUESTION_REMOVE), cmdId, questionId: z.string().min(1).max(64) }),
  z.strictObject({ type: z.literal(T.PLAYER_SET_AVATAR), cmdId, playerId, avatar: z.number().int().min(0).max(AVATAR_COUNT - 1) }),
  z.strictObject({ type: z.literal(T.PLAYER_REMOVE_PHOTO), cmdId, playerId }),
  simple(T.BOT_ADD),
  simple(T.ROOM_LEAVE),
  simple(T.GAME_START),
  simple(T.GAME_PAUSE),
  simple(T.GAME_RESUME),
  simple(T.GAME_END),
  simple(T.GAME_PLAY_AGAIN),
  turnCommand(T.TURN_SPIN),
  turnCommand(T.TURN_RESPIN),
  z.strictObject({ type: z.literal(T.TURN_CHOOSE), cmdId, turnId, promptType: z.enum(PROMPT_TYPE) }),
  turnCommand(T.TURN_SKIP),
  turnCommand(T.TURN_PASS),
  turnCommand(T.TURN_DONE),
  z.strictObject({
    type: z.literal(T.TURN_ANSWER),
    cmdId,
    turnId,
    choices: z.array(z.number().int().min(0).max(OPTIONS_MAX - 1)).max(OPTIONS_MAX).optional(),
    text: z.string().max(1000).optional(),
  }),
  turnCommand(T.TURN_MARK_ABSENT),
  /** Someone else's own question for the picked player; it replaces the card, once per turn. */
  z.strictObject({ type: z.literal(T.TURN_ASK), cmdId, turnId, text: z.string().max(QUESTION_INPUT_MAX_CHARS) }),
]);

export type Command = z.infer<typeof commandSchema>;
export { COMMAND_TYPE, TURN_COMMAND_TYPES, type CommandType } from "./command-types";

/** The command with a given `type`, e.g. `CommandOf<typeof COMMAND_TYPE.TURN_SKIP>`. */
export type CommandOf<K extends Command["type"]> = Extract<Command, { type: K }>;

export type ParseCommandResult = { ok: true; command: Command } | { ok: false; error: ProtocolError };

const invalid = (message: string): ParseCommandResult => ({
  ok: false,
  error: { code: ERROR_CODE.INVALID_PAYLOAD, message },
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
