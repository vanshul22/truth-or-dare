import { describe, expect, it } from "vitest";
import { photoUrl, putPhoto } from "./photoApi";

const base = { baseUrl: "https://rt.example", code: "K7M2QX", actorId: "actor-1234", token: "secret-token", playerId: "p-5678", blob: new Blob(["x"], { type: "image/jpeg" }) };

describe("photoUrl", () => {
  it("puts the code, the player and the version in the address", () => {
    expect(photoUrl("https://rt.example", "K7M2QX", "p1", 42)).toBe("https://rt.example/v1/rooms/K7M2QX/photos/p1?v=42");
  });
});

describe("putPhoto", () => {
  it("sends the thumbnail with the guest token and returns the new version", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return new Response(JSON.stringify({ rev: 7 }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await putPhoto({ ...base, fetcher })).toEqual({ ok: true, rev: 7 });
    expect(seen[0]!.url).toBe("https://rt.example/v1/rooms/K7M2QX/photos/p-5678");
    expect(seen[0]!.init.method).toBe("PUT");
    expect(seen[0]!.init.headers).toMatchObject({ Authorization: "Bearer secret-token", "X-Player-Id": "actor-1234", "Content-Type": "image/jpeg" });
  });
  it("sends raw bytes under the type given with them, as the phone app does", async () => {
    const seen: RequestInit[] = [];
    const fetcher = (async (_url: string, init: RequestInit) => {
      seen.push(init);
      return new Response(JSON.stringify({ rev: 8 }), { status: 200 });
    }) as unknown as typeof fetch;
    const bytes = new Uint8Array([0xff, 0xd8, 0xff]);
    expect(await putPhoto({ ...base, blob: { type: "image/jpeg", bytes }, fetcher })).toEqual({ ok: true, rev: 8 });
    expect(seen[0]!.body).toBe(bytes);
    expect(seen[0]!.headers).toMatchObject({ "Content-Type": "image/jpeg" });
  });
  it("hands back the server's message when it refuses", async () => {
    const fetcher = (async () => new Response(JSON.stringify({ error: { code: "NOT_ALLOWED", message: "The host has not turned on player photos." } }), { status: 400 })) as unknown as typeof fetch;
    expect(await putPhoto({ ...base, fetcher })).toEqual({ ok: false, message: "The host has not turned on player photos." });
  });
  it("never throws when the network fails", async () => {
    const fetcher = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const result = await putPhoto({ ...base, fetcher });
    expect(result.ok).toBe(false);
  });
});
