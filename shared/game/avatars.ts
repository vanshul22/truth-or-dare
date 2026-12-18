import { AVATAR_COUNT } from "./constants";

/**
 * The preset avatars. A player is stored with an index into this list, so the order must never change
 * (add new ones at the end and raise `AVATAR_COUNT`). Names are for screen readers and tooltips.
 */
export const AVATARS: readonly { glyph: string; name: string }[] = [
  { glyph: "🦊", name: "Fox" },
  { glyph: "🐼", name: "Panda" },
  { glyph: "🦁", name: "Lion" },
  { glyph: "🐯", name: "Tiger" },
  { glyph: "🐸", name: "Frog" },
  { glyph: "🐵", name: "Monkey" },
  { glyph: "🦄", name: "Unicorn" },
  { glyph: "🐙", name: "Octopus" },
  { glyph: "🐧", name: "Penguin" },
  { glyph: "🦉", name: "Owl" },
  { glyph: "🐢", name: "Turtle" },
  { glyph: "🦋", name: "Butterfly" },
  { glyph: "🐬", name: "Dolphin" },
  { glyph: "🐨", name: "Koala" },
  { glyph: "🦖", name: "Dinosaur" },
  { glyph: "🐝", name: "Bee" },
  { glyph: "🌵", name: "Cactus" },
  { glyph: "🍕", name: "Pizza" },
  { glyph: "🚀", name: "Rocket" },
  { glyph: "👻", name: "Ghost" },
  { glyph: "🤖", name: "Robot" },
  { glyph: "👽", name: "Alien" },
  { glyph: "🔥", name: "Flame" },
  { glyph: "⭐", name: "Star" },
];

/** The avatar for an index, wrapping so a bad value can never show nothing. */
export function avatarAt(index: number): { glyph: string; name: string } {
  const safe = Number.isInteger(index) ? ((index % AVATAR_COUNT) + AVATAR_COUNT) % AVATAR_COUNT : 0;
  return AVATARS[safe] ?? AVATARS[0]!;
}
