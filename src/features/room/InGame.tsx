"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { ROOM_STATUS, type RoomStatus } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "./copy";
import { PlayerList } from "./PlayerList";
import { SettingsSheet } from "./SettingsSheet";
import { ActionBar, LeaveButton } from "./Lobby";
import { isHostPlayer } from "./viewModel";

type Send = (command: CommandInput) => Promise<CommandResult>;
type Props = { room: RoomSnapshot; me: string | null; send: Send; onLeave: () => Promise<void> };

const HEADING: Record<RoomStatus, string> = {
  [ROOM_STATUS.LOBBY]: "Lobby",
  [ROOM_STATUS.PLAYING]: "The game is on",
  [ROOM_STATUS.PAUSED]: "The game is paused",
  [ROOM_STATUS.ENDED]: "Game over",
  [ROOM_STATUS.EXPIRED]: "This room has closed",
};

/**
 * What a started room shows for now. The spinner and the turn screens come in the next milestones;
 * until then the host can pause, end and restart, and everyone sees who is in.
 */
export function InGame({ room, me, send, onLeave }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const isHost = isHostPlayer(room, me);

  async function run(command: CommandInput) {
    const result = await send(command);
    setError(result.ok ? null : describeCommandError(result.code));
    setConfirmEnd(false);
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="grid gap-5">
        <header className="card grid gap-2 p-4 sm:p-5">
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{HEADING[room.status]}</h1>
          <p className="text-muted">The spinner and the turn screens are coming in the next update. Your room, players and settings are kept.</p>
        </header>
        <section aria-label="Players" className="grid gap-3">
          <h2 className="font-display text-xl font-bold">Players</h2>
          <PlayerList room={room} me={me} send={send} onError={setError} />
        </section>
        <div>
          <SettingsSheet room={room} isHost={isHost} send={send} />
        </div>
      </div>

      <ActionBar>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          {isHost && room.status === ROOM_STATUS.PLAYING ? (
            <Button onClick={() => run({ type: COMMAND_TYPE.GAME_PAUSE })} icon={<Icon icon={ICON.PAUSE} />}>
              Pause
            </Button>
          ) : null}
          {isHost && room.status === ROOM_STATUS.PAUSED ? (
            <Button onClick={() => run({ type: COMMAND_TYPE.GAME_RESUME })} icon={<Icon icon={ICON.PLAY} />}>
              Resume
            </Button>
          ) : null}
          {isHost && (room.status === ROOM_STATUS.PLAYING || room.status === ROOM_STATUS.PAUSED) ? (
            <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => (confirmEnd ? void run({ type: COMMAND_TYPE.GAME_END }) : setConfirmEnd(true))} onBlur={() => setConfirmEnd(false)} icon={<Icon icon={ICON.STOP} />}>
              {confirmEnd ? "Tap again to end" : "End game"}
            </Button>
          ) : null}
          {isHost && room.status === ROOM_STATUS.ENDED ? (
            <Button onClick={() => run({ type: COMMAND_TYPE.GAME_PLAY_AGAIN })} icon={<Icon icon={ICON.REFRESH} />}>
              Play again
            </Button>
          ) : null}
          {!isHost ? <p className="text-sm font-semibold">Only the host can pause or end the game.</p> : null}
          <p role="alert" className="w-full text-sm font-semibold empty:hidden">
            {error}
          </p>
        </div>
        <LeaveButton onLeave={onLeave} />
      </ActionBar>
    </div>
  );
}
