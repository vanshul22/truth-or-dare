import { describe, expect, it } from "vitest";
import { IDEMPOTENCY_RING_SIZE } from "@shared/game/constants";
import {
  DECK_IDS,
  PLAYER_KIND,
  PROMPT_AUDIENCE,
  PROMPT_TYPE,
  QUESTION_SOURCE,
  ROOM_MODE,
  ROOM_STATUS,
  SKIP_UNLIMITED,
  SPINNER,
  TURN_PHASE,
} from "@shared/game/enums";
import { pickOne, randomInt, seededRng, type Rng } from "@shared/game/rng";
import { COMMAND_TYPE, type Command, type CommandType } from "@shared/protocol/commands";
import { INPUT_TYPE } from "./enums";
import { reduce } from "./index";
import { buildSnapshot } from "./snapshot";
import { TestGame } from "./testkit";
import type { EngineInput, EngineResult, RoomState } from "./types";

/**
 * Plays thousands of random (mostly legal, often not) inputs against the engine and checks the
 * invariants that must hold in every reachable state. A failure prints the seed, so it replays exactly.
 */

const ALL_COMMANDS = Object.values(COMMAND_TYPE);

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

function randomCommand(rng: Rng, state: RoomState, step: number): Command {
  const type = pickOne(rng, ALL_COMMANDS) as CommandType;
  const someone = state.players.length > 0 ? pickOne(rng, state.players).id : "ghost";
  const staleTurn = rng() < 0.1;
  const turnId = (state.turn?.id ?? 1) + (staleTurn ? randomInt(rng, 3) - 1 : 0);
  const base = { type, cmdId: `cmd-${step.toString().padStart(8, "0")}` };
  switch (type) {
    case COMMAND_TYPE.ROOM_UPDATE_SETTINGS: {
      const patches = [
        { spinner: pickOne(rng, Object.values(SPINNER)) },
        { deck: pickOne(rng, DECK_IDS) },
        { skipsPerGame: pickOne(rng, [0, 1, 2, 3, 5, SKIP_UNLIMITED] as const) },
        { respinsPerTurn: randomInt(rng, 4) },
        { maxPlayers: 2 + randomInt(rng, 15) },
        { lateJoin: rng() < 0.7 },
        { showPassCounts: rng() < 0.5 },
        { questionSource: pickOne(rng, Object.values(QUESTION_SOURCE)) },
        {},
      ];
      return { ...base, type, patch: pickOne(rng, patches) } as Command;
    }
    case COMMAND_TYPE.SEAT_ADD:
      return { ...base, type, nickname: `Seat${randomInt(rng, 99)}` };
    case COMMAND_TYPE.SEAT_REMOVE:
    case COMMAND_TYPE.PLAYER_KICK:
    case COMMAND_TYPE.HOST_TRANSFER:
      return { ...base, type, playerId: someone } as Command;
    case COMMAND_TYPE.QUESTION_ADD:
      return { ...base, type, kind: pickOne(rng, Object.values(PROMPT_TYPE)), text: `Question number ${randomInt(rng, 60)} for the group` } as Command;
    case COMMAND_TYPE.QUESTION_REMOVE: {
      const known = state.customQuestions.length > 0 ? pickOne(rng, state.customQuestions).id : "none";
      return { ...base, type, questionId: known } as Command;
    }
    case COMMAND_TYPE.TURN_CHOOSE:
      return { ...base, type, turnId, promptType: pickOne(rng, Object.values(PROMPT_TYPE)) };
    case COMMAND_TYPE.TURN_SPIN:
    case COMMAND_TYPE.TURN_RESPIN:
    case COMMAND_TYPE.TURN_SKIP:
    case COMMAND_TYPE.TURN_PASS:
    case COMMAND_TYPE.TURN_DONE:
    case COMMAND_TYPE.TURN_MARK_ABSENT:
      return { ...base, type, turnId } as Command;
    default:
      return { ...base, type } as Command;
  }
}

