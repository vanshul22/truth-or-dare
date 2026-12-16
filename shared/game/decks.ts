/** Deck catalogue: metadata only. The prompt text lives in content/ (M3) and is bundled into the Worker. */

export const DIFFICULTIES = ["easy", "medium", "hard", "extreme"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DECK_IDS = [
  "friends-normal",
  "friends-bold",
  "couples-love",
  "couples-bold",
  "opposite-gender-friends",
  "group-normal",
  "group-bold",
] as const;
export type DeckId = (typeof DECK_IDS)[number];

export type DeckInfo = {
  id: DeckId;
  label: string;
  /** The whole deck is 18+: it can only be used in an 18+ room. */
  adultOnly: boolean;
  /** The deck also has an 18+ prompt pool that is used only in 18+ rooms. */
  hasAdultPool: boolean;
  difficulties: readonly Difficulty[];
};

export const DECKS: Readonly<Record<DeckId, DeckInfo>> = {
  "friends-normal": {
    id: "friends-normal",
    label: "Friends (Normal)",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: ["easy", "medium"],
  },
  "friends-bold": {
    id: "friends-bold",
    label: "Friends (Bold)",
    adultOnly: false,
    hasAdultPool: true,
    difficulties: ["medium", "hard", "extreme"],
  },
  "couples-love": {
    id: "couples-love",
    label: "Couples (Love)",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: ["easy", "medium", "hard"],
  },
  "couples-bold": {
    id: "couples-bold",
    label: "Couples (Bold)",
    adultOnly: true,
    hasAdultPool: false,
    difficulties: ["medium", "hard", "extreme"],
  },
  "opposite-gender-friends": {
    id: "opposite-gender-friends",
    label: "Opposite-gender friends",
    adultOnly: false,
    hasAdultPool: true,
    difficulties: ["easy", "medium", "hard"],
  },
  "group-normal": {
    id: "group-normal",
    label: "Group (Normal)",
    adultOnly: false,
    hasAdultPool: false,
    difficulties: ["easy", "medium"],
  },
  "group-bold": {
    id: "group-bold",
    label: "Group (Bold)",
    adultOnly: false,
    hasAdultPool: true,
    difficulties: ["medium", "hard", "extreme"],
  },
};

export function isDeckAllowed(deck: DeckId, isAdultRoom: boolean): boolean {
  return isAdultRoom || !DECKS[deck].adultOnly;
}
