"use client";

import { useSyncExternalStore } from "react";
import { DECK_IDS, type DeckId } from "../../../shared/game/enums";
import { QUERY } from "./constants";

/** The deck named in a create link, or null when there is none or it is not a deck we have. */
export function deckFromSearch(search: string): DeckId | null {
  const value = new URLSearchParams(search).get(QUERY.DECK);
  return (DECK_IDS as readonly (string | null)[]).includes(value) ? (value as DeckId) : null;
}

const subscribe = () => () => {};

/** The deck this page was opened with. Null on the server and while hydrating. */
export function useLinkedDeck(): DeckId | null {
  return useSyncExternalStore(
    subscribe,
    () => deckFromSearch(window.location.search),
    () => null,
  );
}
