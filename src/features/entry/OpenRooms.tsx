"use client";

import Link from "next/link";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { DECK_ICON, ICON } from "@/icons/icons";
import { RoomNotFound } from "@/illustrations/RoomNotFound";
import type { PublicRoomEntry } from "../../../shared/protocol/public-rooms";
import { describeFailure, isRetryable } from "./api";
import { ROUTES } from "./constants";
import { describePlay, pickRandomRoom } from "./openRoomsView";
import { OPEN_ROOMS_PHASE, useOpenRooms } from "./useOpenRooms";

function RoomRow({ room, onPick }: { room: PublicRoomEntry; onPick: (code: string) => void }) {
  const seatsLeft = room.maxPlayers - room.players;
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(room.code)}
        className="card motion-lift flex min-h-16 w-full items-center gap-3 p-3 text-left focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary sm:p-4"
      >
        <span className="rounded-control bg-primary p-2.5 text-on-primary">
          <Icon icon={DECK_ICON[room.deck]} size={22} />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate font-display text-lg font-bold">{room.host}&apos;s room</span>
          <span className="truncate text-sm text-muted">{describePlay(room)}</span>
        </span>
        <span className="grid shrink-0 justify-items-end gap-0.5 text-sm">
          <span className="flex items-center gap-1 font-semibold">
            <Icon icon={ICON.PEOPLE} size={16} />
            {room.players}/{room.maxPlayers}
          </span>
          <span className="text-muted">{seatsLeft === 1 ? "1 seat left" : `${seatsLeft} seats left`}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * The rooms whose hosts are looking for players. Picking one carries on to the usual nickname step; if the
 * host asked to approve people, the room page says so while they wait.
 */
export function OpenRooms({ active, onPick }: { active: boolean; onPick: (code: string) => void }) {
  const { state, refresh } = useOpenRooms(active);

  if (state.phase === OPEN_ROOMS_PHASE.LOADING) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted">
        <Icon icon={ICON.LOADING} className="motion-loop animate-spin" /> Looking for open rooms…
      </p>
    );
  }
  if (state.phase === OPEN_ROOMS_PHASE.FAILED) {
    return (
      <div role="alert" className="card grid justify-items-center gap-3 p-6 text-center">
        <p className="font-semibold">{describeFailure(state.failure)}</p>
        {isRetryable(state.failure) ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={refresh}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }
  if (state.rooms.length === 0) {
    return (
      <div className="card grid justify-items-center gap-3 p-6 text-center">
        <RoomNotFound className="max-w-40" />
        <p className="font-display text-xl font-bold">No open rooms right now</p>
        <p className="text-muted">Nobody is looking for players at the moment. Start a room and let strangers ask to join, or use a code from a friend.</p>
        <Link href={ROUTES.CREATE} className="btn btn-primary inline-flex min-h-11 items-center justify-center bg-primary px-5 font-semibold text-on-primary">
          Start a room
        </Link>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted" aria-live="polite">
          {state.rooms.length === 1 ? "1 room is" : `${state.rooms.length} rooms are`} looking for players.
        </p>
        <Button
          onClick={() => {
            const room = pickRandomRoom(state.rooms);
            if (room) onPick(room.code);
          }}
          icon={<Icon icon={ICON.MOTION} />}
        >
          Surprise me
        </Button>
      </div>
      <ul className="grid gap-3" aria-label="Open rooms">
        {state.rooms.map((room) => (
          <RoomRow key={room.code} room={room} onPick={onPick} />
        ))}
      </ul>
      <p className="text-sm text-muted">Open rooms are for adults (18+) and you will be playing with strangers. The host decides who gets in. Don&apos;t share personal details.</p>
    </div>
  );
}
