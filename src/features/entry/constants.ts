/** Names for the entry flows: page paths, query keys and the keys this browser stores things under. */

export const ROUTES = {
  HOME: "/",
  CREATE: "/create",
  JOIN: "/join",
  ROOM: "/room",
  RULES: "/rules",
  PRIVACY: "/privacy",
  DESIGN: "/design",
  STATUS: "/status",
} as const;

/** Query-string keys. Room links are `/room?code=K7M2QX` because the site is a static export. */
export const QUERY = { CODE: "code", ADULT_ACCESS: "after-dark", DECK: "deck" } as const;

/** The value that switches the 18+ options on when it is the value of `QUERY.ADULT_ACCESS`. Nothing on the site links to it. */
export const ADULT_ACCESS_VALUE = "1";

/** The create page with a deck already picked. */
export const createHref = (deck: string): string => `${ROUTES.CREATE}?${QUERY.DECK}=${encodeURIComponent(deck)}`;
export const roomHref = (code: string): string => `${ROUTES.ROOM}?${QUERY.CODE}=${encodeURIComponent(code)}`;
export const joinHref = (code?: string): string => (code ? `${ROUTES.JOIN}?${QUERY.CODE}=${encodeURIComponent(code)}` : ROUTES.JOIN);

/** localStorage keys (this device) and the one sessionStorage key (this tab). The `v1` lets a later format replace them cleanly. */
export const STORAGE_KEY = {
  /** The random id that identifies this browser to the server (only ever sent as a salted hash there). */
  DEVICE: "tod:device:v1",
  /** The last game setup, so the create wizard can pre-fill it. */
  SETUP: "tod:setup:v1",
  /** The room this browser was last in, for the "back to your game" shortcut. */
  LAST_ROOM: "tod:last-room:v1",
  /** Prefix of the per-room seat details; the room code is appended. */
  SESSION_PREFIX: "tod:session:v1:",
  /** What a visitor typed on the join page, handed to the room page in the same tab. */
  JOIN_INTENT: "tod:join-intent:v1",
} as const;

/** Which browser storage to use. */
export const STORAGE_KIND = { LOCAL: "local", SESSION: "session" } as const;
export type StorageKind = (typeof STORAGE_KIND)[keyof typeof STORAGE_KIND];
