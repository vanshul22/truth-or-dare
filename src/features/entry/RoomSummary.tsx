import { AdultBadge } from "@/components/ui/Chips";
import { Icon } from "@/components/ui/Icon";
import { MODE_ICON } from "@/icons/icons";
import type { RoomInfoResponse } from "../../../shared/protocol/rooms";
import { describeMode } from "./join";

/** What a visitor may know about a room: its code, how it is played, whether it is 18+, and how full it is. No nicknames. */
export function RoomSummary({ info }: { info: RoomInfoResponse }) {
  return (
    <section aria-label={`Room ${info.code}`} className="card grid gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-3xl font-extrabold tracking-[0.25em]" aria-label={`Room code ${info.code.split("").join(" ")}`}>
          {info.code}
        </p>
        {info.isAdult ? <AdultBadge className="text-sm" /> : null}
      </div>
      <p className="flex items-center gap-2 text-muted">
        <Icon icon={MODE_ICON[info.mode]} />
        {describeMode(info.mode)}
      </p>
      <p className="text-muted">
        {info.playerCount} of {info.maxPlayers} seats taken
      </p>
      {info.isPublic ? <p className="font-semibold">{info.needsApproval ? "Open room: the host approves each person who joins." : "Open room: anyone can join."}</p> : null}
    </section>
  );
}
