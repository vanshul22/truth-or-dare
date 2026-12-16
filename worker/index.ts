import { healthResponseSchema, type HealthResponse } from "@shared/protocol/health";
import { PROTOCOL_VERSION } from "@shared/protocol/version";
import { EchoDO } from "./echo/EchoDO";
import { isOriginAllowed, parseAllowedOrigins } from "./origin";

export { EchoDO };

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function corsHeaders(origin: string | null, allowed: readonly string[]): Record<string, string> {
  if (origin !== null && isOriginAllowed(origin, allowed)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    };
  }
  return { Vary: "Origin" };
}

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...extra, "Content-Type": "application/json; charset=utf-8" },
  });
}

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    const cors = corsHeaders(origin, allowedOrigins);

    // A browser request from an origin we don't know is refused outright.
    // Requests without an Origin header (curl, uptime checks) may reach /v1/health only.
    if (origin !== null && !isOriginAllowed(origin, allowedOrigins)) {
      return json(errorBody("ORIGIN_NOT_ALLOWED", "Origin is not allowed."), 403, cors);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...BASE_HEADERS, ...cors } });
    }

    if (url.pathname === "/v1/health" && request.method === "GET") {
      const body: HealthResponse = healthResponseSchema.parse({
        ok: true,
        service: "tod-realtime",
        environment: env.ENVIRONMENT,
        protocolVersion: PROTOCOL_VERSION,
      });
      return json(body, 200, cors);
    }

    if (url.pathname === "/v1/dev/echo" && env.ENABLE_DEV_ROUTES === "true") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return json(errorBody("UPGRADE_REQUIRED", "Expected a WebSocket upgrade."), 426, cors);
      }
      if (origin === null) {
        return json(errorBody("ORIGIN_REQUIRED", "WebSocket clients must send an Origin header."), 403, cors);
      }
      const stub = env.ECHO.get(env.ECHO.idFromName("dev-echo"));
      return stub.fetch(request);
    }

    return json(errorBody("NOT_FOUND", "No such route."), 404, cors);
  },
} satisfies ExportedHandler<Env>;
