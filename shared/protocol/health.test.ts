import { describe, expect, it } from "vitest";
import { healthResponseSchema, SERVICE_NAME } from "./health";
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
});
