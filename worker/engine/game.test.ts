import { describe, expect, it } from "vitest";
import { IDEMPOTENCY_RING_SIZE } from "@shared/game/constants";
import { DECK_ID, PLAYER_KIND, ROOM_MODE, ROOM_STATUS, SPINNER, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE, type Command } from "@shared/protocol/commands";
import { ERROR_CODE, ERROR_DETAIL } from "@shared/protocol/errors";
import { EFFECT_TYPE, NOTICE_CODE, NOTICE_PARAM } from "./enums";
import { TestGame } from "./testkit";
import type { EngineResult } from "./types";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);

function lobbyOf(guests = 2) {
  const game = new TestGame();
  const guestIds = game.addPlayers(guests);
  return { game, guestIds };
}

describe("settings", () => {
  it("lets the host change them in the lobby and announces what changed", () => {
    const { game } = lobbyOf();
    const result = game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, {
      patch: { spinner: SPINNER.PEN, deck: DECK_ID.FRIENDS_BOLD },
    });
    expect(result.ok).toBe(true);
    expect(game.state.settings).toMatchObject({ spinner: SPINNER.PEN, deck: DECK_ID.FRIENDS_BOLD });
    const notice = game.lastEffects.find((effect) => effect.type === EFFECT_TYPE.NOTICE);
    expect(notice).toMatchObject({ code: NOTICE_CODE.SETTINGS_CHANGED });
    const fields = (notice as { params: Record<string, string> }).params[NOTICE_PARAM.FIELDS]!.split(",");
    // switching decks also resets the difficulty levels to the new deck's defaults
    expect(fields.sort()).toEqual(["deck", "difficulties", "spinner"]);
  });

  it("is host-only", () => {
    const { game, guestIds } = lobbyOf();
    expect(errorCode(game.command(guestIds[0]!, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { spinner: SPINNER.PEN } }))).toBe(
      ERROR_CODE.NOT_HOST,
    );
  });

  it("is locked while a turn is under way, but open between turns", () => {
    const { game } = lobbyOf();
    game.start();
    const patch = { patch: { spinner: SPINNER.WHEEL } };
    expect(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, patch).ok).toBe(true);

    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    const locked = game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { spinner: SPINNER.BOTTLE } });
    expect(locked).toMatchObject({ ok: false, error: { code: ERROR_CODE.INVALID_PHASE, details: { [ERROR_DETAIL.FIELDS]: ["spinner"] } } });
    expect(game.state.settings.spinner).toBe(SPINNER.WHEEL);
  });

  it("allows the always-editable settings at any time", () => {
    const { game } = lobbyOf();
    game.start();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    expect(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { lateJoin: false } }).ok).toBe(true);
    expect(game.state.settings.lateJoin).toBe(false);
  });

  it("allows changes while paused", () => {
    const { game } = lobbyOf();
    game.start();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE));
    expect(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { deck: DECK_ID.GROUP_NORMAL } }).ok).toBe(true);
  });

  it("rejects invalid values and adult decks in a non-18+ room, leaving the settings alone", () => {
    const { game } = lobbyOf();
    const before = structuredClone(game.state.settings);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { deck: DECK_ID.COUPLES_BOLD } }))).toBe(
      ERROR_CODE.INVALID_PAYLOAD,
    );
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { maxPlayers: 3 } }))).toBe("OK");
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { maxPlayers: 1 } }))).toBe(
      ERROR_CODE.INVALID_PAYLOAD,
    );
    expect(game.state.settings).toEqual({ ...before, maxPlayers: 3 });
  });

  it("does not let max players drop below the current head count", () => {
    const { game } = lobbyOf(3);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { maxPlayers: 3 } }))).toBe(
      ERROR_CODE.INVALID_PAYLOAD,
    );
  });

  it("allows an adult deck in an 18+ room", () => {
    const game = new TestGame({ isAdult: true });
    game.addPlayers(1);
    expect(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { deck: DECK_ID.COUPLES_BOLD } }).ok).toBe(true);
  });

  it("treats an unchanged value as no change at all", () => {
    const { game } = lobbyOf();
    const { spinner } = game.state.settings;
    const result = game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { spinner } });
    expect(result.ok && result.effects).toEqual([]);
  });
});

