import { isBlockedPlayerText } from "@shared/content/chat-filter";
import { checkAnswer, type RevealedAnswer } from "@shared/game/answers";
import { cleanChatText } from "@shared/game/chat";
import { QUESTION_HOLD_MS } from "@shared/game/constants";
import { cleanQuestionText, drawCustom, QUESTION_REFUSAL, toPrompt, type QuestionRefusal } from "@shared/game/custom-questions";
import {
  PROMPT_TYPE,
  PROMPT_TYPE_RULE,
  QUESTION_SOURCE,
  ROOM_MODE,
  SKIP_UNLIMITED,
  TURN_OUTCOME,
  TURN_PHASE,
  WHO_CAN_SPIN,
  ROOM_STATUS,
  type PromptType,
  type TurnOutcome,
  type TurnPhase,
} from "@shared/game/enums";
import type { Prompt } from "@shared/game/prompts";
import { planSpin } from "@shared/game/spin";
import type { COMMAND_TYPE, CommandOf } from "@shared/protocol/commands";
import { ERROR_CODE, ERROR_DETAIL } from "@shared/protocol/errors";
import { pushNotice } from "./effects";
import { NOTICE_CODE, NOTICE_PARAM } from "./enums";
import { reject } from "./errors";
import { chooseTarget } from "./selection";
import { bySeat, canActFor, getPlayer, isHost, isOnline, requirePlayer } from "./state";
import type { Player, Run, Turn } from "./types";

/** Begins the next turn, waiting for a spin. The previous target (if still here) is expected to spin. */
export function startTurn(run: Run): void {
  const { state } = run;
  state.turnCounter += 1;
  const last = state.cursor.lastTargetId === null ? undefined : getPlayer(state, state.cursor.lastTargetId);
  state.turn = {
    id: state.turnCounter,
    phase: TURN_PHASE.AWAITING_SPIN,
    spinnerId: last && isOnline(state, last) ? last.id : state.hostId,
    targetId: null,
    excludedIds: [],
    spin: null,
    promptType: null,
    prompt: null,
    respinsUsed: 0,
    promptEndsAt: null,
    promptLeftMs: null,
    timedOut: false,
    askedBy: null,
    holdEndsAt: null,
    heldBy: null,
  };
}

/** The reveal time is absolute, so a spin finishes "by itself": any later input moves it to the choosing phase. */
export function settleTurn(run: Run): void {
  const { state, ctx } = run;
  const turn = state.turn;
  if (turn === null) return;
  if (turn.phase === TURN_PHASE.SPINNING && turn.spin !== null && ctx.now >= turn.spin.revealAt) {
    turn.phase = TURN_PHASE.CHOOSING;
  }
  // The prompt timer ends the same way: it is an absolute time, so any later input notices it.
  if (
    state.status === ROOM_STATUS.PLAYING &&
    turn.phase === TURN_PHASE.PROMPT &&
    turn.promptEndsAt !== null &&
    ctx.now >= turn.promptEndsAt
  ) {
    turn.promptEndsAt = null;
    turn.timedOut = true;
    const target = turn.targetId === null ? undefined : getPlayer(state, turn.targetId);
    pushNotice(run, NOTICE_CODE.TURN_TIME_UP, {
      ...(target ? { [NOTICE_PARAM.PLAYER_ID]: target.id, [NOTICE_PARAM.NICKNAME]: target.nickname } : {}),
    });
  }
}

/** Starts (or restarts, after a Skip) the countdown for the prompt on screen, when the room uses a timer. */
function startPromptClock(run: Run, turn: Turn): void {
  const seconds = run.state.settings.turnTimerSec;
  turn.promptEndsAt = seconds > 0 ? run.ctx.now + seconds * 1000 : null;
  turn.promptLeftMs = null;
  turn.timedOut = false;
}

/** A pause stops the clock; the player keeps exactly the time they had. */
export function freezePromptClock(run: Run): void {
  const turn = run.state.turn;
  if (turn !== null) releaseHold(run, turn);
  if (turn?.promptEndsAt == null) return;
  turn.promptLeftMs = Math.max(0, turn.promptEndsAt - run.ctx.now);
  turn.promptEndsAt = null;
}

export function thawPromptClock(run: Run): void {
  const turn = run.state.turn;
  if (turn?.promptLeftMs == null) return;
  turn.promptEndsAt = run.ctx.now + turn.promptLeftMs;
  turn.promptLeftMs = null;
}

/** Ends a hold early and gives the prompt timer back the part that was not used. */
function releaseHold(run: Run, turn: Turn): void {
  const unused = (turn.holdEndsAt ?? 0) - run.ctx.now;
  if (unused > 0 && turn.promptEndsAt !== null) turn.promptEndsAt -= unused;
  turn.holdEndsAt = null;
}

