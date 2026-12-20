import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("uses localhost defaults outside production builds", () => {
    const local = { realtimeUrl: "http://localhost:8787", siteUrl: "http://localhost:3000" };
    expect(parseEnv({}, "development")).toEqual(local);
    expect(parseEnv({}, "test")).toEqual(local);
  });

  it("fails loudly in a production build when nothing is set", () => {
    expect(() => parseEnv({}, "production")).toThrow(/NEXT_PUBLIC_REALTIME_URL is required/);
    expect(() => parseEnv({}, "production")).toThrow(/NEXT_PUBLIC_SITE_URL is required/);
  });

  it("rejects non-http URLs", () => {
    expect(() =>
      parseEnv(
        { NEXT_PUBLIC_REALTIME_URL: "ftp://example.com", NEXT_PUBLIC_SITE_URL: "https://example.com" },
        "production",
      ),
    ).toThrow(/valid http\(s\) URL/);
  });

  it("rejects text that is not a URL at all", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_REALTIME_URL: "not a url", NEXT_PUBLIC_SITE_URL: "https://example.com" }, "production")).toThrow(/valid http\(s\) URL/);
    expect(() => parseEnv({ NEXT_PUBLIC_REALTIME_URL: "https://", NEXT_PUBLIC_SITE_URL: "https://example.com" }, "production")).toThrow(/valid http\(s\) URL/);
  });

  it("accepts a complete configuration and trims trailing slashes", () => {
    const env = parseEnv(
      {
        NEXT_PUBLIC_REALTIME_URL: "https://tod-realtime.example.workers.dev/",
        NEXT_PUBLIC_SITE_URL: "https://truth-or-dare.example.com",
      },
      "production",
    );
    expect(env.realtimeUrl).toBe("https://tod-realtime.example.workers.dev");
    expect(env.siteUrl).toBe("https://truth-or-dare.example.com");
  });

  it("treats blank strings as unset", () => {
    expect(parseEnv({ NEXT_PUBLIC_REALTIME_URL: "   " }, "development").realtimeUrl).toBe("http://localhost:8787");
  });
});
