"use client";

import { useState } from "react";
import { avatarAt } from "../../../shared/game/avatars";
import type { PublicPlayer } from "../../../shared/protocol/snapshot";
import { usePhotos } from "./photoContext";
import { playerHue } from "./viewModel";

export type AvatarPlayer = Pick<PublicPlayer, "id" | "nickname" | "color" | "avatar" | "photoRev">;

/**
 * A round picture for a player: their photo when the host allows photos and they added one, otherwise the
 * preset avatar they picked. The ring colour tells players apart at a glance; the name is always shown next
 * to it, so neither the picture nor the colour is ever the only signal.
 */
export function Avatar({ player, size = 44 }: { player: AvatarPlayer; size?: number }) {
  const hue = playerHue(player.color);
  const ring = `hsl(${hue} 75% 50%)`;
  const tint = `hsl(${hue} 75% 50% / 0.18)`;
  const url = usePhotos().urlFor(player);
  const [failed, setFailed] = useState<string | null>(null);
  const common = "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px]";
  if (url !== null && failed !== url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a tiny cross-origin thumbnail; the image optimizer is not used on a static export
      <img src={url} alt="" aria-hidden="true" width={size} height={size} referrerPolicy="no-referrer" onError={() => setFailed(url)} className={`${common} object-cover`} style={{ width: size, height: size, borderColor: ring }} />
    );
  }
  return (
    <span aria-hidden="true" className={common} style={{ width: size, height: size, borderColor: ring, backgroundImage: `linear-gradient(${tint}, ${tint})`, fontSize: size * 0.5, lineHeight: 1 }}>
      {avatarAt(player.avatar).glyph}
    </span>
  );
}
