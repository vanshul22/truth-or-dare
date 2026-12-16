import { describe, expect, it } from "vitest";
import {
  ABSENT_AFTER_MS,
  EXPIRY_AFTER_ENDED_MS,
  EXPIRY_HARD_MS,
  EXPIRY_IDLE_MS,
  EXPIRY_NO_SOCKETS_MS,
  HOST_GRACE_MS,
} from "@shared/game/constants";
import { PAUSE_REASON, PLAYER_KIND, ROOM_MODE, ROOM_STATUS, SELECTION_MODE, TURN_OUTCOME, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { deadlines, nextDeadline } from "./index";
import { DEADLINE_TYPE, EFFECT_TYPE, NOTICE_CODE, NOTICE_PARAM } from "./enums";
import { TestGame } from "./testkit";
import type { Effect } from "./types";

const noticeCodes = (effects: Effect[]) =>
  effects.flatMap((effect) => (effect.type === EFFECT_TYPE.NOTICE ? [effect.code] : []));
const noticeOf = (effects: Effect[], code: string) =>
  effects.find((effect) => effect.type === EFFECT_TYPE.NOTICE && effect.code === code);

describe("presence", () => {
  it("records when a device goes offline and clears it when it returns", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.advance(1000);
    game.presence(guest!, false);
    expect(game.player(guest!)).toMatchObject({ online: false, offlineSince: game.now });
    game.advance(500);
    game.presence(guest!, true);
    expect(game.player(guest!)).toMatchObject({ online: true, offlineSince: null });
  });

  it("changes nothing for a repeat, an unknown player or a shared-screen seat", () => {
    const game = new TestGame({ mode: ROOM_MODE.LOCAL });
    game.must(game.command(game.hostId, COMMAND_TYPE.SEAT_ADD, { nickname: "Sam" }));
    const seat = game.state.players.find((player) => player.kind === PLAYER_KIND.LOCAL)!;
    const version = game.state.version;
    expect(game.presence(game.hostId, true)).toMatchObject({ ok: true, changed: false });
    expect(game.presence("nobody", false)).toMatchObject({ ok: true, changed: false });
    expect(game.presence(seat.id, false)).toMatchObject({ ok: true, changed: false });
    expect(game.state.version).toBe(version);
  });
});

describe("host promotion", () => {
  it("keeps the host for a grace period, then hands over to the earliest-joined connected device", () => {
    const game = new TestGame();
    const [first] = game.addPlayers(1);
    game.advance(1000);
    const [second] = game.addPlayers(1);
    game.start();

    game.presence(game.hostId, false);
    game.advanceAndTick(HOST_GRACE_MS - 1);
    expect(game.state.hostId).toBe(game.hostId);

    const result = game.advanceAndTick(1);
    expect(game.state.hostId).toBe(first);
    expect(noticeOf(result.ok ? result.effects : [], NOTICE_CODE.HOST_CHANGED)).toMatchObject({
      params: { [NOTICE_PARAM.PLAYER_ID]: first },
    });
    expect(second).not.toBe(first);
    expect(game.state.hostOfflineSince).toBeNull();
  });

  it("skips offline candidates", () => {
    const game = new TestGame();
    const [first, second] = game.addPlayers(2);
    game.advance(1000);
    game.presence(first!, false);
    game.presence(game.hostId, false);
    game.advanceAndTick(HOST_GRACE_MS);
    expect(game.state.hostId).toBe(second);
  });

  it("does nothing if the host comes back within the grace period", () => {
    const game = new TestGame();
    game.addPlayers(1);
    game.presence(game.hostId, false);
    game.advance(HOST_GRACE_MS - 1);
    game.presence(game.hostId, true);
    game.advanceAndTick(HOST_GRACE_MS * 2);
    expect(game.state.hostId).toBe(game.hostId);
    expect(game.state.hostOfflineSince).toBeNull();
  });

  it("makes a returning old host an ordinary player", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.presence(game.hostId, false);
    game.advanceAndTick(HOST_GRACE_MS);
    game.presence(game.hostId, true);
    expect(game.state.hostId).toBe(guest);
  });

  it("pauses the game when nobody is left to host, and gives the role to the first to return", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.start();
    game.presence(guest!, false);
    game.presence(game.hostId, false);
    const result = game.advanceAndTick(HOST_GRACE_MS);

    expect(game.state.hostId).toBeNull();
    expect(game.state.status).toBe(ROOM_STATUS.PAUSED);
    expect(noticeCodes(result.ok ? result.effects : [])).toEqual(
      expect.arrayContaining([NOTICE_CODE.HOST_NONE, NOTICE_CODE.GAME_PAUSED]),
    );

    game.presence(guest!, true);
    expect(game.state.hostId).toBe(guest);
    expect(game.state.status).toBe(ROOM_STATUS.PAUSED);
    expect(game.command(guest!, COMMAND_TYPE.GAME_RESUME).ok).toBe(true);
  });

  it("pauses a Local-mode game the moment the host disconnects", () => {
    const game = new TestGame({ mode: ROOM_MODE.LOCAL });
    game.must(game.command(game.hostId, COMMAND_TYPE.SEAT_ADD, { nickname: "Sam" }));
    game.start();
    const result = game.presence(game.hostId, false);
    expect(game.state.status).toBe(ROOM_STATUS.PAUSED);
    expect(noticeOf(result.ok ? result.effects : [], NOTICE_CODE.GAME_PAUSED)).toMatchObject({
      params: { [NOTICE_PARAM.REASON]: PAUSE_REASON.HOST_OFFLINE },
    });
  });

  it("does not pause a Remote game just because the host dropped", () => {
    const game = new TestGame();
    game.addPlayers(1);
    game.start();
    game.presence(game.hostId, false);
    expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
  });
});

