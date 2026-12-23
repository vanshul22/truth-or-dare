import { DECK_ID, ROOM_MODE, type DeckId, type RoomMode } from "../../../shared/game/enums";

/** Plain-language descriptions shown in the pickers. UI copy, so inline text is fine. */

export const DECK_BLURB: Readonly<Record<DeckId, string>> = {
  [DECK_ID.FRIENDS_NORMAL]: "Light, funny questions and dares for any group of friends.",
  [DECK_ID.FRIENDS_BOLD]: "Spicier, riskier and more embarrassing.",
  [DECK_ID.COUPLES_LOVE]: "Sweet, romantic prompts for two.",
  [DECK_ID.COUPLES_BOLD]: "Intimate prompts for couples.",
  [DECK_ID.OPPOSITE_GENDER_FRIENDS]: "Playful curiosity between friends.",
  [DECK_ID.GROUP_NORMAL]: "Easy party prompts that work for a big crowd.",
  [DECK_ID.GROUP_BOLD]: "Louder and braver, for groups who like a challenge.",
  [DECK_ID.ICEBREAKERS]: "Easy, friendly prompts for people who have just met.",
  [DECK_ID.OFFICE_MATES]: "Work-safe laughs for teammates, on or off a call.",
  [DECK_ID.GETTING_TO_KNOW]: "For two people meeting through a matrimony site: values, family and future plans.",
};

/** Added to a deck's description only for visitors who opened the create page with the private 18+ link parameter. */
export const ADULT_DECK_NOTE: Readonly<Partial<Record<DeckId, string>>> = {
  [DECK_ID.FRIENDS_BOLD]: "18+ rooms add an adult set.",
  [DECK_ID.COUPLES_BOLD]: "Adult deck: only available in 18+ rooms.",
  [DECK_ID.OPPOSITE_GENDER_FRIENDS]: "18+ rooms add an adult set.",
  [DECK_ID.GROUP_BOLD]: "18+ rooms add an adult set.",
};

export const MODE_COPY: Readonly<Record<RoomMode, { title: string; body: string }>> = {
  [ROOM_MODE.LOCAL]: {
    title: "Local group",
    body: "Everyone is in the same room around one screen. You add the players and run the game from this device.",
  },
  [ROOM_MODE.REMOTE]: {
    title: "Remote",
    body: "Everyone plays from their own phone or laptop, sitting together or far apart. Share a code or link to join.",
  },
  [ROOM_MODE.MIXED]: {
    title: "Mixed",
    body: "Some players share a screen while others join from their own device.",
  },
};
