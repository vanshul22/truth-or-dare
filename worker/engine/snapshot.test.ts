import { describe, expect, it } from "vitest";
import { PLAYER_KIND, PROMPT_TYPE, ROOM_MODE, ROOM_STATUS, SKIP_UNLIMITED, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { buildSnapshot } from "./snapshot";
import { TestGame } from "./testkit";

function started(options: ConstructorParameters<typeof TestGame>[0] = {}) {
  const game = new TestGame(options);
  const guestIds = game.addPlayers(2);
  game.start();
  return { game, guestIds };
}

describe("buildSnapshot", () => {
  it("describes the room for clients, in seat order, with the host marked", () => {
    const { game, guestIds } = started();
    const snapshot = buildSnapshot(game.state, game.now);
    expect(snapshot).toMatchObject({
      version: game.state.version,
      code: game.state.code,
      status: ROOM_STATUS.PLAYING,
      hostId: game.hostId,
      serverNow: game.now,
    });
    expect(snapshot.players.map((player) => player.id)).toEqual([game.hostId, ...guestIds]);
    expect(snapshot.players.map((player) => player.isHost)).toEqual([true, false, false]);
    expect(snapshot.expiresAt).toBeGreaterThan(game.now);
  });

  it("never contains device hashes, the idempotency ring or the no-repeat list", () => {
    const { game } = started();
    game.playTurn();
    const json = JSON.stringify(buildSnapshot(game.state, game.now));
    expect(json).not.toContain("deviceHash");
    expect(json).not.toContain("device-");
    expect(json).not.toContain("recentCmds");
    expect(json).not.toContain("usedPrompts");
    expect(json).not.toContain("cmd-0");
  });

  it("exposes only the current prompt, never the pool", () => {
    const { game } = started();
    const target = game.spinAndReveal();
    expect(buildSnapshot(game.state, game.now).turn!.prompt).toBeNull();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }));
    const turn = buildSnapshot(game.state, game.now).turn!;
    expect(turn.prompt).toEqual({
      id: game.state.turn!.prompt!.id,
      text: game.state.turn!.prompt!.text,
      hinglish: game.state.turn!.prompt!.hinglish,
      type: PROMPT_TYPE.DARE,
      answer: null,
    });
    expect(Object.keys(turn.prompt!).sort()).toEqual(["answer", "hinglish", "id", "text", "type"]);
  });

  it("reports the choosing phase as soon as the reveal time passes, before any input settles it", () => {
    const { game } = started();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    const spin = game.state.turn!.spin!;
    expect(buildSnapshot(game.state, spin.revealAt - 1).turn!.phase).toBe(TURN_PHASE.SPINNING);
    expect(buildSnapshot(game.state, spin.revealAt).turn!.phase).toBe(TURN_PHASE.CHOOSING);
    expect(game.state.turn!.phase).toBe(TURN_PHASE.SPINNING); // the state itself is untouched
  });

  it("shares the spin geometry so every device draws the same animation", () => {
    const { game } = started();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    const { spin } = buildSnapshot(game.state, game.now).turn!;
    expect(spin).toEqual({
      seatIds: game.state.turn!.spin!.seatIds,
      startAt: game.state.turn!.spin!.startAt,
      revealAt: game.state.turn!.spin!.revealAt,
      finalAngle: game.state.turn!.spin!.finalAngle,
    });
  });

  it("counts down the remaining skips and re-spins", () => {
    const { game } = started({ settings: { skipsPerGame: 2, respinsPerTurn: 1 } });
    const target = game.spinAndReveal();
    expect(buildSnapshot(game.state, game.now).turn).toMatchObject({ skipsLeft: 2, respinsLeft: 1 });
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    game.must(game.command(target.id, COMMAND_TYPE.TURN_SKIP));
    expect(buildSnapshot(game.state, game.now).turn!.skipsLeft).toBe(1);
  });

  it("uses null for unlimited skips", () => {
    const { game } = started({ settings: { skipsPerGame: SKIP_UNLIMITED } });
    expect(buildSnapshot(game.state, game.now).turn!.skipsLeft).toBeNull();
  });

  it("hides pass counts when the host turned them off, without touching the real stats", () => {
    const { game } = started({ settings: { showPassCounts: false } });
    const target = game.playTurn("passed");
    const hidden = buildSnapshot(game.state, game.now).players.find((player) => player.id === target.id)!;
    expect(hidden.stats.passed).toBe(0);
    expect(hidden.stats.turns).toBe(1);
    expect(game.player(target.id).stats.passed).toBe(1);

    game.must(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { showPassCounts: true } }));
    expect(buildSnapshot(game.state, game.now).players.find((player) => player.id === target.id)!.stats.passed).toBe(1);
  });

  it("shows a shared-screen seat as online exactly when its device is", () => {
    const game = new TestGame({ mode: ROOM_MODE.MIXED });
    const [guest] = game.addPlayers(1);
    game.must(game.command(guest!, COMMAND_TYPE.SEAT_ADD, { nickname: "Kid" }));
    const seatOf = () => buildSnapshot(game.state, game.now).players.find((player) => player.kind === PLAYER_KIND.LOCAL)!;
    expect(seatOf()).toMatchObject({ online: true, controllerId: guest });
    game.presence(guest!, false);
    expect(seatOf().online).toBe(false);
  });

  it("has no turn once the game has ended, but keeps the last result", () => {
    const { game } = started();
    game.playTurn();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_END));
    const snapshot = buildSnapshot(game.state, game.now);
    expect(snapshot.turn).toBeNull();
    expect(snapshot.lastResult).not.toBeNull();
  });

  it("is a copy: changing it cannot change the room", () => {
    const { game } = started();
    const snapshot = buildSnapshot(game.state, game.now);
    snapshot.players[0]!.nickname = "Hacked";
    snapshot.settings.difficulties.length = 0;
    snapshot.players[0]!.stats.turns = 99;
    expect(game.state.players[0]!.nickname).not.toBe("Hacked");
    expect(game.state.settings.difficulties.length).toBeGreaterThan(0);
    expect(game.state.players[0]!.stats.turns).toBe(0);
  });

  it("survives a JSON round trip unchanged", () => {
    const { game } = started();
    game.spinAndReveal();
    const snapshot = buildSnapshot(game.state, game.now);
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });
});
