/*
 * The message-type names of the room socket. They live apart from `messages.ts` (which holds the Zod
 * schemas) so the browser can use the names without downloading the validation library.
 */

/** Non-command messages a client may send. Commands are in `commands.ts`. */
export const CLIENT_MESSAGE = { HELLO: "hello", TIME_PING: "time.ping" } as const;

/** Messages the server sends. */
export const SERVER_MESSAGE = {
  WELCOME: "welcome",
  SNAPSHOT: "snapshot",
  ACK: "ack",
  ERROR: "error",
  TIME_PONG: "time.pong",
  ROOM_CLOSED: "room.closed",
} as const;
