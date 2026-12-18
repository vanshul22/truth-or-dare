"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { usePrefs } from "@/prefs/usePrefs";
import { ROOM_STATUS, TURN_PHASE, WHO_CAN_SPIN, type RoomStatus } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "./copy";
import { PlayerList } from "./PlayerList";
import { SettingsSheet } from "./SettingsSheet";
import { ActionBar, LeaveButton } from "./Lobby";
import { SpinnerStage } from "../spinner/SpinnerStage";
import { findPlayer, isHostPlayer } from "./viewModel";

type Send = (command: CommandInput) => Promise<CommandResult>;
type Props = { room: RoomSnapshot; me: string | null; send: Send; onLeave: () => Promise<void>; clockOffsetMs: number | null };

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
export function InGame({ room, me, send, onLeave, clockOffsetMs }: Props) {
  const { prefs } = usePrefs();
  const [error, setError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const isHost = isHostPlayer(room, me);
  const turn = room.status === ROOM_STATUS.PLAYING ? room.turn : null;
  const spinner = findPlayer(room, turn?.spinnerId ?? null);
  const mayControlSpinner = me !== null && spinner !== null && (spinner.id === me || spinner.controllerId === me);
  const canSpin = isHost || (room.settings.whoCanSpin === WHO_CAN_SPIN.HOST_AND_CURRENT && mayControlSpinner);
  const target = findPlayer(room, turn?.targetId ?? null);
  const spinning = turn?.phase === TURN_PHASE.SPINNING;
  const settled = turn?.phase === TURN_PHASE.CHOOSING && target !== null;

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
          {room.status === ROOM_STATUS.PLAYING ? null : <p className="text-muted">Your room, players and settings are kept.</p>}
        </header>
        <section aria-label="Spinner" className="card grid gap-4 p-4 sm:p-5">
          <SpinnerStage players={room.players} turn={turn} tool={room.settings.spinner} clockOffsetMs={clockOffsetMs} motion={prefs.motion} />
          {turn?.phase === TURN_PHASE.AWAITING_SPIN ? (
            <div className="grid justify-items-center gap-2">
              {canSpin ? (
                <Button onClick={() => run({ type: COMMAND_TYPE.TURN_SPIN, turnId: turn.id })} icon={<Icon icon={ICON.RESPIN} />}>
                  Spin
                </Button>
              ) : (
                <p className="font-semibold" aria-live="polite">
                  Waiting for {room.settings.whoCanSpin === WHO_CAN_SPIN.HOST ? "the host" : (spinner?.nickname ?? "the host")} to spin…
                </p>
              )}
            </div>
          ) : null}
          {spinning ? <p className="text-center text-muted">Everyone sees the same spin at the same moment.</p> : null}
          {settled ? (
            <div className="grid justify-items-center gap-2 text-center">
              <p className="font-display text-xl font-extrabold">{target.nickname}</p>
              <p className="text-muted">Choosing truth or dare comes in the next update.</p>
              {isHost && turn.respinsLeft > 0 ? (
                <Button variant={BUTTON_VARIANT.SECONDARY} onClick={() => run({ type: COMMAND_TYPE.TURN_RESPIN, turnId: turn.id })} icon={<Icon icon={ICON.RESPIN} />}>
                  Re-spin ({turn.respinsLeft} left)
                </Button>
              ) : null}
            </div>
          ) : null}
        </section>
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
