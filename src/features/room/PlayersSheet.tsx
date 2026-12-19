"use client";

import { useEffect, useRef, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { PlayerList } from "./PlayerList";

type Props = { room: RoomSnapshot; me: string | null; send: (command: CommandInput) => Promise<CommandResult> };

/** Who is in the room, in a sheet, so the game screen itself never has to scroll to make space for the list. */
export function PlayersSheet({ room, me, send }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  return (
    <>
      <Button variant={BUTTON_VARIANT.SECONDARY} aria-haspopup="dialog" onClick={() => setOpen(true)} icon={<Icon icon={ICON.HOST} />}>
        <span className="sr-only min-[420px]:not-sr-only">Players</span> ({room.players.length})
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="room-players-title"
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === dialog.current && dialog.current?.close()}
        className="m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-visible bg-transparent p-0 text-text backdrop:bg-black/60 sm:m-auto sm:w-[min(42rem,calc(100vw-1.5rem))]"
      >
        {open ? (
          <div className="card flex max-h-[94dvh] flex-col rounded-b-none pb-[env(safe-area-inset-bottom)] sm:rounded-b-card">
            <div className="flex items-center justify-between gap-3 p-4 pb-3 sm:p-5 sm:pb-3">
              <h2 id="room-players-title" className="font-display text-2xl font-bold">
                Players
              </h2>
              <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => dialog.current?.close()}>
                Done
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-0 sm:p-5 sm:pt-0" tabIndex={0} role="region" aria-label="Players">
              <PlayerList room={room} me={me} send={send} onError={setError} />
              <p role="alert" className="mt-3 text-sm font-semibold empty:hidden">
                {error}
              </p>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
