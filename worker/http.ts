/** Named values for everything string-like the Worker's HTTP layer uses. */

export const HTTP_METHOD = { GET: "GET", POST: "POST", PUT: "PUT", OPTIONS: "OPTIONS" } as const;

export const HTTP_STATUS = {
  SWITCHING_PROTOCOLS: 101,
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
  UPGRADE_REQUIRED: 426,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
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
  CONNECTING_IP: "CF-Connecting-IP",
  CONTENT_LENGTH: "Content-Length",
  AUTHORIZATION: "Authorization",
  PLAYER_ID: "X-Player-Id",
  RESOURCE_POLICY: "Cross-Origin-Resource-Policy",
} as const;

export const HEADER_VALUE = {
  NO_STORE: "no-store",
  NOSNIFF: "nosniff",
  JSON: "application/json; charset=utf-8",
  WEBSOCKET: "websocket",
  CORS_METHODS: "GET, POST, PUT, OPTIONS",
  CORS_HEADERS: "Content-Type, Authorization, X-Player-Id",
  /** Photos never change at a given version (the version is in the URL), so a browser may keep them. */
  CACHE_PHOTO: "private, max-age=31536000, immutable",
  CROSS_ORIGIN: "cross-origin",
  BEARER_PREFIX: "Bearer ",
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

/** Where a request with no client IP header is counted (local tools, tests). */
export const UNKNOWN_CLIENT = "unknown";

export const BASE_HEADERS = {
  [HEADER.CACHE_CONTROL]: HEADER_VALUE.NO_STORE,
  [HEADER.CONTENT_TYPE_OPTIONS]: HEADER_VALUE.NOSNIFF,
} as const;

export function jsonResponse(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...extra, [HEADER.CONTENT_TYPE]: HEADER_VALUE.JSON },
  });
}

export const errorBody = (code: string, message: string, details?: Record<string, unknown>) => ({
  error: details === undefined ? { code, message } : { code, message, details },
});
