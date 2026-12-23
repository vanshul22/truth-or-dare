import { describe, expect, it } from "vitest";
import { DECK_ID } from "../../../shared/game/enums";
import { createHref } from "./constants";
import { deckFromSearch } from "./linkedDeck";

describe("a create link that names a deck", () => {
  it("is read back as that deck", () => {
    expect(deckFromSearch(createHref(DECK_ID.GROUP_BOLD).split("/create")[1]!)).toBe(DECK_ID.GROUP_BOLD);
  });

  it("is ignored when the deck is unknown or missing", () => {
    expect(deckFromSearch("?deck=nothing")).toBeNull();
    expect(deckFromSearch("")).toBeNull();
  });
});
