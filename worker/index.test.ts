import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { healthResponseSchema, SERVICE_NAME } from "@shared/protocol/health";
import { ECHO_MESSAGE, ROUTE } from "@shared/protocol/routes";
import { HEADER, HEADER_VALUE, HTTP_ERROR, HTTP_METHOD } from "./http";

const ORIGIN = "http://localhost:3000";
const BASE = "https://worker.test";

function call(path: string, init: RequestInit = {}) {
  return exports.default.fetch(new Request(`${BASE}${path}`, init));
}

describe(`GET ${ROUTE.HEALTH}`, () => {
  it("returns a valid health payload without an Origin header", async () => {
    const response = await call(ROUTE.HEALTH);
    expect(response.status).toBe(200);
    const body = healthResponseSchema.parse(await response.json());
    expect(body.service).toBe(SERVICE_NAME);
    expect(response.headers.get(HEADER.CACHE_CONTROL)).toBe(HEADER_VALUE.NO_STORE);
  });

  it("adds CORS headers for an allowed origin", async () => {
    const response = await call(ROUTE.HEALTH, { headers: { [HEADER.ORIGIN]: ORIGIN } });
    expect(response.headers.get(HEADER.ALLOW_ORIGIN)).toBe(ORIGIN);
  });

  it("refuses an unknown origin", async () => {
    const response = await call(ROUTE.HEALTH, { headers: { [HEADER.ORIGIN]: "https://evil.example" } });
    expect(response.status).toBe(403);
    expect(response.headers.get(HEADER.ALLOW_ORIGIN)).toBeNull();
  });

  it("answers CORS preflight for an allowed origin only", async () => {
    const ok = await call(ROUTE.HEALTH, { method: HTTP_METHOD.OPTIONS, headers: { [HEADER.ORIGIN]: ORIGIN } });
    expect(ok.status).toBe(204);
    const denied = await call(ROUTE.HEALTH, { method: HTTP_METHOD.OPTIONS, headers: { [HEADER.ORIGIN]: "https://evil.example" } });
    expect(denied.status).toBe(403);
  });
});

describe("routing", () => {
  it("returns a JSON 404 for unknown routes", async () => {
    const response = await call("/v1/nope");
    expect(response.status).toBe(404);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(HTTP_ERROR.NOT_FOUND);
  });
});

describe(`GET ${ROUTE.DEV_ECHO} (WebSocket)`, () => {
  it("requires a WebSocket upgrade", async () => {
    const response = await call(ROUTE.DEV_ECHO, { headers: { [HEADER.ORIGIN]: ORIGIN } });
    expect(response.status).toBe(426);
  });

  it("requires an Origin header", async () => {
    const response = await call(ROUTE.DEV_ECHO, { headers: { [HEADER.UPGRADE]: HEADER_VALUE.WEBSOCKET } });
    expect(response.status).toBe(403);
  });

  it("echoes text messages and answers the heartbeat ping", async () => {
    const response = await call(ROUTE.DEV_ECHO, { headers: { [HEADER.UPGRADE]: HEADER_VALUE.WEBSOCKET, [HEADER.ORIGIN]: ORIGIN } });
    expect(response.status).toBe(101);
    const socket = response.webSocket;
    expect(socket).toBeTruthy();
    socket!.accept();

    const received: string[] = [];
    const done = new Promise<void>((resolve) => {
      socket!.addEventListener("message", (event) => {
        received.push(String(event.data));
        if (received.includes(`${ECHO_MESSAGE.REPLY_PREFIX}${ECHO_MESSAGE.HELLO}`) && received.includes(ECHO_MESSAGE.PONG)) resolve();
      });
    });
    socket!.send(ECHO_MESSAGE.HELLO);
    socket!.send(ECHO_MESSAGE.PING);
    await done;
    expect(received).toContain(`${ECHO_MESSAGE.REPLY_PREFIX}${ECHO_MESSAGE.HELLO}`);
    expect(received).toContain(ECHO_MESSAGE.PONG);
    socket!.close(1000);
  });
});
