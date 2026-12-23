"use client";

import { useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { PLAYER_KIND } from "../../../shared/game/enums";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { PublicPlayer, RoomSnapshot } from "../../../shared/protocol/snapshot";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { describeCommandError } from "./copy";
import { Avatar } from "./Avatar";
import { PictureEditor } from "./PictureEditor";
import { actionsFor, bySeat, PLAYER_ACTION, type PlayerAction } from "./viewModel";

type Send = (command: CommandInput) => Promise<CommandResult>;

const ACTION_LABEL: Record<PlayerAction, string> = {
  [PLAYER_ACTION.MAKE_HOST]: "Make host",
  [PLAYER_ACTION.KICK]: "Remove from room",
  [PLAYER_ACTION.REMOVE_SEAT]: "Remove seat",
  [PLAYER_ACTION.REMOVE_PHOTO]: "Remove photo",
};

function commandFor(action: PlayerAction, playerId: string): CommandInput {
  switch (action) {
    case PLAYER_ACTION.MAKE_HOST:
      return { type: COMMAND_TYPE.HOST_TRANSFER, playerId };
    case PLAYER_ACTION.KICK:
      return { type: COMMAND_TYPE.PLAYER_KICK, playerId };
    case PLAYER_ACTION.REMOVE_PHOTO:
      return { type: COMMAND_TYPE.PLAYER_REMOVE_PHOTO, playerId };
    default:
      return { type: COMMAND_TYPE.SEAT_REMOVE, playerId };
  }
}

type RowProps = { room: RoomSnapshot; player: PublicPlayer; me: string | null; open: boolean; onToggle: () => void; send: Send; onError: (message: string) => void };

function PlayerRow({ room, player, me, open, onToggle, send, onError }: RowProps) {
  const actions = actionsFor(room, me, player);
  const [confirming, setConfirming] = useState<PlayerAction | null>(null);
  const [editing, setEditing] = useState(false);
  const isMe = player.id === me;
  const shared = player.kind === PLAYER_KIND.LOCAL;
  const canEditPicture = isMe || (shared && player.controllerId === me);

  async function run(action: PlayerAction) {
    // Removing someone takes a second tap, so a slip does not remove a friend.
    if (action !== PLAYER_ACTION.MAKE_HOST && action !== PLAYER_ACTION.REMOVE_PHOTO && confirming !== action) return setConfirming(action);
    setConfirming(null);
    const result = await send(commandFor(action, player.id));
    if (!result.ok) onError(describeCommandError(result.code));
    else onToggle();
  }

  return (
    <li className="grid gap-2 rounded-control border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Avatar player={player} />
        <div className="min-w-0 flex-1 basis-32">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
            <span data-player-name className="min-w-0 break-words">
              {player.nickname}
            </span>
            {isMe ? <span className="rounded-full border border-border px-2 text-xs font-bold">You</span> : null}
            {player.isHost ? (
              <span className="inline-flex items-center gap-1 text-sm text-muted">
                <Icon icon={ICON.HOST} size={16} className="text-primary" /> Host
              </span>
            ) : null}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
            {shared ? <span>Shared screen</span> : null}
            {!shared && !player.online ? (
              <span className="inline-flex items-center gap-1">
                <Icon icon={ICON.AWAY} size={14} /> Away
              </span>
            ) : null}
          </p>
        </div>
        {/* One group, so on a narrow phone the two buttons move down together instead of splitting. */}
        <div className="ml-auto flex items-center">
          {canEditPicture ? (
            <Button variant={BUTTON_VARIANT.GHOST} aria-expanded={editing} aria-label={`Change picture for ${player.nickname}`} onClick={() => setEditing(!editing)} className="px-3">
              Picture
            </Button>
          ) : null}
          {actions.length > 0 ? (
            <Button variant={BUTTON_VARIANT.GHOST} aria-expanded={open} aria-label={`Manage ${player.nickname}`} onClick={onToggle} className="px-3">
              Manage
            </Button>
          ) : null}
        </div>
      </div>
      {editing && canEditPicture ? <PictureEditor player={player} send={send} /> : null}
      {open && actions.length > 0 ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {actions.map((action) => (
            <Button key={action} variant={action === PLAYER_ACTION.MAKE_HOST || action === PLAYER_ACTION.REMOVE_PHOTO ? BUTTON_VARIANT.SECONDARY : BUTTON_VARIANT.DARE} onClick={() => run(action)} icon={action === PLAYER_ACTION.MAKE_HOST ? <Icon icon={ICON.HOST} size={18} /> : <Icon icon={ICON.KICK} size={18} />}>
              {confirming === action ? `Tap again to confirm` : ACTION_LABEL[action]}
            </Button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

/** Everyone in the room, in seat order. The host (and a seat's controller) gets a Manage button per row. */
export function PlayerList({ room, me, send, onError }: { room: RoomSnapshot; me: string | null; send: Send; onError: (message: string) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <ul aria-label={`Players, ${room.players.length} of ${room.settings.maxPlayers}`} className="grid gap-2">
      {bySeat(room.players).map((player) => (
        <PlayerRow key={player.id} room={room} player={player} me={me} open={openId === player.id} onToggle={() => setOpenId(openId === player.id ? null : player.id)} send={send} onError={onError} />
      ))}
    </ul>
  );
}
