import type { Prompt } from "../game/prompts";
import friendsNormal from "../../content/decks/friends-normal.json";
import friendsBold from "../../content/decks/friends-bold.json";
import couplesLove from "../../content/decks/couples-love.json";
import couplesBold from "../../content/decks/couples-bold.json";
import oppositeGenderFriends from "../../content/decks/opposite-gender-friends.json";
import groupNormal from "../../content/decks/group-normal.json";
import groupBold from "../../content/decks/group-bold.json";
import icebreakers from "../../content/decks/icebreakers.json";
import officeMates from "../../content/decks/office-mates.json";
import gettingToKnow from "../../content/decks/getting-to-know.json";
import blocklistData from "../../content/blocklist.json";
import { blocklistSchema, deckFileSchema, toEnginePrompt, type DeckFile } from "./schema";

/** The authored deck files, exactly as written. Validated by `loadDeckFiles`. */
const RAW_DECK_FILES: readonly unknown[] = [
  friendsNormal,
  friendsBold,
  couplesLove,
  couplesBold,
  oppositeGenderFriends,
  groupNormal,
  groupBold,
  icebreakers,
  officeMates,
  gettingToKnow,
];

/** Parses every deck file; throws with the schema's message if one is malformed. */
export function loadDeckFiles(): DeckFile[] {
  return RAW_DECK_FILES.map((raw) => deckFileSchema.parse(raw));
}

export function loadBlocklist() {
  return blocklistSchema.parse(blocklistData);
}

/** The authored library as the engine consumes it (no editorial fields). */
export function loadLibrary(): Prompt[] {
  return loadDeckFiles().flatMap((file) => file.prompts.map((prompt) => toEnginePrompt(file.deck, prompt)));
}
