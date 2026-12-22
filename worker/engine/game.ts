import { MIN_PLAYERS } from "@shared/game/constants";
import { PAUSE_REASON, ROOM_STATUS, SETTINGS_FAILURE } from "@shared/game/enums";
import { applySettingsPatch, validateSettings } from "@shared/game/settings";
import type { COMMAND_TYPE, CommandOf } from "@shared/protocol/commands";
import { ERROR_CODE, ERROR_DETAIL } from "@shared/protocol/errors";
import { pushNotice } from "./effects";
import { NOTICE_CODE, NOTICE_PARAM } from "./enums";
import { reject } from "./errors";
import { restartAbsenceTimers } from "./lifecycle";
import { requireCustomQuestionsReady } from "./questions";
import { emptyStats, isHost, settingsPhase } from "./state";
import { endGame, startTurn } from "./turns";
import type { Player, Run } from "./types";

function requireHost(run: Run, actor: Player): void {
  if (!isHost(run.state, actor.id)) reject(ERROR_CODE.NOT_HOST, "Only the host can do that.");
}

function requireEnoughPlayers(run: Run): void {
  if (run.state.players.length < MIN_PLAYERS) {
    reject(ERROR_CODE.NOT_ENOUGH_PLAYERS, `At least ${MIN_PLAYERS} players are needed.`);
  }
}

/** Clears everything that belongs to one game, keeping the players and the settings. */
function resetGame(run: Run): void {
  const { state } = run;
  for (const player of state.players) player.stats = emptyStats();
  state.turn = null;
  state.turnCounter = 0;
  state.lastResult = null;
  state.cursor = { lastTargetId: null, lastSeat: null };
  state.usedPrompts = [];
  state.endedAt = null;
}

export function handleUpdateSettings(
  run: Run,
  actor: Player,
  command: CommandOf<typeof COMMAND_TYPE.ROOM_UPDATE_SETTINGS>,
): void {
  requireHost(run, actor);
  const { state } = run;
  const result = applySettingsPatch(state.settings, command.patch, {
    isAdult: state.isAdult,
    isPublic: state.isPublic,
    playerCount: state.players.length,
    phase: settingsPhase(state),
  });
  if (!result.ok) {
    if (result.reason === SETTINGS_FAILURE.INVALID_PHASE) {
      reject(ERROR_CODE.INVALID_PHASE, "Those settings cannot be changed right now.", {
        [ERROR_DETAIL.FIELDS]: result.fields,
      });
    }
    reject(ERROR_CODE.INVALID_PAYLOAD, "Those settings are not valid.", { [ERROR_DETAIL.PROBLEMS]: result.problems });
  }
  if (result.changed.length === 0) return;
  state.settings = result.settings;
  // Once a game is under way, "Our own questions" must already have what the room needs. In the lobby the host can still be typing.
  if (state.status !== ROOM_STATUS.LOBBY && (result.changed.includes("questionSource") || result.changed.includes("promptTypes"))) {
    requireCustomQuestionsReady(run);
  }
  // Turning photos off removes every photo (the stored bytes are deleted with the next save).
  if (result.changed.includes("allowPhotos") && !result.settings.allowPhotos) {
    for (const player of state.players) player.photoRev = 0;
  }
  pushNotice(run, NOTICE_CODE.SETTINGS_CHANGED, { [NOTICE_PARAM.FIELDS]: result.changed.join(",") });
}

export function handleStart(run: Run, actor: Player): void {
  requireHost(run, actor);
  const { state } = run;
  if (state.status !== ROOM_STATUS.LOBBY) reject(ERROR_CODE.INVALID_PHASE, "The game has already started.");
  requireEnoughPlayers(run);
  const problems = validateSettings(state.settings, { isAdult: state.isAdult, isPublic: state.isPublic, playerCount: state.players.length });
  if (problems.length > 0) reject(ERROR_CODE.INVALID_PAYLOAD, "The settings are not valid.", { [ERROR_DETAIL.PROBLEMS]: problems });

  requireCustomQuestionsReady(run);
  resetGame(run);
  state.status = ROOM_STATUS.PLAYING;
  startTurn(run);
  pushNotice(run, NOTICE_CODE.GAME_STARTED);
}

export function handlePause(run: Run, actor: Player): void {
  requireHost(run, actor);
  if (run.state.status !== ROOM_STATUS.PLAYING) reject(ERROR_CODE.INVALID_PHASE, "The game is not running.");
  run.state.status = ROOM_STATUS.PAUSED;
  pushNotice(run, NOTICE_CODE.GAME_PAUSED, { [NOTICE_PARAM.REASON]: PAUSE_REASON.HOST });
}

export function handleResume(run: Run, actor: Player): void {
  requireHost(run, actor);
  if (run.state.status !== ROOM_STATUS.PAUSED) reject(ERROR_CODE.INVALID_PHASE, "The game is not paused.");
  requireEnoughPlayers(run);
  run.state.status = ROOM_STATUS.PLAYING;
  restartAbsenceTimers(run);
  pushNotice(run, NOTICE_CODE.GAME_RESUMED);
}

export function handleEnd(run: Run, actor: Player): void {
  requireHost(run, actor);
  const { state } = run;
  if (state.status !== ROOM_STATUS.PLAYING && state.status !== ROOM_STATUS.PAUSED) {
    reject(ERROR_CODE.INVALID_PHASE, "There is no game to end.");
  }
  endGame(run);
}

export function handlePlayAgain(run: Run, actor: Player): void {
  requireHost(run, actor);
  if (run.state.status !== ROOM_STATUS.ENDED) reject(ERROR_CODE.INVALID_PHASE, "The game has not ended.");
  resetGame(run);
  run.state.status = ROOM_STATUS.LOBBY;
  pushNotice(run, NOTICE_CODE.GAME_RESTARTED);
}
