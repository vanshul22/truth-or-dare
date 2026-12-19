import { describe, expect, it } from "vitest";
import {
  DECK_ID,
  PLAYER_KIND,
  PROMPT_AUDIENCE,
  PROMPT_TYPE,
  PROMPT_TYPE_RULE,
  ROOM_MODE,
  ROOM_STATUS,
  SELECTION_MODE,
  SKIP_UNLIMITED,
  TURN_OUTCOME,
  TURN_PHASE,
  WHO_CAN_SPIN,
} from "@shared/game/enums";
import { angleToSeatIndex } from "@shared/game/spin";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE, ERROR_DETAIL } from "@shared/protocol/errors";
import type { SettingsPatch } from "@shared/game/settings";
import { buildSnapshot } from "./snapshot";
import { fixturePrompts, TestGame, type TestGameOptions } from "./testkit";
import type { EngineResult } from "./types";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);

/** A started game with the host plus `guests` other devices. */
function startedGame(guests = 2, options: TestGameOptions = {}) {
  const game = new TestGame(options);
  const guestIds = game.addPlayers(guests);
  game.start();
  return { game, guestIds };
}

/** Spins until `playerId` is the target, passing for everyone else. */
function spinUntilTarget(game: TestGame, playerId: string): void {
  for (let attempt = 0; attempt < 200; attempt++) {
    const target = game.spinAndReveal();
    if (target.id === playerId) return;
    game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS));
  }
  throw new Error(`never reached ${playerId}`);
}

describe("starting a turn", () => {
  it("opens turn 1 waiting for the host to spin", () => {
    const { game } = startedGame();
    expect(game.state.turn).toMatchObject({
      id: 1,
      phase: TURN_PHASE.AWAITING_SPIN,
      spinnerId: game.hostId,
      targetId: null,
      spin: null,
      respinsUsed: 0,
    });
  });
});

describe("spin", () => {
  it("picks an online target and plans a spin that lands on them", () => {
    const { game } = startedGame(3);
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    const turn = game.state.turn!;
    expect(turn.phase).toBe(TURN_PHASE.SPINNING);
    expect(turn.spin!.seatIds).toEqual(game.state.players.map((player) => player.id));
    expect(angleToSeatIndex(turn.spin!.finalAngle, turn.spin!.seatIds.length)).toBe(turn.spin!.targetIndex);
    expect(turn.spin!.seatIds[turn.spin!.targetIndex]).toBe(turn.targetId);
    expect(turn.spin!.startAt).toBeGreaterThan(game.now);
    expect(turn.spin!.revealAt).toBeGreaterThan(turn.spin!.startAt);
  });

  it("only lets the host spin the first turn", () => {
    const { game, guestIds } = startedGame();
    expect(errorCode(game.command(guestIds[0]!, COMMAND_TYPE.TURN_SPIN))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("lets the previous target spin the next turn, but nobody else but the host", () => {
    const { game, guestIds } = startedGame();
    const previous = game.playTurn();
    const stranger = [game.hostId, ...guestIds].find((id) => id !== previous.id && id !== game.hostId)!;
    expect(game.state.turn!.spinnerId).toBe(previous.id);
    expect(errorCode(game.command(stranger, COMMAND_TYPE.TURN_SPIN))).toBe(ERROR_CODE.NOT_ALLOWED);
    expect(game.command(previous.id, COMMAND_TYPE.TURN_SPIN).ok).toBe(true);
  });

  it("is host-only when the room says so", () => {
    const { game } = startedGame(2, { settings: { whoCanSpin: WHO_CAN_SPIN.HOST } });
    const previous = game.playTurn();
    const other = previous.id === game.hostId ? game.state.players[1]!.id : previous.id;
    expect(errorCode(game.command(other, COMMAND_TYPE.TURN_SPIN))).toBe(ERROR_CODE.NOT_HOST);
    expect(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN).ok).toBe(true);
  });

  it("cannot spin twice, or outside a running game", () => {
    const { game } = startedGame();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN))).toBe(ERROR_CODE.INVALID_PHASE);

    const lobby = new TestGame();
    lobby.addPlayers(1);
    expect(errorCode(lobby.command(lobby.hostId, COMMAND_TYPE.TURN_SPIN, { turnId: 1 }))).toBe(ERROR_CODE.INVALID_PHASE);
  });

  it("cannot spin while paused", () => {
    const { game } = startedGame();
    game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PAUSE));
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN))).toBe(ERROR_CODE.INVALID_PHASE);
  });

  it("never picks an offline player", () => {
    const { game, guestIds } = startedGame(3);
    game.presence(guestIds[0]!, false);
    game.presence(guestIds[1]!, false);
    for (let i = 0; i < 30; i++) {
      const target = game.spinAndReveal();
      expect([game.hostId, guestIds[2]]).toContain(target.id);
      game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS));
    }
  });

  it("reports NO_ELIGIBLE_PLAYER when nobody is online, leaving the turn as it was", () => {
    const { game, guestIds } = startedGame(1);
    game.presence(guestIds[0]!, false);
    game.presence(game.hostId, false);
    const before = structuredClone(game.state);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN))).toBe(ERROR_CODE.NO_ELIGIBLE_PLAYER);
    expect(game.state).toEqual(before);
  });

  it("moves to the choosing phase by itself once the reveal time has passed", () => {
    const { game } = startedGame();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    const target = game.state.turn!.targetId!;
    expect(errorCode(game.command(target, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }))).toBe(
      ERROR_CODE.INVALID_PHASE,
    );
    game.now = game.state.turn!.spin!.revealAt;
    expect(game.command(target, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }).ok).toBe(true);
  });
});

