"use client";

import { useId, useState } from "react";
import { Button, BUTTON_VARIANT } from "@/components/ui/Button";
import type { CommandInput, CommandResult } from "@/realtime/roomClient";
import { AVATARS } from "../../../shared/game/avatars";
import { COMMAND_TYPE } from "../../../shared/protocol/command-types";
import type { PublicPlayer } from "../../../shared/protocol/snapshot";
import { describeCommandError } from "./copy";
import { usePhotos } from "./photoContext";
import { makeThumbnail } from "./photoCompress";

type Props = { player: PublicPlayer; send: (command: CommandInput) => Promise<CommandResult> };

/** Pick a preset avatar and, if the host allows photos, add or remove a photo. */
export function PictureEditor({ player, send }: Props) {
  const photos = usePhotos();
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function choose(avatar: number) {
    const result = await send({ type: COMMAND_TYPE.PLAYER_SET_AVATAR, playerId: player.id, avatar });
    setMessage(result.ok ? "" : describeCommandError(result.code));
  }

  async function addPhoto(file: File | undefined) {
    if (file === undefined) return;
    setBusy(true);
    setMessage("");
    try {
      const outcome = await photos.upload(player.id, await makeThumbnail(file));
      setMessage(outcome.ok ? "Photo added." : outcome.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That photo could not be used.");
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    const result = await send({ type: COMMAND_TYPE.PLAYER_REMOVE_PHOTO, playerId: player.id });
    setMessage(result.ok ? "Photo removed." : describeCommandError(result.code));
  }

  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <div role="group" aria-label={`Avatar for ${player.nickname}`} className="flex flex-wrap gap-1.5">
        {AVATARS.map((avatar, index) => (
          <button
            key={avatar.name}
            type="button"
            aria-label={avatar.name}
            aria-pressed={player.avatar === index}
            onClick={() => void choose(index)}
            className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface text-2xl aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:outline-2 aria-pressed:outline-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span aria-hidden="true">{avatar.glyph}</span>
          </button>
        ))}
      </div>
      {photos.enabled ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="w-full text-sm text-muted">Choosing a photo shows it to everyone in this room. It is deleted when the room closes. Add one only if you are 18 or older, or a parent or guardian agrees.</p>
          <label htmlFor={inputId} className="btn motion-lift inline-flex min-h-11 cursor-pointer items-center justify-center border border-border bg-surface px-4 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary aria-disabled:opacity-50" aria-disabled={busy}>
            {busy ? "Preparing…" : player.photoRev > 0 ? "Change photo" : "Add a photo"}
          </label>
          <input id={inputId} type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(event) => { void addPhoto(event.target.files?.[0]); event.target.value = ""; }} />
          {player.photoRev > 0 ? (
            <Button variant={BUTTON_VARIANT.GHOST} onClick={() => void removePhoto()} className="px-3">
              Remove photo
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted">The host has not turned on photos for this room.</p>
      )}
      <p role="status" className="text-sm font-semibold empty:hidden">
        {message}
      </p>
    </div>
  );
}
