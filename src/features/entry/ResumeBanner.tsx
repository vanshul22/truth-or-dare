"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useIsClient } from "@/hooks/useIsClient";
import { ICON } from "@/icons/icons";
import { lastSeat } from "./browser";
import { roomHref } from "./constants";
import { LOOKUP_PHASE, useRoomInfo } from "./useRoomInfo";

/** "Back to your room": shown only when this browser holds a seat in a room that still exists. */
export function ResumeBanner() {
  const client = useIsClient();
  const seat = client ? lastSeat() : null;
  const lookup = useRoomInfo(seat?.code ?? null);
  if (!seat || lookup.phase !== LOOKUP_PHASE.READY) return null;
  return (
    <Link href={roomHref(seat.code)} className="card motion-lift flex w-full max-w-sm items-center justify-between gap-3 px-4 py-3 text-left font-semibold">
      <span>
        <span className="block text-sm text-muted">You have a game in progress</span>
        Back to room <span className="font-mono tracking-widest">{seat.code}</span>
      </span>
      <Icon icon={ICON.ARROW_RIGHT} size={24} />
    </Link>
  );
}
