/** Error codes sent to clients. Messages are for logs and developers; the UI maps codes to friendly copy. */
export const ERROR_CODES = [
  "ROOM_NOT_FOUND",
  "ROOM_FULL",
  "ROOM_EXPIRED",
  "LATE_JOIN_DISABLED",
  "AGE_ATTESTATION_REQUIRED",
  "ALREADY_IN_ROOM",
  "NICKNAME_INVALID",
  "NOT_HOST",
  "NOT_ALLOWED",
  "INVALID_PHASE",
  "STALE_TURN",
  "SKIP_LIMIT",
  "RESPIN_LIMIT",
  "RATE_LIMITED",
  "INVALID_PAYLOAD",
  "PROTOCOL_OUTDATED",
  "SERVICE_DEGRADED",
  "INTERNAL",
  // Added by the engine (M1)
  "PLAYER_NOT_FOUND",
  "NOT_ENOUGH_PLAYERS",
  "NO_ELIGIBLE_PLAYER",
  "NO_PROMPTS",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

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
  ABUSE: 4008,
  OUTDATED: 4009,
} as const;

export type CloseCode = (typeof CLOSE_CODES)[keyof typeof CLOSE_CODES];
