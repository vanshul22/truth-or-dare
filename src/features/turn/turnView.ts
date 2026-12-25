import { PLAYER_KIND, PROMPT_LANGUAGE, PROMPT_TYPE, PROMPT_TYPE_RULE, ROOM_MODE, ROOM_STATUS, TURN_OUTCOME, TURN_PHASE, WHO_CAN_SPIN, type PromptLanguage, type PromptType } from "../../../shared/game/enums";
import type { AnswerSpec } from "../../../shared/game/answers";
import type { PublicPlayer, PublicResult, RoomSnapshot } from "../../../shared/protocol/snapshot";
import { findPlayer, isHostPlayer } from "../room/viewModel";

/**
 * What the turn screen offers one person, worked out from the room snapshot. The server checks every
 * command again; these rules only decide which buttons to show, and they mirror the server's rules:
 * the picked player (or the device that controls their seat) chooses, skips and passes; the host can also
 * mark them finished or skip them when they are offline.
 */

export const TURN_STEP = { NONE: "none", SPIN: "spin", SPINNING: "spinning", CHOOSE: "choose", PROMPT: "prompt" } as const;
export type TurnStep = (typeof TURN_STEP)[keyof typeof TURN_STEP];

export type TurnView = {
  step: TurnStep;
  turnId: number | null;
  paused: boolean;
  spinner: PublicPlayer | null;
  target: PublicPlayer | null;
  targetOffline: boolean;
  canSpin: boolean;
  /** The host may spin, but it is this other player's turn to: the button says so. */
  spinningFor: string | null;
  canRespin: boolean;
  respinsLeft: number;
  choices: PromptType[];
  canChoose: boolean;
  canPass: boolean;
  canSkip: boolean;
  /** `null` means unlimited. */
  skipsLeft: number | null;
  passesLeft: number;
  canDone: boolean;
  /** The host may finish this other player's turn: the button says whose. */
  doneFor: string | null;
  canMarkAbsent: boolean;
  promptType: PromptType | null;
  promptText: string | null;
  /** How this truth can be answered on screen; null for dares and outside the prompt step. */
  answerSpec: AnswerSpec | null;
  /** This person is the one answering (their own turn, or a seat their device controls). */
  canAnswer: boolean;
  /** Changes whenever a new prompt appears, so a half-made answer never carries over. */
  promptKey: string;
  /** The last answer, on show until the next turn's prompt. */
  reveal: Reveal | null;
  /** Seconds the room gives for a prompt; 0 means no timer. */
  timerSec: number;
  promptEndsAt: number | null;
  /** Time left while paused. */
  promptLeftMs: number | null;
  /** Time ran out: the host decides (Done or Pass), and Skip is gone. */
  timedOut: boolean;
  /** This person may give the picked player their own question (once per turn). */
  canAsk: boolean;
  askedBy: string | null;
  /** The card waits until then for a question being typed. */
  holdEndsAt: number | null;
};

const STEP_OF_PHASE = {
  [TURN_PHASE.AWAITING_SPIN]: TURN_STEP.SPIN,
  [TURN_PHASE.SPINNING]: TURN_STEP.SPINNING,
  [TURN_PHASE.CHOOSING]: TURN_STEP.CHOOSE,
  [TURN_PHASE.PROMPT]: TURN_STEP.PROMPT,
} as const;

/** The person at this seat, or someone whose device controls it (the host's device for shared-screen seats). */
const actsFor = (me: string | null, player: PublicPlayer | null): boolean => me !== null && player !== null && (player.id === me || player.controllerId === me);

export function choicesFor(rule: RoomSnapshot["settings"]["promptTypes"]): PromptType[] {
  if (rule === PROMPT_TYPE_RULE.TRUTH) return [PROMPT_TYPE.TRUTH];
  if (rule === PROMPT_TYPE_RULE.DARE) return [PROMPT_TYPE.DARE];
  return [PROMPT_TYPE.TRUTH, PROMPT_TYPE.DARE];
}

/** The wording of the current prompt this reader chose. */
export function promptTextIn(prompt: { text: string; hinglish: string } | null | undefined, language: PromptLanguage): string | null {
  if (!prompt) return null;
  return language === PROMPT_LANGUAGE.HINGLISH ? prompt.hinglish : prompt.text;
}

export type Reveal = { name: string; question: string; answer: string };

/** The finished turn's answer in the reader's language; null when nothing was answered on screen. */
export function revealOf(result: PublicResult | null, language: PromptLanguage): Reveal | null {
  const answer = result?.answer;
  if (!result || !answer) return null;
  const word = (entry: { text: string; hinglish: string }) => promptTextIn(entry, language) ?? entry.text;
  return { name: result.targetNickname, question: word(answer.question), answer: answer.picked.length > 0 ? answer.picked.map(word).join(", ") : answer.text };
}

