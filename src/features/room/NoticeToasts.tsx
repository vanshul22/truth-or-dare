"use client";

import { useEffect } from "react";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { NoticeEntry } from "@/realtime/roomClient";
import { describeNotice } from "./copy";

export const TOAST_MS = 4_000;
const VISIBLE = 3;

type Props = { notices: readonly NoticeEntry[]; onDismiss: (throughId: number) => void };

/** The last few room events ("Amy joined."), read out politely and cleared after a few seconds. */
export function NoticeToasts({ notices, onDismiss }: Props) {
  const newest = notices[notices.length - 1]?.id ?? null;
  useEffect(() => {
    if (newest === null) return;
    const timer = setTimeout(() => onDismiss(newest), TOAST_MS);
    return () => clearTimeout(timer);
  }, [newest, onDismiss]);

  return (
    <div role="log" aria-live="polite" aria-label="Room updates" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 mx-auto grid w-full max-w-md gap-2 px-4">
      {notices.slice(-VISIBLE).map((entry) => (
        <p key={entry.id} className="card pointer-events-auto flex items-center gap-2 px-4 py-2.5 text-sm font-semibold shadow-lg">
          <Icon icon={ICON.INFO} size={18} className="shrink-0 text-primary" />
          {describeNotice(entry.notice)}
        </p>
      ))}
    </div>
  );
}
