"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { RoomNotFound } from "@/illustrations/RoomNotFound";
import { END_REASON, type EndReason } from "@/realtime/constants";
import type { ErrorCode } from "../../../shared/protocol/errors";
import { SUPPORT_URL } from "@/components/SiteFooter";
import { ROUTES, joinHref } from "../entry/constants";
import { describeEnd } from "./copy";

type Props = { code: string; reason: EndReason; refusal: ErrorCode | null; onReconnect: () => void };

const LINK = "btn inline-flex min-h-11 items-center justify-center border border-border bg-surface px-5 font-semibold";
const LINK_PRIMARY = "btn btn-primary inline-flex min-h-11 items-center justify-center bg-primary px-5 font-semibold text-on-primary";

/** What to show when the connection ended for good, with the one or two things a person can do about it. */
export function EndScreen({ code, reason, refusal, onReconnect }: Props) {
  const copy = describeEnd(reason, refusal);
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-4 text-center">
      <RoomNotFound className="max-w-48" />
      <h1 className="font-display text-3xl font-extrabold">{copy.title}</h1>
      <p className="text-muted">{copy.body}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {reason === END_REASON.REPLACED ? (
          <Button onClick={onReconnect} icon={<Icon icon={ICON.DOOR} />}>
            Use here
          </Button>
        ) : null}
        {reason === END_REASON.UNREACHABLE ? (
          <Button onClick={onReconnect} icon={<Icon icon={ICON.REFRESH} />}>
            Try again
          </Button>
        ) : null}
        {reason === END_REASON.OUTDATED ? (
          <Button onClick={() => window.location.reload()} icon={<Icon icon={ICON.REFRESH} />}>
            Reload the page
          </Button>
        ) : null}
        {reason === END_REASON.REFUSED ? (
          <Link href={joinHref(code)} className={LINK_PRIMARY}>
            Back to join
          </Link>
        ) : null}
        {reason === END_REASON.SEAT_GONE || reason === END_REASON.KICKED || reason === END_REASON.LEFT ? (
          <Link href={joinHref(code)} className={LINK}>
            Join again
          </Link>
        ) : null}
        {reason === END_REASON.DECLINED ? (
          <Link href={ROUTES.JOIN} className={LINK_PRIMARY}>
            Find another room
          </Link>
        ) : null}
        <Link href={ROUTES.CREATE} className={reason === END_REASON.ROOM_CLOSED || reason === END_REASON.GAME_ENDED ? LINK_PRIMARY : LINK}>
          Create a room
        </Link>
        <Link href={ROUTES.HOME} className={LINK}>
          Home
        </Link>
        {reason === END_REASON.GAME_ENDED ? (
          <a href={SUPPORT_URL} className={LINK} target="_blank" rel="noopener noreferrer">
            Buy me a coffee
          </a>
        ) : null}
      </div>
    </div>
  );
}
