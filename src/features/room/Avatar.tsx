import { initialOf, playerHue } from "./viewModel";

/**
 * A round badge with the player's initial. The ring colour tells players apart at a glance; the name is
 * always shown next to it, so colour is never the only signal.
 */
export function Avatar({ nickname, color, size = 44 }: { nickname: string; color: number; size?: number }) {
  const hue = playerHue(color);
  const ring = `hsl(${hue} 75% 50%)`;
  const tint = `hsl(${hue} 75% 50% / 0.18)`;
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border-[3px] font-display font-extrabold"
      style={{ width: size, height: size, borderColor: ring, backgroundImage: `linear-gradient(${tint}, ${tint})`, fontSize: size * 0.42 }}
    >
      {initialOf(nickname)}
    </span>
  );
}
