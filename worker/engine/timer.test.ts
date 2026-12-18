import { describe, expect, it } from "vitest";
import { PROMPT_TYPE, ROOM_STATUS, TURN_OUTCOME, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { NOTICE_CODE } from "@shared/protocol/notices";
import { DEADLINE_TYPE, EFFECT_TYPE } from "./enums";
import { deadlines } from "./index";
import { buildSnapshot } from "./snapshot";
import { TestGame, type TestGameOptions } from "./testkit";
import type { EngineResult, Player } from "./types";

const SECONDS = 30;
const MS = SECONDS * 1000;
const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);

/** A started game whose current target has just chosen a prompt. */
function promptGame(timerSec: number = SECONDS, options: TestGameOptions = {}) {
  const game = new TestGame({ ...options, settings: { turnTimerSec: timerSec as 30, ...options.settings } });
  const guestIds = game.addPlayers(2);
  game.start();
  const target: Player = game.spinAndReveal();
  game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
  return { game, guestIds, target };
}

const timeUpNotices = (game: TestGame) =>
  game.lastEffects.filter((effect) => effect.type === EFFECT_TYPE.NOTICE && effect.code === NOTICE_CODE.TURN_TIME_UP);

describe("prompt timer", () => {
  it("is off by default: no end time, no deadline", () => {
    const { game } = promptGame(0);
    expect(game.state.turn).toMatchObject({ promptEndsAt: null, promptLeftMs: null, timedOut: false });
    expect(deadlines(game.state).some((deadline) => deadline.type === DEADLINE_TYPE.PROMPT_TIME)).toBe(false);
  });

  it("starts when the prompt is drawn and arms a deadline", () => {
    const { game } = promptGame();
    expect(game.state.turn!.promptEndsAt).toBe(game.now + MS);
    expect(deadlines(game.state)).toContainEqual({ type: DEADLINE_TYPE.PROMPT_TIME, at: game.now + MS });
  });

  it("shows the end time in the snapshot", () => {
    const { game } = promptGame();
    const turn = buildSnapshot(game.state, game.now).turn!;
    expect(turn).toMatchObject({ promptEndsAt: game.now + MS, promptLeftMs: null, timedOut: false });
  });

  it("runs out without ending the turn: everyone is told and the host decides", () => {
    const { game, target } = promptGame();
    game.advanceAndTick(MS);
    const turn = game.state.turn!;
    expect(turn).toMatchObject({ phase: TURN_PHASE.PROMPT, timedOut: true, promptEndsAt: null });
    expect(game.state.lastResult).toBeNull();
    expect(timeUpNotices(game)).toHaveLength(1);
    expect(timeUpNotices(game)[0]).toMatchObject({ params: { nickname: target.nickname } });
    expect(deadlines(game.state).some((deadline) => deadline.type === DEADLINE_TYPE.PROMPT_TIME)).toBe(false);
  });

  it("does not fire early", () => {
    const { game } = promptGame();
    game.advanceAndTick(MS - 1);
    expect(game.state.turn!.timedOut).toBe(false);
  });

  it("is noticed by a command that arrives before the alarm does", () => {
    const { game, target } = promptGame();
    game.advance(MS);
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_SKIP))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("is restarted by Skip, which gets a new question and a full clock", () => {
    const { game, target } = promptGame();
    game.advance(MS - 5000);
    const before = game.state.turn!.prompt!.id;
    game.must(game.command(target.id, COMMAND_TYPE.TURN_SKIP));
    expect(game.state.turn!.prompt!.id).not.toBe(before);
    expect(game.state.turn!.promptEndsAt).toBe(game.now + MS);
  });

  it("removes Skip once time is up, but the player can still finish or pass", () => {
    const { game, target } = promptGame();
    game.advanceAndTick(MS);
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_SKIP))).toBe(ERROR_CODE.NOT_ALLOWED);
    game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));
    expect(game.state.lastResult).toMatchObject({ targetId: target.id, outcome: TURN_OUTCOME.DONE });
  });

  it("lets the host pass for the player after time is up, but not before", () => {
    const { game, target, guestIds } = promptGame();
    const bystander = guestIds.find((id) => id !== target.id) ?? game.hostId;
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_PASS))).toBe(
      target.id === game.hostId ? "OK" : ERROR_CODE.NOT_ALLOWED,
    );
    if (target.id === game.hostId) return;
    game.advanceAndTick(MS);
    if (bystander !== game.hostId) expect(errorCode(game.command(bystander, COMMAND_TYPE.TURN_PASS))).toBe(ERROR_CODE.NOT_ALLOWED);
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_PASS));
    expect(game.state.lastResult).toMatchObject({ targetId: target.id, outcome: TURN_OUTCOME.PASSED });
  });

  it("lets the host mark the turn done after time is up", () => {
    const { game, target } = promptGame();
    game.advanceAndTick(MS);
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_DONE));
    expect(game.state.lastResult).toMatchObject({ targetId: target.id, outcome: TURN_OUTCOME.DONE });
  });

  it("is frozen by a pause and carries on with the time that was left", () => {
    const { game } = promptGame();
    game.advance(10_000);
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE));
    const paused = game.state.turn!;
    expect(paused).toMatchObject({ promptEndsAt: null, promptLeftMs: MS - 10_000, timedOut: false });
    expect(deadlines(game.state).some((deadline) => deadline.type === DEADLINE_TYPE.PROMPT_TIME)).toBe(false);
    expect(buildSnapshot(game.state, game.now).turn).toMatchObject({ promptEndsAt: null, promptLeftMs: MS - 10_000 });

    game.advanceAndTick(10 * 60_000);
    expect(game.state.turn!.timedOut).toBe(false);

    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_RESUME));
    expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
    expect(game.state.turn).toMatchObject({ promptEndsAt: game.now + MS - 10_000, promptLeftMs: null });
  });

  it("starts the next turn without a clock", () => {
    const { game, target } = promptGame();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));
    expect(game.state.turn).toMatchObject({ phase: TURN_PHASE.AWAITING_SPIN, promptEndsAt: null, promptLeftMs: null, timedOut: false });
  });

  it("restarts its clock for every new prompt", () => {
    const { game, target } = promptGame();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));
    game.advance(60_000);
    const next = game.spinAndReveal();
    game.must(game.command(next.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }));
    expect(game.state.turn!.promptEndsAt).toBe(game.now + MS);
  });
});