function requireNotHeld(run: Run, turn: Turn): void {
  if ((turn.holdEndsAt ?? 0) > run.ctx.now) reject(ERROR_CODE.CARD_ON_HOLD, "Someone is writing a question. Wait a moment.");
}

/**
 * While another player types their own question, the picked player cannot finish the card (and the timer waits),
 * so the question is not lost. It lasts at most QUESTION_HOLD_MS and happens once a turn. A signal that does not
 * fit the moment changes nothing.
 */
export function handleHold(run: Run, playerId: string, on: boolean): void {
  const { state, ctx } = run;
  const turn = state.turn;
  if (turn === null || turn.targetId === null || turn.phase !== TURN_PHASE.PROMPT) return;
  if (!on) {
    if (turn.heldBy === playerId) releaseHold(run, turn);
    return;
  }
  const actor = getPlayer(state, playerId);
  const target = getPlayer(state, turn.targetId);
  if (state.status !== ROOM_STATUS.PLAYING || actor === undefined || target === undefined || canActFor(actor, target)) return;
  if (!state.settings.playerQuestions || turn.askedBy != null || turn.timedOut || turn.heldBy != null) return;
  turn.heldBy = playerId;
  turn.holdEndsAt = ctx.now + QUESTION_HOLD_MS;
  if (turn.promptEndsAt !== null) turn.promptEndsAt += QUESTION_HOLD_MS;
}

/** Validates "the game is running, this is the turn the client means, and it is in one of these phases". */
function currentTurn(run: Run, turnId: number, phases: readonly TurnPhase[]): Turn {
  const { state } = run;
  if (state.status !== ROOM_STATUS.PLAYING || state.turn === null) {
    reject(ERROR_CODE.INVALID_PHASE, "The game is not in progress.");
  }
  if (state.turn.id !== turnId) {
    reject(ERROR_CODE.STALE_TURN, "That turn is already over.", { [ERROR_DETAIL.CURRENT_TURN_ID]: state.turn.id });
  }
  if (!phases.includes(state.turn.phase)) {
    reject(ERROR_CODE.INVALID_PHASE, `That is not possible while the turn is "${state.turn.phase}".`, {
      [ERROR_DETAIL.PHASE]: state.turn.phase,
    });
  }
  return state.turn;
}

function targetOf(run: Run, turn: Turn): Player {
  return turn.targetId === null
    ? reject(ERROR_CODE.INVALID_PHASE, "Nobody has been picked yet.")
    : requirePlayer(run.state, turn.targetId);
}

function requireCanAct(actor: Player, target: Player, what: string): void {
  if (!canActFor(actor, target)) {
    reject(ERROR_CODE.NOT_ALLOWED, `Only ${target.nickname} (or their device) can ${what}.`);
  }
}

/** Picks a target (never a player already rejected this turn) and starts the spin. */
function startSpin(run: Run, turn: Turn, afterSeat: number | null): void {
  const { state, ctx } = run;
  const target =
    chooseTarget(state, ctx.rng, { excludedIds: turn.excludedIds, afterSeat }) ??
    reject(ERROR_CODE.NO_ELIGIBLE_PLAYER, "Nobody is available to pick.");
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
  turn.phase = TURN_PHASE.SPINNING;
}

export function handleSpin(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_SPIN>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.AWAITING_SPIN]);
  const { state } = run;
  if (!isHost(state, actor.id)) {
    if (state.settings.whoCanSpin === WHO_CAN_SPIN.HOST) {
      reject(ERROR_CODE.NOT_HOST, "Only the host can spin in this room.");
    }
    const spinner = turn.spinnerId === null ? undefined : getPlayer(state, turn.spinnerId);
    if (!spinner || !canActFor(actor, spinner)) reject(ERROR_CODE.NOT_ALLOWED, "It is not your turn to spin.");
  }
  startSpin(run, turn, state.cursor.lastSeat);
}

export function handleRespin(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_RESPIN>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.CHOOSING]);
  const { state } = run;
  if (!isHost(state, actor.id)) reject(ERROR_CODE.NOT_HOST, "Only the host can re-spin.");
  if (turn.respinsUsed >= state.settings.respinsPerTurn) {
    reject(ERROR_CODE.RESPIN_LIMIT, "No re-spins left this turn.");
  }
  const previous = targetOf(run, turn);
  turn.excludedIds.push(previous.id);
  turn.respinsUsed += 1;
  startSpin(run, turn, previous.seat);
}

