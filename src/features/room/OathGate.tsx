"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { ROOM_MODE } from "../../../shared/game/enums";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { Avatar } from "./Avatar";
import { pickOath } from "./oaths";
import { findPlayer, isGameStart } from "./viewModel";
import { useStartSound } from "../party/usePartyMoments";

type Props = { room: RoomSnapshot; me: string | null };

/**
 * "Kasam!" When a game starts, each device asks its player to promise to answer every question truthfully.
 * It is a ceremony, not a rule the server checks: a tap closes it, and it is never shown again to someone who
 * reloads in the middle of a game.
 */
export function OathGate({ room, me }: Props) {
  const [open, setOpen] = useState(() => isGameStart(room));
  const dialog = useRef<HTMLDialogElement>(null);
  const player = findPlayer(room, me);
  const shared = room.mode === ROOM_MODE.LOCAL;
  useStartSound(open);
  const oath = pickOath(room.epoch);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="oath-title"
      aria-describedby="oath-text"
      onCancel={(event) => event.preventDefault()}
      className="m-auto w-[min(26rem,calc(100vw-1.5rem))] overflow-visible bg-transparent p-0 text-text backdrop:bg-black/70"
    >
      <div className="card grid justify-items-center gap-4 p-6 text-center">
        <div className="oath-seal" aria-hidden="true">
          {player !== null && !shared ? <Avatar player={player} size={72} /> : <span className="text-6xl">🤝</span>}
          <span className="oath-hand">🤚</span>
        </div>
        <h2 id="oath-title" className="font-display text-3xl font-extrabold">
          {oath.title}
        </h2>
        <div id="oath-text" className="grid gap-2">
          <p className="font-semibold">
            {shared ? "We all swear" : "I swear"} {oath.promise}
          </p>
          <p className="text-muted">{oath.hinglish}</p>
          <p className="text-sm text-muted">Truth means truth, a dare gets done, and if you can&apos;t, say Pass instead of lying.</p>
        </div>
        <Button onClick={() => setOpen(false)} icon={<Icon icon={ICON.PASS} />} className="w-full">
          {shared ? "Kasam! We swear" : "Kasam! I swear"}
        </Button>
      </div>
    </dialog>
  );
}
