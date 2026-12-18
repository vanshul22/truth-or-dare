import { describe, expect, it } from "vitest";
import { squareCrop } from "./photoCompress";

describe("squareCrop", () => {
  it("centres the square in a landscape picture", () => {
    expect(squareCrop(400, 200)).toEqual({ sx: 100, sy: 0, side: 200 });
  });
  it("centres the square in a portrait picture", () => {
    expect(squareCrop(200, 600)).toEqual({ sx: 0, sy: 200, side: 200 });
  });
  it("keeps a square as it is, and never returns a zero side", () => {
    expect(squareCrop(96, 96)).toEqual({ sx: 0, sy: 0, side: 96 });
    expect(squareCrop(0, 0).side).toBe(1);
  });
});
