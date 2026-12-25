import { SPIN_LENGTH } from "./enums";

/** Game-wide constants. Times are in milliseconds. Shared by the engine, the Worker and the UI. */

export const MIN_PLAYERS = 2;
export const HARD_MAX_PLAYERS = 16;
export const DEFAULT_MAX_PLAYERS = 8;

/** A player offline this long during their turn is marked absent. */
export const ABSENT_AFTER_MS = 60_000;
/** How long a disconnected host keeps the role before it is handed over. */
export const HOST_GRACE_MS = 30_000;

/** Delay between the server accepting a spin and the animation start (lets every client prepare). */
export const SPIN_START_DELAY_MS = 400;
export const SPIN_DURATION_MS = {
  [SPIN_LENGTH.SHORT]: 2500,
  [SPIN_LENGTH.NORMAL]: 3500,
  [SPIN_LENGTH.LONG]: 4500,
} as const;
/** Whole extra rotations before the pointer settles. */
export const SPIN_MIN_TURNS = 4;
export const SPIN_MAX_TURNS = 7;
/** The pointer stops within this fraction of a segment on either side of the target's centre. */
export const SPIN_JITTER_FRACTION = 0.3;

/** Number of recent command ids remembered for idempotency. */
export const IDEMPOTENCY_RING_SIZE = 64;

export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 20;
/** Player colours are indexes into the theme palette. */
export const PLAYER_COLOR_COUNT = 16;

/** Room expiry rules. */
export const EXPIRY_IDLE_MS = 30 * 60_000; // lobby or paused with no activity
export const EXPIRY_NO_SOCKETS_MS = 10 * 60_000; // nobody connected
export const EXPIRY_AFTER_ENDED_MS = 15 * 60_000;
export const EXPIRY_HARD_MS = 12 * 60 * 60_000;

/** Preset avatars a player can pick (see `shared/game/avatars.ts`). */
export const AVATAR_COUNT = 24;

/** Player photos: tiny square thumbnails, so they stay cheap to store and to send (ADR-024). */
export const PHOTO_SIZE_PX = 96;
export const PHOTO_MAX_BYTES = 24_000;
/** Photo uploads accepted per room per minute (a loose brake; each upload is also one SQLite write). */
export const PHOTO_UPLOADS_PER_MINUTE = 12;

/** Open rooms (strangers can ask to join, ADR-033). */
/** How many people may wait for the host at once in one room. */
export const MAX_JOIN_REQUESTS = 8;
/** A request the host has not answered in this long is dropped (the person sees "no answer"). */
export const JOIN_REQUEST_EXPIRES_MS = 3 * 60_000;
/** Devices a host can turn away for good in one room (kept only as salted hashes, deleted with the room). */
export const MAX_BLOCKED_DEVICES = 40;

/** The computer players a room can have, in the order they are added. "Bot" is in the name so nobody mistakes one for a person. */
export const BOT_NAMES = ["Bunty Bot", "Pinky Bot"] as const;

/** How long the card waits while another player types a question for the picked player; once per turn. */
export const QUESTION_HOLD_MS = 45_000;
