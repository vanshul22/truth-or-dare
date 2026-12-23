import { DECK_ID, DIFFICULTY, type DeckId, type Difficulty } from "./enums";

/** Deck catalogue: metadata only. The prompt text lives in content/ (M3) and is bundled into the Worker. */

export type DeckInfo = {
  id: DeckId;
  label: string;
  /** The whole deck is 18+: it can only be used in an 18+ room. */
  adultOnly: boolean;
  /** The deck also has an 18+ prompt pool that is used only in 18+ rooms. */
  hasAdultPool: boolean;
  difficulties: readonly Difficulty[];
};

const { EASY, MEDIUM, HARD, EXTREME, EXTRA_EXTREME } = DIFFICULTY;

export const DECKS: Readonly<Record<DeckId, DeckInfo>> = {
  [DECK_ID.GETTING_TO_KNOW]: {
    id: DECK_ID.GETTING_TO_KNOW,
    label: "Getting to know you",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: [EASY, MEDIUM, HARD, EXTREME],
  },
  [DECK_ID.ICEBREAKERS]: {
    id: DECK_ID.ICEBREAKERS,
    label: "Icebreakers",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: [EASY, MEDIUM, EXTREME],
  },
  [DECK_ID.OFFICE_MATES]: {
    id: DECK_ID.OFFICE_MATES,
    label: "Office mates",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: [EASY, MEDIUM, EXTREME],
  },
  [DECK_ID.FRIENDS_NORMAL]: {
    id: DECK_ID.FRIENDS_NORMAL,
    label: "Friends (Normal)",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: [EASY, MEDIUM, EXTREME],
  },
  [DECK_ID.FRIENDS_BOLD]: {
    id: DECK_ID.FRIENDS_BOLD,
    label: "Friends (Bold)",
    adultOnly: false,
    hasAdultPool: true,
    difficulties: [MEDIUM, HARD, EXTREME, EXTRA_EXTREME],
  },
  [DECK_ID.COUPLES_LOVE]: {
    id: DECK_ID.COUPLES_LOVE,
    label: "Couples (Love)",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: [EASY, MEDIUM, HARD, EXTREME],
  },
  [DECK_ID.COUPLES_BOLD]: {
    id: DECK_ID.COUPLES_BOLD,
    label: "Couples (Bold)",
    adultOnly: true,
    hasAdultPool: false,
    difficulties: [MEDIUM, HARD, EXTREME, EXTRA_EXTREME],
  },
  [DECK_ID.OPPOSITE_GENDER_FRIENDS]: {
    id: DECK_ID.OPPOSITE_GENDER_FRIENDS,
    label: "Opposite-gender friends",
    adultOnly: false,
    hasAdultPool: true,
    difficulties: [EASY, MEDIUM, HARD, EXTREME],
  },
  [DECK_ID.GROUP_NORMAL]: {
    id: DECK_ID.GROUP_NORMAL,
    label: "Group (Normal)",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: [EASY, MEDIUM, EXTREME],
  },
  [DECK_ID.GROUP_BOLD]: {
    id: DECK_ID.GROUP_BOLD,
    label: "Group (Bold)",
    adultOnly: false,
    hasAdultPool: true,
    difficulties: [MEDIUM, HARD, EXTREME, EXTRA_EXTREME],
  },
};

export function isDeckAllowed(deck: DeckId, isAdultRoom: boolean): boolean {
  return isAdultRoom || !DECKS[deck].adultOnly;
}
