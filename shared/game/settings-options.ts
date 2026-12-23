import { DEFAULT_MAX_PLAYERS } from "./constants";
import { DECKS } from "./decks";
import {
  DECK_ID,
  PROMPT_TYPE_RULE,
  QUESTION_SOURCE,
  SELECTION_MODE,
  SETTINGS_PHASE,
  SKIP_UNLIMITED,
  SPIN_LENGTH,
  SPINNER,
  WHO_CAN_SPIN,
  type DeckId,
  type SettingsPhase,
} from "./enums";
import type { RoomSettings, SettingKey } from "./settings";

/*
 * The pure half of the settings module: defaults and the choices a person can pick from. It has no
 * Zod import on purpose, so the browser can use it without downloading the validation library.
 * `settings.ts` re-exports `defaultSettings`, and a test keeps these lists in step with the schema.
 */

/** Skips per turn a host can choose. */
export const SKIP_CHOICES = [0, 1, 2, 3, 5, SKIP_UNLIMITED] as const;
/** How many turns (questions) one game lasts. Chosen in the lobby; there is no unlimited game. All even, so two players always get the same number. */
export const TURN_LIMIT_CHOICES = [4, 6, 10, 16, 20, 30, 50] as const;
export const RESPIN_CHOICES = [0, 1, 2, 3] as const;
/** Passes per player for the whole game. A pass is a refusal, so it is rationed like a skip; there is no "unlimited". */
export const PASS_CHOICES = [0, 1, 2, 3, 5] as const;
/** Seconds per prompt the host can choose; 0 turns the timer off. */
export const TURN_TIMER_CHOICES = [0, 30, 60, 90, 120] as const;

/** Three turns each in the usual two-player game. */
export const DEFAULT_TURNS: (typeof TURN_LIMIT_CHOICES)[number] = 6;

/** The biggest listed choice that does not go above `wanted`, and never below the smallest one. */
function choiceAtMost<T extends number>(choices: readonly T[], wanted: number): T {
  const fitting = choices.filter((choice) => choice <= wanted);
  return (fitting.length > 0 ? Math.max(...fitting) : Math.min(...choices)) as T;
}

/**
 * Skips and passes that suit a game of this length: one skip for every five turns and one pass for every ten
 * (rounded up for passes), always at least one of each. The host can still change them afterwards.
 */
export function limitsForTurns(turns: number): { skipsPerGame: 1 | 2 | 3 | 5; passesPerGame: 1 | 2 | 3 | 5 } {
  const skipChoices = SKIP_CHOICES.filter((choice): choice is 1 | 2 | 3 | 5 => typeof choice === "number" && choice >= 1);
  const passChoices = PASS_CHOICES.filter((choice): choice is 1 | 2 | 3 | 5 => choice >= 1);
  return {
    skipsPerGame: choiceAtMost(skipChoices, Math.round(turns / 5)),
    passesPerGame: choiceAtMost(passChoices, Math.ceil(turns / 10)),
  };
}

export function defaultSettings(deck: DeckId = DECK_ID.FRIENDS_NORMAL): RoomSettings {
  return {
    deck,
    difficulties: [...DECKS[deck].difficulties],
    promptTypes: PROMPT_TYPE_RULE.BOTH,
    questionSource: QUESTION_SOURCE.READY_MADE,
    selection: SELECTION_MODE.RANDOM,
    avoidRepeat: true,
    spinner: SPINNER.BOTTLE,
    spinLength: SPIN_LENGTH.NORMAL,
    whoCanSpin: WHO_CAN_SPIN.HOST_AND_CURRENT,
    totalTurns: DEFAULT_TURNS,
    skipsPerGame: limitsForTurns(DEFAULT_TURNS).skipsPerGame,
    passesPerGame: limitsForTurns(DEFAULT_TURNS).passesPerGame,
    respinsPerTurn: 0,
    turnTimerSec: 0,
    maxPlayers: DEFAULT_MAX_PLAYERS,
    lateJoin: true,
    showPassCounts: true,
    allowPhotos: false,
    chat: true,
    joinApproval: true,
    playerQuestions: true,
  };
}

const { LOBBY, PAUSED, AWAITING_SPIN, LOCKED } = SETTINGS_PHASE;
const EDITABLE_BETWEEN_TURNS: readonly SettingsPhase[] = [LOBBY, PAUSED, AWAITING_SPIN];
const LOBBY_ONLY: readonly SettingsPhase[] = [LOBBY];
const ANYTIME: readonly SettingsPhase[] = [LOBBY, PAUSED, AWAITING_SPIN, LOCKED];

/** In which phases each setting may change (PROJECT.md §7.1). The server enforces it; the UI uses it to disable controls. */
const CHANGEABLE_IN: Readonly<Record<SettingKey, readonly SettingsPhase[]>> = {
  deck: EDITABLE_BETWEEN_TURNS,
  difficulties: EDITABLE_BETWEEN_TURNS,
  promptTypes: EDITABLE_BETWEEN_TURNS,
  // Only affects the next card drawn, so the host can switch to their own list in the middle of a turn.
  questionSource: ANYTIME,
  selection: EDITABLE_BETWEEN_TURNS,
  avoidRepeat: EDITABLE_BETWEEN_TURNS,
  spinner: EDITABLE_BETWEEN_TURNS,
  spinLength: EDITABLE_BETWEEN_TURNS,
  whoCanSpin: EDITABLE_BETWEEN_TURNS,
  totalTurns: LOBBY_ONLY,
  skipsPerGame: EDITABLE_BETWEEN_TURNS,
  passesPerGame: EDITABLE_BETWEEN_TURNS,
  respinsPerTurn: EDITABLE_BETWEEN_TURNS,
  turnTimerSec: EDITABLE_BETWEEN_TURNS,
  maxPlayers: [LOBBY],
  lateJoin: ANYTIME,
  showPassCounts: ANYTIME,
  allowPhotos: ANYTIME,
  chat: ANYTIME,
  joinApproval: ANYTIME,
  playerQuestions: ANYTIME,
};

export function canChangeSetting(key: SettingKey, phase: SettingsPhase): boolean {
  return CHANGEABLE_IN[key].includes(phase);
}
