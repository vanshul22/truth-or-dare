import { countQuestions } from "@shared/game/custom-questions";
import { ROOM_STATUS, SKIP_UNLIMITED, TURN_PHASE } from "@shared/game/enums";
import { expiryAt } from "./lifecycle";
import { bySeat, isOnline } from "./state";
import type { PublicTurn, RoomSnapshot } from "@shared/protocol/snapshot";
import type { RoomState, Turn } from "./types";

/**
 * What a client is allowed to see. Built fresh from the room state for every broadcast, so secrets
 * (device hashes, the idempotency ring, the no-repeat list) can never leak by accident: nothing is
 * copied over unless it is named here.
 */

/** Skips the picked player has already used in this game. */
function skipsUsedBy(state: RoomState, turn: Turn): number {
  return state.players.find((player) => player.id === turn.targetId)?.stats.skipped ?? 0;
}

/** Passes the picked player has already used in this game. */
function passesUsedBy(state: RoomState, turn: Turn): number {
  return state.players.find((player) => player.id === turn.targetId)?.stats.passed ?? 0;
}

function publicTurn(state: RoomState, turn: Turn, now: number): PublicTurn {
  const limit = state.settings.skipsPerGame;
  const spinDone = turn.phase === TURN_PHASE.SPINNING && turn.spin !== null && now >= turn.spin.revealAt;
  return {
    id: turn.id,
    phase: spinDone ? TURN_PHASE.CHOOSING : turn.phase,
    spinnerId: turn.spinnerId,
    targetId: turn.targetId,
    spin:
      turn.spin === null
        ? null
        : {
            seatIds: [...turn.spin.seatIds],
            startAt: turn.spin.startAt,
            revealAt: turn.spin.revealAt,
            finalAngle: turn.spin.finalAngle,
          },
    promptType: turn.promptType,
    prompt: turn.prompt === null ? null : { id: turn.prompt.id, text: turn.prompt.text, hinglish: turn.prompt.hinglish, type: turn.prompt.type, answer: turn.prompt.answer ?? null },
    skipsLeft: limit === SKIP_UNLIMITED ? null : Math.max(0, limit - skipsUsedBy(state, turn)),
    passesLeft: Math.max(0, state.settings.passesPerGame - passesUsedBy(state, turn)),
    respinsLeft: Math.max(0, state.settings.respinsPerTurn - turn.respinsUsed),
    promptEndsAt: turn.promptEndsAt,
    promptLeftMs: turn.promptLeftMs,
    timedOut: turn.timedOut,
    askedBy: turn.askedBy ?? null,
    holdEndsAt: turn.holdEndsAt ?? null,
  };
}

export type { PublicPlayer, PublicResult, PublicTurn, RoomSnapshot } from "@shared/protocol/snapshot";

/** `forHost` adds the host's own list of questions and the people waiting to be let in; everyone else only gets the counts, so a custom dare stays a surprise. */
export function buildSnapshot(state: RoomState, now: number, forHost = false): RoomSnapshot {
  const hidePassed = !state.settings.showPassCounts;
  return {
    version: state.version,
    epoch: state.epoch,
    code: state.code,
    mode: state.mode,
    isAdult: state.isAdult,
    isPublic: state.isPublic,
    joinRequests: forHost ? state.joinRequests.map((request) => ({ id: request.id, nickname: request.nickname })) : null,
    status: state.status,
    hostId: state.hostId,
    settings: { ...state.settings, difficulties: [...state.settings.difficulties] },
    customQuestions: { ...countQuestions(state.customQuestions), list: forHost ? state.customQuestions.map((question) => ({ ...question })) : null },
    players: bySeat(state.players).map((player) => ({
      id: player.id,
      seat: player.seat,
      nickname: player.nickname,
      color: player.color,
      avatar: player.avatar,
      photoRev: player.photoRev,
      kind: player.kind,
      controllerId: player.controllerId,
      online: isOnline(state, player),
      isHost: player.id === state.hostId,
      stats: { ...player.stats, passed: hidePassed ? 0 : player.stats.passed },
    })),
    turn: state.turn === null || state.status === ROOM_STATUS.ENDED ? null : publicTurn(state, state.turn, now),
    lastResult: state.lastResult === null ? null : { ...state.lastResult, answer: state.lastResult.answer ?? null },
    progress: { played: state.turn === null ? state.turnCounter : Math.max(0, state.turnCounter - 1), total: state.settings.totalTurns },
    serverNow: now,
    expiresAt: expiryAt(state),
  };
}
