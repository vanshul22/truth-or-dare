import { healthResponseSchema, SERVICE_NAME, type HealthResponse } from "@shared/protocol/health";
import { ROUTE } from "@shared/protocol/routes";
import { PROTOCOL_VERSION } from "@shared/protocol/version";
import { EchoDO } from "./echo/EchoDO";
import {
  DEV_ECHO_OBJECT_NAME,
  ENV_FLAG,
  HEADER,
  HEADER_VALUE,
  HTTP_ERROR,
  HTTP_METHOD,
  HTTP_STATUS,
} from "./http";
import { isOriginAllowed, parseAllowedOrigins } from "./origin";

export { EchoDO };

const BASE_HEADERS = {
  [HEADER.CACHE_CONTROL]: HEADER_VALUE.NO_STORE,
  [HEADER.CONTENT_TYPE_OPTIONS]: HEADER_VALUE.NOSNIFF,
} as const;

function corsHeaders(origin: string | null, allowed: readonly string[]): Record<string, string> {
  if (origin !== null && isOriginAllowed(origin, allowed)) {
    return {
      [HEADER.ALLOW_ORIGIN]: origin,
      [HEADER.ALLOW_METHODS]: HEADER_VALUE.CORS_METHODS,
      [HEADER.ALLOW_HEADERS]: HEADER_VALUE.CORS_HEADERS,
      [HEADER.MAX_AGE]: HEADER_VALUE.CORS_MAX_AGE_SECONDS,
      [HEADER.VARY]: HEADER.ORIGIN,
    };
  }
  return { [HEADER.VARY]: HEADER.ORIGIN };
}

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...extra, [HEADER.CONTENT_TYPE]: HEADER_VALUE.JSON },
  });
}

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get(HEADER.ORIGIN);
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    const cors = corsHeaders(origin, allowedOrigins);

    // A browser request from an origin we don't know is refused outright.
    // Requests without an Origin header (curl, uptime checks) may reach the health route only.
    if (origin !== null && !isOriginAllowed(origin, allowedOrigins)) {
      return json(errorBody(HTTP_ERROR.ORIGIN_NOT_ALLOWED, "Origin is not allowed."), HTTP_STATUS.FORBIDDEN, cors);
    }

    if (request.method === HTTP_METHOD.OPTIONS) {
      return new Response(null, { status: HTTP_STATUS.NO_CONTENT, headers: { ...BASE_HEADERS, ...cors } });
    }

    if (url.pathname === ROUTE.HEALTH && request.method === HTTP_METHOD.GET) {
      const body: HealthResponse = healthResponseSchema.parse({
        ok: true,
        service: SERVICE_NAME,
        protocolVersion: PROTOCOL_VERSION,
      });
      return json(body, HTTP_STATUS.OK, cors);
    }

    if (url.pathname === ROUTE.DEV_ECHO && env.ENABLE_DEV_ROUTES === ENV_FLAG.ON) {
      if (request.headers.get(HEADER.UPGRADE)?.toLowerCase() !== HEADER_VALUE.WEBSOCKET) {
        return json(errorBody(HTTP_ERROR.UPGRADE_REQUIRED, "Expected a WebSocket upgrade."), HTTP_STATUS.UPGRADE_REQUIRED, cors);
      }
      if (origin === null) {
        return json(
          errorBody(HTTP_ERROR.ORIGIN_REQUIRED, "WebSocket clients must send an Origin header."),
          HTTP_STATUS.FORBIDDEN,
          cors,
        );
      }
      const stub = env.ECHO.get(env.ECHO.idFromName(DEV_ECHO_OBJECT_NAME));
      return stub.fetch(request);
    }

    return json(errorBody(HTTP_ERROR.NOT_FOUND, "No such route."), HTTP_STATUS.NOT_FOUND, cors);
  },
} satisfies ExportedHandler<Env>;
