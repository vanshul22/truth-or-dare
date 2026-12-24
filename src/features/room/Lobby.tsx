"use client";

import { useState } from "react";
import { AdultBadge } from "@/components/ui/Chips";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Icon } from "@/components/ui/Icon";
import { ICON, MODE_ICON } from "@/icons/icons";
import { EmptyLobby } from "@/illustrations/EmptyLobby";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { ROOM_MODE } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { copyText } from "../entry/share";
import { describeMode } from "../entry/join";
import { describeCommandError } from "./copy";
import { ChatControls, type ChatProps } from "./ChatControls";
import { PICKER_PLACEMENT } from "./Reactions";
import { InviteBox } from "./InviteBox";
import { JoinRequests } from "./JoinRequests";
import { PlayerList } from "./PlayerList";
import { SeatManager } from "./SeatManager";
import { SettingsSheet } from "./SettingsSheet";
import { skipLabel } from "./settingsOptions";
import { canAddBot, canAddSeats, deckLabel, findPlayer, isHostPlayer, startBlocker } from "./viewModel";

type Send = (command: CommandInput) => Promise<CommandResult>;
type Props = { room: RoomSnapshot; me: string | null; send: Send; onLeave: () => Promise<void>; chat: ChatProps };

/** The bottom strip: Start for the host, a waiting line for everyone else, and a way out. */
export function ActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-start gap-3">{children}</div>
    </div>
  );
}

/** Leaving takes a second tap, so a slip does not drop you out of the game. */
export function LeaveButton({ onLeave, compact = false }: { onLeave: () => Promise<void>; compact?: boolean }) {
  return (
    <ConfirmButton variant={BUTTON_VARIANT.GHOST} confirmText="Tap again to leave" onConfirm={() => void onLeave()} icon={<Icon icon={ICON.LEAVE} />}>
      <span className={compact ? "sr-only min-[400px]:not-sr-only" : ""}>
        Leave<span className="sr-only sm:not-sr-only"> room</span>
      </span>
    </ConfirmButton>
  );
}

export function Lobby({ room, me, send, onLeave, chat }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);
  const isHost = isHostPlayer(room, me);
  const blocker = startBlocker(room);
  const host = findPlayer(room, room.hostId);

  async function onStart() {
    setStarting(true);
    const result = await send({ type: COMMAND_TYPE.GAME_START });
    setStarting(false);
    setError(result.ok ? null : describeCommandError(result.code, result.details));
  }

  async function onCopyCode() {
    setCopied(await copyText(room.code, navigator.clipboard));
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <header className="card grid gap-3 p-4 sm:p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Lobby</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              {room.isAdult ? <AdultBadge className="text-sm" /> : null}
              <span className="inline-flex items-center gap-1.5">
                <Icon icon={MODE_ICON[room.mode]} size={18} /> {describeMode(room.mode)}
              </span>
              <span>·</span>
              <span>{deckLabel(room)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-3xl font-extrabold tracking-[0.2em] sm:text-4xl" aria-label={`Room code ${room.code.split("").join(" ")}`}>
              {room.code}
            </p>
            <Button variant={BUTTON_VARIANT.SECONDARY} onClick={onCopyCode} icon={<Icon icon={ICON.COPY} />}>
              {copied ? "Copied" : "Copy code"}
            </Button>
          </div>
        </header>

        <div className="grid gap-5">
          <JoinRequests room={room} send={send} />
          <section aria-label="Players" className="grid gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-xl font-bold">Players</h2>
              <p className="text-sm text-muted">
                {room.players.length} of {room.settings.maxPlayers}
              </p>
            </div>
            {room.players.length <= 1 ? <EmptyLobby className="mx-auto max-w-56" /> : null}
            <PlayerList room={room} me={me} send={send} onError={setError} />
          </section>
          {canAddBot(room, me) ? (
            <Button
              variant={BUTTON_VARIANT.SECONDARY}
              icon={<Icon icon={ICON.BOT} />}
              className="justify-self-center"
              onClick={async () => {
                const result = await send({ type: COMMAND_TYPE.BOT_ADD });
                setError(result.ok ? null : describeCommandError(result.code));
              }}
            >
              Add a bot
            </Button>
          ) : null}
          {canAddSeats(room, me) ? <SeatManager room={room} send={send} /> : null}
        </div>

        <div className="grid gap-5">
          {room.mode !== ROOM_MODE.LOCAL ? <InviteBox code={room.code} /> : null}
          <section aria-label="Settings" className="card grid gap-3 p-4 sm:p-5">
            <h2 className="font-display text-xl font-bold">How we&apos;re playing</h2>
            <p className="text-muted">
              {deckLabel(room)}. {room.settings.totalTurns} turns. Skips per player: {skipLabel(room.settings.skipsPerGame).toLowerCase()}.
            </p>
            <div>
              <SettingsSheet room={room} isHost={isHost} send={send} />
            </div>
          </section>
        </div>
      </div>

      <ActionBar>
        {isHost ? (
          <div className="grid flex-[1_1_11rem] gap-1">
            <Button onClick={onStart} disabled={blocker !== null || starting} icon={<Icon icon={ICON.PLAY} />} className="w-full whitespace-nowrap sm:w-auto sm:min-w-48">
              Start game
            </Button>
            <p role="alert" className="min-h-5 text-sm font-semibold empty:hidden">
              {error ?? blocker}
            </p>
          </div>
        ) : (
          <p className="min-w-0 flex-[1_1_11rem] self-center text-sm font-semibold" aria-live="polite">
            {host ? `Waiting for ${host.nickname} to start the game…` : "Waiting for a host…"}
            {error ? <span className="block">{error}</span> : null}
          </p>
        )}
        <div className="ml-auto flex shrink-0 items-start gap-3">
          <ChatControls room={room} me={me} chat={chat} placement={PICKER_PLACEMENT.ABOVE} compact />
          <LeaveButton onLeave={onLeave} />
        </div>
      </ActionBar>
    </div>
  );
}
