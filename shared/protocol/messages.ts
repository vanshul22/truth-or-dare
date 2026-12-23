import { z } from "zod";
import { CHAT_MAX_CHARS, REACTION_EMOJI, type ChatMessage, type ReactionEmoji } from "../game/chat";
import type { ValueOf } from "../game/enums";
import { commandSchema, MAX_FRAME_BYTES, type Command } from "./commands";
import { ERROR_CODE, type ErrorCode, type ProtocolError } from "./errors";
import { CLIENT_MESSAGE, SERVER_MESSAGE } from "./frames";
import { DEVICE_ID_LENGTH } from "./ids";
import type { Notice } from "./notices";
import type { RoomSnapshot } from "./snapshot";

export { CLIENT_MESSAGE, SERVER_MESSAGE } from "./frames";

const urlSafe = (min: number, max: number) => z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${min},${max}}$`));

/** Random per browser (kept in localStorage), sent in `hello`, stored on the server only as a salted hash. */
export const deviceIdSchema = urlSafe(DEVICE_ID_LENGTH.MIN, DEVICE_ID_LENGTH.MAX);
export const guestTokenSchema = urlSafe(16, 128);

export const helloSchema = z
  .strictObject({
    type: z.literal(CLIENT_MESSAGE.HELLO),
    protocol: z.number().int().positive(),
    deviceId: deviceIdSchema,
    /** First visit: take a seat. */
    join: z.strictObject({ nickname: z.string().max(100), ageAttested: z.boolean() }).optional(),
    /** Coming back (reconnect, new tab, refresh): prove who you are with the token from the first visit. */
    resume: z.strictObject({ playerId: z.string().min(1).max(64), token: guestTokenSchema }).optional(),
  })
  .refine((hello) => (hello.join === undefined) !== (hello.resume === undefined), {
    message: "hello needs exactly one of join or resume",
  });

export const timePingSchema = z.strictObject({ type: z.literal(CLIENT_MESSAGE.TIME_PING), t: z.number().finite() });

/** `ref` lets the sender match the echo (or the refusal) to the message it just sent. The text is checked again on the server. */
export const chatSendSchema = z.strictObject({
  type: z.literal(CLIENT_MESSAGE.CHAT),
  ref: z.string().min(1).max(40),
  text: z.string().max(CHAT_MAX_CHARS * 4),
});
export const reactionSendSchema = z.strictObject({ type: z.literal(CLIENT_MESSAGE.REACTION), emoji: z.enum(REACTION_EMOJI) });
export const typingSendSchema = z.strictObject({ type: z.literal(CLIENT_MESSAGE.TYPING), on: z.boolean() });

export type Hello = z.infer<typeof helloSchema>;
export type TimePing = z.infer<typeof timePingSchema>;
export type ChatSend = z.infer<typeof chatSendSchema>;
export type ReactionSend = z.infer<typeof reactionSendSchema>;
export type TypingSend = z.infer<typeof typingSendSchema>;
export type ClientFrame = Hello | TimePing | ChatSend | ReactionSend | TypingSend | Command;

export type ParseFrameResult = { ok: true; frame: ClientFrame } | { ok: false; error: ProtocolError };

const invalid = (message: string): ParseFrameResult => ({ ok: false, error: { code: ERROR_CODE.INVALID_PAYLOAD, message } });

function firstIssue(error: z.ZodError, fallback: string): string {
  const issue = error.issues[0];
  return issue ? `${issue.path.join(".") || fallback}: ${issue.message}` : fallback;
}

/** Validates a raw WebSocket text frame: size cap, JSON syntax, then the schema for its `type`. */
export function parseClientFrame(raw: string): ParseFrameResult {
  if (new TextEncoder().encode(raw).byteLength > MAX_FRAME_BYTES) return invalid("Frame is too large.");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return invalid("Frame is not valid JSON.");
  }
  const type = typeof value === "object" && value !== null ? (value as { type?: unknown }).type : undefined;
  if (type === CLIENT_MESSAGE.HELLO) {
    const result = helloSchema.safeParse(value);
    return result.success ? { ok: true, frame: result.data } : invalid(firstIssue(result.error, "hello"));
  }
  if (type === CLIENT_MESSAGE.TIME_PING) {
    const result = timePingSchema.safeParse(value);
    return result.success ? { ok: true, frame: result.data } : invalid(firstIssue(result.error, "time.ping"));
  }
  if (type === CLIENT_MESSAGE.CHAT) {
    const result = chatSendSchema.safeParse(value);
    return result.success ? { ok: true, frame: result.data } : invalid(firstIssue(result.error, "chat.send"));
  }
  if (type === CLIENT_MESSAGE.REACTION) {
    const result = reactionSendSchema.safeParse(value);
    return result.success ? { ok: true, frame: result.data } : invalid(firstIssue(result.error, "reaction.send"));
  }
  if (type === CLIENT_MESSAGE.TYPING) {
    const result = typingSendSchema.safeParse(value);
    return result.success ? { ok: true, frame: result.data } : invalid(firstIssue(result.error, "typing.send"));
  }
  const result = commandSchema.safeParse(value);
  return result.success ? { ok: true, frame: result.data } : invalid(firstIssue(result.error, "command"));
}

export type WelcomeMessage = {
  type: typeof SERVER_MESSAGE.WELCOME;
  protocol: number;
  playerId: string;
  /** Only sent when the player has just joined: the secret that lets this browser come back. */
  token?: string;
  epoch: string;
  serverNow: number;
  /** An open room: the request is with the host. No snapshot comes until they let this person in. */
  pending?: boolean;
};
export type SnapshotMessage = {
  type: typeof SERVER_MESSAGE.SNAPSHOT;
  v: number;
  room: RoomSnapshot;
  /** What happened since the previous snapshot, for toasts and announcements. */
  notices: Notice[];
};
export type AckMessage = { type: typeof SERVER_MESSAGE.ACK; cmdId: string; v: number };
export type ErrorMessage = {
  type: typeof SERVER_MESSAGE.ERROR;
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  /** The command this answers, when there is one. */
  cmdId?: string;
};
export type TimePongMessage = { type: typeof SERVER_MESSAGE.TIME_PONG; t: number; serverNow: number };
export type RoomClosedMessage = { type: typeof SERVER_MESSAGE.ROOM_CLOSED };

export type ChatBroadcast = {
  type: typeof SERVER_MESSAGE.CHAT;
  message: ChatMessage;
  /** Only in the sender's own copy: the `ref` they sent. */
  ref?: string;
};
export type ChatHistoryMessage = { type: typeof SERVER_MESSAGE.CHAT_HISTORY; messages: ChatMessage[] };
export type ReactionBroadcast = { type: typeof SERVER_MESSAGE.REACTION; id: string; from: string; emoji: ReactionEmoji };
export type TypingBroadcast = { type: typeof SERVER_MESSAGE.TYPING; from: string; on: boolean };

export type ServerMessage =
  | TypingBroadcast
  | WelcomeMessage
  | SnapshotMessage
  | AckMessage
  | ErrorMessage
  | TimePongMessage
  | RoomClosedMessage
  | ChatBroadcast
  | ChatHistoryMessage
  | ReactionBroadcast;
export type ServerMessageType = ValueOf<typeof SERVER_MESSAGE>;
