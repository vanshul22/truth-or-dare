"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { SUPPORT_URL } from "@/components/SiteFooter";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { Avatar } from "./Avatar";
import { rankPlayers, shareText } from "./resultsView";
import { isHostPlayer } from "./viewModel";

type Props = { room: RoomSnapshot; me: string | null; send: (command: CommandInput) => Promise<CommandResult> };

const SHARED_NOTICE_MS = 2500;

/** The end of a game: everybody sees the same table, and anybody can share it. */
export function ResultsPanel({ room, me, send }: Props) {
  const [notice, setNotice] = useState<string | null>(null);
  const ranked = rankPlayers(room.players);
  const showPasses = room.settings.showPassCounts;

  async function share() {
    const text = shareText(room);
    try {
      if (typeof navigator.share === "function") await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setNotice("Copied. Paste it anywhere.");
        window.setTimeout(() => setNotice(null), SHARED_NOTICE_MS);
      }
    } catch {
      // Closing the share sheet is not an error.
    }
  }

  return (
    <div className="game-results flex min-h-0 flex-col gap-3 overflow-y-auto py-2">
      <div className="grid gap-0.5 text-center">
        <h2 className="font-display text-2xl font-extrabold">Game over</h2>
        <p className="text-sm text-muted">{room.progress.played} turns played</p>
      </div>
      <ol className="grid gap-2" aria-label="Results">
        {ranked.map((player, index) => (
          <li key={player.id} className="card flex items-center gap-3 px-3 py-2">
            <span className="w-6 text-center font-display text-lg font-extrabold" aria-hidden="true">
              {index + 1}
            </span>
            <Avatar player={player} size={36} />
            <span className="min-w-0 flex-1 truncate font-semibold" data-player-name>
              {player.nickname}
              {player.id === me ? " (you)" : ""}
            </span>
            <span className="text-sm font-semibold">{player.stats.done} done</span>
            {showPasses ? <span className="text-sm text-muted">{player.stats.passed} passed</span> : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => void share()} icon={<Icon icon={ICON.SHARE} />}>
          Share results
        </Button>
        {isHostPlayer(room, me) ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => void send({ type: COMMAND_TYPE.GAME_PLAY_AGAIN })} icon={<Icon icon={ICON.REFRESH} />}>
            Play again
          </Button>
        ) : null}
        <a href={SUPPORT_URL} className="btn inline-flex min-h-11 items-center justify-center border border-border bg-surface px-5 font-semibold" target="_blank" rel="noopener noreferrer">
          Buy me a coffee
        </a>
      </div>
      <p role="status" className="text-center text-sm font-semibold empty:hidden">
        {notice}
      </p>
    </div>
  );
}