function randomInput(rng: Rng, state: RoomState, step: number): EngineInput {
  const roll = rng();
  const someone = state.players.length > 0 ? pickOne(rng, state.players).id : "ghost";
  // bias commands towards the people who can actually act, so games make progress
  const actor = rng() < 0.6 && state.turn?.targetId ? state.turn.targetId : rng() < 0.5 && state.hostId ? state.hostId : someone;
  if (roll < 0.62) return { type: INPUT_TYPE.COMMAND, actorId: actor, command: randomCommand(rng, state, step) };
  if (roll < 0.72) {
    return { type: INPUT_TYPE.JOIN, nickname: `Guest${randomInt(rng, 40)}`, deviceHash: `hash-${randomInt(rng, 30)}`, ageAttested: rng() < 0.8 };
  }
  if (roll < 0.9) return { type: INPUT_TYPE.PRESENCE, playerId: someone, online: rng() < 0.6 };
  return { type: INPUT_TYPE.TICK };
}

function assertInvariants(state: RoomState, context: string): void {
  const fail = (message: string) => {
    throw new Error(`${context}: ${message}`);
  };
  const ids = state.players.map((player) => player.id);
  if (new Set(ids).size !== ids.length) fail("duplicate player ids");
  if (new Set(state.players.map((player) => player.seat)).size !== ids.length) fail("duplicate seats");
  if (new Set(state.players.map((player) => player.nickname)).size !== ids.length) fail("duplicate nicknames");

  if (state.status !== ROOM_STATUS.EXPIRED) {
    if (state.hostId !== null) {
      const host = state.players.find((player) => player.id === state.hostId);
      if (!host) fail("host is not a player");
      else if (host.kind !== PLAYER_KIND.DEVICE) fail("host is a shared-screen seat");
    }
    if (state.players.length === 0) fail("a live room with no players");
  }
  for (const player of state.players) {
    if (player.kind === PLAYER_KIND.LOCAL) {
      const controller = state.players.find((candidate) => candidate.id === player.controllerId);
      if (!controller || controller.kind !== PLAYER_KIND.DEVICE) fail(`orphaned seat ${player.id}`);
    }
    const { stats } = player;
    if (stats.done + stats.passed + stats.absent !== stats.turns) fail(`stats do not add up for ${player.id}`);
    if (stats.truths + stats.dares > stats.turns) fail(`more prompts than turns for ${player.id}`);
  }

  if (state.status === ROOM_STATUS.PLAYING) {
    if (state.turn === null) fail("playing without a turn");
    if (state.players.length < 2) fail("playing with fewer than two players");
  }
  if (state.status === ROOM_STATUS.LOBBY && state.turn !== null) fail("a turn in the lobby");

  const turn = state.turn;
  if (turn !== null) {
    if (turn.targetId !== null && !ids.includes(turn.targetId)) fail("target is not a player");
    if (turn.spinnerId !== null && !ids.includes(turn.spinnerId)) fail("spinner is not a player");
    switch (turn.phase) {
      case TURN_PHASE.AWAITING_SPIN:
        if (turn.targetId !== null || turn.spin !== null || turn.prompt !== null) fail("dirty fresh turn");
        break;
      case TURN_PHASE.SPINNING:
      case TURN_PHASE.CHOOSING:
        if (turn.targetId === null || turn.spin === null) fail("spin without target");
        if (turn.prompt !== null) fail("prompt before choosing");
        break;
      case TURN_PHASE.PROMPT:
        if (turn.prompt === null || turn.promptType === null) fail("prompt phase without prompt");
        if (turn.prompt && turn.prompt.type !== turn.promptType) fail("prompt of the wrong type");
        break;
    }
    if (turn.spin && turn.spin.seatIds[turn.spin.targetIndex] !== turn.targetId) fail("spin does not point at the target");
    if (turn.respinsUsed > state.settings.respinsPerTurn) fail("respin limit exceeded");
    if (turn.prompt && turn.prompt.audience === PROMPT_AUDIENCE.ADULT && !state.isAdult) fail("adult prompt in a normal room");
  }

  const skipAllowance = state.settings.skipsPerGame;
  for (const player of state.players) {
    if (skipAllowance !== SKIP_UNLIMITED && player.stats.skipped > skipAllowance) fail("skip allowance exceeded");
  }

  if (new Set(state.usedPrompts).size !== state.usedPrompts.length) fail("repeated prompt in the no-repeat list");
  if (state.recentCmds.length > IDEMPOTENCY_RING_SIZE) fail("idempotency ring overflow");
  if (state.players.length > Math.max(state.settings.maxPlayers, 16)) fail("too many players");
}

