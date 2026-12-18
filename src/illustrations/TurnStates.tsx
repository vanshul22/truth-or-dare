import { Illustration } from "./Illustration";

/** A speech bubble with a question mark and a spark: someone is deciding between truth and dare. */
export function Choosing({ title = "Deciding between truth and dare", className }: { title?: string; className?: string }) {
  return (
    <Illustration viewBox="0 0 200 130" title={title} className={className}>
      <ellipse cx="100" cy="116" rx="62" ry="8" className="fill-border" opacity="0.5" />
      <path d="M44 22h112a14 14 0 0 1 14 14v38a14 14 0 0 1-14 14h-52l-22 22v-22H44a14 14 0 0 1-14-14V36a14 14 0 0 1 14-14Z" className="fill-surface stroke-text" strokeWidth="3" strokeLinejoin="round" />
      <g className="fill-none stroke-truth" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M70 46a14 14 0 1 1 20 12c-5 3-6 5-6 10" />
      </g>
      <circle cx="84" cy="76" r="3.500" className="fill-truth" />
      <path d="m126 40-8 22h12l-8 22" className="fill-none stroke-dare" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </Illustration>
  );
}

/** A burst with a check: a turn was finished. */
export function TurnDone({ title = "Turn finished", className }: { title?: string; className?: string }) {
  return (
    <Illustration viewBox="0 0 120 120" title={title} className={className}>
      <path d="M60 8l9 17 19-6 2 20 20 3-9 18 15 14-18 10 4 20-20-2-6 19-16-12-16 12-6-19-20 2 4-20-18-10 15-14-9-18 20-3 2-20 19 6Z" className="fill-primary" opacity="0.2" />
      <circle cx="60" cy="62" r="30" className="fill-surface stroke-primary" strokeWidth="4" />
      <path d="m46 63 10 10 20-22" className="fill-none stroke-primary" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </Illustration>
  );
}

/** A sleeping bottle and a clock: the game is paused. */
export function Paused({ title = "The game is paused", className }: { title?: string; className?: string }) {
  return (
    <Illustration viewBox="0 0 200 120" title={title} className={className}>
      <ellipse cx="100" cy="106" rx="70" ry="8" className="fill-border" opacity="0.5" />
      <g transform="translate(78 78) rotate(-80)">
        <rect x="-4" y="-34" width="8" height="18" rx="3" className="fill-surface stroke-text" strokeWidth="2.500" />
        <rect x="-11" y="-17" width="22" height="42" rx="9" className="fill-truth stroke-text" strokeWidth="2.500" />
      </g>
      <circle cx="136" cy="52" r="26" className="fill-surface stroke-text" strokeWidth="3" />
      <path d="M136 36v16l10 7" className="fill-none stroke-primary" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </Illustration>
  );
}
