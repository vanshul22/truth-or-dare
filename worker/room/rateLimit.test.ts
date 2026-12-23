import { describe, expect, it } from "vitest";
import { clientKey, SlidingWindow, TokenBucket } from "./rateLimit";
import { constantTimeEqual, generateEpoch, generatePlayerId, generateToken, hashDevice, hashToken } from "./tokens";

describe("TokenBucket", () => {
  it("allows a burst, then refills over time", () => {
    const bucket = new TokenBucket(5, 2, 0);
    for (let i = 0; i < 5; i++) expect(bucket.take(0)).toBe(true);
    expect(bucket.take(0)).toBe(false);
    expect(bucket.take(499)).toBe(false);
    expect(bucket.take(500)).toBe(true); // 2 per second: one token after 500 ms
    expect(bucket.take(500)).toBe(false);
  });

  it("never holds more than its capacity", () => {
    const bucket = new TokenBucket(3, 100, 0);
    for (let i = 0; i < 3; i++) expect(bucket.take(60_000)).toBe(true);
    expect(bucket.take(60_000)).toBe(false);
  });
});

describe("SlidingWindow", () => {
  it("allows `limit` events per window and does not count refused ones", () => {
    const window = new SlidingWindow(3, 1000);
    expect([0, 100, 200].map((t) => window.allow(t))).toEqual([true, true, true]);
    expect(window.allow(300)).toBe(false);
    expect(window.allow(999)).toBe(false);
    expect(window.allow(1000)).toBe(true); // the event at t=0 has aged out
    expect(window.allow(1050)).toBe(false);
  });
});

describe("tokens", () => {
  it("generates long, unique, URL-safe secrets", () => {
    const tokens = new Set(Array.from({ length: 200 }, generateToken));
    expect(tokens.size).toBe(200);
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(generateEpoch()).toMatch(/^[0-9a-f]{16}$/);
    expect(generatePlayerId()).toMatch(/^[A-Za-z0-9_-]{12}$/);
  });

  it("hashes deterministically, differently per room and per kind", async () => {
    expect(await hashToken("epoch-a", "secret")).toBe(await hashToken("epoch-a", "secret"));
    expect(await hashToken("epoch-a", "secret")).not.toBe(await hashToken("epoch-b", "secret"));
    expect(await hashToken("epoch-a", "secret")).not.toBe(await hashDevice("epoch-a", "secret"));
    expect(await hashToken("epoch-a", "secret")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("compares in constant time and only accepts identical strings", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});

describe("client key", () => {
  it("counts an IPv4 address whole", () => {
    expect(clientKey("203.0.113.7")).toBe("203.0.113.7");
  });

  it("counts every address of one IPv6 network as one client", () => {
    expect(clientKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(clientKey("2001:DB8:1:2::1"));
    expect(clientKey("2001:db8::1")).toBe("2001:db8:0:0");
    expect(clientKey("2001:db8:1:3::1")).not.toBe(clientKey("2001:db8:1:2::1"));
  });
});
