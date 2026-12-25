import { IDEMPOTENCY_RING_SIZE } from "@shared/game/constants";
import { PLAYER_KIND, ROOM_STATUS } from "@shared/game/enums";
import { COMMAND_TYPE as C, TURN_COMMAND_TYPES, type Command } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { INPUT_TYPE } from "./enums";
import { reject, Rejection } from "./errors";
import { handleEnd, handlePause, handlePlayAgain, handleResume, handleStart, handleUpdateSettings } from "./game";
import { handlePresence, handleTick, normalize } from "./lifecycle";
import {
  handleApprove,
  handleBotAdd,
  handleDecline,
  handleJoin,
  handleKick,
  handleLeave,
  handlePhoto,
  handleRemovePhoto,
  handleSetAvatar,
  handleSeatAdd,
  handleSeatRemove,
  handleTransfer,
} from "./membership";
import { handleQuestionAdd, handleQuestionRemove } from "./questions";
import { requirePlayer } from "./state";
import {
  handleChoose,
  handleAnswer, handleAsk,
  handleDone,
  handleHold,
  handleMarkAbsent,
  handlePass,
  handleRespin,
  handleSkip,
  handleSpin,
  freezePromptClock,
  settleTurn,
  thawPromptClock,
} from "./turns";
import type { EngineContext, EngineInput, EngineResult, Player, RoomState, Run } from "./types";

function runCommand(run: Run, actor: Player, command: Command): void {
  switch (command.type) {
    case C.ROOM_UPDATE_SETTINGS:
      return handleUpdateSettings(run, actor, command);
    case C.SEAT_ADD:
      return handleSeatAdd(run, actor, command);
    case C.BOT_ADD:
      return handleBotAdd(run, actor);
    case C.SEAT_REMOVE:
      return handleSeatRemove(run, actor, command);
    case C.PLAYER_KICK:
      return handleKick(run, actor, command);
    case C.HOST_TRANSFER:
      return handleTransfer(run, actor, command);
    case C.JOIN_APPROVE:
      return handleApprove(run, actor, command);
    case C.JOIN_DECLINE:
      return handleDecline(run, actor, command);
    case C.QUESTION_ADD:
      return handleQuestionAdd(run, actor, command);
    case C.QUESTION_REMOVE:
      return handleQuestionRemove(run, actor, command);
    case C.PLAYER_SET_AVATAR:
      return handleSetAvatar(run, actor, command);
    case C.PLAYER_REMOVE_PHOTO:
      return handleRemovePhoto(run, actor, command);
    case C.ROOM_LEAVE:
      return handleLeave(run, actor);
    case C.GAME_START:
      return handleStart(run, actor);
    case C.GAME_PAUSE:
      return handlePause(run, actor);
    case C.GAME_RESUME:
      return handleResume(run, actor);
    case C.GAME_END:
      return handleEnd(run, actor);
    case C.GAME_PLAY_AGAIN:
      return handlePlayAgain(run, actor);
    case C.TURN_SPIN:
      return handleSpin(run, actor, command);
    case C.TURN_RESPIN:
      return handleRespin(run, actor, command);
    case C.TURN_CHOOSE:
      return handleChoose(run, actor, command);
    case C.TURN_SKIP:
      return handleSkip(run, actor, command);
    case C.TURN_PASS:
      return handlePass(run, actor, command);
    case C.TURN_ANSWER:
      return handleAnswer(run, actor, command);
    case C.TURN_DONE:
      return handleDone(run, actor, command);
    case C.TURN_ASK:
      return handleAsk(run, actor, command);
    case C.TURN_MARK_ABSENT:
      return handleMarkAbsent(run, actor, command);
  }
}

function dispatch(run: Run, input: EngineInput): void {
  switch (input.type) {
    case INPUT_TYPE.COMMAND: {
      const actor = requirePlayer(run.state, input.actorId);
      // Shared-screen seats have no connection of their own; their device acts for them.
      // A bot's commands come from the server itself: it has no token, so no connection can ever claim to be one.
      if (actor.kind === PLAYER_KIND.LOCAL) reject(ERROR_CODE.NOT_ALLOWED, "A shared-screen seat cannot send commands.");
      // And a bot only takes turns: it never manages the room or its seats.
      if (actor.kind === PLAYER_KIND.BOT && !TURN_COMMAND_TYPES.includes(input.command.type)) reject(ERROR_CODE.NOT_ALLOWED, "A bot only takes turns.");
      return runCommand(run, actor, input.command);
    }
    case INPUT_TYPE.JOIN:
      return handleJoin(run, input);
    case INPUT_TYPE.PRESENCE:
      return handlePresence(run, input.playerId, input.online);
    case INPUT_TYPE.PHOTO:
      return handlePhoto(run, input);
    case INPUT_TYPE.HOLD:
      return handleHold(run, input.playerId, input.on);
    case INPUT_TYPE.TICK:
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
  if (state.status === ROOM_STATUS.EXPIRED) {
    if (input.type === INPUT_TYPE.JOIN || input.type === INPUT_TYPE.COMMAND) {
      return { ok: false, state, error: { code: ERROR_CODE.ROOM_EXPIRED, message: "This room has closed." } };
    }
    return { ok: true, state, effects: [], changed: false, duplicate: false };
  }

  if (input.type === INPUT_TYPE.COMMAND && state.recentCmds.includes(commandKey(input.actorId, input.command))) {
    return { ok: true, state, effects: [], changed: false, duplicate: true };
  }

  const run: Run = { state: structuredClone(state), ctx, effects: [] };
  try {
    settleTurn(run);
    const wasPlaying = run.state.status === ROOM_STATUS.PLAYING;
    const wasPaused = run.state.status === ROOM_STATUS.PAUSED;
    dispatch(run, input);
    normalize(run);
    // However the room got paused or resumed (host, no host, too few players), the prompt clock follows.
    if (wasPlaying && run.state.status === ROOM_STATUS.PAUSED) freezePromptClock(run);
    if (wasPaused && run.state.status === ROOM_STATUS.PLAYING) thawPromptClock(run);
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, state, error: error.error };
    throw error;
  }

  if (input.type === INPUT_TYPE.COMMAND) {
    run.state.recentCmds.push(commandKey(input.actorId, input.command));
    if (run.state.recentCmds.length > IDEMPOTENCY_RING_SIZE) {
      run.state.recentCmds = run.state.recentCmds.slice(-IDEMPOTENCY_RING_SIZE);
    }
  }
  const isActivity =
    input.type === INPUT_TYPE.COMMAND ||
    input.type === INPUT_TYPE.JOIN ||
    (input.type === INPUT_TYPE.PRESENCE && input.online);
  if (isActivity) run.state.lastActivityAt = ctx.now;

  const changed = JSON.stringify(run.state) !== JSON.stringify(state);
  if (!changed) return { ok: true, state, effects: run.effects, changed: false, duplicate: false };
  run.state.version = state.version + 1;
  return { ok: true, state: run.state, effects: run.effects, changed: true, duplicate: false };
}
