"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { usePrefs } from "@/prefs/usePrefs";
import { ANSWER_MAX_CHARS, ANSWER_MODE, checkAnswer, maxChoices, type AnswerInput, type AnswerSpec } from "../../../shared/game/answers";
import { LanguageSwitch } from "./LanguageSwitch";
import { promptTextIn } from "./turnView";

const KEY = { ENTER: "Enter" } as const;

type Props = {
  spec: AnswerSpec;
  /** The question in the reader's language. */
  question: string;
  busy: boolean;
  /** The card is waiting for someone's question. */
  held?: boolean;
  /** Resolves to a message to show when the answer was refused, or null when it was accepted. */
  onSend: (input: AnswerInput) => Promise<string | null>;
  /** The player answered out loud instead: finish the turn with nothing to show. */
  onAloud: () => void;
};

/**
 * The picked player's way to answer a truth: a few options to pick from, or a text box. It is a sheet so the
 * one-screen game never has to make room for it. An answer ends the turn, so it cannot be changed.
 */
export function AnswerSheet({ spec, question, busy, held = false, onSend, onAloud }: Props) {
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { prefs } = usePrefs();

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  const typed = spec.mode === ANSWER_MODE.TEXT;
  const limit = maxChoices(spec);
  const input: AnswerInput = typed ? { text } : { choices };
  const ready = checkAnswer(spec, input) !== null;

  function toggle(index: number) {
    setProblem(null);
    if (spec.mode === ANSWER_MODE.SINGLE) setChoices([index]);
    else setChoices((current) => (current.includes(index) ? current.filter((other) => other !== index) : [...current, index]));
  }

  async function submit() {
    if (busy || !ready) return;
    setProblem(null);
    setProblem(await onSend(input));
  }

  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setOpen(true)} disabled={busy || held} icon={<Icon icon={ICON.CHAT} />}>
        Answer
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === dialog.current && dialog.current?.close()}
        className="m-0 mt-auto max-h-[94dvh] w-full max-w-none bg-transparent p-0 text-text backdrop:bg-black/60 sm:m-auto sm:w-[min(32rem,calc(100vw-1.5rem))]"
      >
        {open ? (
          <form
            className="card grid max-h-[92dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-b-card"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={`${id}-title`} className="snug-title mr-auto font-display text-base font-bold whitespace-nowrap min-[360px]:text-lg">
                Your answer
              </h2>
              <LanguageSwitch />
              <Button variant={BUTTON_VARIANT.SECONDARY} aria-label="Close" onClick={() => dialog.current?.close()} icon={<Icon icon={ICON.CLOSE} />} />
            </div>
            {typed ? (
              <div className="grid gap-1">
                <label htmlFor={`${id}-text`} className="font-semibold">
                  {question}
                </label>
                <textarea
                  id={`${id}-text`}
                  value={text}
                  rows={3}
                  maxLength={ANSWER_MAX_CHARS}
                  enterKeyHint="send"
                  autoFocus
                  onChange={(event) => {
                    setProblem(null);
                    setText(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    // Enter sends; spacing is collapsed by the server, so a new line would not survive anyway.
                    if (event.key === KEY.ENTER) {
                      event.preventDefault();
                      void submit();
                    }
                  }}
                  className="w-full resize-none rounded-control border-2 border-border bg-surface px-3 py-2 text-base text-text"
                />
                <p className="text-right text-xs font-semibold text-muted tabular-nums">
                  {text.length}/{ANSWER_MAX_CHARS}
                </p>
              </div>
            ) : (
              <fieldset className="grid gap-2">
                <legend className="mb-2 font-semibold">{question}</legend>
                {spec.mode === ANSWER_MODE.MULTI ? (
                  <p className="text-sm text-muted" aria-live="polite">
                    Pick up to {limit} ({choices.length} picked)
                  </p>
                ) : null}
                <div className="grid grid-cols-2 gap-2">
                  {spec.options.map((option, index) => {
                    const selected = choices.includes(index);
                    const full = spec.mode === ANSWER_MODE.MULTI && !selected && choices.length >= limit;
                    return (
                      <label
                        key={option.text}
                        className="btn motion-lift relative flex min-h-12 cursor-pointer items-center justify-center border-2 border-border bg-surface px-3 py-2 text-center text-sm font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-disabled:cursor-default has-disabled:opacity-50 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
                      >
                        <input
                          type={spec.mode === ANSWER_MODE.SINGLE ? "radio" : "checkbox"}
                          name={`${id}-option`}
                          checked={selected}
                          disabled={full}
                          onChange={() => toggle(index)}
                          className="sr-only"
                        />
                        {/* The tick, not only the colour, says what is selected. */}
                        {selected ? (
                          <span aria-hidden="true" className="absolute top-1 right-1 inline-flex">
                            <Icon icon={ICON.DONE} size={16} />
                          </span>
                        ) : null}
                        <span className="min-w-0 break-words">{promptTextIn(option, prefs.language)}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <p role="alert" className="text-sm font-semibold text-dare empty:hidden">
              {problem}
            </p>
            <p className="text-xs text-muted">Everyone in the room sees your answer. You can&apos;t change it after sending.</p>
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant={BUTTON_VARIANT.GHOST} onClick={onAloud} disabled={busy}>
                I said it out loud
              </Button>
              <Button type="submit" disabled={busy || !ready} icon={<Icon icon={ICON.SEND} />}>
                Send answer
              </Button>
            </div>
          </form>
        ) : null}
      </dialog>
    </>
  );
}
