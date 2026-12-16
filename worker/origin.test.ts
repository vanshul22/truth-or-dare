import { describe, expect, it } from "vitest";
import { isOriginAllowed, parseAllowedOrigins } from "./origin";

describe("parseAllowedOrigins", () => {
  it("splits, trims and drops empty entries", () => {
    expect(parseAllowedOrigins(" https://a.com , ,https://b.com,")).toEqual(["https://a.com", "https://b.com"]);
  });
});

describe("isOriginAllowed", () => {
  const allowed = ["https://truth-or-dare.vercel.app", "https://truth-or-dare-*.vercel.app", "http://localhost:3000"];

  it("allows exact matches", () => {
    expect(isOriginAllowed("https://truth-or-dare.vercel.app", allowed)).toBe(true);
    expect(isOriginAllowed("http://localhost:3000", allowed)).toBe(true);
  });

  it("allows wildcard preview hosts", () => {
    expect(isOriginAllowed("https://truth-or-dare-git-m0-foundation-vanshul22.vercel.app", allowed)).toBe(true);
  });

  it("rejects look-alike and non-listed origins", () => {
    expect(isOriginAllowed("https://truth-or-dare.vercel.app.evil.com", allowed)).toBe(false);
    expect(isOriginAllowed("https://evil.com", allowed)).toBe(false);
    expect(isOriginAllowed("https://truth-or-dare-.vercel.app", allowed)).toBe(false);
    expect(isOriginAllowed("http://truth-or-dare.vercel.app", allowed)).toBe(false);
  });

  it("rejects missing and 'null' origins", () => {
    expect(isOriginAllowed(null, allowed)).toBe(false);
    expect(isOriginAllowed("null", allowed)).toBe(false);
  });

  it("does not treat regex characters in entries as patterns", () => {
    expect(isOriginAllowed("https://exampleXcom", ["https://example.com"])).toBe(false);
    expect(isOriginAllowed("https://exampleXcom", ["https://example.*"])).toBe(false);
  });
});