describe("absent players", () => {
  function gameWithOfflineTarget() {
    const game = new TestGame({ settings: { selection: SELECTION_MODE.TURNWISE } });
    const [guest] = game.addPlayers(2);
    game.start();
    game.playTurn(); // host
    game.spinAndReveal(); // guest
    expect(game.state.turn!.targetId).toBe(guest);
    return { game, guest: guest! };
  }

  it("skips a target who stays offline for 60 seconds", () => {
    const { game, guest } = gameWithOfflineTarget();
    game.presence(guest, false);
    game.advanceAndTick(ABSENT_AFTER_MS - 1);
    expect(game.state.turn!.targetId).toBe(guest);

    const result = game.advanceAndTick(1);
    expect(game.state.lastResult).toMatchObject({ targetId: guest, outcome: TURN_OUTCOME.ABSENT });
    expect(game.player(guest).stats).toMatchObject({ absent: 1, passed: 0 });
    expect(game.state.turn!.phase).toBe(TURN_PHASE.AWAITING_SPIN);
    expect(noticeCodes(result.ok ? result.effects : [])).toContain(NOTICE_CODE.TURN_ABSENT);
  });

  it("forgives a target who comes back in time", () => {
    const { game, guest } = gameWithOfflineTarget();
    game.presence(guest, false);
    game.advance(ABSENT_AFTER_MS - 1);
    game.presence(guest, true);
    game.advanceAndTick(ABSENT_AFTER_MS * 2);
    expect(game.state.turn!.targetId).toBe(guest);
  });

  it("falls back to the host as spinner after an absent turn, and never picks the absentee", () => {
    const { game, guest } = gameWithOfflineTarget();
    game.presence(guest, false);
    game.advanceAndTick(ABSENT_AFTER_MS);
    expect(game.state.turn!.spinnerId).toBe(game.hostId);
    for (let i = 0; i < 20; i++) {
      const target = game.spinAndReveal();
      expect(target.id).not.toBe(guest);
      game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS));
    }
  });

  it("does not run while the game is paused, and restarts the clock on resume", () => {
    const { game, guest } = gameWithOfflineTarget();
    game.presence(guest, false);
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE));
    game.advanceAndTick(ABSENT_AFTER_MS * 2);
    expect(game.state.turn!.targetId).toBe(guest);

    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_RESUME));
    game.advanceAndTick(ABSENT_AFTER_MS - 1);
    expect(game.state.turn!.targetId).toBe(guest);
    game.advanceAndTick(1);
    expect(game.state.lastResult).toMatchObject({ outcome: TURN_OUTCOME.ABSENT });
  });

  it("applies to a shared-screen seat whose device is offline", () => {
    const game = new TestGame({ mode: ROOM_MODE.MIXED, settings: { selection: SELECTION_MODE.TURNWISE } });
    const [guest] = game.addPlayers(1);
    game.must(game.command(guest!, COMMAND_TYPE.SEAT_ADD, { nickname: "Kid" }));
    const seat = game.state.players.find((player) => player.kind === PLAYER_KIND.LOCAL)!;
    game.start();
    game.playTurn();
    game.playTurn();
    const target = game.spinAndReveal();
    expect(target.id).toBe(seat.id);
    game.presence(guest!, false);
    game.advanceAndTick(ABSENT_AFTER_MS);
    expect(game.state.lastResult).toMatchObject({ targetId: seat.id, outcome: TURN_OUTCOME.ABSENT });
  });
});