describe("selection", () => {
  it("goes round the table in seat order and wraps in turn-wise mode", () => {
    const { game, guestIds } = startedGame(3, { settings: { selection: SELECTION_MODE.TURNWISE } });
    const order = [game.hostId, ...guestIds];
    const seen: string[] = [];
    for (let i = 0; i < 9; i++) seen.push(game.playTurn().id);
    expect(seen).toEqual([...order, ...order, ...order].slice(0, 9));
  });

  it("skips offline seats in turn-wise mode", () => {
    const { game, guestIds } = startedGame(3, { settings: { selection: SELECTION_MODE.TURNWISE } });
    game.presence(guestIds[1]!, false);
    const seen = Array.from({ length: 6 }, () => game.playTurn().id);
    expect(seen).toEqual([game.hostId, guestIds[0], guestIds[2], game.hostId, guestIds[0], guestIds[2]]);
  });

  it("avoids picking the same player twice in a row when asked to", () => {
    const { game } = startedGame(2, { seed: 7, settings: { avoidRepeat: true } });
    let previous = "";
    for (let i = 0; i < 80; i++) {
      const target = game.playTurn().id;
      expect(target).not.toBe(previous);
      previous = target;
    }
  });

  it("allows repeats when avoid-repeat is off", () => {
    const { game } = startedGame(2, { seed: 7, settings: { avoidRepeat: false } });
    let repeats = 0;
    let previous = "";
    for (let i = 0; i < 80; i++) {
      const target = game.playTurn().id;
      if (target === previous) repeats += 1;
      previous = target;
    }
    expect(repeats).toBeGreaterThan(0);
  });

  it("is roughly uniform over many turns", () => {
    const { game } = startedGame(3, { seed: 11, settings: { avoidRepeat: false } });
    const counts = new Map<string, number>();
    for (let i = 0; i < 600; i++) {
      const id = game.playTurn(TURN_OUTCOME.PASSED).id;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(130);
      expect(count).toBeLessThan(270);
    }
    expect(counts.size).toBe(4);
  });

  it("is reproducible for the same seed", () => {
    const run = () => {
      const { game } = startedGame(3, { seed: 99 });
      return Array.from({ length: 12 }, () => game.playTurn().id);
    };
    expect(run()).toEqual(run());
  });
});

