import { beforeEach, describe, expect, it } from "vitest";
import { isValidDeviceId } from "../../../shared/protocol/ids";
import { currentDeviceId, forgetSeat, lastSeat, rememberSeat, recallSeat, resetBrowserMemory } from "./browser";
import type { RoomSession } from "./session";

/** These run in Node, where there is no `window`, which is exactly a browser with storage blocked. */
const seat: RoomSession = { code: "K7M2QX", playerId: "p1", token: "secret-token-value", epoch: "e1", isHost: true };

describe("a browser with no usable storage", () => {
  beforeEach(resetBrowserMemory);

  it("keeps one device id for the whole visit", () => {
    const first = currentDeviceId();
    expect(isValidDeviceId(first)).toBe(true);
    expect(currentDeviceId()).toBe(first);
  });

  it("still remembers a seat in memory, and says storage did not keep it", () => {
    expect(rememberSeat(seat)).toBe(false);
    expect(recallSeat("K7M2QX")).toEqual(seat);
  });

  it("forgets a seat", () => {
    rememberSeat(seat);
    forgetSeat("K7M2QX");
    expect(recallSeat("K7M2QX")).toBeNull();
  });

  it("has no last room without storage", () => {
    rememberSeat(seat);
    expect(lastSeat()).toBeNull();
  });
});