describe("deadlines", () => {
  it("lists what the single alarm must wake up for", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.start();
    expect(deadlines(game.state).map((deadline) => deadline.type)).toEqual([DEADLINE_TYPE.EXPIRE]);

    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    const revealAt = game.state.turn!.spin!.revealAt;
    expect(deadlines(game.state)).toContainEqual({ type: DEADLINE_TYPE.REVEAL, at: revealAt });

    game.presence(game.hostId, false);
    const types = deadlines(game.state).map((deadline) => deadline.type);
    expect(types).toContain(DEADLINE_TYPE.HOST_GRACE);
    expect(guest).toBeDefined();
    expect(nextDeadline(game.state)).toBe(Math.min(...deadlines(game.state).map((deadline) => deadline.at)));
  });

  it("includes the absence deadline for an offline target", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.start();
    let target = game.spinAndReveal();
    while (target.id !== guest) {
      game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS));
      target = game.spinAndReveal();
    }
    game.presence(guest!, false);
    expect(deadlines(game.state)).toContainEqual({ type: DEADLINE_TYPE.ABSENT, at: game.now + ABSENT_AFTER_MS, playerId: guest });
  });

  it("is empty once the room has expired", () => {
    const game = new TestGame();
    game.advanceAndTick(EXPIRY_IDLE_MS);
    expect(game.state.status).toBe(ROOM_STATUS.EXPIRED);
    expect(deadlines(game.state)).toEqual([]);
    expect(nextDeadline(game.state)).toBeNull();
  });
});

describe("expiry", () => {
  it("closes an idle lobby after 30 minutes", () => {
    const game = new TestGame();
    game.advanceAndTick(EXPIRY_IDLE_MS - 1);
    expect(game.state.status).toBe(ROOM_STATUS.LOBBY);
    const result = game.advanceAndTick(1);
    expect(game.state.status).toBe(ROOM_STATUS.EXPIRED);
    expect(result.ok && result.effects).toContainEqual({ type: EFFECT_TYPE.EXPIRED });
  });

  it("counts activity: a command pushes the deadline back", () => {
    const game = new TestGame();
    game.addPlayers(1);
    game.advance(EXPIRY_IDLE_MS - 1000);
    game.must(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: {} }));
    game.advanceAndTick(EXPIRY_IDLE_MS - 1);
    expect(game.state.status).toBe(ROOM_STATUS.LOBBY);
    game.advanceAndTick(1);
    expect(game.state.status).toBe(ROOM_STATUS.EXPIRED);
  });

  it("does not expire a running game for being idle", () => {
    const game = new TestGame();
    game.addPlayers(1);
    game.start();
    game.advanceAndTick(EXPIRY_IDLE_MS * 4);
    expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
  });

  it("closes a paused game that nobody resumes", () => {
    const game = new TestGame();
    game.addPlayers(1);
    game.start();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE));
    game.advanceAndTick(EXPIRY_IDLE_MS);
    expect(game.state.status).toBe(ROOM_STATUS.EXPIRED);
  });

  it("closes a room with nobody connected after 10 minutes", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.start();
    game.presence(guest!, false);
    game.presence(game.hostId, false);
    game.advanceAndTick(EXPIRY_NO_SOCKETS_MS - 1);
    expect(game.state.status).not.toBe(ROOM_STATUS.EXPIRED);
    game.advanceAndTick(1);
    expect(game.state.status).toBe(ROOM_STATUS.EXPIRED);
  });

  it("does not close the room if someone reconnects in time", () => {
    const game = new TestGame();
    game.presence(game.hostId, false);
    game.advance(EXPIRY_NO_SOCKETS_MS - 1);
    game.presence(game.hostId, true);
    game.advanceAndTick(EXPIRY_NO_SOCKETS_MS - 1);
    expect(game.state.status).toBe(ROOM_STATUS.LOBBY);
    expect(game.state.allOfflineSince).toBeNull();
  });

  it("closes an ended game after 15 minutes", () => {
    const game = new TestGame();
    game.addPlayers(1);
    game.start();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_END));
    game.advanceAndTick(EXPIRY_AFTER_ENDED_MS - 1);
    expect(game.state.status).toBe(ROOM_STATUS.ENDED);
    game.advanceAndTick(1);
    expect(game.state.status).toBe(ROOM_STATUS.EXPIRED);
  });

  it("closes every room after 12 hours, however busy", () => {
    const game = new TestGame();
    game.addPlayers(1);
    game.start();
    const step = 10 * 60_000;
    for (let elapsed = 0; elapsed < EXPIRY_HARD_MS - step; elapsed += step) {
      game.advance(step);
      game.must(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: {} }));
    }
    expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
    game.advanceAndTick(step);
    expect(game.state.status).toBe(ROOM_STATUS.EXPIRED);
  });

  it("refuses commands and joins after expiry, and ignores later ticks", () => {
    const game = new TestGame();
    game.advanceAndTick(EXPIRY_IDLE_MS);
    const version = game.state.version;
    expect(game.command(game.hostId, COMMAND_TYPE.GAME_START)).toMatchObject({ ok: false, error: { code: ERROR_CODE.ROOM_EXPIRED } });
    expect(game.join("Late")).toMatchObject({ ok: false, error: { code: ERROR_CODE.ROOM_EXPIRED } });
    expect(game.advanceAndTick(EXPIRY_IDLE_MS)).toMatchObject({ ok: true, changed: false });
    expect(game.state.version).toBe(version);
  });
});
