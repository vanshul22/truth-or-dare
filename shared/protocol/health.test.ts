import { describe, expect, it } from "vitest";
import { healthResponseSchema, SERVICE_NAME } from "./health";
import { isHealthResponse } from "./health-guard";
import { PROTOCOL_VERSION } from "./version";

describe("healthResponseSchema", () => {
  it("accepts a valid health payload", () => {
    const parsed = healthResponseSchema.parse({
      ok: true,
      service: SERVICE_NAME,
      protocolVersion: PROTOCOL_VERSION,
    });
    expect(parsed.protocolVersion).toBe(PROTOCOL_VERSION);
  });

  it("rejects ok:false and a wrong service name", () => {
    expect(healthResponseSchema.safeParse({ ok: false, service: SERVICE_NAME, protocolVersion: 1 }).success).toBe(
      false,
    );
    expect(healthResponseSchema.safeParse({ ok: true, service: "other", protocolVersion: 1 }).success).toBe(false);
  });

  it("rejects a non-positive protocol version", () => {
    expect(healthResponseSchema.safeParse({ ok: true, service: SERVICE_NAME, protocolVersion: 0 }).success).toBe(
      false,
    );
  });

  it("agrees with the browser's check on good and bad answers", () => {
    const answers: unknown[] = [
      { ok: true, service: SERVICE_NAME, protocolVersion: 1 },
      { ok: true, service: SERVICE_NAME, protocolVersion: 0 },
      { ok: true, service: SERVICE_NAME, protocolVersion: 1.5 },
      { ok: true, service: SERVICE_NAME, protocolVersion: "1" },
      { ok: false, service: SERVICE_NAME, protocolVersion: 1 },
      { ok: true, service: "other", protocolVersion: 1 },
      { ok: true, service: SERVICE_NAME },
      null,
      "ok",
      [],
    ];
    for (const answer of answers) expect(isHealthResponse(answer), JSON.stringify(answer)).toBe(healthResponseSchema.safeParse(answer).success);
  });
});
