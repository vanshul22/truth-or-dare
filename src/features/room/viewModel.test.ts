import { describe, expect, it } from "vitest";
import { DECK_ID, PLAYER_KIND, ROOM_MODE, ROOM_STATUS, SETTINGS_PHASE, TURN_PHASE, type RoomMode } from "../../../shared/game/enums";
import { defaultSettings } from "../../../shared/game/settings-options";
import type { PublicPlayer, RoomSnapshot } from "../../../shared/protocol/snapshot";
import { actionsFor, bySeat, canAddSeats, initialOf, isGameStart, PLAYER_ACTION, playerHue, seatsLeft, settingsPhaseOf, startBlocker } from "./viewModel";

const stats = { turns: 0, truths: 0, dares: 0, done: 0, passed: 0, skipped: 0, absent: 0 };
const player = (id: string, seat: number, extra: Partial<PublicPlayer> = {}): PublicPlayer => ({
  id,
  seat,
  nickname: id.toUpperCase(),
  color: seat,
  avatar: seat,
  photoRev: 0,
  kind: PLAYER_KIND.DEVICE,
  controllerId: null,
  online: true,
  isHost: false,
  stats,
  ...extra,
});
const room = (extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  version: 1,
  progress: { played: 0, total: 15 },
  customQuestions: { truths: 0, dares: 0, list: null },
  epoch: "e",
  code: "K7M2QX",
  mode: ROOM_MODE.REMOTE,
  isAdult: false,
  isPublic: false,
  joinRequests: null,
  status: ROOM_STATUS.LOBBY,
  hostId: "host",
  settings: defaultSettings(DECK_ID.FRIENDS_NORMAL),
  players: [player("host", 0, { isHost: true }), player("amy", 1)],
  turn: null,
  lastResult: null,
  serverNow: 0,
  expiresAt: 0,
  ...extra,
});

describe("settingsPhaseOf", () => {
  it("matches the server's phases", () => {
    expect(settingsPhaseOf(room())).toBe(SETTINGS_PHASE.LOBBY);
    expect(settingsPhaseOf(room({ status: ROOM_STATUS.PAUSED }))).toBe(SETTINGS_PHASE.PAUSED);
    expect(settingsPhaseOf(room({ status: ROOM_STATUS.ENDED }))).toBe(SETTINGS_PHASE.LOCKED);
    const turn = { id: 1, phase: TURN_PHASE.AWAITING_SPIN, spinnerId: null, targetId: null, spin: null, promptType: null, prompt: null, skipsLeft: 2, passesLeft: 1, respinsLeft: 1, promptEndsAt: null, promptLeftMs: null, timedOut: false, askedBy: null, holdEndsAt: null };
    expect(settingsPhaseOf(room({ status: ROOM_STATUS.PLAYING, turn }))).toBe(SETTINGS_PHASE.AWAITING_SPIN);
    expect(settingsPhaseOf(room({ status: ROOM_STATUS.PLAYING, turn: { ...turn, phase: TURN_PHASE.PROMPT } }))).toBe(SETTINGS_PHASE.LOCKED);
  });
});

describe("isGameStart (when the Kasam oath is shown)", () => {
  const turn = { id: 1, phase: TURN_PHASE.AWAITING_SPIN, spinnerId: null, targetId: null, spin: null, promptType: null, prompt: null, skipsLeft: 2, passesLeft: 1, respinsLeft: 1, promptEndsAt: null, promptLeftMs: null, timedOut: false, askedBy: null, holdEndsAt: null };
  it("is true only at the first turn, before anyone has spun, in a running game", () => {
    expect(isGameStart(room({ status: ROOM_STATUS.PLAYING, turn }))).toBe(true);
  });
  it("is false in the lobby, later in the game and for someone who reloads mid-game", () => {
    expect(isGameStart(room())).toBe(false);
    expect(isGameStart(room({ status: ROOM_STATUS.PLAYING, turn: { ...turn, id: 2 } }))).toBe(false);
    expect(isGameStart(room({ status: ROOM_STATUS.PLAYING, turn: { ...turn, phase: TURN_PHASE.SPINNING } }))).toBe(false);
    expect(isGameStart(room({ status: ROOM_STATUS.ENDED, turn }))).toBe(false);
  });
});

