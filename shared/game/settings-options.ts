import { DEFAULT_MAX_PLAYERS } from "./constants";
import { DECKS } from "./decks";
import {
  DECK_ID,
  PROMPT_TYPE_RULE,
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
/** How many turns (questions) one game lasts. Chosen in the lobby; there is no unlimited game. */
export const TURN_LIMIT_CHOICES = [5, 10, 15, 20, 30, 50] as const;
export const RESPIN_CHOICES = [0, 1, 2, 3] as const;
/** Passes per player for the whole game. A pass is a refusal, so it is rationed like a skip; there is no "unlimited". */
export const PASS_CHOICES = [0, 1, 2, 3, 5] as const;
/** Seconds per prompt the host can choose; 0 turns the timer off. */
export const TURN_TIMER_CHOICES = [0, 30, 60, 90, 120] as const;

export function defaultSettings(deck: DeckId = DECK_ID.FRIENDS_NORMAL): RoomSettings {
  return {
    deck,
    difficulties: [...DECKS[deck].difficulties],
    promptTypes: PROMPT_TYPE_RULE.BOTH,
    selection: SELECTION_MODE.RANDOM,
    avoidRepeat: true,
    spinner: SPINNER.BOTTLE,
    spinLength: SPIN_LENGTH.NORMAL,
    whoCanSpin: WHO_CAN_SPIN.HOST_AND_CURRENT,
    totalTurns: 15,
    skipsPerGame: 2,
    passesPerGame: 1,
    respinsPerTurn: 0,
    turnTimerSec: 0,
    maxPlayers: DEFAULT_MAX_PLAYERS,
    lateJoin: true,
    showPassCounts: true,
    allowPhotos: false,
    chat: true,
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
};

export function canChangeSetting(key: SettingKey, phase: SettingsPhase): boolean {
  return CHANGEABLE_IN[key].includes(phase);
}
