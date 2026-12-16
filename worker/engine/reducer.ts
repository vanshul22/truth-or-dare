import { IDEMPOTENCY_RING_SIZE } from "@shared/game/constants";
import type { Command } from "@shared/protocol/commands";
import { Rejection } from "./errors";
import { handleEnd, handlePause, handlePlayAgain, handleResume, handleStart, handleUpdateSettings } from "./game";
import { handlePresence, handleTick, normalize } from "./lifecycle";
import {
  handleJoin,
  handleKick,
  handleLeave,
  handleSeatAdd,
  handleSeatRemove,
  handleTransfer,
} from "./membership";
import { requirePlayer } from "./state";
import {
  handleChoose,
  handleDone,
  handleMarkAbsent,
  handlePass,
  handleRespin,
  handleSkip,
  handleSpin,
  settleTurn,
} from "./turns";
import type { EngineContext, EngineInput, EngineResult, Player, RoomState, Run } from "./types";

function runCommand(run: Run, actor: Player, command: Command): void {
  switch (command.type) {
    case "room.updateSettings":
      return handleUpdateSettings(run, actor, command);
    case "seat.add":
      return handleSeatAdd(run, actor, command);
    case "seat.remove":
      return handleSeatRemove(run, actor, command);
    case "player.kick":
      return handleKick(run, actor, command);
    case "host.transfer":
      return handleTransfer(run, actor, command);
    case "room.leave":
      return handleLeave(run, actor);
    case "game.start":
      return handleStart(run, actor);
    case "game.pause":
      return handlePause(run, actor);
    case "game.resume":
      return handleResume(run, actor);
    case "game.end":
      return handleEnd(run, actor);
    case "game.playAgain":
      return handlePlayAgain(run, actor);
    case "turn.spin":
      return handleSpin(run, actor, command);
    case "turn.respin":
      return handleRespin(run, actor, command);
    case "turn.choose":
      return handleChoose(run, actor, command);
    case "turn.skip":
      return handleSkip(run, actor, command);
    case "turn.pass":
      return handlePass(run, actor, command);
    case "turn.done":
      return handleDone(run, actor, command);
    case "turn.markAbsent":
      return handleMarkAbsent(run, actor, command);
  }
}

function dispatch(run: Run, input: EngineInput): void {
  switch (input.type) {
    case "command":
      return runCommand(run, requirePlayer(run.state, input.actorId), input.command);
    case "join":
      return handleJoin(run, input);
    case "presence":
      return handlePresence(run, input.playerId, input.online);
    case "tick":
      return handleTick(run);
  }
}

const commandKey = (actorId: string, command: Command) => `${actorId}:${command.cmdId}`;

/**
 * The whole game engine: applies one input to a room and returns the new state plus effects for the
 * caller (the Durable Object) to perform. Never mutates `state`; on rejection the original state is
 * returned untouched. Deterministic given `ctx`.
 */
export function reduce(state: RoomState, input: EngineInput, ctx: EngineContext): EngineResult {
  if (state.status === "expired") {
    if (input.type === "join" || input.type === "command") {
      return { ok: false, state, error: { code: "ROOM_EXPIRED", message: "This room has closed." } };
    }
    return { ok: true, state, effects: [], changed: false, duplicate: false };
  }

  if (input.type === "command" && state.recentCmds.includes(commandKey(input.actorId, input.command))) {
    return { ok: true, state, effects: [], changed: false, duplicate: true };
  }

  const run: Run = { state: structuredClone(state), ctx, effects: [] };
  try {
    settleTurn(run);
    dispatch(run, input);
    normalize(run);
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, state, error: error.error };
    throw error;
  }

  if (input.type === "command") {
    run.state.recentCmds.push(commandKey(input.actorId, input.command));
    if (run.state.recentCmds.length > IDEMPOTENCY_RING_SIZE) {
      run.state.recentCmds = run.state.recentCmds.slice(-IDEMPOTENCY_RING_SIZE);
    }
  }
  const isActivity = input.type === "command" || input.type === "join" || (input.type === "presence" && input.online);
  if (isActivity) run.state.lastActivityAt = ctx.now;

  const changed = JSON.stringify(run.state) !== JSON.stringify(state);
  if (!changed) return { ok: true, state, effects: run.effects, changed: false, duplicate: false };
  run.state.version = state.version + 1;
  return { ok: true, state: run.state, effects: run.effects, changed: true, duplicate: false };
}
