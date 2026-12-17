"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { publicEnv } from "@/config/env";
import { useIsClient } from "@/hooks/useIsClient";
import { ICON } from "@/icons/icons";
import { EmptyLobby } from "@/illustrations/EmptyLobby";
import { RoomNotFound } from "@/illustrations/RoomNotFound";
import { isValidRoomCode, normalizeRoomCode } from "../../../shared/game/room-code";
import { describeFailure, isRetryable } from "./api";
import { recallSeat, tabStore } from "./browser";
import { QUERY, ROUTES } from "./constants";
import { peekJoinIntent } from "./join";
import { RoomSummary } from "./RoomSummary";
import { copyText, inviteLink } from "./share";
import { LOOKUP_PHASE, useRoomInfo } from "./useRoomInfo";

const COPY_STATE = { IDLE: "idle", COPIED: "copied", FAILED: "failed" } as const;
type CopyState = (typeof COPY_STATE)[keyof typeof COPY_STATE];

function InviteBox({ code }: { code: string }) {
  const link = inviteLink(publicEnv.siteUrl, code);
  const [copy, setCopy] = useState<CopyState>(COPY_STATE.IDLE);
  const client = useIsClient();
  const canShare = client && typeof navigator.share === "function";

  async function onCopy() {
    setCopy((await copyText(link, navigator.clipboard)) ? COPY_STATE.COPIED : COPY_STATE.FAILED);
  }
  async function onShare() {
    try {
      await navigator.share({ title: "Join my Truth or Dare room", text: `Room code ${code}`, url: link });
    } catch {
      // The person closed the share sheet: nothing to do.
    }
  }

  return (
    <section aria-label="Invite friends" className="card grid gap-3 p-5">
      <h2 className="font-display text-xl font-bold">Invite friends</h2>
      <label className="grid gap-1.5 text-sm font-semibold text-muted">
        Invite link
        <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} className="min-h-11 rounded-control border-2 border-border bg-background px-3 font-mono text-sm text-text" />
      </label>
      <div className="flex flex-wrap gap-3">
        <Button onClick={onCopy} icon={<Icon icon={ICON.COPY} />}>
          Copy link
        </Button>
        {canShare ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={onShare} icon={<Icon icon={ICON.SHARE} />}>
            Share
          </Button>
        ) : null}
      </div>
      <p role="status" className="min-h-6 text-sm font-semibold">
        {copy === COPY_STATE.COPIED ? "Link copied." : null}
        {copy === COPY_STATE.FAILED ? "Couldn't copy automatically. Select the link above and copy it." : null}
      </p>
    </section>
  );
}

/** The room page for now: confirms the room exists and who you are in it. The live lobby arrives in milestone 6. */
export function RoomView() {
  const params = useSearchParams();
  const code = normalizeRoomCode(params.get(QUERY.CODE) ?? "");
  const valid = isValidRoomCode(code);
  const [attempt, setAttempt] = useState(0);
  const lookup = useRoomInfo(valid ? code : null, attempt);
  const client = useIsClient();
  const seat = client && valid ? recallSeat(code) : null;
  const intent = client && valid ? peekJoinIntent(tabStore(), code) : null;

  if (!valid) {
    return (
      <div className="mx-auto grid max-w-md justify-items-center gap-4 text-center">
        <RoomNotFound className="max-w-56" />
        <h1 className="font-display text-3xl font-extrabold">That link doesn&apos;t look right</h1>
        <p className="text-muted">Room codes have 6 letters and numbers. Check the link, or type the code yourself.</p>
        <Link href={ROUTES.JOIN} className="btn btn-primary inline-flex min-h-11 items-center bg-primary px-5 font-semibold text-on-primary">
          Enter a code
        </Link>
      </div>
    );
  }

  if (lookup.phase === LOOKUP_PHASE.FAILED) {
    return (
      <div className="mx-auto grid max-w-md justify-items-center gap-4 text-center">
        <RoomNotFound className="max-w-56" />
        <h1 className="font-display text-3xl font-extrabold">We can&apos;t open this room</h1>
        <p className="text-muted">{describeFailure(lookup.failure)}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {isRetryable(lookup.failure) ? <Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button> : null}
          <Link href={ROUTES.CREATE} className="btn inline-flex min-h-11 items-center border border-border bg-surface px-5 font-semibold">
            Create a new room
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-xl gap-6">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Your room</h1>
        <p className="text-muted" aria-live="polite">
          {seat?.isHost ? "You're the host of this room." : seat ? "You have a seat in this room." : intent ? `Ready to join as ${intent.nickname}.` : "You're looking at this room as a visitor."}
        </p>
      </div>

      {lookup.phase === LOOKUP_PHASE.READY ? <RoomSummary info={lookup.info} /> : <p className="text-muted">Loading room details…</p>}
      <InviteBox code={code} />

      <div className="card grid justify-items-center gap-3 p-6 text-center">
        <EmptyLobby className="max-w-xs" />
        <h2 className="font-display text-xl font-bold">The lobby is coming next</h2>
        <p className="max-w-prose text-muted">
          Your room is open and its code works. Seating, the spinner and the game itself arrive in the next updates, and nothing you set up here will be lost.
        </p>
      </div>
    </div>
  );
}
