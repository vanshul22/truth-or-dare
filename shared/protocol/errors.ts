import type { ValueOf } from "../game/enums";

/** Error codes sent to clients. Messages are for logs and developers; the UI maps codes to friendly copy. */
export const ERROR_CODE = {
  ALREADY_ASKED: "ALREADY_ASKED",
  CARD_ON_HOLD: "CARD_ON_HOLD",
  ROOM_NOT_FOUND: "ROOM_NOT_FOUND",
  ROOM_FULL: "ROOM_FULL",
  ROOM_EXPIRED: "ROOM_EXPIRED",
  LATE_JOIN_DISABLED: "LATE_JOIN_DISABLED",
  AGE_ATTESTATION_REQUIRED: "AGE_ATTESTATION_REQUIRED",
  ALREADY_IN_ROOM: "ALREADY_IN_ROOM",
  NICKNAME_INVALID: "NICKNAME_INVALID",
  NOT_HOST: "NOT_HOST",
  NOT_ALLOWED: "NOT_ALLOWED",
  INVALID_PHASE: "INVALID_PHASE",
  STALE_TURN: "STALE_TURN",
  SKIP_LIMIT: "SKIP_LIMIT",
  PASS_LIMIT: "PASS_LIMIT",
  RESPIN_LIMIT: "RESPIN_LIMIT",
  RATE_LIMITED: "RATE_LIMITED",
  INVALID_PAYLOAD: "INVALID_PAYLOAD",
  PROTOCOL_OUTDATED: "PROTOCOL_OUTDATED",
  SERVICE_DEGRADED: "SERVICE_DEGRADED",
  INTERNAL: "INTERNAL",
  PLAYER_NOT_FOUND: "PLAYER_NOT_FOUND",
  NOT_ENOUGH_PLAYERS: "NOT_ENOUGH_PLAYERS",
  NO_ELIGIBLE_PLAYER: "NO_ELIGIBLE_PLAYER",
  NO_PROMPTS: "NO_PROMPTS",
  /** A chat message was refused; `details.reason` says why (see `CHAT_REFUSAL`). */
  CHAT_REFUSED: "CHAT_REFUSED",
  /** The host's own question was refused; `details.reason` is a `QUESTION_REFUSAL`. */
  QUESTION_REFUSED: "QUESTION_REFUSED",
  /** "Our own questions" is chosen but the list has no truth or no dare that the room needs; `details.reason` says which. */
  CUSTOM_QUESTIONS_MISSING: "CUSTOM_QUESTIONS_MISSING",
  /** A typed or picked answer was refused: wrong shape for the question, a link or a blocked word. */
  ANSWER_REFUSED: "ANSWER_REFUSED",
  /** The host of an open room did not let this person in (said no, blocked them, or did not answer in time). */
  JOIN_DECLINED: "JOIN_DECLINED",
} as const;

export type ErrorCode = ValueOf<typeof ERROR_CODE>;
export const ERROR_CODES = Object.values(ERROR_CODE);

/** Keys used in a protocol error's `details`. */
export const ERROR_DETAIL = {
  PLAYER_ID: "playerId",
  /** Why something was refused: a nickname failure, or a `CHAT_REFUSAL` for chat. */
  REASON: "reason",
  FIELDS: "fields",
  PROBLEMS: "problems",
  CURRENT_TURN_ID: "currentTurnId",
  PHASE: "phase",
} as const;

export type ProtocolError = {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
};

/** WebSocket close codes (4000-4999 are reserved for applications). */
export const CLOSE_CODES = {
  LEAVE: 4000,
  KICKED: 4001,
  ROOM_CLOSED: 4002,
  AUTH: 4003,
  REPLACED: 4004,
  /** The join request was refused (the reason was sent as an `error` message just before). */
  JOIN_REFUSED: 4005,
  HELLO_TIMEOUT: 4006,
  ABUSE: 4008,
  OUTDATED: 4009,
  /** The host ended the game; the room is closed for everyone. */
  GAME_ENDED: 4010,
  /** An open room's host declined the request to join (or did not answer). */
  DECLINED: 4011,
} as const;

export type CloseCode = ValueOf<typeof CLOSE_CODES>;
