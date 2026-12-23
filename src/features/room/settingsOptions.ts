import { DIFFICULTY, PROMPT_TYPE_RULE, QUESTION_SOURCE, SELECTION_MODE, SPIN_LENGTH, SPINNER, WHO_CAN_SPIN, SKIP_UNLIMITED } from "../../../shared/game/enums";
import type { RoomSettings } from "../../../shared/game/settings";
import { RESPIN_CHOICES, SKIP_CHOICES, TURN_TIMER_CHOICES } from "../../../shared/game/settings-options";

/** Words for every setting, in the order the host sees them. */

export const SETTING_LABEL: Readonly<Record<keyof RoomSettings, string>> = {
  deck: "deck",
  difficulties: "difficulty",
  promptTypes: "truth or dare",
  questionSource: "questions",
  selection: "who's next",
  avoidRepeat: "avoid repeats",
  spinner: "spinner",
  spinLength: "spin length",
  whoCanSpin: "who can spin",
  totalTurns: "number of turns",
  skipsPerGame: "skips",
  passesPerGame: "passes",
  respinsPerTurn: "re-spins",
  turnTimerSec: "prompt timer",
  maxPlayers: "max players",
  lateJoin: "late join",
  showPassCounts: "pass counts",
  allowPhotos: "player photos",
  chat: "chat",
  joinApproval: "letting people in",
  playerQuestions: "players' own questions",
};

export const DIFFICULTY_LABEL: Readonly<Record<(typeof DIFFICULTY)[keyof typeof DIFFICULTY], string>> = {
  [DIFFICULTY.EASY]: "Easy",
  [DIFFICULTY.MEDIUM]: "Medium",
  [DIFFICULTY.HARD]: "Hard",
  [DIFFICULTY.EXTREME]: "Extreme",
  [DIFFICULTY.EXTRA_EXTREME]: "Extra extreme",
};

export const PROMPT_TYPE_OPTIONS = [
  { value: PROMPT_TYPE_RULE.BOTH, label: "Both" },
  { value: PROMPT_TYPE_RULE.TRUTH, label: "Truth only" },
  { value: PROMPT_TYPE_RULE.DARE, label: "Dare only" },
] as const;

export const QUESTION_SOURCE_OPTIONS = [
  { value: QUESTION_SOURCE.READY_MADE, label: "Ready-made" },
  { value: QUESTION_SOURCE.CUSTOM, label: "Our own" },
] as const;

export const SELECTION_OPTIONS = [
  { value: SELECTION_MODE.RANDOM, label: "Random" },
  { value: SELECTION_MODE.TURNWISE, label: "In turn" },
] as const;

export const SPINNER_OPTIONS = [
  { value: SPINNER.BOTTLE, label: "Bottle" },
  { value: SPINNER.PEN, label: "Pen" },
  { value: SPINNER.WHEEL, label: "Wheel" },
  { value: SPINNER.ARROW, label: "Arrow" },
  { value: SPINNER.ROCKET, label: "Rocket" },
  { value: SPINNER.MIC, label: "Mic" },
  { value: SPINNER.SPOON, label: "Spoon" },
] as const;

export const SPIN_LENGTH_OPTIONS = [
  { value: SPIN_LENGTH.SHORT, label: "Short" },
  { value: SPIN_LENGTH.NORMAL, label: "Normal" },
  { value: SPIN_LENGTH.LONG, label: "Long" },
] as const;

export const WHO_CAN_SPIN_OPTIONS = [
  { value: WHO_CAN_SPIN.HOST_AND_CURRENT, label: "Host and current player" },
  { value: WHO_CAN_SPIN.HOST, label: "Host only" },
] as const;

export const skipLabel = (choice: (typeof SKIP_CHOICES)[number]): string => (choice === SKIP_UNLIMITED ? "No limit" : String(choice));
export const respinLabel = (choice: (typeof RESPIN_CHOICES)[number]): string => String(choice);
export const timerLabel = (choice: (typeof TURN_TIMER_CHOICES)[number]): string => (choice === 0 ? "Off" : choice === 120 ? "2 min" : `${choice} s`);

const labelOf = <T extends string>(options: readonly { value: T; label: string }[], value: T): string => options.find((option) => option.value === value)?.label ?? value;

/** The current settings as short "name: value" lines, for people who cannot edit them. */
export function summarizeSettings(settings: RoomSettings, deckName: string, custom: { truths: number; dares: number }): Array<{ name: string; value: string }> {
  const own = settings.questionSource === QUESTION_SOURCE.CUSTOM;
  return [
    { name: "Questions", value: own ? `Our own (${custom.truths} truths, ${custom.dares} dares)` : "Ready-made decks" },
    ...(own
      ? []
      : [
          { name: "Deck", value: deckName },
          { name: "Difficulty", value: settings.difficulties.map((difficulty) => DIFFICULTY_LABEL[difficulty]).join(", ") },
        ]),
    { name: "Truth or dare", value: labelOf(PROMPT_TYPE_OPTIONS, settings.promptTypes) },
    { name: "Who's next", value: labelOf(SELECTION_OPTIONS, settings.selection) },
    { name: "Avoid repeats", value: settings.avoidRepeat ? "On" : "Off" },
    { name: "Spinner", value: labelOf(SPINNER_OPTIONS, settings.spinner) },
    { name: "Spin length", value: labelOf(SPIN_LENGTH_OPTIONS, settings.spinLength) },
    { name: "Who can spin", value: labelOf(WHO_CAN_SPIN_OPTIONS, settings.whoCanSpin) },
    { name: "Number of turns", value: String(settings.totalTurns) },
    { name: "Skips per player (whole game)", value: skipLabel(settings.skipsPerGame) },
    { name: "Passes per player (whole game)", value: String(settings.passesPerGame) },
    { name: "Re-spins per turn", value: String(settings.respinsPerTurn) },
    { name: "Prompt timer", value: timerLabel(settings.turnTimerSec) },
    { name: "Max players", value: String(settings.maxPlayers) },
    { name: "Late join", value: settings.lateJoin ? "On" : "Off" },
    { name: "Pass counts in results", value: settings.showPassCounts ? "Shown" : "Hidden" },
    { name: "Player photos", value: settings.allowPhotos ? "Allowed" : "Off" },
    { name: "Chat and reactions", value: settings.chat ? "On" : "Off" },
    { name: "Players can ask their own", value: settings.playerQuestions ? "On" : "Off" },
  ];
}
