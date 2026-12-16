/** Named values for everything string-like the Worker's HTTP layer uses. */

export const HTTP_METHOD = { GET: "GET", POST: "POST", OPTIONS: "OPTIONS" } as const;

export const HTTP_STATUS = {
  SWITCHING_PROTOCOLS: 101,
  NO_CONTENT: 204,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  UPGRADE_REQUIRED: 426,
  OK: 200,
} as const;

export const HEADER = {
  CACHE_CONTROL: "Cache-Control",
  CONTENT_TYPE: "Content-Type",
  CONTENT_TYPE_OPTIONS: "X-Content-Type-Options",
  ORIGIN: "Origin",
  UPGRADE: "Upgrade",
  VARY: "Vary",
  ALLOW_ORIGIN: "Access-Control-Allow-Origin",
  ALLOW_METHODS: "Access-Control-Allow-Methods",
  ALLOW_HEADERS: "Access-Control-Allow-Headers",
  MAX_AGE: "Access-Control-Max-Age",
} as const;

export const HEADER_VALUE = {
  NO_STORE: "no-store",
  NOSNIFF: "nosniff",
  JSON: "application/json; charset=utf-8",
  WEBSOCKET: "websocket",
  CORS_METHODS: "GET, POST, OPTIONS",
  CORS_HEADERS: "Content-Type",
  CORS_MAX_AGE_SECONDS: "600",
} as const;

/** Error codes of the plain-HTTP layer (room errors use ERROR_CODE in the shared protocol). */
export const HTTP_ERROR = {
  ORIGIN_NOT_ALLOWED: "ORIGIN_NOT_ALLOWED",
  UPGRADE_REQUIRED: "UPGRADE_REQUIRED",
  ORIGIN_REQUIRED: "ORIGIN_REQUIRED",
  NOT_FOUND: "NOT_FOUND",
} as const;

/** Values of the Worker's boolean-ish environment variables. */
export const ENV_FLAG = { ON: "true", OFF: "false" } as const;

/** Name of the Durable Object instance used by the dev echo route. */
export const DEV_ECHO_OBJECT_NAME = "dev-echo";

/** The one origin value browsers send for opaque origins; never allowed. */
export const OPAQUE_ORIGIN = "null";
export const ORIGIN_WILDCARD = "*";
export const ORIGIN_LIST_SEPARATOR = ",";
