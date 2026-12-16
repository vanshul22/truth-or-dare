import { describe, expect, it } from "vitest";
import { seededRng } from "./rng";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "./room-code";

describe("room codes", () => {
  it("are the right length, drawn only from the unambiguous alphabet", () => {
    const rng = seededRng(3);
    for (let i = 0; i < 500; i++) {
      const code = generateRoomCode(rng);
      expect(code).toHaveLength(ROOM_CODE_LENGTH);
      expect(isValidRoomCode(code)).toBe(true);
      for (const char of code) expect(ROOM_CODE_ALPHABET).toContain(char);
    }
  });

  it("never contain look-alike characters", () => {
    for (const bad of ["0", "O", "1", "I", "L"]) expect(ROOM_CODE_ALPHABET).not.toContain(bad);
  });

  it("are well spread: 2000 codes, no duplicates", () => {
    const rng = seededRng(8);
    expect(new Set(Array.from({ length: 2000 }, () => generateRoomCode(rng))).size).toBe(2000);
  });

  it("are normalised from what people type", () => {
    expect(normalizeRoomCode(" k7m-2qx ")).toBe("K7M2QX");
    expect(isValidRoomCode(normalizeRoomCode("k7m 2qx"))).toBe(true);
  });

  it("rejects the wrong shape", () => {
    for (const bad of ["", "K7M2Q", "K7M2QXX", "K7M2Q0", "k7m2qx", "K7M2Q!"]) expect(isValidRoomCode(bad)).toBe(false);
  });
});