describe("startBlocker", () => {
  it("asks a remote room to wait for people and a shared-screen room to add seats", () => {
    const alone = [player("host", 0, { isHost: true })];
    expect(startBlocker(room({ players: alone }))).toMatch(/1 more player/);
    expect(startBlocker(room({ players: alone, mode: ROOM_MODE.LOCAL }))).toMatch(/1 more seat/);
    expect(startBlocker(room({ players: [] }))).toMatch(/2 more players/);
  });
  it("allows starting with two or more and not after the game began", () => {
    expect(startBlocker(room())).toBeNull();
    expect(startBlocker(room({ status: ROOM_STATUS.PLAYING }))).not.toBeNull();
  });
});

describe("canAddSeats", () => {
  const cases: Array<[RoomMode, string, boolean]> = [
    [ROOM_MODE.REMOTE, "host", false],
    [ROOM_MODE.LOCAL, "host", true],
    [ROOM_MODE.LOCAL, "amy", false],
    [ROOM_MODE.MIXED, "amy", true],
  ];
  it.each(cases)("%s room, %s -> %s", (mode, viewer, expected) => {
    expect(canAddSeats(room({ mode }), viewer)).toBe(expected);
  });
  it("is false for someone with no seat", () => {
    expect(canAddSeats(room({ mode: ROOM_MODE.MIXED }), null)).toBe(false);
  });
});

describe("actionsFor", () => {
  const seat = player("seat1", 2, { kind: PLAYER_KIND.LOCAL, controllerId: "amy" });
  const world = room({ players: [player("host", 0, { isHost: true }), player("amy", 1), seat, player("bob", 3, { online: false })] });
  it("lets the host kick or promote an online device player", () => {
    expect(actionsFor(world, "host", player("amy", 1))).toEqual([PLAYER_ACTION.MAKE_HOST, PLAYER_ACTION.KICK]);
  });
  it("does not offer promoting someone who is offline", () => {
    expect(actionsFor(world, "host", player("bob", 3, { online: false }))).toEqual([PLAYER_ACTION.KICK]);
  });
  it("lets the host or the controller remove a shared-screen seat, and nobody else", () => {
    expect(actionsFor(world, "host", seat)).toEqual([PLAYER_ACTION.REMOVE_SEAT]);
    expect(actionsFor(world, "amy", seat)).toEqual([PLAYER_ACTION.REMOVE_SEAT]);
    expect(actionsFor(world, "bob", seat)).toEqual([]);
  });
  it("offers nothing to guests about other guests, and nothing about yourself", () => {
    expect(actionsFor(world, "amy", player("bob", 3))).toEqual([]);
    expect(actionsFor(world, "host", player("host", 0))).toEqual([]);
    expect(actionsFor(world, null, player("amy", 1))).toEqual([]);
  });
});

describe("small helpers", () => {
  it("orders by seat and finds initials, including emoji and blanks", () => {
    expect(bySeat([player("b", 2), player("a", 1)]).map((p) => p.id)).toEqual(["a", "b"]);
    expect(initialOf("riya")).toBe("R");
    expect(initialOf("  éva")).toBe("É");
    expect(initialOf("😀 fun")).toBe("😀");
    expect(initialOf("   ")).toBe("?");
  });
  it("spreads sixteen colours around the wheel", () => {
    const hues = Array.from({ length: 16 }, (_, color) => playerHue(color));
    expect(new Set(hues).size).toBe(16);
    expect(hues.every((hue) => hue >= 0 && hue < 360)).toBe(true);
    expect(playerHue(16)).toBe(playerHue(0));
    expect(playerHue(-1)).toBe(playerHue(15));
  });
  it("gives the first players clearly different colours", () => {
    const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    for (const [count, least] of [[2, 170], [4, 85], [8, 40]] as const) {
      const hues = Array.from({ length: count }, (_, color) => playerHue(color));
      const closest = Math.min(...hues.flatMap((a, i) => hues.slice(i + 1).map((b) => apart(a, b))));
      expect(closest).toBeGreaterThanOrEqual(least);
    }
  });
  it("counts seats left", () => {
    expect(seatsLeft(room())).toBe(6);
    expect(seatsLeft(room({ settings: { ...defaultSettings(), maxPlayers: 2 } }))).toBe(0);
  });
});
