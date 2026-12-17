import { DECK_ID, ROOM_MODE, type DeckId, type RoomMode } from "../../../shared/game/enums";

/** Plain-language descriptions shown in the pickers. UI copy, so inline text is fine. */

export const DECK_BLURB: Readonly<Record<DeckId, string>> = {
  [DECK_ID.FRIENDS_NORMAL]: "Light, funny questions and dares for any group of friends.",
  [DECK_ID.FRIENDS_BOLD]: "Spicier, riskier and more embarrassing. 18+ rooms add an adult set.",
  [DECK_ID.COUPLES_LOVE]: "Sweet, romantic prompts for two.",
  [DECK_ID.COUPLES_BOLD]: "Intimate and adult. Only available in 18+ rooms.",
  [DECK_ID.OPPOSITE_GENDER_FRIENDS]: "Playful curiosity between friends. 18+ rooms add an adult set.",
  [DECK_ID.GROUP_NORMAL]: "Easy party prompts that work for a big crowd.",
  [DECK_ID.GROUP_BOLD]: "Louder and braver, for groups who like a challenge. 18+ rooms add an adult set.",
};

export const MODE_COPY: Readonly<Record<RoomMode, { title: string; body: string }>> = {
  [ROOM_MODE.LOCAL]: {
    title: "Local group",
    body: "Everyone is in the same room around one screen. You add the players and run the game from this device.",
  },
  [ROOM_MODE.REMOTE]: {
    title: "Remote",
    body: "Everyone plays from their own phone or laptop. Share a code or link and they join from anywhere.",
  },
  [ROOM_MODE.MIXED]: {
    title: "Mixed",
    body: "Some players share a screen while others join from their own device.",
  },
};
