import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "./health";
import { PROTOCOL_VERSION } from "./version";

describe("healthResponseSchema", () => {
  it("accepts a valid health payload", () => {
    const parsed = healthResponseSchema.parse({
      ok: true,
      service: "tod-realtime",
      environment: "staging",
      protocolVersion: PROTOCOL_VERSION,
    });
    expect(parsed.protocolVersion).toBe(PROTOCOL_VERSION);
  });

  it("rejects an unknown environment", () => {
    const result = healthResponseSchema.safeParse({
      ok: true,
      service: "tod-realtime",
      environment: "dev",
      protocolVersion: 1,
    });
    expect(result.success).toBe(false);
  });

  it("rejects ok:false and a wrong service name", () => {
    expect(
      healthResponseSchema.safeParse({ ok: false, service: "tod-realtime", environment: "local", protocolVersion: 1 })
        .success,
    ).toBe(false);
    expect(
      healthResponseSchema.safeParse({ ok: true, service: "other", environment: "local", protocolVersion: 1 }).success,
    ).toBe(false);
  });
});
