/** Abuse limits of the room Durable Object (PROJECT.md §10, layer L2). */

/**
 * When the host ends the game the room closes for everyone at once (owner decision, 2026-12-19). The engine
 * still models an "ended" room (results, play again), so the results screen planned for M9 can bring it back
 * by switching this off.
 */
export const CLOSE_ROOM_WHEN_GAME_ENDS = true;

/** Messages per second a socket may send, with a burst allowance. */
export const MESSAGES_PER_SECOND = 10;
export const MESSAGE_BURST = 20;
/** Consecutive over-limit messages before the socket is closed (4008). */
export const MAX_RATE_STRIKES = 5;
/** New players per minute in one room. */
export const JOINS_PER_MINUTE = 20;
/** Sockets allowed beyond the room's player limit (spectator-less reconnect slack). */
export const EXTRA_SOCKETS = 4;
/** New room connections one IP address may open per minute: enough for a whole party on one Wi-Fi to reconnect. Best effort, per Worker isolate. */
export const CONNECTIONS_PER_MINUTE = 60;
/** Ceiling on a room's sockets including ones still closing, as a multiple of the open-socket limit. */
export const CLOSING_SOCKETS_FACTOR = 2;
/** A new socket must say hello within this long, or it is closed. */
export const HELLO_TIMEOUT_MS = 10_000;

/** Rooms one IP address may create per minute. Best effort: it lives in the memory of one Worker isolate. */
export const CREATE_ROOMS_PER_MINUTE = 10;
export const CREATE_ROOM_BODY_MAX_BYTES = 4096;
/** Times one IP address may read the list of open rooms per minute (the join page asks about four times a minute). */
export const LIST_ROOMS_PER_MINUTE = 20;
/** Room lookups per address per minute: a party joining from one Wi-Fi needs a few each, a code guesser needs thousands. Best effort, like the others. */
export const LOOKUPS_PER_MINUTE = 60;
/** Photo requests per address per minute: a full room on one Wi-Fi fetches every photo on every phone. */
export const PHOTOS_PER_MINUTE = 300;
/** How often a room-code collision is retried before giving up. */
export const ROOM_CODE_ATTEMPTS = 5;

/** Chat: a short burst, then about one message a second per player. Reactions are lighter and faster. */
export const CHAT_BURST = 4;
export const CHAT_PER_SECOND = 1;
export const REACTION_BURST = 6;
export const REACTION_PER_SECOND = 3;

/** The longest a bot holds its answer because someone is typing a question to it, and how often it looks again. */
export const BOT_WAITS_FOR_TYPING_MS = 60_000;
export const BOT_RECHECK_MS = 1_500;
