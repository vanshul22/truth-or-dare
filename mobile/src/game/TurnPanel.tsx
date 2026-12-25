import { useState } from "react";
import { Text, View } from "react-native";
import { describeCommandError } from "../../../src/features/room/copy";
import { formatClock, isUrgent, secondsLeft } from "../../../src/features/turn/timerMath";
import { describeResult, passLabel, skipLabel, TURN_STEP, turnView } from "../../../src/features/turn/turnView";
import type { CommandInput, CommandResult } from "../../../src/realtime/roomClient";
import type { AnswerInput } from "../../../shared/game/answers";
import { PROMPT_TYPE, type PromptLanguage } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { usePalette } from "../theme";
import { Body, Button, BUTTON, Card, styles } from "../ui/kit";
import { AnswerSheet } from "./AnswerSheet";
import { AskSheet } from "./AskSheet";
import { useCountdown } from "./useCountdown";

type Props = {
  room: RoomSnapshot;
  me: string | null;
  language: PromptLanguage;
  clockOffsetMs: number | null;
  typing: readonly string[];
  onTyping: (on: boolean) => void;
  send: (command: CommandInput) => Promise<CommandResult>;
  onProblem: (message: string | null) => void;
};

/** Everything under the spinner: the same choices as the website, from the same rules. */
export function TurnPanel({ room, me, language, clockOffsetMs, typing, onTyping, send, onProblem }: Props) {
  const palette = usePalette();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const view = turnView(room, me, language);
  const name = view.target?.nickname ?? "";
  const turnId = view.turnId ?? 0;
  const holdLeft = useCountdown(view.holdEndsAt, null, clockOffsetMs);
  const held = view.holdEndsAt !== null && holdLeft !== null && holdLeft > 0;
  const timeLeft = useCountdown(view.promptEndsAt, view.promptLeftMs, clockOffsetMs);
  const writers = room.players.filter((player) => player.online && typing.includes(player.id)).map((player) => player.nickname);

  async function request(command: CommandInput): Promise<CommandResult> {
    setBusy(true);
    const result = await send(command);
    setBusy(false);
    return result;
  }
  async function act(command: CommandInput) {
    const result = await request(command);
    onProblem(result.ok ? null : describeCommandError(result.code));
  }
  /** For the boxes: a refusal is shown inside them, where the person is looking. */
  async function inBox(command: CommandInput): Promise<string | null> {
    const result = await request(command);
    return result.ok ? null : describeCommandError(result.code, result.details);
  }
  const answer = (input: AnswerInput) => inBox({ type: COMMAND_TYPE.TURN_ANSWER, turnId, text: input.text, choices: input.choices && [...input.choices] });

  if (view.step === TURN_STEP.NONE) return null;
  if (view.paused) return <Body>The game is paused.</Body>;

  const accent = view.promptType === PROMPT_TYPE.DARE ? palette.dare : palette.truth;
  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      {view.step === TURN_STEP.SPIN ? (
        <>
          {view.reveal ? (
            <Card>
              <Body muted>{view.reveal.name} answered:</Body>
              <Body>{view.reveal.answer}</Body>
              <Body muted>{view.reveal.question}</Body>
            </Card>
          ) : room.lastResult ? (
            <Body muted>{describeResult(room.lastResult)}</Body>
          ) : null}
          {view.canSpin ? (
            <Button label={view.spinningFor === null ? "Spin" : `Spin for ${view.spinningFor}`} disabled={busy} onPress={() => void act({ type: COMMAND_TYPE.TURN_SPIN, turnId })} />
          ) : (
            <Body>Waiting for {view.spinner?.nickname ?? "the host"} to spin…</Body>
          )}
        </>
      ) : null}

      {view.step === TURN_STEP.CHOOSE ? (
        view.canChoose ? (
          <>
            <Body>{name}, truth or dare?</Body>
            <View style={styles.row}>
              {view.choices.map((choice) => (
                <Button key={choice} label={choice === PROMPT_TYPE.TRUTH ? "Truth" : "Dare"} disabled={busy} onPress={() => void act({ type: COMMAND_TYPE.TURN_CHOOSE, turnId, promptType: choice })} />
              ))}
            </View>
          </>
        ) : (
          <Body muted>{name} is choosing…</Body>
        )
      ) : null}

      {view.step === TURN_STEP.PROMPT && view.promptText ? (
        <View style={{ alignSelf: "stretch", borderWidth: 2, borderColor: accent, borderRadius: 16, padding: 16, gap: 8, backgroundColor: palette.surface }}>
          <Text style={{ color: accent, fontWeight: "800" }}>
            {view.promptType === PROMPT_TYPE.DARE ? "DARE" : "TRUTH"} for {name}
          </Text>
          <Text accessibilityLiveRegion="polite" style={{ color: palette.text, fontSize: 22, fontWeight: "800", lineHeight: 30 }}>
            {view.promptText}
          </Text>
          {view.askedBy !== null ? <Body muted>Asked by {view.askedBy}</Body> : null}
        </View>
      ) : null}

      {view.step === TURN_STEP.PROMPT && view.timedOut ? <Body alert>{"Time's up! The host decides."}</Body> : null}
      {view.step === TURN_STEP.PROMPT && !view.timedOut && !held && timeLeft !== null ? (
        <Text accessibilityRole="timer" style={{ color: isUrgent(timeLeft) ? palette.dare : palette.muted, fontSize: 22, fontWeight: "800" }}>
          {formatClock(secondsLeft(timeLeft))}
        </Text>
      ) : null}
      {held ? <Body>A question is coming. The card waits {formatClock(secondsLeft(holdLeft ?? 0))}</Body> : null}
      {writers.length > 0 && view.step === TURN_STEP.PROMPT ? (
        <Body muted>
          {writers.join(" and ")} {writers.length === 1 ? "is" : "are"} typing a question…
        </Body>
      ) : null}

      {/* Kept outside the card's branches, so an open box and its words survive the card changing. */}
      <AskSheet
        type={view.promptType ?? PROMPT_TYPE.TRUTH}
        name={name}
        turnId={turnId}
        available={view.canAsk && view.promptType !== null}
        language={language}
        text={draft}
        onText={setDraft}
        busy={busy}
        onSend={(text) => inBox({ type: COMMAND_TYPE.TURN_ASK, turnId, text })}
        onOpenChange={onTyping}
      />

      <View style={[styles.row, { justifyContent: "center" }]}>
        {view.canAnswer && view.answerSpec ? (
          <AnswerSheet key={view.promptKey} spec={view.answerSpec} question={view.promptText ?? ""} language={language} busy={busy} held={held} onSend={answer} onAloud={() => void act({ type: COMMAND_TYPE.TURN_DONE, turnId })} />
        ) : null}
        {view.step === TURN_STEP.PROMPT && view.canDone && !view.canAnswer ? (
          <Button label={view.doneFor === null ? "Done" : `Done for ${view.doneFor}`} disabled={busy || held} onPress={() => void act({ type: COMMAND_TYPE.TURN_DONE, turnId })} />
        ) : null}
        {view.canSkip ? <Button label={skipLabel(view.skipsLeft)} kind={BUTTON.SECONDARY} disabled={busy || held} onPress={() => void act({ type: COMMAND_TYPE.TURN_SKIP, turnId })} /> : null}
        {view.canPass ? <Button label={view.passesLeft > 0 ? passLabel(view.passesLeft) : "Pass"} kind={BUTTON.SECONDARY} disabled={busy || held} onPress={() => void act({ type: COMMAND_TYPE.TURN_PASS, turnId })} /> : null}
        {view.canRespin ? <Button label={`Re-spin (${view.respinsLeft} left)`} kind={BUTTON.SECONDARY} disabled={busy} onPress={() => void act({ type: COMMAND_TYPE.TURN_RESPIN, turnId })} /> : null}
        {view.canMarkAbsent ? <Button label={`Skip ${name}, who is away`} kind={BUTTON.SECONDARY} disabled={busy} onPress={() => void act({ type: COMMAND_TYPE.TURN_MARK_ABSENT, turnId })} /> : null}
      </View>
    </View>
  );
}
