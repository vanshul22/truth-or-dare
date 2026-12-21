"use client";

import { useId, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Controls";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { CUSTOM_QUESTION_MAX, CUSTOM_QUESTION_MAX_CHARS, missingTypes } from "../../../shared/game/custom-questions";
import { PROMPT_TYPE, type PromptType } from "../../../shared/game/enums";
import type { RoomSettings } from "../../../shared/game/settings";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "./copy";

const KEY = { ENTER: "Enter" } as const;

type Send = (command: CommandInput) => Promise<CommandResult>;

const KIND_OPTIONS = [
  { value: PROMPT_TYPE.TRUTH, label: "Truth" },
  { value: PROMPT_TYPE.DARE, label: "Dare" },
] as const;

const KIND_LABEL: Readonly<Record<PromptType, string>> = { [PROMPT_TYPE.TRUTH]: "Truth", [PROMPT_TYPE.DARE]: "Dare" };

/** What the list still needs for the room's truth-or-dare rule, in words (empty when it is ready to play). */
function neededText(list: RoomSnapshot["customQuestions"]["list"], rule: RoomSettings["promptTypes"]): string {
  const missing = missingTypes(list ?? [], rule);
  if (missing.length === 0) return "";
  return `Still needed: ${missing.map((type) => `at least one ${type}`).join(" and ")}.`;
}

/** The host types the room's own questions here. Nobody else sees the list, and it is deleted when the room closes. */
export function CustomQuestionsEditor({ room, send }: { room: RoomSnapshot; send: Send }) {
  const id = useId();
  const [kind, setKind] = useState<PromptType>(PROMPT_TYPE.TRUTH);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = room.customQuestions.list ?? [];
  const needed = neededText(room.customQuestions.list, room.settings.promptTypes);

  async function add() {
    if (text.trim() === "" || busy) return;
    setBusy(true);
    const result = await send({ type: COMMAND_TYPE.QUESTION_ADD, kind, text });
    setBusy(false);
    if (result.ok) {
      setText("");
      setProblem(null);
    } else {
      setProblem(describeCommandError(result.code, result.details));
    }
  }

  async function remove(questionId: string) {
    const result = await send({ type: COMMAND_TYPE.QUESTION_REMOVE, questionId });
    setProblem(result.ok ? null : describeCommandError(result.code, result.details));
  }

  return (
    <div className="grid gap-3 rounded-control border border-border bg-surface p-3">
      <p className="text-sm text-muted">Only you can see this list. It stays in this room, is never saved anywhere else, and is deleted when the room closes.</p>
      <Segmented label="This question is a" value={kind} options={KIND_OPTIONS} onChange={setKind} />
      <div className="grid gap-1">
        <label htmlFor={`${id}-text`} className="text-sm font-semibold text-muted">
          Your question
        </label>
        <textarea
          id={`${id}-text`}
          value={text}
          rows={2}
          maxLength={CUSTOM_QUESTION_MAX_CHARS}
          enterKeyHint="done"
          onChange={(event) => {
            setProblem(null);
            setText(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === KEY.ENTER && !event.shiftKey) {
              event.preventDefault();
              void add();
            }
          }}
          className="w-full resize-none rounded-control border-2 border-border bg-surface px-3 py-2 text-base text-text"
        />
        <p className="text-right text-xs font-semibold text-muted tabular-nums">
          {text.length}/{CUSTOM_QUESTION_MAX_CHARS}
        </p>
      </div>
      <p role="alert" className="text-sm font-semibold empty:hidden">
        {problem}
      </p>
      <div>
        <Button onClick={() => void add()} disabled={text.trim() === "" || busy || list.length >= CUSTOM_QUESTION_MAX} icon={<Icon icon={ICON.ADD} />}>
          Add {KIND_LABEL[kind].toLowerCase()}
        </Button>
      </div>
      <p className="text-sm font-semibold" aria-live="polite">
        {list.length} of {CUSTOM_QUESTION_MAX} questions. {needed}
      </p>
      {list.length > 0 ? (
        <ul className="grid gap-2">
          {list.map((question) => (
            <li key={question.id} className="flex items-start gap-3 rounded-control border border-border px-3 py-2">
              <span className="mt-0.5 rounded-full bg-primary px-2 text-xs font-bold text-on-primary">{KIND_LABEL[question.type]}</span>
              <span className="min-w-0 flex-1 break-words">{question.text}</span>
              <Button variant={BUTTON_VARIANT.GHOST} aria-label={`Remove: ${question.text}`} onClick={() => void remove(question.id)} icon={<Icon icon={ICON.CLOSE} />} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
