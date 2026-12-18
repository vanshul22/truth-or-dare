"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { publicEnv } from "@/config/env";
import { useIsClient } from "@/hooks/useIsClient";
import { ICON } from "@/icons/icons";
import { copyText, inviteLink } from "../entry/share";

const COPY_STATE = { IDLE: "idle", COPIED: "copied", FAILED: "failed" } as const;
type CopyState = (typeof COPY_STATE)[keyof typeof COPY_STATE];

/** The invite link with copy and share buttons. */
export function InviteBox({ code }: { code: string }) {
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
    <section aria-label="Invite friends" className="card grid gap-3 p-4 sm:p-5">
      <h2 className="font-display text-xl font-bold">Invite friends</h2>
      <label className="grid gap-1.5 text-sm font-semibold text-muted">
        Invite link
        <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} className="min-h-11 w-full min-w-0 rounded-control border-2 border-border bg-background px-3 font-mono text-base text-text" />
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