function runSimulation(seed: number, steps: number): { accepted: number; rejected: number; maxTurn: number; ended: boolean } {
  const rng = seededRng(seed * 7919 + 13);
  const modes = Object.values(ROOM_MODE);
  const isAdult = rng() < 0.4;
  const game = new TestGame({ seed, mode: pickOne(rng, modes), isAdult });
  game.addPlayers(1 + randomInt(rng, 3));

  let accepted = 0;
  let rejected = 0;
  let maxTurn = 0;
  for (let step = 0; step < steps && game.state.status !== ROOM_STATUS.EXPIRED; step++) {
    // time mostly crawls, sometimes jumps (to trigger spins finishing, grace periods, absences, expiry)
    game.advance(rng() < 0.85 ? randomInt(rng, 2500) : randomInt(rng, 90_000));
    const input = randomInput(rng, game.state, step);
    const before = deepFreeze(game.state);
    const snapshotBefore = JSON.stringify(before);
    const result: EngineResult = reduce(before, input, game.ctx());
    const context = `seed ${seed} step ${step} ${JSON.stringify(input)}`;

    if (JSON.stringify(before) !== snapshotBefore) throw new Error(`${context}: input state was mutated`);
    if (!result.ok) {
      rejected += 1;
      if (result.state !== before) throw new Error(`${context}: rejection returned a different state`);
      continue;
    }
    accepted += 1;
    game.state = result.state;
    if (result.changed) {
      if (result.state.version !== before.version + 1) throw new Error(`${context}: version did not advance by one`);
    } else if (result.state !== before) {
      throw new Error(`${context}: unchanged result returned a new state object`);
    }
    assertInvariants(result.state, context);
    const snapshot = JSON.stringify(buildSnapshot(result.state, game.now));
    if (snapshot.includes("deviceHash") || snapshot.includes("recentCmds")) throw new Error(`${context}: snapshot leaked internals`);
    maxTurn = Math.max(maxTurn, result.state.turnCounter);
  }
  return { accepted, rejected, maxTurn, ended: game.state.status === ROOM_STATUS.ENDED };
}

describe("randomised full-game simulation", () => {
  it("keeps every invariant over many random games", () => {
    let accepted = 0;
    let rejected = 0;
    let turnsPlayed = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const outcome = runSimulation(seed, 300);
      accepted += outcome.accepted;
      rejected += outcome.rejected;
      turnsPlayed += outcome.maxTurn;
    }
    // sanity: the fuzzer must exercise both paths and actually play turns, or it proves nothing
    expect(accepted).toBeGreaterThan(2000);
    expect(rejected).toBeGreaterThan(2000);
    expect(turnsPlayed).toBeGreaterThan(50);
  }, 30_000);

  it("plays whole games to the end and back to the lobby without breaking", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = seededRng(seed);
      const game = new TestGame({ seed, mode: ROOM_MODE.REMOTE });
      game.addPlayers(2 + randomInt(rng, 5));
      for (let round = 0; round < 2; round++) {
        game.start();
        for (let turn = 0; turn < 25; turn++) {
          game.playTurn(rng() < 0.3 ? "passed" : "done", pickOne(rng, Object.values(PROMPT_TYPE)));
          assertInvariants(game.state, `seed ${seed} round ${round} turn ${turn}`);
        }
        const played = game.state.players.reduce((sum, player) => sum + player.stats.turns, 0);
        expect(played).toBe(25);
        game.must(game.command(game.hostId, COMMAND_TYPE.GAME_END));
        game.must(game.command(game.hostId, COMMAND_TYPE.GAME_PLAY_AGAIN));
      }
    }
  });
});
