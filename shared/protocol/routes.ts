/** HTTP paths served by the realtime Worker. */
export const ROUTE = {
  HEALTH: "/v1/health",
  /** POST creates a room. */
  ROOMS: "/v1/rooms",
  /** The open rooms people can ask to join (GET). */
  PUBLIC_ROOMS: "/v1/public-rooms",
  /** The owner's usage counts (GET, needs the ADMIN_TOKEN secret). */
  ADMIN_STATS: "/v1/admin/stats",
  /** Local-development WebSocket echo; the Worker only serves it when `ENABLE_DEV_ROUTES` is on. */
  DEV_ECHO: "/v1/dev/echo",
} as const;

/** The `Origin` the phone app sends, so the server can tell it from an unknown website. Like any origin, it is not proof of anything. */
export const APP_ORIGIN = "app://truth-or-dare";

/** Text frames used by the dev echo route and the heartbeat. */
export const ECHO_MESSAGE = {
  HELLO: "hello",
  PING: "ping",
  PONG: "pong",
  /** Prefix the echo route puts in front of whatever it receives. */
  REPLY_PREFIX: "echo:",
} as const;

/** WebSocket close codes defined by the protocol itself (RFC 6455). */
export const WS_CLOSE = {
  NORMAL: 1000,
  NO_STATUS: 1005,
  ABNORMAL: 1006,
  TLS_FAILURE: 1015,
} as const;

export const WS_SCHEME = { HTTP: "http", WS: "ws" } as const;

/** Paths under a room: `/v1/rooms/:code` (info) and `/v1/rooms/:code/ws` (WebSocket). */
export const ROOM_PATH_SUFFIX = { WS: "ws", PHOTOS: "photos" } as const;
export const roomInfoPath = (code: string): string => `${ROUTE.ROOMS}/${code}`;
/** `PUT` uploads (and `GET` serves) one player's photo thumbnail. */
export const roomPhotoPath = (code: string, playerId: string): string =>
  `${ROUTE.ROOMS}/${code}/${ROOM_PATH_SUFFIX.PHOTOS}/${playerId}`;
export const roomSocketPath = (code: string): string => `${ROUTE.ROOMS}/${code}/${ROOM_PATH_SUFFIX.WS}`;
