import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "@shared/protocol/health";

const ORIGIN = "http://localhost:3000";
const BASE = "https://worker.test";

function call(path: string, init: RequestInit = {}) {
  return exports.default.fetch(new Request(`${BASE}${path}`, init));
}

describe("GET /v1/health", () => {
  it("returns a valid health payload without an Origin header", async () => {
    const response = await call("/v1/health");
    expect(response.status).toBe(200);
    const body = healthResponseSchema.parse(await response.json());
    expect(body.service).toBe("tod-realtime");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("adds CORS headers for an allowed origin", async () => {
    const response = await call("/v1/health", { headers: { Origin: ORIGIN } });
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });

  it("refuses an unknown origin", async () => {
    const response = await call("/v1/health", { headers: { Origin: "https://evil.example" } });
    expect(response.status).toBe(403);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("answers CORS preflight for an allowed origin only", async () => {
    const ok = await call("/v1/health", { method: "OPTIONS", headers: { Origin: ORIGIN } });
    expect(ok.status).toBe(204);
    const denied = await call("/v1/health", { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    expect(denied.status).toBe(403);
  });
});

describe("routing", () => {
  it("returns a JSON 404 for unknown routes", async () => {
    const response = await call("/v1/nope");
    expect(response.status).toBe(404);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe("NOT_FOUND");
  });
});

describe("GET /v1/dev/echo (WebSocket)", () => {
  it("requires a WebSocket upgrade", async () => {
    const response = await call("/v1/dev/echo", { headers: { Origin: ORIGIN } });
    expect(response.status).toBe(426);
  });

  it("requires an Origin header", async () => {
    const response = await call("/v1/dev/echo", { headers: { Upgrade: "websocket" } });
    expect(response.status).toBe(403);
  });

  it("echoes text messages and answers the heartbeat ping", async () => {
    const response = await call("/v1/dev/echo", { headers: { Upgrade: "websocket", Origin: ORIGIN } });
    expect(response.status).toBe(101);
    const socket = response.webSocket;
    expect(socket).toBeTruthy();
    socket!.accept();

    const received: string[] = [];
    const done = new Promise<void>((resolve) => {
      socket!.addEventListener("message", (event) => {
        received.push(String(event.data));
        if (received.includes("echo:hello") && received.includes("pong")) resolve();
      });
    });
    socket!.send("hello");
    socket!.send("ping");
    await done;
    expect(received).toContain("echo:hello");
    expect(received).toContain("pong");
    socket!.close(1000);
  });
});
