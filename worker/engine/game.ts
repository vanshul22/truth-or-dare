import { MIN_PLAYERS } from "@shared/game/constants";
import { applySettingsPatch, validateSettings } from "@shared/game/settings";
import type { Command } from "@shared/protocol/commands";
import { reject } from "./errors";
import { restartAbsenceTimers } from "./lifecycle";
import { emptyStats, isHost, settingsPhase } from "./state";
import { startTurn } from "./turns";
import type { Player, Run } from "./types";

type Cmd<T extends Command["type"]> = Extract<Command, { type: T }>;

function requireHost(run: Run, actor: Player): void {
  if (!isHost(run.state, actor.id)) reject("NOT_HOST", "Only the host can do that.");
}

function requireEnoughPlayers(run: Run): void {
  if (run.state.players.length < MIN_PLAYERS) {
    reject("NOT_ENOUGH_PLAYERS", `At least ${MIN_PLAYERS} players are needed.`);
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

export function handleUpdateSettings(run: Run, actor: Player, command: Cmd<"room.updateSettings">): void {
  requireHost(run, actor);
  const { state } = run;
  const result = applySettingsPatch(state.settings, command.patch, {
    isAdult: state.isAdult,
    playerCount: state.players.length,
    phase: settingsPhase(state),
  });
  if (!result.ok) {
    if (result.reason === "INVALID_PHASE") {
      reject("INVALID_PHASE", "Those settings cannot be changed right now.", { fields: result.fields });
    }
    reject("INVALID_PAYLOAD", "Those settings are not valid.", { problems: result.problems });
  }
  if (result.changed.length === 0) return;
  state.settings = result.settings;
  run.effects.push({ type: "notice", code: "settings.changed", params: { fields: result.changed.join(",") } });
}

export function handleStart(run: Run, actor: Player): void {
  requireHost(run, actor);
  const { state } = run;
  if (state.status !== "lobby") reject("INVALID_PHASE", "The game has already started.");
  requireEnoughPlayers(run);
  const problems = validateSettings(state.settings, { isAdult: state.isAdult, playerCount: state.players.length });
  if (problems.length > 0) reject("INVALID_PAYLOAD", "The settings are not valid.", { problems });

  resetGame(run);
  state.status = "playing";
  startTurn(run);
  run.effects.push({ type: "notice", code: "game.started" });
}

export function handlePause(run: Run, actor: Player): void {
  requireHost(run, actor);
  if (run.state.status !== "playing") reject("INVALID_PHASE", "The game is not running.");
  run.state.status = "paused";
  run.effects.push({ type: "notice", code: "game.paused", params: { reason: "host" } });
}

export function handleResume(run: Run, actor: Player): void {
  requireHost(run, actor);
  if (run.state.status !== "paused") reject("INVALID_PHASE", "The game is not paused.");
  requireEnoughPlayers(run);
  run.state.status = "playing";
  restartAbsenceTimers(run);
  run.effects.push({ type: "notice", code: "game.resumed" });
}

export function handleEnd(run: Run, actor: Player): void {
  requireHost(run, actor);
  const { state } = run;
  if (state.status !== "playing" && state.status !== "paused") reject("INVALID_PHASE", "There is no game to end.");
  state.status = "ended";
  state.endedAt = run.ctx.now;
  state.turn = null;
  run.effects.push({ type: "notice", code: "game.ended" });
}

export function handlePlayAgain(run: Run, actor: Player): void {
  requireHost(run, actor);
  if (run.state.status !== "ended") reject("INVALID_PHASE", "The game has not ended.");
  resetGame(run);
  run.state.status = "lobby";
  run.effects.push({ type: "notice", code: "game.restarted" });
}
