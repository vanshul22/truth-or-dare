import { ROOM_STATUS, SKIP_UNLIMITED, TURN_PHASE } from "@shared/game/enums";
import type { PlayerKind, PromptType, RoomMode, RoomStatus, TurnOutcome, TurnPhase } from "@shared/game/enums";
import type { RoomSettings } from "@shared/game/settings";
import { expiryAt } from "./lifecycle";
import { bySeat, isOnline } from "./state";
import type { PlayerStats, RoomState, Turn } from "./types";

/**
 * What a client is allowed to see. Built fresh from the room state for every broadcast, so secrets
 * (device hashes, the idempotency ring, the no-repeat list) can never leak by accident: nothing is
 * copied over unless it is named here.
 */

export type PublicPlayer = {
  id: string;
  seat: number;
  nickname: string;
  color: number;
  kind: PlayerKind;
  controllerId: string | null;
  online: boolean;
  isHost: boolean;
  /** `passed` is hidden (0) when the host turned pass counts off. */
  stats: PlayerStats;
};

export type PublicTurn = {
  id: number;
  /** Never "spinning" once the reveal time has passed, even if no input has settled the turn yet. */
  phase: TurnPhase;
  spinnerId: string | null;
  targetId: string | null;
  spin: { seatIds: string[]; startAt: number; revealAt: number; finalAngle: number } | null;
  promptType: PromptType | null;
  /** The current prompt only; earlier and future prompts are never sent. */
  prompt: { id: string; text: string; type: PromptType } | null;
  /** `null` means unlimited. */
  skipsLeft: number | null;
  respinsLeft: number;
};

export type PublicResult = {
  turnId: number;
  targetId: string;
  targetNickname: string;
  promptType: PromptType | null;
  outcome: TurnOutcome;
};

export type RoomSnapshot = {
  version: number;
  epoch: string;
  code: string;
  mode: RoomMode;
  isAdult: boolean;
  status: RoomStatus;
  hostId: string | null;
  settings: RoomSettings;
  players: PublicPlayer[];
  turn: PublicTurn | null;
  lastResult: PublicResult | null;
  /** Server clock at the time the snapshot was built, for clients' clock-offset estimate. */
  serverNow: number;
  /** When the room closes if nothing happens (the UI shows a warning near the end). */
  expiresAt: number;
};

function publicTurn(state: RoomState, turn: Turn, now: number): PublicTurn {
  const limit = state.settings.skipsPerTurn;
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
    prompt: turn.prompt === null ? null : { id: turn.prompt.id, text: turn.prompt.text, type: turn.prompt.type },
    skipsLeft: limit === SKIP_UNLIMITED ? null : Math.max(0, limit - turn.skipsUsed),
    respinsLeft: Math.max(0, state.settings.respinsPerTurn - turn.respinsUsed),
  };
}

export function buildSnapshot(state: RoomState, now: number): RoomSnapshot {
  const hidePassed = !state.settings.showPassCounts;
  return {
    version: state.version,
    epoch: state.epoch,
    code: state.code,
    mode: state.mode,
    isAdult: state.isAdult,
    status: state.status,
    hostId: state.hostId,
    settings: { ...state.settings, difficulties: [...state.settings.difficulties] },
    players: bySeat(state.players).map((player) => ({
      id: player.id,
      seat: player.seat,
      nickname: player.nickname,
      color: player.color,
      kind: player.kind,
      controllerId: player.controllerId,
      online: isOnline(state, player),
      isHost: player.id === state.hostId,
      stats: { ...player.stats, passed: hidePassed ? 0 : player.stats.passed },
    })),
    turn: state.turn === null || state.status === ROOM_STATUS.ENDED ? null : publicTurn(state, state.turn, now),
    lastResult: state.lastResult === null ? null : { ...state.lastResult },
    serverNow: now,
    expiresAt: expiryAt(state),
  };
}
