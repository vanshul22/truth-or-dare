import type { Prompt, PromptType } from "@shared/game/prompts";
import { planSpin } from "@shared/game/spin";
import type { Command } from "@shared/protocol/commands";
import { reject } from "./errors";
import { chooseTarget } from "./selection";
import { bySeat, canActFor, getPlayer, isHost, isOnline, requirePlayer } from "./state";
import type { Player, Run, Turn, TurnOutcome, TurnPhase } from "./types";

type TurnCommand<T extends Command["type"]> = Extract<Command, { type: T }>;

/** Begins the next turn, waiting for a spin. The previous target (if still here) is expected to spin. */
export function startTurn(run: Run): void {
  const { state } = run;
  state.turnCounter += 1;
  const last = state.cursor.lastTargetId === null ? undefined : getPlayer(state, state.cursor.lastTargetId);
  state.turn = {
    id: state.turnCounter,
    phase: "awaitingSpin",
    spinnerId: last && isOnline(state, last) ? last.id : state.hostId,
    targetId: null,
    excludedIds: [],
    spin: null,
    promptType: null,
    prompt: null,
    skipsUsed: 0,
    respinsUsed: 0,
  };
}

/** The reveal time is absolute, so a spin finishes "by itself": any later input moves it to the choosing phase. */
export function settleTurn(run: Run): void {
  const turn = run.state.turn;
  if (turn?.phase === "spinning" && turn.spin !== null && run.ctx.now >= turn.spin.revealAt) {
    turn.phase = "choosing";
  }
}

/** Validates "the game is running, this is the turn the client means, and it is in one of these phases". */
function currentTurn(run: Run, turnId: number, phases: readonly TurnPhase[]): Turn {
  const { state } = run;
  if (state.status !== "playing" || state.turn === null) reject("INVALID_PHASE", "The game is not in progress.");
  if (state.turn.id !== turnId) {
    reject("STALE_TURN", "That turn is already over.", { currentTurnId: state.turn.id });
  }
  if (!phases.includes(state.turn.phase)) {
    reject("INVALID_PHASE", `That is not possible while the turn is "${state.turn.phase}".`, {
      phase: state.turn.phase,
    });
  }
  return state.turn;
}

function targetOf(run: Run, turn: Turn): Player {
  return turn.targetId === null ? reject("INVALID_PHASE", "Nobody has been picked yet.") : requirePlayer(run.state, turn.targetId);
}

function requireCanAct(actor: Player, target: Player, what: string): void {
  if (!canActFor(actor, target)) reject("NOT_ALLOWED", `Only ${target.nickname} (or their device) can ${what}.`);
}

/** Picks a target (never a player already rejected this turn) and starts the spin. */
function startSpin(run: Run, turn: Turn, afterSeat: number | null): void {
  const { state, ctx } = run;
  const target =
    chooseTarget(state, ctx.rng, { excludedIds: turn.excludedIds, afterSeat }) ??
    reject("NO_ELIGIBLE_PLAYER", "Nobody is available to pick.");
  const seatIds = bySeat(state.players).map((player) => player.id);
  const targetIndex = seatIds.indexOf(target.id);
  const plan = planSpin({
    targetIndex,
    seatCount: seatIds.length,
    now: ctx.now,
    spinLength: state.settings.spinLength,
    rng: ctx.rng,
  });
  turn.targetId = target.id;
  turn.spin = { ...plan, seatIds, targetIndex };
  turn.phase = "spinning";
}

export function handleSpin(run: Run, actor: Player, command: TurnCommand<"turn.spin">): void {
  const turn = currentTurn(run, command.turnId, ["awaitingSpin"]);
  const { state } = run;
  if (!isHost(state, actor.id)) {
    if (state.settings.whoCanSpin === "host") reject("NOT_HOST", "Only the host can spin in this room.");
    const spinner = turn.spinnerId === null ? undefined : getPlayer(state, turn.spinnerId);
    if (!spinner || !canActFor(actor, spinner)) reject("NOT_ALLOWED", "It is not your turn to spin.");
  }
  startSpin(run, turn, state.cursor.lastSeat);
}

export function handleRespin(run: Run, actor: Player, command: TurnCommand<"turn.respin">): void {
  const turn = currentTurn(run, command.turnId, ["choosing"]);
  const { state } = run;
  if (!isHost(state, actor.id)) reject("NOT_HOST", "Only the host can re-spin.");
  if (turn.respinsUsed >= state.settings.respinsPerTurn) reject("RESPIN_LIMIT", "No re-spins left this turn.");
  const previous = targetOf(run, turn);
  turn.excludedIds.push(previous.id);
  turn.respinsUsed += 1;
  startSpin(run, turn, previous.seat);
}

