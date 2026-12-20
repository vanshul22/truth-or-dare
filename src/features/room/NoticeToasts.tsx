"use client";

import { useEffect, useEffectEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { NoticeEntry } from "@/realtime/roomClient";
import { describeNotice } from "./copy";

export const TOAST_MS = 4_000;
const VISIBLE = 2;

type Props = { notices: readonly NoticeEntry[]; onDismiss: (throughId: number) => void };

/**
 * The last few room events ("Amy joined."), read out politely and cleared after a few seconds.
 * They sit at the top and never take a tap, so they cannot hide or block the buttons of a turn.
 */
export function NoticeToasts({ notices, onDismiss }: Props) {
  const newest = notices[notices.length - 1]?.id ?? null;
  // Only a newer pop-up restarts the clock. The room page renders often and passes a new callback each time.
  const dismiss = useEffectEvent((id: number) => onDismiss(id));
  useEffect(() => {
    if (newest === null) return;
    const timer = setTimeout(() => dismiss(newest), TOAST_MS);
    return () => clearTimeout(timer);
  }, [newest]);

  return (
    <div role="log" aria-live="polite" aria-label="Room updates" className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] z-30 mx-auto grid w-full max-w-md gap-2 px-4">
      {notices.slice(-VISIBLE).map((entry) => (
        <p key={entry.id} className="card flex items-center gap-2 px-4 py-2 text-sm font-semibold shadow-lg">
          <Icon icon={ICON.INFO} size={18} className="shrink-0 text-primary" />
          {describeNotice(entry.notice)}
        </p>
      ))}
    </div>
  );
}