describe("re-spin", () => {
  it("is host-only, picks someone else and uses up the allowance", () => {
    const { game, guestIds } = startedGame(3, { settings: { respinsPerTurn: 1 } });
    spinUntilTarget(game, guestIds[0]!);
    expect(errorCode(game.command(guestIds[0]!, COMMAND_TYPE.TURN_RESPIN))).toBe(ERROR_CODE.NOT_HOST);

    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN));
    expect(game.state.turn).toMatchObject({ phase: TURN_PHASE.SPINNING, respinsUsed: 1 });
    expect(game.state.turn!.targetId).not.toBe(guestIds[0]);
    expect(game.state.turn!.excludedIds).toEqual([guestIds[0]]);

    game.now = game.state.turn!.spin!.revealAt;
    game.tick();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN))).toBe(ERROR_CODE.RESPIN_LIMIT);
  });

  it("lets the host re-spin when the host is the target", () => {
    const { game } = startedGame(2, { settings: { respinsPerTurn: 1 } });
    spinUntilTarget(game, game.hostId);
    expect(game.state.turn!.targetId).toBe(game.hostId);
    expect(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN).ok).toBe(true);
    expect(game.state.turn!.targetId).not.toBe(game.hostId);
  });

  it("is off by default", () => {
    const { game } = startedGame(2, {});
    game.spinAndReveal();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN))).toBe(ERROR_CODE.RESPIN_LIMIT);
  });

  it("never returns to an already rejected player, and says so when nobody is left", () => {
    const { game } = startedGame(1, { settings: { respinsPerTurn: 3 } });
    const first = game.spinAndReveal();
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN));
    const second = game.state.turn!.targetId!;
    expect(second).not.toBe(first.id);
    game.now = game.state.turn!.spin!.revealAt;
    game.tick();

    const before = structuredClone(game.state);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN))).toBe(ERROR_CODE.NO_ELIGIBLE_PLAYER);
    expect(game.state).toEqual(before);
  });

  it("only works once the spin has finished", () => {
    const { game } = startedGame(2);
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN));
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN))).toBe(ERROR_CODE.INVALID_PHASE);
  });
});

