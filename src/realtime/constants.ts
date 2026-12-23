/** Names and timings for the live connection to a room. */

export const CONNECTION = {
  /** Not started yet. */
  IDLE: "idle",
  /** The first connection is being opened. */
  CONNECTING: "connecting",
  ONLINE: "online",
  /** The link dropped; trying again with backoff. */
  RECONNECTING: "reconnecting",
  /** Over for good (see `EndReason`); a person has to act. */
  ENDED: "ended",
} as const;
export type Connection = (typeof CONNECTION)[keyof typeof CONNECTION];

/** Why a connection ended for good. Each one has its own screen. */
export const END_REASON = {
  /** This player left on purpose. */
  LEFT: "left",
  KICKED: "kicked",
  /** Open room: the host did not let this person in, or did not answer in time. */
  DECLINED: "declined",
  ROOM_CLOSED: "roomClosed",
  /** The host ended the game, which closes the room for everyone. */
  GAME_ENDED: "gameEnded",
  /** The server no longer knows this seat (removed, or the room was reset). */
  SEAT_GONE: "seatGone",
  /** Another tab or device took over this seat. */
  REPLACED: "replaced",
  /** The page is older than the server. */
  OUTDATED: "outdated",
  /** The join was refused; `refusal` has the error code. */
  REFUSED: "refused",
  /** Could not reach the server after several tries. */
  UNREACHABLE: "unreachable",
} as const;
export type EndReason = (typeof END_REASON)[keyof typeof END_REASON];

export const TIMING = {
  /** A ping while the tab is visible. The server answers without waking the room (no cost). */
  HEARTBEAT_MS: 30_000,
  /** No pong by then means the link is dead even though the browser has not noticed. */
  PONG_TIMEOUT_MS: 10_000,
  /** Reconnect waits: 0.5 s, 1 s, 2 s, 4 s, 8 s, then 10 s, each with +-25% jitter. */
  BACKOFF_MS: [500, 1_000, 2_000, 4_000, 8_000] as readonly number[],
  BACKOFF_CAP_MS: 10_000,
  JITTER: 0.25,
  /** Failed attempts in a row, never reaching the room, before giving up. */
  MAX_FAILED_ATTEMPTS: 8,
  /** A command that waited this long offline is dropped instead of replayed. */
  COMMAND_TTL_MS: 30_000,
  /** Clock-offset samples taken after connecting, spaced apart. */
  CLOCK_SAMPLES: 3,
  CLOCK_SAMPLE_GAP_MS: 800,
  MAX_QUEUED_NOTICES: 8,
  /** Chat messages and reactions kept on screen. */
  MAX_CHAT_MESSAGES: 100,
  MAX_QUEUED_REACTIONS: 12,
  /** How long a sent chat message waits for the room's answer. */
  CHAT_WAIT_MS: 6_000,
  /** How long leaving waits for the server before closing anyway. */
  LEAVE_WAIT_MS: 2_000,
} as const;

/** `readyState` of an open WebSocket. */
export const SOCKET_OPEN = 1;

/** Result code for a command that never reached the room. */
export const COMMAND_OFFLINE = "OFFLINE" as const;
