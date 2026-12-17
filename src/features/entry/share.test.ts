import { describe, expect, it, vi } from "vitest";
import { copyText, inviteLink } from "./share";

describe("invite link", () => {
  it("points at the join page with the code", () => {
    expect(inviteLink("https://example.com", "K7M2QX")).toBe("https://example.com/join?code=K7M2QX");
  });
  it("copes with a trailing slash on the site address", () => {
    expect(inviteLink("https://example.com/", "K7M2QX")).toBe("https://example.com/join?code=K7M2QX");
  });
});

describe("copy to clipboard", () => {
  it("reports success", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyText("hello", { writeText })).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hello");
  });
  it("reports a refusal instead of throwing", async () => {
    expect(await copyText("hello", { writeText: () => Promise.reject(new Error("denied")) })).toBe(false);
  });
  it("reports a missing clipboard", async () => {
    expect(await copyText("hello", undefined)).toBe(false);
  });
});