describe("start", () => {
  it("needs the host and at least two players", () => {
    const solo = new TestGame();
    expect(errorCode(solo.command(solo.hostId, COMMAND_TYPE.GAME_START))).toBe(ERROR_CODE.NOT_ENOUGH_PLAYERS);
    const { game, guestIds } = lobbyOf(1);
    expect(errorCode(game.command(guestIds[0]!, COMMAND_TYPE.GAME_START))).toBe(ERROR_CODE.NOT_HOST);
    expect(game.command(game.hostId, COMMAND_TYPE.GAME_START).ok).toBe(true);
  });

  it("opens turn 1 and says so", () => {
    const { game } = lobbyOf();
    game.start();
    expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
    expect(game.state.turn).toMatchObject({ id: 1, phase: TURN_PHASE.AWAITING_SPIN });
    expect(game.lastEffects).toContainEqual({ type: EFFECT_TYPE.NOTICE, code: NOTICE_CODE.GAME_STARTED });
  });

  it("cannot start twice", () => {
    const { game } = lobbyOf();
    game.start();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.GAME_START))).toBe(ERROR_CODE.INVALID_PHASE);
  });
});

describe("pause, resume and end", () => {
  it("pauses and resumes a game, keeping the turn", () => {
    const { game } = lobbyOf();
    game.start();
    const target = game.spinAndReveal();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE));
    expect(game.state.status).toBe(ROOM_STATUS.PAUSED);
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_PASS))).toBe(ERROR_CODE.INVALID_PHASE);
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_RESUME));
    expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
    expect(game.command(target.id, COMMAND_TYPE.TURN_PASS).ok).toBe(true);
  });

  it("only works in the right state and only for the host", () => {
    const { game, guestIds } = lobbyOf();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE))).toBe(ERROR_CODE.INVALID_PHASE);
    game.start();
    expect(errorCode(game.command(guestIds[0]!, COMMAND_TYPE.GAME_PAUSE))).toBe(ERROR_CODE.NOT_HOST);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.GAME_RESUME))).toBe(ERROR_CODE.INVALID_PHASE);
  });

  it("will not resume with too few players", () => {
    const { game, guestIds } = lobbyOf(1);
    game.start();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE));
    game.must(game.command(guestIds[0]!, COMMAND_TYPE.ROOM_LEAVE));
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.GAME_RESUME))).toBe(ERROR_CODE.NOT_ENOUGH_PLAYERS);
  });

  it("ends a running or paused game, dropping the turn", () => {
    const { game } = lobbyOf();
    game.start();
    game.playTurn();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_END));
    expect(game.state).toMatchObject({ status: ROOM_STATUS.ENDED, turn: null, endedAt: game.now });

    const paused = lobbyOf().game;
    paused.start();
    paused.must(paused.command(paused.hostId, COMMAND_TYPE.GAME_PAUSE));
    expect(paused.command(paused.hostId, COMMAND_TYPE.GAME_END).ok).toBe(true);
    expect(errorCode(paused.command(paused.hostId, COMMAND_TYPE.GAME_END))).toBe(ERROR_CODE.INVALID_PHASE);
  });

  it("cannot end a game that has not started", () => {
    const { game } = lobbyOf();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.GAME_END))).toBe(ERROR_CODE.INVALID_PHASE);
  });
});

describe("play again", () => {
  it("returns to the lobby with the same players, clean stats and a fresh prompt pool", () => {
    const { game } = lobbyOf();
    game.start();
    for (let i = 0; i < 4; i++) game.playTurn();
    expect(game.state.usedPrompts.length).toBeGreaterThan(0);
    const names = game.state.players.map((player) => player.nickname);
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_END));
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PLAY_AGAIN));

    expect(game.state).toMatchObject({ status: ROOM_STATUS.LOBBY, turn: null, turnCounter: 0, lastResult: null, usedPrompts: [], endedAt: null });
    expect(game.state.players.map((player) => player.nickname)).toEqual(names);
    expect(game.state.players.every((player) => player.stats.turns === 0 && player.stats.done === 0)).toBe(true);

    game.start();
    expect(game.state.turn!.id).toBe(1);
  });

  it("is only possible after the game ended, and only for the host", () => {
    const { game, guestIds } = lobbyOf();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.GAME_PLAY_AGAIN))).toBe(ERROR_CODE.INVALID_PHASE);
    game.start();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_END));
    expect(errorCode(game.command(guestIds[0]!, COMMAND_TYPE.GAME_PLAY_AGAIN))).toBe(ERROR_CODE.NOT_HOST);
  });
});

