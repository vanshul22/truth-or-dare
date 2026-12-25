"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { CUSTOM_QUESTION_MAX_CHARS } from "../../../shared/game/custom-questions";
import { PROMPT_TYPE, type PromptLanguage, type PromptType } from "../../../shared/game/enums";
import { STARTERS } from "./starters";

const KEY = { ENTER: "Enter" } as const;

type Props = {
  /** What the picked player chose; the question keeps that. */
  type: PromptType;
  name: string;
  /** The turn the question would be for. */
  turnId: number;
  /** A question can be sent right now. */
  available: boolean;
  language: PromptLanguage;
  /** What has been typed so far. The parent keeps it, so it is never lost when the moment passes. */
  text: string;
  onText: (text: string) => void;
  busy: boolean;
  /** Resolves to a message to show when the question was refused, or null when it was accepted. */
  onSend: (text: string) => Promise<string | null>;
  /** Told when the box opens and closes, so the others can see someone is writing. */
  onOpenChange: (open: boolean) => void;
};

/** Another player's way to give the picked player a question of their own, in place of the card. */
export function AskSheet({ type, name, turnId, available, language, text, onText, busy, onSend, onOpenChange }: Props) {
  /** Who and what the open box is for; null while it is closed. */
  const [openFor, setOpenFor] = useState<{ type: PromptType; name: string; turnId: number } | null>(null);
  const open = openFor !== null;
  // The box stays open when its moment passes, so the words are not snatched away; it just cannot send them.
  const late = openFor !== null && (!available || openFor.turnId !== turnId);
  const writing = open && !late;
  const [problem, setProblem] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const shown = openFor ?? { type, name, turnId };
  const word = shown.type === PROMPT_TYPE.TRUTH ? "truth" : "dare";
  const ready = text.trim() !== "";

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  const report = useEffectEvent(onOpenChange);
  // The cleanup also runs when the moment passes or the screen goes away.
  useEffect(() => {
    if (!writing) return;
    report(true);
    return () => report(false);
  }, [writing]);

  async function submit() {
    if (busy || late || !ready) return;
    setProblem(null);
    const refused = await onSend(text);
    setProblem(refused);
    if (refused === null) {
      onText("");
      dialog.current?.close();
    }
  }

  if (!available && !open) return null;

  return (
    <>
      {available ? (
        <div className="grid w-full justify-items-center gap-1">
          <p className="text-sm text-muted">Got a better one for {name}? Send it before they finish.</p>
          <Button
            variant={BUTTON_VARIANT.SECONDARY}
            aria-haspopup="dialog"
            onClick={() => {
              setProblem(null);
              setOpenFor({ type, name, turnId });
            }}
            disabled={busy}
            icon={<Icon icon={ICON.ADD} />}
            className="max-w-full"
          >
            <span className="min-w-0 break-words">{type === PROMPT_TYPE.TRUTH ? `Ask ${name} your own question` : `Give ${name} your own dare`}</span>
          </Button>
        </div>
      ) : null}
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        onClose={() => setOpenFor(null)}
        onClick={(event) => event.target === dialog.current && dialog.current?.close()}
        className="m-0 mt-auto max-h-[94dvh] w-full max-w-none bg-transparent p-0 text-text backdrop:bg-black/60 sm:m-auto sm:w-[min(32rem,calc(100vw-1.5rem))]"
      >
        {open ? (
          <form
            className="card grid max-h-[92dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-left sm:rounded-b-card"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="flex items-center gap-2">
              <h2 id={`${id}-title`} className="mr-auto min-w-0 break-words font-display text-lg font-bold">
                Your {word} for {shown.name}
              </h2>
              <Button variant={BUTTON_VARIANT.SECONDARY} aria-label="Close" onClick={() => dialog.current?.close()} icon={<Icon icon={ICON.CLOSE} />} />
            </div>
            <div className="grid gap-1">
              <label htmlFor={`${id}-text`} className="sr-only">
                Your question
              </label>
              <textarea
                id={`${id}-text`}
                value={text}
                rows={3}
                maxLength={CUSTOM_QUESTION_MAX_CHARS}
                enterKeyHint="send"
                autoFocus
                onChange={(event) => {
                  setProblem(null);
                  onText(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === KEY.ENTER) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                className="w-full resize-none rounded-control border-2 border-border bg-surface px-3 py-2 text-base text-text"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {STARTERS[language][shown.type].map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => {
                      setProblem(null);
                      onText(starter);
                      document.getElementById(`${id}-text`)?.focus();
                    }}
                    className="min-h-11 rounded-full border border-border bg-surface px-3 text-left text-sm font-semibold text-text"
                  >
                    {starter.trim()}…
                  </button>
                ))}
              </div>
              <p className="text-right text-xs font-semibold text-muted tabular-nums">
                {text.length}/{CUSTOM_QUESTION_MAX_CHARS}
              </p>
            </div>
            <p role="alert" className="text-sm font-semibold text-dare empty:hidden">
              {problem}
            </p>
            {late ? (
              <p role="status" className="text-sm font-semibold text-dare">
                Too late to send this one. Your words are kept for next time.
              </p>
            ) : null}
            <p className="text-xs text-muted">It replaces the card for everyone. Only one question per turn, and it can&apos;t be changed.</p>
            <div className="flex justify-end">
              <Button type="submit" disabled={busy || late || !ready} icon={<Icon icon={ICON.SEND} />}>
                Send
              </Button>
            </div>
          </form>
        ) : null}
      </dialog>
    </>
  );
}
