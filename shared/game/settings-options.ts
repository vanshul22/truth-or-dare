import { DEFAULT_MAX_PLAYERS } from "./constants";
import { DECKS } from "./decks";
import { DECK_ID, PROMPT_TYPE_RULE, SELECTION_MODE, SKIP_UNLIMITED, SPIN_LENGTH, SPINNER, WHO_CAN_SPIN, type DeckId } from "./enums";
import type { RoomSettings } from "./settings";

/*
 * The pure half of the settings module: defaults and the choices a person can pick from. It has no
 * Zod import on purpose, so the browser can use it without downloading the validation library.
 * `settings.ts` re-exports `defaultSettings`, and a test keeps these lists in step with the schema.
 */

/** Skips per turn a host can choose. */
export const SKIP_CHOICES = [0, 1, 2, 3, 5, SKIP_UNLIMITED] as const;
export const RESPIN_CHOICES = [0, 1, 2, 3] as const;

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
    skipsPerTurn: 2,
    respinsPerTurn: 1,
    maxPlayers: DEFAULT_MAX_PLAYERS,
    lateJoin: true,
    showPassCounts: true,
  };
}
