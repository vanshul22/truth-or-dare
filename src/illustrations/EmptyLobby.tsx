import { Illustration } from "./Illustration";

const SEATS = [60, 160, 260] as const;

/** Three open seats and a sleepy bottle: "waiting for friends". */
export function EmptyLobby({ title = "Empty seats, waiting for friends to join", className }: { title?: string; className?: string }) {
  return (
    <Illustration viewBox="0 0 320 200" title={title} className={className}>
      {SEATS.map((x) => (
        <g key={x} transform={`translate(${x} 70)`}>
          <circle r="30" className="fill-none stroke-border" strokeWidth="3" strokeDasharray="6 8" />
          <path d="M-9 0h18M0 -9v18" className="stroke-muted" strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
      <ellipse cx="160" cy="168" rx="86" ry="10" className="fill-border" opacity="0.5" />
      <g transform="translate(160 150) rotate(-82)">
        <rect x="-4" y="-34" width="8" height="18" rx="3" className="fill-surface stroke-text" strokeWidth="2.5" />
        <rect x="-11" y="-17" width="22" height="42" rx="9" className="fill-truth stroke-text" strokeWidth="2.5" />
      </g>
      <g className="fill-none stroke-primary" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M205 120h14l-14 14h14" />
        <path d="M228 102h10l-10 10h10" opacity="0.7" />
      </g>
    </Illustration>
  );
}
