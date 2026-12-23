"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { usePrefs } from "@/prefs/usePrefs";
import { ROOM_STATUS, type RoomStatus } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "./copy";
import { JoinRequests } from "./JoinRequests";
import { OathGate } from "./OathGate";
import { PlayersSheet } from "./PlayersSheet";
import { ResultsPanel } from "./ResultsPanel";
import { SettingsSheet } from "./SettingsSheet";
import { ChatControls, type ChatProps } from "./ChatControls";
import { LeaveButton } from "./Lobby";
import { PICKER_PLACEMENT } from "./Reactions";
import { usePartyMoments } from "../party/usePartyMoments";
import { ROOM_MODE } from "../../../shared/game/enums";
import { SpinnerStage } from "../spinner/SpinnerStage";
import { TurnPanel } from "../turn/TurnPanel";
import { isHostPlayer } from "./viewModel";

type Send = (command: CommandInput) => Promise<CommandResult>;
type Props = { room: RoomSnapshot; me: string | null; send: Send; onLeave: () => Promise<void>; clockOffsetMs: number | null; chat: ChatProps; typing: readonly string[]; onTyping: (on: boolean) => void };

/** On the narrowest phones the action row shows icons only; the words stay for screen readers. */
const FROM_PHONE = "sr-only min-[400px]:not-sr-only";

const HEADING: Record<RoomStatus, string> = {
  [ROOM_STATUS.LOBBY]: "Lobby",
  [ROOM_STATUS.PLAYING]: "The game is on",
  [ROOM_STATUS.PAUSED]: "The game is paused",
  [ROOM_STATUS.ENDED]: "Game over",
  [ROOM_STATUS.EXPIRED]: "This room has closed",
};

/**
 * What a started room shows: the table with the spinner, then who is in. Spinning and re-spinning work;
 * choosing truth or dare and the prompt screens come with the turn loop. The host can pause, end and restart.
 */
export function InGame({ room, me, send, onLeave, clockOffsetMs, chat, typing, onTyping }: Props) {
  const { prefs } = usePrefs();
  const [error, setError] = useState<string | null>(null);
  const isHost = isHostPlayer(room, me);
  const { onPicked } = usePartyMoments(room.status, me, room.mode === ROOM_MODE.LOCAL);
  const turn = room.status === ROOM_STATUS.PLAYING || room.status === ROOM_STATUS.PAUSED ? room.turn : null;

  async function run(command: CommandInput) {
    const result = await send(command);
    setError(result.ok ? null : describeCommandError(result.code, result.details));
  }

  return (
    <div className="game-shell">
      <OathGate room={room} me={me} />
      {room.joinRequests ? (
        <div className="fixed inset-x-0 top-16 z-30 mx-auto w-full max-w-md px-3">
          <JoinRequests room={room} send={send} />
        </div>
      ) : null}
      <header className="game-bar flex min-h-[3.25rem] items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-extrabold max-[399px]:sr-only sm:text-2xl">{HEADING[room.status]}</h1>
          {room.status === ROOM_STATUS.PLAYING || room.status === ROOM_STATUS.PAUSED ? (
            <p className="truncate text-xs font-semibold text-muted" aria-label={`Turn ${Math.min(room.progress.played + 1, room.progress.total)} of ${room.progress.total}`}>
              Turn {Math.min(room.progress.played + 1, room.progress.total)} of {room.progress.total}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ChatControls room={room} me={me} chat={chat} placement={PICKER_PLACEMENT.BELOW} compact />
          <PlayersSheet room={room} me={me} send={send} />
          <SettingsSheet room={room} isHost={isHost} send={send} compact />
        </div>
      </header>
      {room.status === ROOM_STATUS.ENDED ? (
        <section aria-label="Results" className="game-results">
          <ResultsPanel room={room} me={me} send={send} />
        </section>
      ) : (
        <>
          <section aria-label="Spinner" className="game-stage flex flex-col">
            <SpinnerStage players={room.players} turn={turn} tool={room.settings.spinner} clockOffsetMs={clockOffsetMs} motion={prefs.motion} onPicked={onPicked} />
          </section>
          <section aria-label="Your turn" className="game-turn">
            <TurnPanel room={room} me={me} send={send} onError={setError} clockOffsetMs={clockOffsetMs} typing={typing} onTyping={onTyping} />
          </section>
        </>
      )}
      <div className="game-actions relative flex min-h-[3.75rem] items-center gap-3 border-t border-border py-2">
        <p role="alert" className="absolute inset-x-0 bottom-full rounded-control bg-surface px-3 py-2 text-sm font-semibold shadow-card empty:hidden">
          {error}
        </p>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {isHost && room.status === ROOM_STATUS.PLAYING ? (
            <Button onClick={() => run({ type: COMMAND_TYPE.GAME_PAUSE })} icon={<Icon icon={ICON.PAUSE} />}>
              <span className={FROM_PHONE}>Pause</span>
            </Button>
          ) : null}
          {isHost && room.status === ROOM_STATUS.PAUSED ? (
            <Button onClick={() => run({ type: COMMAND_TYPE.GAME_RESUME })} icon={<Icon icon={ICON.PLAY} />}>
              <span className={FROM_PHONE}>Resume</span>
            </Button>
          ) : null}
          {isHost && (room.status === ROOM_STATUS.PLAYING || room.status === ROOM_STATUS.PAUSED) ? (
            <ConfirmButton variant={BUTTON_VARIANT.SECONDARY} confirmText="Tap again to end" onConfirm={() => void run({ type: COMMAND_TYPE.GAME_END })} icon={<Icon icon={ICON.STOP} />}>
              <span className={FROM_PHONE}>End game</span>
            </ConfirmButton>
          ) : null}
          {!isHost ? <p className="line-clamp-2 text-sm font-semibold">Only the host can pause or end the game.</p> : null}
        </div>
        <LeaveButton onLeave={onLeave} compact />
      </div>
    </div>
  );
}
