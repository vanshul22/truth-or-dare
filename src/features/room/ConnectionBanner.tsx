"use client";

import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { CONNECTION, type Connection } from "@/realtime/constants";
import type { ProblemReport } from "@/realtime/roomClient";
import { describeCommandError } from "./copy";

type Props = { connection: Connection; problem: ProblemReport | null; onDismissProblem: () => void };

/** A thin strip under the header: says when the link is down (and that it is being fixed) or when the server pushed back. */
export function ConnectionBanner({ connection, problem, onDismissProblem }: Props) {
  const reconnecting = connection === CONNECTION.RECONNECTING;
  const connecting = connection === CONNECTION.CONNECTING;
  if (!reconnecting && !connecting && !problem) return null;
  return (
    <div role="status" className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 pb-2">
      <div className="card flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold">
        {reconnecting || connecting ? (
          <>
            <Icon icon={ICON.LOADING} size={18} className="motion-loop shrink-0 animate-spin" />
            <span className="min-w-0 flex-1">{reconnecting ? "Connection lost. Reconnecting…" : "Connecting to the room…"}</span>
          </>
        ) : problem ? (
          <>
            <Icon icon={ICON.WARNING} size={18} className="shrink-0 text-dare" />
            <span className="min-w-0 flex-1">{describeCommandError(problem.code)}</span>
            <Button variant={BUTTON_VARIANT.GHOST} onClick={onDismissProblem} className="min-h-11 px-3">
              OK
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
