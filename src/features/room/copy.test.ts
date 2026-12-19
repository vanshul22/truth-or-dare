import { describe, expect, it } from "vitest";
import { ERROR_CODE, ERROR_CODES } from "../../../shared/protocol/errors";
import { NOTICE_CODE, NOTICE_PARAM } from "../../../shared/protocol/notices";
import { COMMAND_OFFLINE, END_REASON } from "@/realtime/constants";
import { describeCommandError, describeEnd, describeNotice, describeRefusal } from "./copy";

describe("describeNotice", () => {
  it("names the person", () => {
    expect(describeNotice({ code: NOTICE_CODE.PLAYER_JOINED, params: { [NOTICE_PARAM.NICKNAME]: "Riya" } })).toBe("Riya joined.");
    expect(describeNotice({ code: NOTICE_CODE.HOST_CHANGED, params: { [NOTICE_PARAM.NICKNAME]: "Amy" } })).toBe("Amy is now the host.");
  });
  it("falls back when the name is missing", () => {
    expect(describeNotice({ code: NOTICE_CODE.PLAYER_LEFT })).toBe("Someone left.");
  });
  it("turns changed settings into words", () => {
    expect(describeNotice({ code: NOTICE_CODE.SETTINGS_CHANGED, params: { [NOTICE_PARAM.FIELDS]: "deck,skipsPerGame" } })).toBe("Host changed: deck, skips.");
    expect(describeNotice({ code: NOTICE_CODE.SETTINGS_CHANGED })).toBe("The host changed the settings.");
  });
  it("has copy for every notice code", () => {
    for (const code of Object.values(NOTICE_CODE)) {
      expect(describeNotice({ code }).length).toBeGreaterThan(3);
      expect(describeNotice({ code })).not.toBe("The room was updated.");
    }
  });
});

describe("describeCommandError", () => {
  it("has a friendly line for every error code and never leaks the code itself", () => {
    for (const code of [...ERROR_CODES, COMMAND_OFFLINE]) {
      const copy = describeCommandError(code);
      expect(copy.length).toBeGreaterThan(10);
      expect(copy).not.toMatch(/[A-Z]{4,}_[A-Z]+/);
    }
  });
  it("explains a locked setting differently from other phase errors", () => {
    expect(describeCommandError(ERROR_CODE.INVALID_PHASE, { fields: ["deck"] })).toMatch(/turn/);
  });
});

describe("describeRefusal and describeEnd", () => {
  it("explains why a join failed", () => {
    expect(describeRefusal(ERROR_CODE.ROOM_FULL)).toMatch(/full/);
    expect(describeRefusal(ERROR_CODE.ALREADY_IN_ROOM)).toMatch(/browser/);
    expect(describeRefusal(null)).toMatch(/couldn't join/);
  });
  it("has a title and body for every end reason", () => {
    for (const reason of Object.values(END_REASON)) {
      const copy = describeEnd(reason, ERROR_CODE.ROOM_FULL);
      expect(copy.title.length).toBeGreaterThan(5);
      expect(copy.body.length).toBeGreaterThan(15);
    }
  });
  it("carries the refusal reason into the screen", () => {
    expect(describeEnd(END_REASON.REFUSED, ERROR_CODE.ROOM_FULL).body).toMatch(/full/);
  });
});