describe("choosing truth or dare", () => {
  it("draws a prompt of the chosen type from the room's deck", () => {
    const { game } = startedGame(2, { settings: { deck: DECK_ID.GROUP_NORMAL } });
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }));
    const turn = game.state.turn!;
    expect(turn.phase).toBe(TURN_PHASE.PROMPT);
    expect(turn.promptType).toBe(PROMPT_TYPE.DARE);
    expect(turn.prompt).toMatchObject({ type: PROMPT_TYPE.DARE, deck: DECK_ID.GROUP_NORMAL });
    expect(game.state.usedPrompts).toEqual([turn.prompt!.id]);
  });

  it("is only for the target", () => {
    const { game, guestIds } = startedGame();
    const target = game.spinAndReveal();
    const other = [game.hostId, ...guestIds].find((id) => id !== target.id)!;
    expect(errorCode(game.command(other, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }))).toBe(
      ERROR_CODE.NOT_ALLOWED,
    );
  });

  it("honours a truth-only or dare-only room", () => {
    const truthOnly = startedGame(2, { settings: { promptTypes: PROMPT_TYPE_RULE.TRUTH } }).game;
    const target = truthOnly.spinAndReveal();
    expect(errorCode(truthOnly.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }))).toBe(
      ERROR_CODE.NOT_ALLOWED,
    );
    expect(truthOnly.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }).ok).toBe(true);

    const dareOnly = startedGame(2, { settings: { promptTypes: PROMPT_TYPE_RULE.DARE } }).game;
    const dareTarget = dareOnly.spinAndReveal();
    expect(errorCode(dareOnly.command(dareTarget.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }))).toBe(
      ERROR_CODE.NOT_ALLOWED,
    );
  });

  it("cannot choose twice", () => {
    const { game } = startedGame();
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }))).toBe(
      ERROR_CODE.INVALID_PHASE,
    );
  });

  it("reports NO_PROMPTS and keeps the turn waiting when the deck has nothing to offer", () => {
    const { game } = startedGame(2, { prompts: [] });
    const target = game.spinAndReveal();
    const before = structuredClone(game.state);
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }))).toBe(
      ERROR_CODE.NO_PROMPTS,
    );
    expect(game.state).toEqual(before);
  });

  it("never repeats a prompt until the pool is used up, then starts over without failing", () => {
    const settings: SettingsPatch = { deck: DECK_ID.FRIENDS_NORMAL, promptTypes: PROMPT_TYPE_RULE.TRUTH, skipsPerGame: SKIP_UNLIMITED };
    const { game } = startedGame(2, { settings });
    const poolSize = fixturePrompts().filter(
      (prompt) =>
        prompt.deck === DECK_ID.FRIENDS_NORMAL &&
        prompt.type === PROMPT_TYPE.TRUTH &&
        prompt.audience === PROMPT_AUDIENCE.ALL &&
        game.state.settings.difficulties.includes(prompt.difficulty),
    ).length;

    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    const seen = [game.state.turn!.prompt!.id];
    for (let i = 1; i < poolSize; i++) {
      game.must(game.command(target.id, COMMAND_TYPE.TURN_SKIP));
      seen.push(game.state.turn!.prompt!.id);
    }
    expect(new Set(seen).size).toBe(poolSize);

    game.must(game.command(target.id, COMMAND_TYPE.TURN_SKIP)); // pool exhausted: reshuffled, not an error
    expect(game.state.turn!.prompt).not.toBeNull();
    expect(game.state.usedPrompts).toEqual([game.state.turn!.prompt!.id]);
  });

  it("keeps adult prompts out of a non-18+ room and uses them in an 18+ room", () => {
    const settings: SettingsPatch = { deck: DECK_ID.FRIENDS_BOLD, skipsPerGame: SKIP_UNLIMITED };
    const drawMany = (isAdult: boolean) => {
      const { game } = startedGame(2, { isAdult, settings, seed: 5 });
      const target = game.spinAndReveal();
      game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
      const audiences = new Set([game.state.turn!.prompt!.audience]);
      for (let i = 0; i < 60; i++) {
        game.must(game.command(target.id, COMMAND_TYPE.TURN_SKIP));
        audiences.add(game.state.turn!.prompt!.audience);
      }
      return audiences;
    };
    expect([...drawMany(false)]).toEqual([PROMPT_AUDIENCE.ALL]);
    expect(drawMany(true)).toContain(PROMPT_AUDIENCE.ADULT);
  });
});

describe("skip", () => {
  it("swaps the prompt for another of the same type, up to the limit", () => {
    const { game } = startedGame(2, { settings: { skipsPerGame: 2 } });
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }));
    const first = game.state.turn!.prompt!.id;

    game.must(game.command(target.id, COMMAND_TYPE.TURN_SKIP));
    const second = game.state.turn!.prompt!;
    expect(second.id).not.toBe(first);
    expect(second.type).toBe(PROMPT_TYPE.DARE);
    game.must(game.command(target.id, COMMAND_TYPE.TURN_SKIP));
    expect(game.player(target.id).stats.skipped).toBe(2);

    const before = structuredClone(game.state);
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_SKIP))).toBe(ERROR_CODE.SKIP_LIMIT);
    expect(game.state).toEqual(before);
  });

  it("can be switched off, or made unlimited", () => {
    const none = startedGame(2, { settings: { skipsPerGame: 0 } }).game;
    const target = none.spinAndReveal();
    none.must(none.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    expect(errorCode(none.command(target.id, COMMAND_TYPE.TURN_SKIP))).toBe(ERROR_CODE.SKIP_LIMIT);

    const unlimited = startedGame(2, { settings: { skipsPerGame: SKIP_UNLIMITED } }).game;
    const other = unlimited.spinAndReveal();
    unlimited.must(unlimited.command(other.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    for (let i = 0; i < 12; i++) unlimited.must(unlimited.command(other.id, COMMAND_TYPE.TURN_SKIP));
  });

  it("is an allowance for the whole game per player, not for each turn", () => {
    const { game } = startedGame(2, { settings: { skipsPerGame: 1 } });
    const first = game.spinAndReveal();
    game.must(game.command(first.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    expect(buildSnapshot(game.state, game.now).turn!.skipsLeft).toBe(1);
    game.must(game.command(first.id, COMMAND_TYPE.TURN_SKIP));
    expect(buildSnapshot(game.state, game.now).turn!.skipsLeft).toBe(0);
    game.must(game.command(first.id, COMMAND_TYPE.TURN_DONE));

    // Come back to the same player in a later turn: their one skip is already spent.
    for (let guard = 0; guard < 40; guard++) {
      const target = game.spinAndReveal();
      game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
      if (target.id === first.id) {
        expect(buildSnapshot(game.state, game.now).turn!.skipsLeft).toBe(0);
        expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_SKIP))).toBe(ERROR_CODE.SKIP_LIMIT);
        return;
      }
      // A different player still has their own skip.
      expect(buildSnapshot(game.state, game.now).turn!.skipsLeft).toBe(game.player(target.id).stats.skipped === 0 ? 1 : 0);
      game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));
    }
    throw new Error("the first player never came round again");
  });

  it("needs a prompt on screen and belongs to the target", () => {
    const { game, guestIds } = startedGame();
    const target = game.spinAndReveal();
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_SKIP))).toBe(ERROR_CODE.INVALID_PHASE);
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    const other = [game.hostId, ...guestIds].find((id) => id !== target.id)!;
    expect(errorCode(game.command(other, COMMAND_TYPE.TURN_SKIP))).toBe(ERROR_CODE.NOT_ALLOWED);
  });
});