describe("idempotency", () => {
  const pause = (cmdId = "cmd-dup-000001"): Command => ({ type: COMMAND_TYPE.GAME_PAUSE, cmdId });

  it("applies a repeated command once and says it was a duplicate", () => {
    const { game } = lobbyOf();
    game.start();
    const first = game.resend(game.hostId, pause());
    const after = game.state;
    const second = game.resend(game.hostId, pause());
    expect(first).toMatchObject({ ok: true, changed: true, duplicate: false });
    expect(second).toMatchObject({ ok: true, changed: false, duplicate: true, effects: [] });
    expect(game.state).toBe(after);
  });

  it("answers a retry with success even though running the command again would now fail", () => {
    const { game } = lobbyOf();
    game.start();
    game.resend(game.hostId, pause());
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE))).toBe(ERROR_CODE.INVALID_PHASE);
    expect(game.resend(game.hostId, pause()).ok).toBe(true);
  });

  it("does not remember a rejected command, so the same id can be tried again later", () => {
    const { game, guestIds } = lobbyOf();
    game.start();
    const cmd = pause("cmd-retry-00001");
    expect(errorCode(game.resend(guestIds[0]!, cmd))).toBe(ERROR_CODE.NOT_HOST);
    game.must(game.command(game.hostId, COMMAND_TYPE.HOST_TRANSFER, { playerId: guestIds[0] }));
    expect(game.resend(guestIds[0]!, cmd)).toMatchObject({ ok: true, duplicate: false });
  });

  it("scopes command ids to the player who sent them", () => {
    const { game, guestIds } = lobbyOf();
    const cmd: Command = { type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, cmdId: "cmd-shared-0001", patch: {} };
    game.resend(game.hostId, cmd);
    expect(errorCode(game.resend(guestIds[0]!, cmd))).toBe(ERROR_CODE.NOT_HOST);
  });

  it("remembers only the most recent commands", () => {
    const { game } = lobbyOf();
    const send = (n: number) =>
      game.resend(game.hostId, { type: COMMAND_TYPE.ROOM_UPDATE_SETTINGS, cmdId: `cmd-ring-${String(n).padStart(5, "0")}`, patch: {} });
    for (let n = 0; n < IDEMPOTENCY_RING_SIZE + 6; n++) send(n);
    expect(game.state.recentCmds).toHaveLength(IDEMPOTENCY_RING_SIZE);
    expect(send(IDEMPOTENCY_RING_SIZE + 5)).toMatchObject({ duplicate: true });
    expect(send(0)).toMatchObject({ ok: true, duplicate: false });
  });
});

describe("purity", () => {
  it("never modifies the state it was given, on success or failure", () => {
    const { game, guestIds } = lobbyOf();
    game.start();
    const attempts: Array<() => EngineResult> = [
      () => game.command(game.hostId, COMMAND_TYPE.TURN_SPIN),
      () => game.command(guestIds[0]!, COMMAND_TYPE.GAME_END),
      () => game.presence(guestIds[0]!, false),
      () => game.join("Newcomer"),
      () => game.advanceAndTick(5000),
    ];
    for (const attempt of attempts) {
      const before = game.state;
      const snapshot = structuredClone(before);
      attempt();
      expect(before).toEqual(snapshot);
    }
  });

  it("returns the very same state object when nothing changed", () => {
    const { game } = lobbyOf();
    const before = game.state;
    const result = game.tick();
    expect(result).toMatchObject({ ok: true, changed: false });
    expect(game.state).toBe(before);
  });

  it("bumps the version by exactly one per accepted change", () => {
    const { game } = lobbyOf();
    const start = game.state.version;
    game.start();
    expect(game.state.version).toBe(start + 1);
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    expect(game.state.version).toBe(start + 2);
  });

  it("keeps the version and the state when a command is rejected", () => {
    const { game, guestIds } = lobbyOf();
    const before = game.state;
    expect(errorCode(game.command(guestIds[0]!, COMMAND_TYPE.GAME_START))).toBe(ERROR_CODE.NOT_HOST);
    expect(game.state).toBe(before);
  });

  it("rejects commands sent in the name of a shared-screen seat, which has no connection of its own", () => {
    const game = new TestGame({ mode: ROOM_MODE.MIXED });
    game.must(game.command(game.hostId, COMMAND_TYPE.SEAT_ADD, { nickname: "Sam" }));
    const seat = game.state.players.find((player) => player.kind === PLAYER_KIND.LOCAL)!;
    const before = game.state;
    expect(errorCode(game.command(seat.id, COMMAND_TYPE.SEAT_ADD, { nickname: "Nested" }))).toBe(ERROR_CODE.NOT_ALLOWED);
    expect(game.state).toBe(before);
  });

  it("rejects commands from someone who is not in the room", () => {
    const { game } = lobbyOf();
    expect(errorCode(game.command("ghost", COMMAND_TYPE.GAME_START))).toBe(ERROR_CODE.PLAYER_NOT_FOUND);
  });
});
