import { DECKS, isDeckAllowed } from "../../../shared/game/decks";
import { DECK_ID, NICKNAME_FAILURE, ROOM_MODE, type DeckId, type NicknameFailure, type RoomMode } from "../../../shared/game/enums";
import { validateNickname } from "../../../shared/game/nickname";
import type { RoomSettings } from "../../../shared/game/settings";
import { defaultSettings } from "../../../shared/game/settings-options";
import type { CreateRoomRequest } from "../../../shared/protocol/rooms";
import { sanitizeSettings, type SavedSetup } from "./setup";

/** The screens of the create wizard, in order. */
export const WIZARD_STEP = {
  MODE: "mode",
  AUDIENCE: "audience",
  NICKNAME: "nickname",
  DECK: "deck",
  SETTINGS: "settings",
} as const;
export type WizardStep = (typeof WIZARD_STEP)[keyof typeof WIZARD_STEP];
export const WIZARD_STEPS: readonly WizardStep[] = Object.values(WIZARD_STEP);

/** The steps a visitor sees. Without the private link parameter there is no audience step: every room is all-ages. */
export function wizardSteps(adultAccess: boolean): readonly WizardStep[] {
  return adultAccess ? WIZARD_STEPS : WIZARD_STEPS.filter((step) => step !== WIZARD_STEP.AUDIENCE);
}

/** Mixed rooms exist on the server but have no screens yet (plan §4), so the wizard offers only these two. */
export const SELECTABLE_MODES: readonly RoomMode[] = [ROOM_MODE.LOCAL, ROOM_MODE.REMOTE];

export type WizardState = {
  mode: RoomMode;
  /** An 18+ room: fixed when the room is created. */
  isAdult: boolean;
  /** An open room: listed for strangers, who ask to join. Remote rooms only, never 18+, and fixed like `isAdult`. */
  isPublic: boolean;
  /** The host's own confirmation that they are 18 or older. Only meaningful when `isAdult` or `isPublic`. */
  ageAttested: boolean;
  nickname: string;
  settings: RoomSettings;
};

export type WizardStart = { lastNickname: string; rememberSetup: boolean; saved: SavedSetup | null };

/** Starting values. A saved setup pre-fills mode and settings when the person asked to remember it. 18+ always starts off. */
export function initialWizardState({ lastNickname, rememberSetup, saved }: WizardStart): WizardState {
  const useSaved = rememberSetup && saved !== null;
  // The room starts as an all-ages room, so an adult-only saved deck cannot be kept.
  const settings = useSaved ? sanitizeSettings(saved.settings) : defaultSettings();
  const state: WizardState = {
    mode: useSaved ? saved.mode : ROOM_MODE.REMOTE,
    isAdult: false,
    isPublic: false,
    ageAttested: false,
    nickname: lastNickname,
    settings,
  };
  return isDeckAllowed(state.settings.deck, false) ? state : selectDeck(state, DECK_ID.FRIENDS_NORMAL);
}

/** Only a remote room can be opened to strangers, so changing to another mode closes it again. */
export function setMode(state: WizardState, mode: RoomMode): WizardState {
  const next = { ...state, mode };
  return mode === ROOM_MODE.REMOTE ? next : setOpen(next, false);
}

/** Opening a room to strangers rules out 18+. The age confirmation is asked afresh: it was given for something else. */
export function setOpen(state: WizardState, isPublic: boolean): WizardState {
  if (isPublic === state.isPublic) return state;
  if (!isPublic) return { ...state, isPublic, ageAttested: false };
  return { ...setAdult(state, false), isPublic, ageAttested: false };
}

/** Turning 18+ off also withdraws the confirmation and swaps an adult-only deck for an all-ages one. */
export function setAdult(state: WizardState, isAdult: boolean): WizardState {
  if (isAdult) return { ...state, isAdult: true, isPublic: false, ageAttested: state.isPublic ? false : state.ageAttested };
  const next = { ...state, isAdult: false, ageAttested: state.isPublic ? state.ageAttested : false };
  return isDeckAllowed(next.settings.deck, false) ? next : selectDeck(next, DECK_ID.FRIENDS_NORMAL);
}

/** Picks a deck and resets the difficulty levels to that deck's own. An adult-only deck is ignored in an all-ages room. */
export function selectDeck(state: WizardState, deck: DeckId): WizardState {
  if (!isDeckAllowed(deck, state.isAdult)) return state;
  return { ...state, settings: { ...state.settings, deck, difficulties: [...DECKS[deck].difficulties] } };
}

export function updateSettings(state: WizardState, patch: Partial<RoomSettings>): WizardState {
  return { ...state, settings: { ...state.settings, ...patch } };
}

/** What each deck's lock looks like in the picker. */
export function deckLocked(state: Pick<WizardState, "isAdult">, deck: DeckId): boolean {
  return !isDeckAllowed(deck, state.isAdult);
}

const NICKNAME_MESSAGE: Record<NicknameFailure, string> = {
  [NICKNAME_FAILURE.TOO_SHORT]: "Pick a nickname with at least 2 characters.",
  [NICKNAME_FAILURE.TOO_LONG]: "Nicknames can be up to 20 characters.",
  [NICKNAME_FAILURE.INVALID_CHARACTERS]: "Nicknames can't contain hidden or special control characters.",
  [NICKNAME_FAILURE.NO_LETTERS]: "Add at least one letter, number or emoji.",
  [NICKNAME_FAILURE.BLOCKED]: "That nickname isn't allowed. Please pick another.",
};

/** A message for a nickname that won't do, or null when it is fine. The server checks again with its own word list. */
export function nicknameProblem(raw: string): string | null {
  const result = validateNickname(raw);
  return result.ok ? null : NICKNAME_MESSAGE[result.reason];
}

export const AGE_REQUIRED_MESSAGE = "Please confirm you are 18 or older to host an 18+ room.";

export const OPEN_AGE_REQUIRED_MESSAGE = "Please confirm you are 18 or older to open your room to strangers.";

/** The reason a step can't be left yet, or null when it is complete. */
export function stepProblem(state: WizardState, step: WizardStep): string | null {
  switch (step) {
    case WIZARD_STEP.MODE:
      return state.isPublic && !state.ageAttested ? OPEN_AGE_REQUIRED_MESSAGE : null;
    case WIZARD_STEP.AUDIENCE:
      return state.isAdult && !state.ageAttested ? AGE_REQUIRED_MESSAGE : null;
    case WIZARD_STEP.NICKNAME:
      return nicknameProblem(state.nickname);
    case WIZARD_STEP.DECK:
      return deckLocked(state, state.settings.deck) ? "That deck is only for 18+ rooms." : null;
    default:
      return null;
  }
}

/** The first step with a problem, or null when the whole wizard is complete. */
export function firstIncompleteStep(state: WizardState): WizardStep | null {
  return WIZARD_STEPS.find((step) => stepProblem(state, step) !== null) ?? null;
}

/** The body of `POST /v1/rooms`. Throws if the wizard is incomplete, which the UI prevents. */
export function buildCreateRequest(state: WizardState, deviceId: string): CreateRoomRequest {
  const nickname = validateNickname(state.nickname);
  if (!nickname.ok || firstIncompleteStep(state) !== null) throw new Error("The create form is not complete.");
  return {
    mode: state.mode,
    isAdult: state.isAdult,
    nickname: nickname.nickname,
    deviceId,
    isPublic: state.isPublic,
    ageAttested: (state.isAdult || state.isPublic) && state.ageAttested,
    // A saved setup may allow photos; strangers never share them.
    settings: state.isPublic ? { ...state.settings, allowPhotos: false } : state.settings,
  };
}
