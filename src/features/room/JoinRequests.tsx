"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "./copy";

type Props = { room: RoomSnapshot; send: (command: CommandInput) => Promise<CommandResult> };

/**
 * For the host of an open room: who is asking to join, one at a time, oldest first. The server only sends
 * the list to the host, so everyone else sees nothing here.
 */
export function JoinRequests({ room, send }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [first, ...rest] = room.joinRequests ?? [];
  if (!first) return null;

  async function answer(command: CommandInput) {
    const result = await send(command);
    setError(result.ok ? null : describeCommandError(result.code, result.details));
  }

  return (
    <section aria-label="Join requests" aria-live="polite" className="card grid gap-3 border-2 border-primary p-4 shadow-card">
      <p className="min-w-0 font-semibold break-words">
        <span className="font-display text-lg font-extrabold">{first.nickname}</span> wants to join.
        {rest.length > 0 ? <span className="text-muted"> {rest.length} more waiting.</span> : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void answer({ type: COMMAND_TYPE.JOIN_APPROVE, requestId: first.id })}>Let in</Button>
        <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => void answer({ type: COMMAND_TYPE.JOIN_DECLINE, requestId: first.id, block: false })}>
          Not now
        </Button>
        <Button variant={BUTTON_VARIANT.GHOST} onClick={() => void answer({ type: COMMAND_TYPE.JOIN_DECLINE, requestId: first.id, block: true })}>
          Block
        </Button>
      </div>
      <p role="alert" className="text-sm font-semibold empty:hidden">
        {error}
      </p>
    </section>
  );
}
