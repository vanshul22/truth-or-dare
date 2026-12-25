import { useEffect, useEffectEvent, useState } from "react";
import { View } from "react-native";
import { STARTERS } from "../../../src/features/turn/starters";
import { CUSTOM_QUESTION_MAX_CHARS } from "../../../shared/game/custom-questions";
import { PROMPT_TYPE, type PromptLanguage, type PromptType } from "../../../shared/game/enums";
import { Body, Button, BUTTON, Field, styles } from "../ui/kit";
import { Sheet } from "../ui/Sheet";

type Props = {
  type: PromptType;
  name: string;
  turnId: number;
  /** A question can be sent right now. */
  available: boolean;
  language: PromptLanguage;
  /** Kept by the parent, so the words are never lost when the moment passes. */
  text: string;
  onText: (text: string) => void;
  busy: boolean;
  onSend: (text: string) => Promise<string | null>;
  /** Told while the box is open and usable: the card waits and others see someone is writing. */
  onOpenChange: (open: boolean) => void;
};

export function AskSheet({ type, name, turnId, available, language, text, onText, busy, onSend, onOpenChange }: Props) {
  const [openFor, setOpenFor] = useState<{ type: PromptType; name: string; turnId: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const late = openFor !== null && (!available || openFor.turnId !== turnId);
  const writing = openFor !== null && !late;

  const report = useEffectEvent(onOpenChange);
  useEffect(() => {
    if (!writing) return;
    report(true);
    return () => report(false);
  }, [writing]);

  async function submit() {
    const refused = await onSend(text);
    setProblem(refused);
    if (refused === null) {
      onText("");
      setOpenFor(null);
    }
  }

  const shown = openFor ?? { type, name, turnId };
  return (
    <>
      {available ? (
        <View style={{ alignSelf: "stretch", gap: 4 }}>
          <Body muted>Got a better one for {name}? Send it before they finish.</Body>
          <Button label={type === PROMPT_TYPE.TRUTH ? `Ask ${name} your own question` : `Give ${name} your own dare`} kind={BUTTON.SECONDARY} disabled={busy} onPress={() => { setProblem(null); setOpenFor({ type, name, turnId }); }} />
        </View>
      ) : null}
      {openFor ? (
        <Sheet title={`Your ${shown.type === PROMPT_TYPE.TRUTH ? "truth" : "dare"} for ${shown.name}`} onClose={() => setOpenFor(null)}>
          <Field label={`Your words (${text.length}/${CUSTOM_QUESTION_MAX_CHARS})`} value={text} onChangeText={(value) => { setProblem(null); onText(value); }} maxLength={CUSTOM_QUESTION_MAX_CHARS} autoFocus multiline />
          <View style={styles.row}>
            {STARTERS[language][shown.type].map((starter) => (
              <Button key={starter} label={`${starter.trim()}…`} kind={BUTTON.SECONDARY} onPress={() => onText(starter)} />
            ))}
          </View>
          {problem ? <Body alert>{problem}</Body> : null}
          {late ? <Body alert>Too late to send this one. Your words are kept for next time.</Body> : null}
          <Body muted>{"It replaces the card for everyone. Only one question per turn, and it can't be changed."}</Body>
          <Button label="Send" disabled={busy || late || text.trim() === ""} onPress={() => void submit()} />
        </Sheet>
      ) : null}
    </>
  );
}