describe("game length", () => {
  it("ends the game after the chosen number of turns and keeps the stats for the results", () => {
    const { game } = startedGame(2, { settings: { totalTurns: 5 } });
    for (let turn = 1; turn <= 4; turn++) {
      game.playTurn();
      expect(game.state.status).toBe(ROOM_STATUS.PLAYING);
      expect(game.state.turn).not.toBeNull();
    }
    game.playTurn();
    expect(game.state.status).toBe(ROOM_STATUS.ENDED);
    expect(game.state.turn).toBeNull();
    expect(game.state.endedAt).not.toBeNull();
    expect(game.state.players.reduce((sum, player) => sum + player.stats.done, 0)).toBe(5);
  });

  it("reports progress as turns played out of the total", () => {
    const { game } = startedGame(2, { settings: { totalTurns: 5 } });
    expect(buildSnapshot(game.state, game.now).progress).toEqual({ played: 0, total: 5 });
    game.playTurn();
    expect(buildSnapshot(game.state, game.now).progress).toEqual({ played: 1, total: 5 });
  });
});

describe("pass allowance", () => {
  it("rations passes per player for the whole game", () => {
    const { game } = startedGame(1, { settings: { passesPerGame: 1 } });
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS));
    expect(game.player(target.id).stats.passed).toBe(1);

    game.spinAndReveal(); // the only other player is the host, so the same one may come round again
    const again = game.state.turn!.targetId!;
    if (again === target.id) {
      expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_PASS))).toBe(ERROR_CODE.PASS_LIMIT);
    } else {
      game.must(game.command(again, COMMAND_TYPE.TURN_PASS));
      expect(game.player(again).stats.passed).toBe(1);
    }
  });

  it("allows no passes at all when the host sets 0", () => {
    const { game } = startedGame(2, { settings: { passesPerGame: 0 } });
    const target = game.spinAndReveal();
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_PASS))).toBe(ERROR_CODE.PASS_LIMIT);
    expect(game.state.turn!.phase).toBe(TURN_PHASE.CHOOSING);
  });
});

