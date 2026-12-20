"use client";

import { useId } from "react";
import { DeckCover } from "@/components/DeckCover";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { DECK_IDS, type DeckId } from "../../../shared/game/enums";
import { DECKS } from "../../../shared/game/decks";
import { ADULT_DECK_NOTE, DECK_BLURB } from "./copy";

type Props = { selected: DeckId; isAdult: boolean; adultAccess: boolean; onSelect: (deck: DeckId) => void };

/**
 * Without the private link parameter the adult-only deck is not shown at all and no copy mentions 18+.
 * With it, the deck is listed, and locked until the room is an 18+ room.
 */
export function DeckPicker({ selected, isAdult, adultAccess, onSelect }: Props) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">Deck</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {DECK_IDS.filter((deck) => adultAccess || !DECKS[deck].adultOnly).map((deck) => {
          const locked = DECKS[deck].adultOnly && !isAdult;
          return (
            <label
              key={deck}
              className={`group grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2 rounded-card p-1 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary ${locked ? "cursor-not-allowed" : "cursor-pointer"}`}
            >
              <input type="radio" name={name} value={deck} checked={selected === deck} disabled={locked} onChange={() => onSelect(deck)} className="sr-only" />
              <span className={`relative block rounded-card transition-transform ${locked ? "opacity-55 grayscale" : "group-hover:-translate-y-0.5"} ${selected === deck ? "ring-4 ring-primary ring-offset-2 ring-offset-background" : ""}`}>
                <DeckCover deck={deck} showAdultBadge={adultAccess} />
                {locked ? (
                  <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                    <span className="rounded-full bg-surface p-3 text-text shadow-card">
                      <Icon icon={ICON.LOCK} size={24} />
                    </span>
                  </span>
                ) : null}
              </span>
              <span className="px-1 text-xs text-muted sm:text-sm">
                {DECK_BLURB[deck]}
                {adultAccess && ADULT_DECK_NOTE[deck] ? ` ${ADULT_DECK_NOTE[deck]}` : null}
                {locked ? <strong className="mt-1 block text-text">Locked: only for 18+ rooms (turn on 18+ in the Audience step).</strong> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