/** Draws a prompt, keeping the no-repeat list (and resetting it for a pool that is used up). */
function drawPrompt(run: Run, type: PromptType): Prompt {
  const { state, ctx } = run;
  const result = ctx.prompts.draw(
    {
      deck: state.settings.deck,
      difficulties: state.settings.difficulties,
      type,
      isAdult: state.isAdult,
      mode: state.mode,
      playerCount: state.players.length,
      usedIds: new Set(state.usedPrompts),
    },
    ctx.rng,
  );
  if (result === null) reject("NO_PROMPTS", "There are no prompts for these settings.");
  if (result.exhaustedIds.length > 0) {
    const forgotten = new Set(result.exhaustedIds);
    state.usedPrompts = state.usedPrompts.filter((id) => !forgotten.has(id));
  }
  state.usedPrompts.push(result.prompt.id);
  return result.prompt;
}

export function handleChoose(run: Run, actor: Player, command: TurnCommand<"turn.choose">): void {
  const turn = currentTurn(run, command.turnId, ["choosing"]);
  const target = targetOf(run, turn);
  requireCanAct(actor, target, "choose");
  const allowed = run.state.settings.promptTypes;
  if (allowed !== "both" && allowed !== command.promptType) {
    reject("NOT_ALLOWED", `This room only plays ${allowed === "truth" ? "truths" : "dares"}.`);
  }
  turn.prompt = drawPrompt(run, command.promptType);
  turn.promptType = command.promptType;
  turn.phase = "prompt";
}

export function handleSkip(run: Run, actor: Player, command: TurnCommand<"turn.skip">): void {
  const turn = currentTurn(run, command.turnId, ["prompt"]);
  const target = targetOf(run, turn);
  requireCanAct(actor, target, "skip");
  const limit = run.state.settings.skipsPerTurn;
  if (limit !== "unlimited" && turn.skipsUsed >= limit) reject("SKIP_LIMIT", "No skips left this turn.");
  turn.prompt = drawPrompt(run, turn.promptType as PromptType);
  turn.skipsUsed += 1;
  target.stats.skipped += 1;
}

export function handlePass(run: Run, actor: Player, command: TurnCommand<"turn.pass">): void {
  const turn = currentTurn(run, command.turnId, ["choosing", "prompt"]);
  requireCanAct(actor, targetOf(run, turn), "pass");
  resolveTurn(run, "passed");
}

export function handleDone(run: Run, actor: Player, command: TurnCommand<"turn.done">): void {
  const turn = currentTurn(run, command.turnId, ["prompt"]);
  const target = targetOf(run, turn);
  if (!isHost(run.state, actor.id)) requireCanAct(actor, target, "finish");
  resolveTurn(run, "done");
}

export function handleMarkAbsent(run: Run, actor: Player, command: TurnCommand<"turn.markAbsent">): void {
  const turn = currentTurn(run, command.turnId, ["spinning", "choosing", "prompt"]);
  if (!isHost(run.state, actor.id)) reject("NOT_HOST", "Only the host can skip an absent player.");
  const target = targetOf(run, turn);
  if (isOnline(run.state, target)) reject("NOT_ALLOWED", `${target.nickname} is online.`);
  resolveTurn(run, "absent");
}

/**
 * Ends the current turn and starts the next one.
 * @param removedTarget the target, when they have already been taken out of the room ("left")
 */
export function resolveTurn(run: Run, outcome: TurnOutcome, removedTarget?: Player): void {
  const { state } = run;
  const turn = state.turn;
  if (turn === null || turn.targetId === null) return;
  const target = removedTarget ?? requirePlayer(state, turn.targetId);

  if (outcome !== "left") {
    target.stats.turns += 1;
    if (turn.promptType === "truth") target.stats.truths += 1;
    if (turn.promptType === "dare") target.stats.dares += 1;
    if (outcome === "done") target.stats.done += 1;
    if (outcome === "passed") target.stats.passed += 1;
    if (outcome === "absent") target.stats.absent += 1;
  }
  state.lastResult = {
    turnId: turn.id,
    targetId: target.id,
    targetNickname: target.nickname,
    promptType: turn.promptType,
    outcome,
  };
  state.cursor = { lastTargetId: outcome === "left" ? null : target.id, lastSeat: target.seat };
  startTurn(run);
}

/** Keeps the turn consistent after players were removed (they left, were kicked, or their seat was removed). */
export function onPlayersRemoved(run: Run, removed: readonly Player[]): void {
  const { state } = run;
  const removedIds = new Set(removed.map((player) => player.id));
  if (state.cursor.lastTargetId !== null && removedIds.has(state.cursor.lastTargetId)) {
    state.cursor = { ...state.cursor, lastTargetId: null };
  }
  const turn = state.turn;
  if (turn === null) return;
  turn.excludedIds = turn.excludedIds.filter((id) => !removedIds.has(id));

  if (turn.targetId !== null && removedIds.has(turn.targetId)) {
    resolveTurn(run, "left", removed.find((player) => player.id === turn.targetId));
  } else if (turn.spinnerId !== null && removedIds.has(turn.spinnerId)) {
    turn.spinnerId = state.hostId;
  }
}
