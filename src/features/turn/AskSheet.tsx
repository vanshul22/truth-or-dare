"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { CUSTOM_QUESTION_MAX_CHARS } from "../../../shared/game/custom-questions";
import { PROMPT_TYPE, type PromptType } from "../../../shared/game/enums";

const KEY = { ENTER: "Enter" } as const;

type Props = {
  /** What the picked player chose; the question keeps that. */
  type: PromptType;
  name: string;
  busy: boolean;
  /** Resolves to a message to show when the question was refused, or null when it was accepted. */
  onSend: (text: string) => Promise<string | null>;
  /** Told when the box opens and closes, so the others can see someone is writing. */
  onOpenChange: (open: boolean) => void;
};

/** Another player's way to give the picked player a question of their own, in place of the card. */
export function AskSheet({ type, name, busy, onSend, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const word = type === PROMPT_TYPE.TRUTH ? "truth" : "dare";
  const ready = text.trim() !== "";

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  const report = useEffectEvent(onOpenChange);
  // The cleanup also runs when a new card removes this box while it is open.
  useEffect(() => {
    if (!open) return;
    report(true);
    return () => report(false);
  }, [open]);

  async function submit() {
    if (busy || !ready) return;
    setProblem(null);
    setProblem(await onSend(text));
  }

  return (
    <>
      <Button variant={BUTTON_VARIANT.SECONDARY} aria-haspopup="dialog" onClick={() => setOpen(true)} disabled={busy} icon={<Icon icon={ICON.ADD} />}>
        Ask your own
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
            className="card grid max-h-[92dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-left sm:rounded-b-card"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="flex items-center gap-2">
              <h2 id={`${id}-title`} className="mr-auto min-w-0 break-words font-display text-lg font-bold">
                Your {word} for {name}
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
                  setText(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === KEY.ENTER) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                className="w-full resize-none rounded-control border-2 border-border bg-surface px-3 py-2 text-base text-text"
              />
              <p className="text-right text-xs font-semibold text-muted tabular-nums">
                {text.length}/{CUSTOM_QUESTION_MAX_CHARS}
              </p>
            </div>
            <p role="alert" className="text-sm font-semibold text-dare empty:hidden">
              {problem}
            </p>
            <p className="text-xs text-muted">It replaces the card for everyone. Only one question per turn, and it can&apos;t be changed.</p>
            <div className="flex justify-end">
              <Button type="submit" disabled={busy || !ready} icon={<Icon icon={ICON.SEND} />}>
                Send
              </Button>
            </div>
          </form>
        ) : null}
      </dialog>
    </>
  );
}