describe("pass and done", () => {
  it("lets the target pass before or after seeing the prompt, without penalty", () => {
    const { game } = startedGame();
    const early = game.spinAndReveal();
    game.must(game.command(early.id, COMMAND_TYPE.TURN_PASS));
    expect(game.state.lastResult).toMatchObject({ targetId: early.id, outcome: TURN_OUTCOME.PASSED, promptType: null });
    expect(game.player(early.id).stats).toMatchObject({ turns: 1, passed: 1, truths: 0, dares: 0, done: 0 });

    const late = game.spinAndReveal();
    game.must(game.command(late.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.DARE }));
    game.must(game.command(late.id, COMMAND_TYPE.TURN_PASS));
    expect(game.state.lastResult).toMatchObject({ outcome: TURN_OUTCOME.PASSED, promptType: PROMPT_TYPE.DARE });
    expect(game.player(late.id).stats.dares).toBeGreaterThanOrEqual(1);
  });

  it("records a finished turn and opens the next one with the target as spinner", () => {
    const { game } = startedGame();
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    game.must(game.command(target.id, COMMAND_TYPE.TURN_DONE));

    expect(game.state.lastResult).toEqual({
      turnId: 1,
      targetId: target.id,
      targetNickname: target.nickname,
      promptType: PROMPT_TYPE.TRUTH,
      outcome: TURN_OUTCOME.DONE,
      answer: null,
    });
    expect(game.player(target.id).stats).toMatchObject({ turns: 1, truths: 1, done: 1 });
    expect(game.state.turn).toMatchObject({ id: 2, phase: TURN_PHASE.AWAITING_SPIN, spinnerId: target.id });
    expect(game.state.cursor).toEqual({ lastTargetId: target.id, lastSeat: target.seat });
  });

  it("lets the host finish a turn for someone else, but nobody else", () => {
    const { game, guestIds } = startedGame(3);
    spinUntilTarget(game, guestIds[0]!);
    game.must(game.command(guestIds[0]!, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    expect(errorCode(game.command(guestIds[1]!, COMMAND_TYPE.TURN_DONE))).toBe(ERROR_CODE.NOT_ALLOWED);
    expect(game.command(game.hostId, COMMAND_TYPE.TURN_DONE).ok).toBe(true);
  });

  it("cannot finish before a prompt has been shown", () => {
    const { game } = startedGame();
    const target = game.spinAndReveal();
    expect(errorCode(game.command(target.id, COMMAND_TYPE.TURN_DONE))).toBe(ERROR_CODE.INVALID_PHASE);
  });
});

describe("stale commands", () => {
  it("rejects a command for a turn that is already over, telling the client the current turn", () => {
    const { game } = startedGame();
    const target = game.spinAndReveal();
    game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS));
    const stale = game.command(target.id, COMMAND_TYPE.TURN_PASS, { turnId: 1 });
    expect(stale).toMatchObject({ ok: false, error: { code: ERROR_CODE.STALE_TURN, details: { [ERROR_DETAIL.CURRENT_TURN_ID]: 2 } } });
  });

  it("rejects a command for a turn that has not happened yet", () => {
    const { game } = startedGame();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_SPIN, { turnId: 5 }))).toBe(ERROR_CODE.STALE_TURN);
  });
});

describe("absent players", () => {
  it("lets the host skip an offline target, counting it as absent rather than a pass", () => {
    const { game, guestIds } = startedGame(3);
    spinUntilTarget(game, guestIds[0]!);
    game.presence(guestIds[0]!, false);
    expect(errorCode(game.command(guestIds[1]!, COMMAND_TYPE.TURN_MARK_ABSENT))).toBe(ERROR_CODE.NOT_HOST);
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_MARK_ABSENT));
    expect(game.state.lastResult).toMatchObject({ targetId: guestIds[0], outcome: TURN_OUTCOME.ABSENT });
    expect(game.player(guestIds[0]!).stats).toMatchObject({ absent: 1, passed: 0, turns: 1 });
    expect(game.state.turn!.phase).toBe(TURN_PHASE.AWAITING_SPIN);
  });

  it("refuses to mark an online player absent", () => {
    const { game } = startedGame();
    game.spinAndReveal();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_MARK_ABSENT))).toBe(ERROR_CODE.NOT_ALLOWED);
  });
});

