import { useState } from "react";
import { View } from "react-native";
import { promptTextIn } from "../../../src/features/turn/turnView";
import { ANSWER_MAX_CHARS, ANSWER_MODE, checkAnswer, maxChoices, type AnswerInput, type AnswerSpec } from "../../../shared/game/answers";
import type { PromptLanguage } from "../../../shared/game/enums";
import { Body, Button, BUTTON, Field, styles } from "../ui/kit";
import { Sheet } from "../ui/Sheet";

type Props = {
  spec: AnswerSpec;
  question: string;
  language: PromptLanguage;
  busy: boolean;
  /** The card is waiting for someone's question. */
  held: boolean;
  /** Resolves to a message when the answer was refused, or null when it was accepted. */
  onSend: (input: AnswerInput) => Promise<string | null>;
  onAloud: () => void;
};

export function AnswerSheet({ spec, question, language, busy, held, onSend, onAloud }: Props) {
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const typed = spec.mode === ANSWER_MODE.TEXT;
  const input: AnswerInput = typed ? { text } : { choices };
  const ready = checkAnswer(spec, input) !== null;
  const limit = maxChoices(spec);

  function toggle(index: number) {
    setProblem(null);
    if (spec.mode === ANSWER_MODE.SINGLE) setChoices([index]);
    else setChoices((current) => (current.includes(index) ? current.filter((other) => other !== index) : current.length < limit ? [...current, index] : current));
  }

  return (
    <>
      <Button label="Answer" disabled={busy || held} onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title="Your answer" onClose={() => setOpen(false)}>
          <Body>{question}</Body>
          {spec.mode === ANSWER_MODE.TEXT ? (
            <Field label={`Type it (${text.length}/${ANSWER_MAX_CHARS})`} value={text} onChangeText={(value) => { setProblem(null); setText(value); }} maxLength={ANSWER_MAX_CHARS} autoFocus multiline />
          ) : (
            <View style={{ gap: 8 }}>
              {spec.mode === ANSWER_MODE.MULTI ? <Body muted>Pick up to {limit} ({choices.length} picked)</Body> : null}
              {spec.options.map((option, index) => (
                <Button key={option.text} label={`${choices.includes(index) ? "✓ " : ""}${promptTextIn(option, language)}`} selected={choices.includes(index)} onPress={() => toggle(index)} />
              ))}
            </View>
          )}
          {problem ? <Body alert>{problem}</Body> : null}
          {held ? <Body alert>A question is coming. Wait for it.</Body> : null}
          <Body muted>{"Everyone in the room sees your answer. You can't change it after sending."}</Body>
          <View style={[styles.row, { justifyContent: "space-between" }]}>
            <Button label="I said it out loud" kind={BUTTON.SECONDARY} disabled={busy || held} onPress={onAloud} />
            <Button label="Send answer" disabled={busy || held || !ready} onPress={() => void onSend(input).then(setProblem)} />
          </View>
        </Sheet>
      ) : null}
    </>
  );
}
