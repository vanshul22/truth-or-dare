"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { DareChip, TruthChip } from "@/components/ui/Chips";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { usePrefs } from "@/prefs/usePrefs";
import { Choosing, Paused, TurnDone } from "@/illustrations/TurnStates";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import type { AnswerInput } from "../../../shared/game/answers";
import { PROMPT_TYPE, type PromptType } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "../room/copy";
import { AnswerReveal } from "./AnswerReveal";
import { AnswerSheet } from "./AnswerSheet";
import { AskSheet } from "./AskSheet";
import { announcementFor, formatClock, isUrgent, secondsLeft, timerFraction } from "./timerMath";
import { useCountdown } from "./useCountdown";
import { LanguageSwitch } from "./LanguageSwitch";
import { describeResult, passLabel, skipLabel, TURN_STEP, turnView, type TurnView } from "./turnView";

type Send = (command: CommandInput) => Promise<CommandResult>;
type Props = { room: RoomSnapshot; me: string | null; send: Send; onError: (message: string | null) => void; clockOffsetMs: number | null; typing: readonly string[]; onTyping: (on: boolean) => void };

/** Prompts longer than this get a smaller font so they always fit the fixed turn zone. */
const LONG_PROMPT_CHARS = 110;
const PROMPT_LENGTH = { SHORT: "short", LONG: "long" } as const;

const PROMPT_STYLE: Record<PromptType, { border: string; chip: React.ReactNode }> = {
  [PROMPT_TYPE.TRUTH]: { border: "border-truth", chip: <TruthChip /> },
  [PROMPT_TYPE.DARE]: { border: "border-dare", chip: <DareChip /> },
};

/**
 * The countdown for the prompt on screen. Every device shows the same seconds because it counts down to the
 * server's end time. Screen readers hear it at a few checkpoints only; at zero nothing happens by itself and
 * the host decides.
 */
function PromptTimer({ view, isHost, name, clockOffsetMs }: { view: TurnView; isHost: boolean; name: string; clockOffsetMs: number | null }) {
  const left = useCountdown(view.promptEndsAt, view.promptLeftMs, clockOffsetMs);
  if (view.timedOut) {
    return (
      <p className="rounded-card border-2 border-dare bg-surface px-4 py-3 font-semibold" role="status">
        {isHost ? `Time's up! Choose Done or Pass for ${name}.` : "Time's up! Waiting for the host to decide."}
      </p>
    );
  }
  if (left === null) return null;
  const seconds = secondsLeft(left);
  const urgent = isUrgent(left);
  const frozen = view.promptLeftMs !== null;
  return (
    <div className="grid w-full max-w-sm gap-1">
      <div role="timer" aria-label="Time left" className={`flex items-center justify-between gap-3 text-sm font-bold ${urgent ? "text-dare" : "text-muted"}`}>
        <span aria-hidden="true" className="font-display text-xl tabular-nums">
          {formatClock(seconds)}
        </span>
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <span
            className={`block h-full rounded-full ${urgent ? "bg-dare" : "bg-primary"} transition-[width] duration-1000 ease-linear motion-reduce:transition-none`}
            style={{ width: `${Math.round(timerFraction(left, view.timerSec) * 100)}%` }}
          />
        </span>
      </div>
      <p className="sr-only" role="status">
        {frozen ? "" : (announcementFor(seconds, view.timerSec) ?? "")}
      </p>
    </div>
  );
}