describe("a target who leaves", () => {
  it("ends the turn as left, without touching anyone's stats, and carries on", () => {
    const { game, guestIds } = startedGame(3);
    spinUntilTarget(game, guestIds[0]!);
    const turnsBefore = new Map(game.state.players.map((player) => [player.id, player.stats.turns]));
    game.must(game.command(guestIds[0]!, COMMAND_TYPE.ROOM_LEAVE));
    expect(game.state.lastResult).toMatchObject({ targetId: guestIds[0], outcome: TURN_OUTCOME.LEFT });
    expect(game.state.turn).toMatchObject({ phase: TURN_PHASE.AWAITING_SPIN, targetId: null });
    expect(game.state.cursor.lastTargetId).toBeNull();
    for (const player of game.state.players) expect(player.stats.turns).toBe(turnsBefore.get(player.id));
    expect(game.state.turn!.spinnerId).toBe(game.hostId);
  });

  it("does the same when the host kicks the target", () => {
    const { game, guestIds } = startedGame(3);
    spinUntilTarget(game, guestIds[1]!);
    game.must(game.command(game.hostId, COMMAND_TYPE.PLAYER_KICK, { playerId: guestIds[1] }));
    expect(game.state.lastResult).toMatchObject({ outcome: TURN_OUTCOME.LEFT });
    expect(game.state.players.find((player) => player.id === guestIds[1])).toBeUndefined();
  });

  it("makes the host the spinner when the expected spinner leaves", () => {
    const { game, guestIds } = startedGame(3);
    const previous = game.playTurn();
    expect(game.state.turn!.spinnerId).toBe(previous.id);
    if (previous.id === game.hostId) return;
    game.must(game.command(previous.id, COMMAND_TYPE.ROOM_LEAVE));
    expect(game.state.turn!.spinnerId).toBe(game.hostId);
    expect(guestIds).toContain(previous.id);
  });

  it("forgets a rejected player who has since left", () => {
    const { game } = startedGame(3, { settings: { respinsPerTurn: 2 } });
    const first = game.spinAndReveal();
    if (first.id === game.hostId) return;
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_RESPIN));
    game.must(game.command(first.id, COMMAND_TYPE.ROOM_LEAVE));
    expect(game.state.turn!.excludedIds).not.toContain(first.id);
  });
});

describe("shared-screen seats", () => {
  it("lets the controlling device act for its seat", () => {
    const game = new TestGame({ mode: ROOM_MODE.LOCAL, settings: { selection: SELECTION_MODE.TURNWISE } });
    game.must(game.command(game.hostId, COMMAND_TYPE.SEAT_ADD, { nickname: "Sam" }));
    const seat = game.state.players.find((player) => player.kind === PLAYER_KIND.LOCAL)!;
    game.start();
    spinUntilTarget(game, seat.id);
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_SKIP));
    game.must(game.command(game.hostId, COMMAND_TYPE.TURN_DONE));
    expect(game.player(seat.id).stats).toMatchObject({ turns: 1, truths: 1, done: 1, skipped: 1 });
  });

  it("lets the host finish for another device's seat but not choose for it", () => {
    const game = new TestGame({ mode: ROOM_MODE.MIXED, settings: { selection: SELECTION_MODE.TURNWISE } });
    const [guest] = game.addPlayers(1);
    game.must(game.command(guest!, COMMAND_TYPE.SEAT_ADD, { nickname: "Kid" }));
    const seat = game.state.players.find((player) => player.kind === PLAYER_KIND.LOCAL)!;
    game.start();
    spinUntilTarget(game, seat.id);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }))).toBe(
      ERROR_CODE.NOT_ALLOWED,
    );
    game.must(game.command(guest!, COMMAND_TYPE.TURN_CHOOSE, { promptType: PROMPT_TYPE.TRUTH }));
    expect(game.command(game.hostId, COMMAND_TYPE.TURN_DONE).ok).toBe(true);
  });

  it("treats a seat as offline when its device is, so it is never picked", () => {
    const game = new TestGame({ mode: ROOM_MODE.MIXED });
    const [guest] = game.addPlayers(1);
    game.must(game.command(guest!, COMMAND_TYPE.SEAT_ADD, { nickname: "Kid" }));
    game.start();
    game.presence(guest!, false);
    for (let i = 0; i < 20; i++) {
      const target = game.spinAndReveal();
      expect(target.id).toBe(game.hostId);
      game.must(game.command(target.id, COMMAND_TYPE.TURN_PASS));
    }
  });
});
