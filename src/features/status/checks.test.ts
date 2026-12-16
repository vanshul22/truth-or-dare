import { afterEach, describe, expect, it, vi } from "vitest";
import { CHECK_NAME, CHECK_STATUS, runChecks } from "./checks";
import { SERVICE_NAME } from "@shared/protocol/health";
import { ROUTE } from "@shared/protocol/routes";
import { HTTP_ERROR } from "../../../worker/http";

const BASE = "https://realtime.example";

async function run() {
  const [health, echo] = await runChecks(BASE);
  if (!health || !echo) throw new Error("Expected two check results");
  return { health, echo };
}

function stubFetch(handler: (url: string) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn((input: string | URL) => Promise.resolve(handler(String(input)))));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("runChecks", () => {
  it("passes health and marks the dev-only echo check as skipped when the route is off (404)", async () => {
    stubFetch((url) =>
      url.endsWith(ROUTE.HEALTH)
        ? Response.json({ ok: true, service: SERVICE_NAME, protocolVersion: 1 })
        : Response.json({ error: { code: HTTP_ERROR.NOT_FOUND } }, { status: 404 }),
    );
    const { health, echo } = await run();
    expect(health).toMatchObject({ status: CHECK_STATUS.PASS });
    expect(echo).toMatchObject({ status: CHECK_STATUS.SKIPPED });
    expect(echo.detail).toMatch(/dev-only/);
  });

  it("fails health when the server answers with an error status", async () => {
    stubFetch(() => new Response("nope", { status: 503 }));
    const { health } = await run();
    expect(health).toEqual({ name: CHECK_NAME.HEALTH, status: CHECK_STATUS.FAIL, detail: "HTTP 503" });
  });

  it("fails health when the payload does not match the contract", async () => {
    stubFetch((url) =>
      url.endsWith(ROUTE.HEALTH) ? Response.json({ ok: true, service: "other" }) : new Response(null, { status: 404 }),
    );
    const { health } = await run();
    expect(health.status).toBe(CHECK_STATUS.FAIL);
  });
});