export function turnView(room: RoomSnapshot, me: string | null, language: PromptLanguage = PROMPT_LANGUAGE.ENGLISH): TurnView {
  const live = room.status === ROOM_STATUS.PLAYING || room.status === ROOM_STATUS.PAUSED;
  const turn = live ? room.turn : null;
  const paused = room.status === ROOM_STATUS.PAUSED;
  const step = turn === null ? TURN_STEP.NONE : STEP_OF_PHASE[turn.phase];
  const isHost = isHostPlayer(room, me);
  const spinner = findPlayer(room, turn?.spinnerId ?? null);
  const target = step === TURN_STEP.SPIN || turn === null ? null : findPlayer(room, turn.targetId);
  const targetActs = actsFor(me, target);
  const active = !paused && turn !== null;
  const skipsLeft = turn?.skipsLeft ?? null;
  const passesLeft = turn?.passesLeft ?? 0;
  const mayChooseOrPass = active && targetActs;
  const timedOut = turn?.timedOut ?? false;
  const answerSpec = step === TURN_STEP.PROMPT ? (turn?.prompt?.answer ?? null) : null;
  const betweenPrompts = step === TURN_STEP.SPIN || step === TURN_STEP.SPINNING;

  return {
    step,
    turnId: turn?.id ?? null,
    paused,
    spinner,
    target,
    targetOffline: target !== null && !target.online,
    canSpin: active && step === TURN_STEP.SPIN && (isHost || (room.settings.whoCanSpin === WHO_CAN_SPIN.HOST_AND_CURRENT && actsFor(me, spinner))),
    spinningFor: isHost && room.settings.whoCanSpin === WHO_CAN_SPIN.HOST_AND_CURRENT && spinner !== null && !actsFor(me, spinner) ? spinner.nickname : null,
    canRespin: active && step === TURN_STEP.CHOOSE && isHost && (turn?.respinsLeft ?? 0) > 0,
    respinsLeft: turn?.respinsLeft ?? 0,
    choices: choicesFor(room.settings.promptTypes),
    canChoose: mayChooseOrPass && step === TURN_STEP.CHOOSE,
    // When time is up the host may pass for the player, as the server allows.
    canPass: (mayChooseOrPass && passesLeft > 0 && (step === TURN_STEP.CHOOSE || step === TURN_STEP.PROMPT)) || (active && step === TURN_STEP.PROMPT && timedOut && isHost),
    canSkip: mayChooseOrPass && step === TURN_STEP.PROMPT && !timedOut && !turn?.askedBy && (skipsLeft === null || skipsLeft > 0),
    canAsk: active && step === TURN_STEP.PROMPT && !timedOut && !turn?.askedBy && room.settings.playerQuestions && me !== null && (room.mode === ROOM_MODE.LOCAL ? isHost : !targetActs),
    askedBy: turn?.askedBy ?? null,
    holdEndsAt: step === TURN_STEP.PROMPT ? (turn?.holdEndsAt ?? null) : null,
    skipsLeft,
    passesLeft,
    // A bot finishes its own turn.
    canDone: active && step === TURN_STEP.PROMPT && (targetActs || isHost) && target?.kind !== PLAYER_KIND.BOT,
    doneFor: isHost && !targetActs && target !== null ? target.nickname : null,
    canMarkAbsent: active && isHost && target !== null && !target.online && (step === TURN_STEP.SPINNING || step === TURN_STEP.CHOOSE || step === TURN_STEP.PROMPT),
    promptType: turn?.promptType ?? null,
    promptText: promptTextIn(turn?.prompt, language),
    answerSpec,
    canAnswer: answerSpec !== null && mayChooseOrPass,
    promptKey: `${turn?.id ?? 0}:${turn?.prompt?.id ?? ""}`,
    reveal: betweenPrompts ? revealOf(room.lastResult, language) : null,
    timerSec: room.settings.turnTimerSec,
    promptEndsAt: turn?.promptEndsAt ?? null,
    promptLeftMs: turn?.promptLeftMs ?? null,
    timedOut,
  };
}

/** One plain sentence about how the last turn ended, for everyone. */
export function describeResult(result: PublicResult): string {
  const who = result.targetNickname;
  switch (result.outcome) {
    case TURN_OUTCOME.DONE:
      return result.promptType === PROMPT_TYPE.DARE ? `${who} did the dare.` : `${who} answered the truth.`;
    case TURN_OUTCOME.PASSED:
      return `${who} passed.`;
    case TURN_OUTCOME.ABSENT:
      return `${who} was away, so their turn was skipped.`;
    case TURN_OUTCOME.LEFT:
      return `${who} left, so their turn was skipped.`;
    default:
      return `${who}'s turn ended.`;
  }
}

/** What to say about skips left on the Skip button. */
export const passLabel = (passesLeft: number): string => `Pass (${passesLeft} left)`;
export const skipLabel = (skipsLeft: number | null): string => (skipsLeft === null ? "Skip" : `Skip (${skipsLeft} left)`);
