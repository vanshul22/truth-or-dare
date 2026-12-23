"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { SUPPORT_URL } from "@/components/SiteFooter";
import { ROUTES } from "@/features/entry/constants";
import { AnswerReveal } from "@/features/turn/AnswerReveal";
import { revealOf } from "@/features/turn/turnView";
import { usePrefs } from "@/prefs/usePrefs";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { Avatar } from "./Avatar";
import { makeResultsImage } from "./resultsImage";
import { joinNames, medalFor, placesOf, rankPlayers, shareText, winnersOf } from "./resultsView";
import { isHostPlayer } from "./viewModel";

type Props = { room: RoomSnapshot; me: string | null; send: (command: CommandInput) => Promise<CommandResult> };

const NOTICE_MS = 2500;
const IMAGE_FILE = "truth-or-dare-results.png";

/** The end of a game, as a card: who won, the ranking, and one tap to share it as a picture. */
export function ResultsPanel({ room, me, send }: Props) {
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { prefs } = usePrefs();
  // The last turn ends the game at once, so its answer is shown here instead of before the next spin.
  const reveal = revealOf(room.lastResult, prefs.language);
  const ranked = rankPlayers(room.players);
  const places = placesOf(ranked);
  const winners = winnersOf(room.players);
  const showPasses = room.settings.showPassCounts;
  const crowned = new Set(winners.map((player) => player.id));

  function say(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice(null), NOTICE_MS);
  }

  async function share() {
    setBusy(true);
    const text = shareText(room);
    try {
      const image = await makeResultsImage(room);
      const file = image === null ? null : new File([image], IMAGE_FILE, { type: "image/png" });
      if (file !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text });
      } else if (typeof navigator.share === "function") {
        await navigator.share({ text });
      } else if (image !== null) {
        // No share sheet (most laptops): download the card and copy the words.
        const url = URL.createObjectURL(image);
        const link = document.createElement("a");
        link.href = url;
        link.download = IMAGE_FILE;
        link.click();
        URL.revokeObjectURL(url);
        await navigator.clipboard.writeText(text).catch(() => undefined);
        say("Card saved, and the words are copied.");
      } else {
        await navigator.clipboard.writeText(text);
        say("Copied. Paste it anywhere.");
      }
    } catch {
      // Closing the share sheet is not an error.
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="game-results flex min-h-0 flex-col gap-3 overflow-y-auto py-2">
      <section aria-label="Results card" className="results-card relative isolate grid gap-4 overflow-hidden rounded-card border-2 border-border p-4 text-center">
        <span className="results-splat results-splat-a" aria-hidden="true" />
        <span className="results-splat results-splat-b" aria-hidden="true" />
        <h2 className="graffiti font-display" data-text="GAME OVER">
          Game over
        </h2>

        <div className="grid justify-items-center gap-1" aria-live="polite">
          {winners.length === 0 ? (
            <p className="font-display text-xl font-extrabold">Nobody won this time</p>
          ) : (
            <>
              <span className="text-4xl" aria-hidden="true">
                🏆
              </span>
              <div className="flex items-center gap-2">
                {winners.slice(0, 3).map((winner) => (
                  <Avatar key={winner.id} player={winner} size={56} />
                ))}
              </div>
              <p className="font-display text-2xl font-extrabold">{joinNames(winners.map((winner) => winner.nickname))}</p>
              <p className="text-sm font-semibold text-truth">{winners.length === 1 ? "is the winner!" : "share the win!"}</p>
            </>
          )}
          <p className="text-xs font-semibold text-muted">{room.progress.played} turns played</p>
        </div>

        <ol className="grid gap-2 text-left" aria-label="Ranking">
          {ranked.map((player, index) => {
            const place = places[index] as number;
            return (
              <li key={player.id} className={`flex items-center gap-3 rounded-control border px-3 py-2 ${crowned.has(player.id) ? "border-primary bg-surface" : "border-border bg-surface/70"}`}>
                <span className="w-8 shrink-0 text-center font-display text-xl font-extrabold">
                  <span aria-hidden="true">{medalFor(place) ?? place}</span>
                  <span className="sr-only">Place {place}</span>
                </span>
                <Avatar player={player} size={36} />
                <span className="min-w-0 flex-1 truncate font-semibold" data-player-name>
                  {player.nickname}
                  {player.id === me ? " (you)" : ""}
                </span>
                <span className="text-right text-sm font-semibold">
                  {player.stats.done} done
                  {showPasses ? <span className="block text-xs font-normal text-muted">{player.stats.passed} passed</span> : null}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {reveal ? (
        <div className="flex justify-center">
          <AnswerReveal reveal={reveal} />
        </div>
      ) : null}

      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => void share()} disabled={busy} icon={<Icon icon={ICON.SHARE} />}>
          {busy ? "Making the card…" : "Share results"}
        </Button>
        {isHostPlayer(room, me) ? (
          <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => void send({ type: COMMAND_TYPE.GAME_PLAY_AGAIN })} icon={<Icon icon={ICON.REFRESH} />}>
            Play again
          </Button>
        ) : null}
        <Link href={ROUTES.HOME} className="btn inline-flex min-h-11 items-center justify-center border border-border bg-surface px-5 font-semibold">
          Home
        </Link>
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
