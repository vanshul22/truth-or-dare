"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { ReactionEntry } from "@/realtime/roomClient";
import { REACTION_EMOJI, type ReactionEmoji } from "../../../shared/game/chat";
import type { PublicPlayer } from "../../../shared/protocol/snapshot";

/** Names of keyboard keys (`KeyboardEvent.key`). */
const KEY = { ESCAPE: "Escape" } as const;

export const PICKER_PLACEMENT = { BELOW: "below", ABOVE: "above" } as const;
type Placement = (typeof PICKER_PLACEMENT)[keyof typeof PICKER_PLACEMENT];

/** A small button that opens a row of emoji. Each tap floats that emoji over everyone's screen. */
export function ReactionPicker({ onReact, placement, compact = false }: { onReact: (emoji: ReactionEmoji) => void; placement: Placement; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === KEY.ESCAPE) setOpen(false);
      }}
    >
      <Button variant={BUTTON_VARIANT.SECONDARY} aria-expanded={open} onClick={() => setOpen(!open)} icon={<Icon icon={ICON.REACT} />}>
        <span className={compact ? "sr-only min-[520px]:not-sr-only" : undefined}>React</span>
      </Button>
      {open ? (
        <div
          role="group"
          aria-label="Send a reaction"
          className={`card absolute right-0 z-30 grid w-max max-w-[calc(100vw-1rem)] grid-cols-4 gap-1 p-2 shadow-lg ${placement === PICKER_PLACEMENT.ABOVE ? "bottom-full mb-2" : "top-full mt-2"}`}
        >
          {REACTION_EMOJI.map((emoji) => (
            <button key={emoji} type="button" aria-label={`Send ${emoji}`} onClick={() => onReact(emoji)} className="inline-flex size-11 items-center justify-center rounded-control text-2xl hover:bg-surface active:scale-90">
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Where (left to right, as a share of the width) a reaction rises from. The same number always gives the same spot. */
export const reactionSpot = (seq: number): number => 8 + ((seq * 37) % 78);

/**
 * Emoji rising over the whole screen. It shows only reactions that arrive after it appeared, so reloading or
 * switching screens never replays old ones. With reduced motion they fade in place; with motion off they are only
 * announced to screen readers.
 */
export function ReactionLayer({ reactions, players }: { reactions: readonly ReactionEntry[]; players: readonly PublicPlayer[] }) {
  const [baseline] = useState(() => reactions[reactions.length - 1]?.seq ?? 0);
  const fresh = reactions.filter((reaction) => reaction.seq > baseline);
  const last = fresh[fresh.length - 1];
  const nameOf = (id: string) => players.find((player) => player.id === id)?.nickname ?? "Someone";
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {fresh.map((reaction) => (
          <span key={reaction.seq} className="reaction-float" style={{ left: `${reactionSpot(reaction.seq)}%` }}>
            <span className="text-4xl leading-none">{reaction.emoji}</span>
            <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-text shadow-card">{nameOf(reaction.from)}</span>
          </span>
        ))}
      </div>
      <p role="status" className="sr-only">
        {last ? `${nameOf(last.from)} reacted ${last.emoji}` : ""}
      </p>
    </>
  );
}
