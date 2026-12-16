import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("uses local defaults outside production builds", () => {
    const env = parseEnv({}, "development");
    expect(env).toEqual({
      appEnv: "local",
      realtimeUrl: "http://localhost:8787",
      siteUrl: "http://localhost:3000",
    });
  });

  it("fails loudly in a production build when nothing is set", () => {
    expect(() => parseEnv({}, "production")).toThrow(/NEXT_PUBLIC_APP_ENV/);
  });

  it("requires explicit URLs for staging and production", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_APP_ENV: "staging" }, "production")).toThrow(/NEXT_PUBLIC_REALTIME_URL is required/);
  });

  it("rejects non-http URLs and bad environments", () => {
    expect(() =>
      parseEnv(
        {
          NEXT_PUBLIC_APP_ENV: "production",
          NEXT_PUBLIC_REALTIME_URL: "ftp://example.com",
          NEXT_PUBLIC_SITE_URL: "https://example.com",
        },
        "production",
      ),
    ).toThrow(/valid http\(s\) URL/);
    expect(() => parseEnv({ NEXT_PUBLIC_APP_ENV: "dev" }, "development")).toThrow(/Invalid NEXT_PUBLIC_APP_ENV/);
  });

  it("accepts a complete production configuration and trims trailing slashes", () => {
    const env = parseEnv(
      {
        NEXT_PUBLIC_APP_ENV: "production",
        NEXT_PUBLIC_REALTIME_URL: "https://tod-realtime.example.workers.dev/",
        NEXT_PUBLIC_SITE_URL: "https://truth-or-dare.example.com",
      },
      "production",
    );
    expect(env.realtimeUrl).toBe("https://tod-realtime.example.workers.dev");
    expect(env.appEnv).toBe("production");
  });

  it("treats blank strings as unset", () => {
    expect(parseEnv({ NEXT_PUBLIC_REALTIME_URL: "   " }, "development").realtimeUrl).toBe("http://localhost:8787");
  });
});
