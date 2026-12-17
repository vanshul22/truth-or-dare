import { Illustration } from "./Illustration";

/** An open door with nobody behind it: the room code did not match a room. */
export function RoomNotFound({ title = "An empty doorway: this room could not be found", className }: { title?: string; className?: string }) {
  return (
    <Illustration viewBox="0 0 320 220" title={title} className={className}>
      <rect x="98" y="24" width="124" height="164" rx="8" className="fill-surface stroke-border" strokeWidth="3" />
      <path d="M110 188V38l60 14v122z" className="fill-primary" opacity="0.9" />
      <circle cx="158" cy="116" r="4" className="fill-surface" />
      <path d="M190 74a22 22 0 1 1 20 22c-6 2-10 6-10 12v6" className="fill-none stroke-dare" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="200" cy="130" r="4.5" className="fill-dare" />
      <ellipse cx="160" cy="196" rx="110" ry="9" className="fill-border" opacity="0.5" />
      <g transform="translate(56 184) rotate(72)">
        <rect x="-4" y="-30" width="8" height="16" rx="3" className="fill-surface stroke-text" strokeWidth="2.5" />
        <rect x="-10" y="-15" width="20" height="36" rx="8" className="fill-truth stroke-text" strokeWidth="2.5" />
      </g>
    </Illustration>
  );
}