/** Draws a prompt, keeping the no-repeat list (and resetting it for a pool that is used up). */
function drawPrompt(run: Run, type: PromptType): Prompt {
  const { state, ctx } = run;
  const query = {
    deck: state.settings.deck,
    difficulties: state.settings.difficulties,
    type,
    isAdult: state.isAdult,
    mode: state.mode,
    playerCount: state.players.length,
    usedIds: new Set(state.usedPrompts),
  };
  // "Our own questions" ignore the deck and the levels: the host's list is the whole pool.
  const result =
    state.settings.questionSource === QUESTION_SOURCE.CUSTOM
      ? drawCustom(state.customQuestions, type, query.usedIds, ctx.rng, state.settings.deck)
      : ctx.prompts.draw(query, ctx.rng);
  if (result === null) reject(ERROR_CODE.NO_PROMPTS, "There are no prompts for these settings.");
  if (result.exhaustedIds.length > 0) {
    const forgotten = new Set(result.exhaustedIds);
    state.usedPrompts = state.usedPrompts.filter((id) => !forgotten.has(id));
  }
  state.usedPrompts.push(result.prompt.id);
  return result.prompt;
}

export function handleChoose(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_CHOOSE>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.CHOOSING]);
  const target = targetOf(run, turn);
  requireCanAct(actor, target, "choose");
  const allowed = run.state.settings.promptTypes;
  if (allowed !== PROMPT_TYPE_RULE.BOTH && allowed !== command.promptType) {
    reject(ERROR_CODE.NOT_ALLOWED, `This room only plays ${allowed === PROMPT_TYPE_RULE.TRUTH ? "truths" : "dares"}.`);
  }
  turn.prompt = drawPrompt(run, command.promptType);
  turn.promptType = command.promptType;
  turn.phase = TURN_PHASE.PROMPT;
  startPromptClock(run, turn);
}

export function handleSkip(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_SKIP>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.PROMPT]);
  const target = targetOf(run, turn);
  requireCanAct(actor, target, "skip");
  requireNotHeld(run, turn);
  if (turn.timedOut) reject(ERROR_CODE.NOT_ALLOWED, "Time is up. The host decides what happens next.");
  const limit = run.state.settings.skipsPerGame;
  // The allowance is for the whole game, per player: skipping now leaves one fewer for every later turn.
  if (limit !== SKIP_UNLIMITED && target.stats.skipped >= limit) reject(ERROR_CODE.SKIP_LIMIT, "You have used all your skips for this game.");
  if (turn.askedBy != null) reject(ERROR_CODE.NOT_ALLOWED, "A player asked this one, so it cannot be skipped.");
  turn.prompt = drawPrompt(run, turn.promptType as PromptType);
  target.stats.skipped += 1;
  startPromptClock(run, turn);
}

export function handlePass(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_PASS>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.CHOOSING, TURN_PHASE.PROMPT]);
  const target = targetOf(run, turn);
  // When time runs out the host decides, so the host may pass on the player's behalf (and that is not held against the allowance).
  requireNotHeld(run, turn);
  const hostDecides = turn.timedOut && isHost(run.state, actor.id);
  if (!hostDecides) {
    requireCanAct(actor, target, "pass");
    // Like skips, passes are an allowance per player for the whole game.
    if (target.stats.passed >= run.state.settings.passesPerGame) reject(ERROR_CODE.PASS_LIMIT, "You have used all your passes for this game.");
  }
  resolveTurn(run, TURN_OUTCOME.PASSED);
}

export function handleDone(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_DONE>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.PROMPT]);
  const target = targetOf(run, turn);
  if (!isHost(run.state, actor.id)) requireCanAct(actor, target, "finish");
  requireNotHeld(run, turn);
  resolveTurn(run, TURN_OUTCOME.DONE);
}

/**
 * Another player's own question for the picked player. It replaces the card, keeps the truth or dare the
 * picked player chose, and can happen only once in a turn. It is not kept after the turn.
 */
export function handleAsk(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_ASK>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.PROMPT]);
  const { state, ctx } = run;
  const target = targetOf(run, turn);
  if (!state.settings.playerQuestions) reject(ERROR_CODE.NOT_ALLOWED, "The host has turned off players' own questions.");
  // On a shared screen one device speaks for everybody, so it cannot be told apart from the picked player's.
  if (state.mode !== ROOM_MODE.LOCAL && canActFor(actor, target)) reject(ERROR_CODE.NOT_ALLOWED, "You cannot write your own question.");
  if (turn.askedBy != null) reject(ERROR_CODE.ALREADY_ASKED, "Someone has already asked this turn.");
  if (turn.timedOut) reject(ERROR_CODE.NOT_ALLOWED, "Time is up. The host decides what happens next.");
  const refuse = (reason: QuestionRefusal) => reject(ERROR_CODE.QUESTION_REFUSED, "That question was not sent.", { [ERROR_DETAIL.REASON]: reason });
  const cleaned = cleanQuestionText(command.text);
  if (!cleaned.ok) return refuse(cleaned.reason);
  // The same rules as chat: no links, nothing from the blocked list.
  if (!cleanChatText(cleaned.text).ok || isBlockedPlayerText(cleaned.text)) return refuse(QUESTION_REFUSAL.BLOCKED);
  turn.prompt = toPrompt({ id: `a-${ctx.newId()}`, type: turn.promptType as PromptType, text: cleaned.text }, state.settings.deck);
  turn.askedBy = actor.nickname;
  turn.holdEndsAt = null;
  startPromptClock(run, turn);
}

