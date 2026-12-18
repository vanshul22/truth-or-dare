"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { DareChip, TruthChip } from "@/components/ui/Chips";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { Choosing, Paused, TurnDone } from "@/illustrations/TurnStates";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { PROMPT_TYPE, type PromptType } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "../room/copy";
import { describeResult, skipLabel, TURN_STEP, turnView } from "./turnView";

type Send = (command: CommandInput) => Promise<CommandResult>;
type Props = { room: RoomSnapshot; me: string | null; send: Send; onError: (message: string | null) => void };

const PROMPT_STYLE: Record<PromptType, { border: string; chip: React.ReactNode }> = {
  [PROMPT_TYPE.TRUTH]: { border: "border-truth", chip: <TruthChip /> },
  [PROMPT_TYPE.DARE]: { border: "border-dare", chip: <DareChip /> },
};

/** Everything under the spinner: spin, choose, the prompt and what to do with it, and how the last turn ended. */
export function TurnPanel({ room, me, send, onError }: Props) {
  const [busy, setBusy] = useState(false);
  const view = turnView(room, me);
  const name = view.target?.nickname ?? "";

  async function act(command: CommandInput) {
    setBusy(true);
    const result = await send(command);
    setBusy(false);
    onError(result.ok ? null : describeCommandError(result.code));
  }
  const turnId = view.turnId ?? 0;

  if (view.step === TURN_STEP.NONE) return null;
  if (view.paused) {
    return (
      <div className="grid justify-items-center gap-2 text-center">
        <Paused className="max-w-48" />
        <p className="font-semibold">The game is paused.</p>
        <p className="text-muted">{view.target ? `${name}'s turn will carry on when the host resumes.` : "It carries on when the host resumes."}</p>
      </div>
    );
  }

  return (
    <div className="grid justify-items-center gap-3 text-center">
      {view.step === TURN_STEP.SPIN ? (
        <>
          {room.lastResult ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-muted" aria-live="polite">
              <TurnDone className="w-8" title="" />
              {describeResult(room.lastResult)}
            </p>
          ) : null}
          {view.canSpin ? (
            <Button onClick={() => act({ type: COMMAND_TYPE.TURN_SPIN, turnId })} disabled={busy} icon={<Icon icon={ICON.RESPIN} />}>
              Spin
            </Button>
          ) : (
            <p className="font-semibold" aria-live="polite">
              Waiting for {view.spinner?.nickname ?? "the host"} to spin…
            </p>
          )}
        </>
      ) : null}

      {view.step === TURN_STEP.SPINNING ? <p className="text-muted">Everyone sees the same spin at the same moment.</p> : null}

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
              <Choosing className="max-w-40" />
              <p className="text-muted" aria-live="polite">
                {name} is choosing{view.choices.length === 1 ? ` a ${view.choices[0]}` : " truth or dare"}…
              </p>
            </>
          )}
        </>
      ) : null}

      {view.step === TURN_STEP.PROMPT && view.promptType && view.promptText ? (
        <article className={`grid w-full gap-3 rounded-card border-2 bg-surface p-4 text-left sm:p-5 ${PROMPT_STYLE[view.promptType].border}`} aria-label={`${view.promptType === PROMPT_TYPE.TRUTH ? "Truth" : "Dare"} for ${name}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {PROMPT_STYLE[view.promptType].chip}
            <span className="text-sm font-semibold text-muted">For {name}</span>
          </div>
          <p className="font-display text-2xl font-bold leading-snug" aria-live="polite">
            {view.promptText}
          </p>
        </article>
      ) : null}

      {view.step === TURN_STEP.PROMPT && !view.canDone && !view.canPass ? <p className="text-muted">{name} is on it…</p> : null}

      <div className="flex flex-wrap justify-center gap-3">
        {view.step === TURN_STEP.PROMPT && view.canDone ? (
          <Button onClick={() => act({ type: COMMAND_TYPE.TURN_DONE, turnId })} disabled={busy} icon={<Icon icon={ICON.DONE} />}>
            Done
          </Button>
        ) : null}
        {view.canSkip ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => act({ type: COMMAND_TYPE.TURN_SKIP, turnId })} disabled={busy} icon={<Icon icon={ICON.SKIP} />}>
            {skipLabel(view.skipsLeft)}
          </Button>
        ) : null}
        {view.canPass ? (
          <Button variant={BUTTON_VARIANT.GHOST} onClick={() => act({ type: COMMAND_TYPE.TURN_PASS, turnId })} disabled={busy} icon={<Icon icon={ICON.PASS} />}>
            Pass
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