/** Everything under the spinner: spin, choose, the prompt and what to do with it, and how the last turn ended. */
export function TurnPanel({ room, me, send, onError, clockOffsetMs, typing, onTyping }: Props) {
  // Someone who lost their connection cannot close their box, so only people who are here are named.
  const writers = room.players.filter((player) => player.online && typing.includes(player.id)).map((player) => player.nickname);
  const [busy, setBusy] = useState(false);
  const { prefs } = usePrefs();
  const view = turnView(room, me, prefs.language);
  const name = view.target?.nickname ?? "";
  const [draft, setDraft] = useState("");
  const holdLeft = useCountdown(view.holdEndsAt, null, clockOffsetMs);
  const held = view.holdEndsAt !== null && holdLeft !== null && holdLeft > 0;

  async function act(command: CommandInput) {
    setBusy(true);
    const result = await send(command);
    setBusy(false);
    onError(result.ok ? null : describeCommandError(result.code));
  }
  /** Sends an answer; a refusal is shown inside the sheet, where the person is looking. */
  async function answer(input: AnswerInput): Promise<string | null> {
    setBusy(true);
    const result = await send({ type: COMMAND_TYPE.TURN_ANSWER, turnId: view.turnId ?? 0, text: input.text, choices: input.choices && [...input.choices] });
    setBusy(false);
    return result.ok ? null : describeCommandError(result.code);
  }
  /** Sends this person's own question; a refusal is shown inside the sheet. */
  async function ask(text: string): Promise<string | null> {
    setBusy(true);
    const result = await send({ type: COMMAND_TYPE.TURN_ASK, turnId: view.turnId ?? 0, text });
    setBusy(false);
    return result.ok ? null : describeCommandError(result.code, result.details);
  }
  const turnId = view.turnId ?? 0;

  if (view.step === TURN_STEP.NONE) return null;
  if (view.paused) {
    return (
      <div className="grid justify-items-center gap-2 text-center">
        <Paused className="max-w-24" />
        <p className="font-semibold">The game is paused.</p>
        <p className="text-muted">{view.target ? `${name}'s turn will carry on when the host resumes.` : "It carries on when the host resumes."}</p>
      </div>
    );
  }

  return (
    <div className="grid w-full justify-items-center gap-1.5 text-center">
      {view.step === TURN_STEP.SPIN ? (
        <>
          {view.reveal ? (
            <AnswerReveal reveal={view.reveal} />
          ) : room.lastResult ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-muted" aria-live="polite">
              <TurnDone className="max-w-8 shrink-0" title="" />
              {describeResult(room.lastResult)}
            </p>
          ) : null}
          {view.canSpin ? (
            <Button
              variant={view.spinningFor === null ? BUTTON_VARIANT.PRIMARY : BUTTON_VARIANT.SECONDARY}
              onClick={() => act({ type: COMMAND_TYPE.TURN_SPIN, turnId })}
              disabled={busy}
              icon={<Icon icon={ICON.RESPIN} />}
              className="max-w-full"
            >
              <span className="truncate">{view.spinningFor === null ? "Spin" : `Spin for ${view.spinningFor}`}</span>
            </Button>
          ) : (
            <p className="font-semibold" aria-live="polite">
              Waiting for {view.spinner?.nickname ?? "the host"} to spin…
            </p>
          )}
        </>
      ) : null}

      {view.step === TURN_STEP.SPINNING ? view.reveal ? <AnswerReveal reveal={view.reveal} /> : <p className="text-muted">Everyone sees the same spin at the same moment.</p> : null}

      {view.step === TURN_STEP.CHOOSE ? (
        <>
          <p className="font-display text-xl font-extrabold">{name}</p>
          {view.canChoose ? (
            <>
              <p className="text-muted">Truth or dare?</p>
              <div className="flex flex-wrap justify-center gap-3">
                {view.choices.map((choice) => (
                  <Button
                    key={choice}
                    variant={choice === PROMPT_TYPE.TRUTH ? BUTTON_VARIANT.TRUTH : BUTTON_VARIANT.DARE}
                    onClick={() => act({ type: COMMAND_TYPE.TURN_CHOOSE, turnId, promptType: choice })}
                    disabled={busy}
                    icon={<Icon icon={choice === PROMPT_TYPE.TRUTH ? ICON.TRUTH : ICON.DARE} />}
                  >
                    {choice === PROMPT_TYPE.TRUTH ? "Truth" : "Dare"}
                  </Button>
                ))}
              </div>
            </>
          ) : (
            <>
              <Choosing className="max-w-24" />
              <p className="text-muted" aria-live="polite">
                {name} is choosing{view.choices.length === 1 ? ` a ${view.choices[0]}` : " truth or dare"}…
              </p>
            </>
          )}
        </>
      ) : null}

      {view.step === TURN_STEP.PROMPT && view.promptType && view.promptText ? (
        <article className={`grid w-full gap-1.5 rounded-card border-2 bg-surface p-2.5 text-left sm:gap-2 sm:p-4 ${PROMPT_STYLE[view.promptType].border}`} aria-label={`${view.promptType === PROMPT_TYPE.TRUTH ? "Truth" : "Dare"} for ${name}`}>
          <div className="flex items-center justify-between gap-2">
            {PROMPT_STYLE[view.promptType].chip}
            <span className="min-w-0 flex-1 truncate text-right text-sm font-semibold text-muted">For {name}</span>
            <LanguageSwitch />
          </div>
          <p className="prompt-text font-display font-bold leading-snug" data-length={view.promptText.length > LONG_PROMPT_CHARS ? PROMPT_LENGTH.LONG : PROMPT_LENGTH.SHORT} aria-live="polite">
            {view.promptText}
          </p>
          {view.askedBy !== null ? <p className="text-sm font-semibold text-muted">Asked by {view.askedBy}</p> : null}
        </article>
      ) : null}

      {view.step === TURN_STEP.PROMPT && view.timerSec > 0 && !held ? <PromptTimer view={view} isHost={room.hostId === me} name={name} clockOffsetMs={clockOffsetMs} /> : null}

      {view.step === TURN_STEP.PROMPT && !view.canDone && !view.canPass && !view.canAsk ? <p className="text-muted">{name} is on it…</p> : null}

      {held ? (
        <p role="timer" aria-label="Card on hold" className="rounded-card border-2 border-primary bg-surface px-4 py-2 text-sm font-semibold">
          A question is coming. The card waits <span className="tabular-nums">{formatClock(secondsLeft(holdLeft ?? 0))}</span>
        </p>
      ) : null}

      {writers.length > 0 && view.step === TURN_STEP.PROMPT ? (
        <p role="status" className="flex items-center justify-center gap-2 text-sm font-semibold text-muted">
          <Icon icon={ICON.CHAT} size={16} className="motion-loop animate-pulse" />
          {writers.join(" and ")} {writers.length === 1 ? "is" : "are"} typing a question…
        </p>
      ) : null}

      {/* Kept outside the card's branches so that an open box, and its words, survive the card changing. */}
      <AskSheet
        type={view.promptType ?? PROMPT_TYPE.TRUTH}
        name={name}
        turnId={turnId}
        available={view.canAsk && view.promptType !== null}
        language={prefs.language}
        text={draft}
        onText={setDraft}
        busy={busy}
        onSend={ask}
        onOpenChange={onTyping}
      />

      <div className="flex flex-wrap justify-center gap-3">
        {view.canAnswer && view.answerSpec ? (
          <AnswerSheet key={view.promptKey} held={held} spec={view.answerSpec} question={view.promptText ?? ""} busy={busy} onSend={answer} onAloud={() => void act({ type: COMMAND_TYPE.TURN_DONE, turnId })} />
        ) : null}
        {view.step === TURN_STEP.PROMPT && view.canDone && !view.canAnswer ? (
          <Button
            variant={view.doneFor === null ? BUTTON_VARIANT.PRIMARY : BUTTON_VARIANT.SECONDARY}
            onClick={() => act({ type: COMMAND_TYPE.TURN_DONE, turnId })}
            disabled={busy || held}
            icon={<Icon icon={ICON.DONE} />}
            className="max-w-full"
          >
            <span className="truncate">{view.doneFor === null ? "Done" : `Done for ${view.doneFor}`}</span>
          </Button>
        ) : null}
        {view.canSkip ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => act({ type: COMMAND_TYPE.TURN_SKIP, turnId })} disabled={busy || held} icon={<Icon icon={ICON.SKIP} />}>
            {skipLabel(view.skipsLeft)}
          </Button>
        ) : null}
        {view.canPass ? (
          <Button variant={BUTTON_VARIANT.GHOST} onClick={() => act({ type: COMMAND_TYPE.TURN_PASS, turnId })} disabled={busy || held} icon={<Icon icon={ICON.PASS} />}>
            {view.passesLeft > 0 ? passLabel(view.passesLeft) : "Pass"}
          </Button>
        ) : null}
        {view.canRespin ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => act({ type: COMMAND_TYPE.TURN_RESPIN, turnId })} disabled={busy} icon={<Icon icon={ICON.RESPIN} />}>
            Re-spin ({view.respinsLeft} left)
          </Button>
        ) : null}
      </div>

      {view.targetOffline && view.step !== TURN_STEP.SPIN ? (
        <div className="grid justify-items-center gap-2 rounded-card border border-border bg-surface px-4 py-3" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Icon icon={ICON.AWAY} size={18} />
            {name} is offline. If they do not come back within a minute, their turn is skipped.
          </p>
          {view.canMarkAbsent ? (
            <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => act({ type: COMMAND_TYPE.TURN_MARK_ABSENT, turnId })} disabled={busy}>
              Skip {name} now
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