/**
 * The picked player answers a truth on screen. It counts as done, and the room sees the answer until the next
 * turn ends. It cannot be changed: by then the turn is over.
 */
export function handleAnswer(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_ANSWER>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.PROMPT]);
  const target = targetOf(run, turn);
  requireCanAct(actor, target, "answer");
  requireNotHeld(run, turn);
  const prompt = turn.prompt;
  const spec = prompt?.answer ?? null;
  if (prompt === null || spec === null) reject(ERROR_CODE.NOT_ALLOWED, "A dare is done, not answered.");
  const answer = checkAnswer(spec, command) ?? reject(ERROR_CODE.ANSWER_REFUSED, "That answer does not fit this question.");
  // Typed words are held to the chat's rules: no links, nothing from the blocked list.
  if (answer.text.length > 0 && (!cleanChatText(answer.text).ok || isBlockedPlayerText(answer.text))) {
    reject(ERROR_CODE.ANSWER_REFUSED, "That answer has a link or a blocked word.");
  }
  const options = "options" in spec ? spec.options : [];
  resolveTurn(run, TURN_OUTCOME.DONE, undefined, {
    question: { text: prompt.text, hinglish: prompt.hinglish },
    picked: answer.choices.flatMap((choice) => options[choice] ?? []),
    text: answer.text,
  });
}

export function handleMarkAbsent(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.TURN_MARK_ABSENT>): void {
  const turn = currentTurn(run, command.turnId, [TURN_PHASE.SPINNING, TURN_PHASE.CHOOSING, TURN_PHASE.PROMPT]);
  if (!isHost(run.state, actor.id)) reject(ERROR_CODE.NOT_HOST, "Only the host can skip an absent player.");
  const target = targetOf(run, turn);
  if (isOnline(run.state, target)) reject(ERROR_CODE.NOT_ALLOWED, `${target.nickname} is online.`);
  resolveTurn(run, TURN_OUTCOME.ABSENT);
}

/**
 * Ends the current turn and starts the next one.
 * @param removedTarget the target, when they have already been taken out of the room ("left")
 */
export function resolveTurn(run: Run, outcome: TurnOutcome, removedTarget?: Player, answer: RevealedAnswer | null = null): void {
  const { state } = run;
  const turn = state.turn;
  if (turn === null || turn.targetId === null) return;
  const target = removedTarget ?? requirePlayer(state, turn.targetId);

  if (outcome !== TURN_OUTCOME.LEFT) {
    target.stats.turns += 1;
    if (turn.promptType === PROMPT_TYPE.TRUTH) target.stats.truths += 1;
    if (turn.promptType === PROMPT_TYPE.DARE) target.stats.dares += 1;
    if (outcome === TURN_OUTCOME.DONE) target.stats.done += 1;
    if (outcome === TURN_OUTCOME.PASSED) target.stats.passed += 1;
    if (outcome === TURN_OUTCOME.ABSENT) target.stats.absent += 1;
  }
  state.lastResult = {
    turnId: turn.id,
    targetId: target.id,
    targetNickname: target.nickname,
    promptType: turn.promptType,
    outcome,
    answer,
  };
  state.cursor = { lastTargetId: outcome === TURN_OUTCOME.LEFT ? null : target.id, lastSeat: target.seat };
  // The game has a fixed length: after the last turn it ends and the results are shown.
  if (state.turnCounter >= state.settings.totalTurns) endGame(run);
  else startTurn(run);
}

/** Ends the game (the last turn was played, or the host ended it). The players and their stats stay for the results. */
export function endGame(run: Run): void {
  const { state } = run;
  state.status = ROOM_STATUS.ENDED;
  state.endedAt = run.ctx.now;
  state.turn = null;
  pushNotice(run, NOTICE_CODE.GAME_ENDED);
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
    resolveTurn(run, TURN_OUTCOME.LEFT, removed.find((player) => player.id === turn.targetId));
  } else if (turn.spinnerId !== null && removedIds.has(turn.spinnerId)) {
    turn.spinnerId = state.hostId;
  }
}
