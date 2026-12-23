import { describe, expect, it } from "vitest";
import { OATHS, pickOath } from "./oaths";

describe("the opening swear", () => {
  it("has ten different ones, each with its own title and Hinglish line", () => {
    expect(OATHS).toHaveLength(10);
    for (const field of ["title", "promise", "hinglish"] as const) expect(new Set(OATHS.map((oath) => oath[field])).size).toBe(OATHS.length);
  });

  it("is the same for everyone in a room, and differs between rooms", () => {
    expect(pickOath("0a1b2c3d4e5f6071")).toBe(pickOath("0a1b2c3d4e5f6071"));
    const seen = new Set(Array.from({ length: 200 }, (_, room) => pickOath(`room-${room}`)));
    expect(seen.size).toBe(OATHS.length);
  });
});
