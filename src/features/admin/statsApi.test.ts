import { describe, expect, it } from "vitest";
import { buildReport } from "../../../shared/protocol/stats";
import { fetchStats, isStatsReport } from "./statsApi";

const report = buildReport([], "2026-12-22", 2);
const reply = (status: number, body: unknown): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

describe("isStatsReport", () => {
  it("accepts a real report and refuses other shapes", () => {
    expect(isStatsReport(report)).toBe(true);
    expect(isStatsReport(null)).toBe(false);
    expect(isStatsReport({ days: "no" })).toBe(false);
    expect(isStatsReport({ ...report, days: [{ day: 5 }] })).toBe(false);
  });
});

describe("fetchStats", () => {
  it("returns the report", async () => {
    expect(await fetchStats("http://x", "token", 2, reply(200, report))).toEqual({ ok: true, report });
  });
  it("sends the token as a bearer header", async () => {
    let seen: Headers | undefined;
    await fetchStats("http://x", " secret ", 2, (async (_url: unknown, init?: RequestInit) => {
      seen = new Headers(init?.headers);
      return new Response(JSON.stringify(report));
    }) as typeof fetch);
    expect(seen?.get("Authorization")).toBe("Bearer secret");
  });
  it("explains a wrong token and a switched-off route in plain words", async () => {
    expect(await fetchStats("http://x", "t", 2, reply(403, {}))).toEqual({ ok: false, message: "That token is not right." });
    const off = await fetchStats("http://x", "t", 2, reply(404, {}));
    expect(off.ok === false && off.message).toMatch(/ADMIN_TOKEN/);
  });
  it("copes with a network failure and with nonsense", async () => {
    expect((await fetchStats("http://x", "t", 2, (async () => Promise.reject(new Error("down"))) as typeof fetch)).ok).toBe(false);
    expect((await fetchStats("http://x", "t", 2, reply(200, { nope: true }))).ok).toBe(false);
  });
});
